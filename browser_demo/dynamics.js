// SI-unit flight dynamics, matching core_physics_cpp/aerodynamics.hpp.
(function(root){
  const fleet={
    Airliner:{label:"Commercial Narrowbody",mass:65000,thrust:240000,stall:62,cruise:235,area:125,cd:.022},
    Trainer:{label:"Civilian Jet Trainer",mass:5200,thrust:18000,stall:42,cruise:145,area:24,cd:.035},
    Prop:{label:"Twin-Prop Utility",mass:12000,thrust:32000,stall:48,cruise:125,area:60,cd:.03},
    Evtol:{label:"eVTOL Air Taxi",mass:2200,thrust:27000,stall:25,cruise:65,area:18,cd:.04},
    Cargo:{label:"Heavy Cargo Freighter",mass:220000,thrust:850000,stall:72,cruise:225,area:360,cd:.025}
  };
  const finite=(x,fallback=0)=>Number.isFinite(x)?x:fallback;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,finite(x,a)));
  const move=(x,t,r,dt)=>x+clamp(t-x,-r*dt,r*dt);
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  function step(s,p,dt,cmd={}){
    if(!(dt>0&&dt<=.05))return;
    if(!s||!p||!Number.isFinite(p.mass)||p.mass<=0||!Number.isFinite(p.stall)||p.stall<=0)return;
    const defaults={x:0,y:1.55,z:0,speed:0,vertical:0,heading:0,pitch:0,bank:0,fuel:1};
    for(const [key,value] of Object.entries(defaults))if(!Number.isFinite(s[key]))s[key]=value;
    for(const key of ["throttle","pitch","bank","yaw","windX","windZ","gravity"])
      if(!Number.isFinite(cmd[key]))cmd[key]=key==="gravity"?9.81:0;
    const {throttle=0,pitch=0,bank=0,yaw=0,windX=0,windZ=0,gravity=9.81,brake=false}=cmd;
    s.throttle=clamp(throttle,0,1);
    const ground=s.y<=1.55&&s.vertical<=0;
    const thrust=clamp(throttle,0,1)*p.thrust*(s.fuel>0?1:0);
    const drag=.5*1.225*s.speed*s.speed*p.area*(p.cd+.035)/p.mass+(ground?.22:0);
    // CLmax is inferred from the aircraft's reference Earth stall speed.
    const maxLift=p.mass*9.81*(s.speed/p.stall)**2;
    s.speed=clamp(s.speed+(thrust/p.mass-drag-(brake&&ground?4:0))*dt,0,p.cruise*1.5);
    s.pitch=move(s.pitch,clamp(pitch,-.3,.3),1.1,dt);
    s.bank=move(s.bank,ground?0:clamp(bank,-.85,.85),1.5,dt);
    const turn=ground?clamp(yaw,-.65,.65)*Math.min(1,s.speed/5):
      Math.max(0,gravity)*Math.tan(s.bank)/Math.max(p.stall,s.speed)+clamp(yaw,-.65,.65)*.12;
    s.heading=wrap(s.heading+turn*dt);
    s.x+=(Math.cos(s.heading)*s.speed+windX)*dt;
    s.z+=(Math.sin(s.heading)*s.speed+windZ)*dt;
    if(!ground||(s.speed>=p.stall*1.18&&s.pitch>.09)){
      const target=Math.sin(s.pitch)*s.speed;
      const accel=clamp((target-s.vertical)*2,-7,7);
      const bankFactor=Math.max(.2,Math.cos(s.bank));
      const lift=clamp(p.mass*(Math.max(0,gravity)+accel)/bankFactor,-maxLift,maxLift);
      s.vertical+=(lift*bankFactor/p.mass-Math.max(0,gravity))*dt;s.y+=s.vertical*dt;
      if(s.y<=1.55){s.y=1.55;s.vertical=0;s.pitch=0;s.bank=0}
    }else{s.y=1.55;s.vertical=0}
    s.fuel=clamp(s.fuel-clamp(throttle,0,1)*dt/7200,0,1);
  }
  function initial(x=-310,z=-110,heading=Math.PI/2){
    return {x,y:1.55,z,speed:0,vertical:0,heading,pitch:0,bank:0,fuel:1};
  }
  const api={fleet,clamp,wrap,step,initial,finite};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.AeroDynamics=api;
})(globalThis);

