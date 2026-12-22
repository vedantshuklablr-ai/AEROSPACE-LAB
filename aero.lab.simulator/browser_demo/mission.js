// Staged airport operation and flight guidance; all positions use metres.
(function(root){
  const D=typeof module!=="undefined"&&module.exports?require("./dynamics.js"):root.AeroDynamics;
  function groundMove(s,x,z,dt,speed=6){
    if(!(dt>0))return false;
    const dx=x-s.x,dz=z-s.z,d=Math.hypot(dx,dz);
    if(d<.5){s.x=x;s.z=z;s.speed=0;return true}
    const v=Math.min(speed,d/dt),heading=Math.atan2(dz,dx);
    s.heading=D.wrap(s.heading+D.clamp(D.wrap(heading-s.heading),-dt*.8,dt*.8));
    s.x+=dx/d*v*dt;s.z+=dz/d*v*dt;s.speed=v;s.y=1.55;s.vertical=0;s.pitch=0;s.bank=0;
    return false;
  }
  function makeApproach(s){
    const distance=Math.hypot(-600-s.x,s.z);
    const p0=[s.x,s.z],p1=[s.x+Math.cos(s.heading)*distance*.36,s.z+Math.sin(s.heading)*distance*.36];
    const p2=[-600-Math.min(1300,distance*.35),0],p3=[-600,0];
    const points=[{x:s.x,z:s.z,d:0}];let length=0;
    for(let i=1;i<=160;i++){
      const t=i/160,v=1-t;
      const x=v**3*p0[0]+3*v*v*t*p1[0]+3*v*t*t*p2[0]+t**3*p3[0];
      const z=v**3*p0[1]+3*v*v*t*p1[1]+3*v*t*t*p2[1]+t**3*p3[1];
      const prev=points[i-1];length+=Math.hypot(x-prev.x,z-prev.z);points.push({x,z,d:length});
    }
    return {points,length,progress:0,startY:s.y};
  }
  function followApproach(a,dt,weather){
    const s=a.state,p=D.fleet[a.kind],path=a.approach;
    const throttle=D.clamp(.32+(p.stall*1.2-s.speed)*.025,.08,.9);
    D.step(s,p,dt,{throttle,gravity:weather.gravity});
    path.progress=Math.min(path.length,path.progress+Math.max(1,s.speed+weather.windX)*dt);
    const pts=path.points;let i=1;
    while(i<pts.length-1&&pts[i].d<path.progress)i++;
    const l=pts[i-1],r=pts[i],f=D.clamp((path.progress-l.d)/(r.d-l.d||1),0,1);
    const heading=Math.atan2(r.z-l.z,r.x-l.x),oldHeading=s.heading;
    s.x=l.x+(r.x-l.x)*f;s.z=l.z+(r.z-l.z)*f;s.heading=heading;
    const u=path.progress/(path.length||1),oldY=s.y;
    s.y=1.55+(path.startY-1.55)*(1-u);s.vertical=(s.y-oldY)/dt;
    s.pitch=D.clamp(Math.atan2(s.vertical,Math.max(1,s.speed)),-.3,.3);
    s.bank=D.clamp(D.wrap(heading-oldHeading)*s.speed/(Math.max(.1,weather.gravity)*dt),-.85,.85);
    if(u>=1){s.y=1.55;s.vertical=0;s.heading=0;s.pitch=0;s.bank=0;return true}
    return false;
  }
  function stepMission(a,ops,dt,weather){
    if(!a.mission||!(dt>0))return;
    const s=a.state,p=D.fleet[a.kind];
    if(a.phase==="PUSHBACK"){
      if(groundMove(s,s.x,-78,dt,3)){a.bay=null;a.phase="TAXI";ops.log(a.id+" pushback complete")}
    }else if(a.phase==="TAXI"){
      if(groundMove(s,-290,-34,dt,7))ops.hold(a);
    }else if(a.phase==="ATC CLEARED"){
      if(groundMove(s,-780,0,dt,12)){s.heading=0;a.phase="TAKEOFF";ops.log(a.id+" aligned Runway 09")}
    }else if(a.phase==="TAKEOFF"){
      D.step(s,p,dt,{throttle:1,pitch:s.speed>p.stall*1.18?.2:0,gravity:weather.gravity});
      if(s.y>3){
        a.phase="CLIMB";if(ops.runway===a.id)ops.runway=null;
        a.clearance="AIRBORNE";ops.log(a.id+" airborne; runway vacated");
      }
    }else if(a.phase==="CLIMB"||a.phase==="CRUISE"){
      const speed=p.stall*1.45;
      const points=[[1600,0],[2000,1700],[-500,2700],[-3400,1800],[-4800,0],[-3800,0]];
      const target=a.phase==="CLIMB"?[1800,0]:points[a.waypoint||0];
      const dx=target[0]-s.x,dz=target[1]-s.z;
      const error=D.wrap(Math.atan2(dz,dx)-s.heading);
      const bank=D.clamp(error*1.7,-.8,.8);
      const pitch=D.clamp((220-s.y)*.003-s.vertical*.008,-.12,.22);
      const throttle=D.clamp(.5+(speed-s.speed)*.025,.12,1);
      D.step(s,p,dt,{throttle,pitch,bank,yaw:weather.gravity<8?D.clamp(error*3,-.65,.65):0,
        windX:weather.windX,windZ:weather.windZ,gravity:weather.gravity});
      if(a.phase==="CLIMB"&&s.y>190){a.phase="CRUISE";a.waypoint=0}
      if(a.phase==="CRUISE"&&Math.hypot(dx,dz)<Math.max(500,s.speed*(weather.gravity<8?24:9))){
        if((a.waypoint||0)>=points.length-1){
          if(ops.land(a)){a.phase="APPROACH";a.approach=makeApproach(s)}
        }else a.waypoint=(a.waypoint||0)+1;
      }
    }else if(a.phase==="APPROACH"){
      if(followApproach(a,dt,weather)){a.phase="LANDING";a.landed=true;ops.log(a.id+" touchdown")}
    }else if(a.phase==="LANDING"){
      D.step(s,p,dt,{brake:true,gravity:weather.gravity});
      if(s.speed<1){
        a.phase="ROLLBACK TO BAY";a.returnStage=0;ops.release(a);
        ops.log(a.id+" clear of Runway 09; returning to bay");
      }
    }else if(a.phase==="ROLLBACK TO BAY"){
      if(a.returnStage===1&&ops.claimBay(a)===null)return;
      const target=a.returnStage===0?[-290,-34]:[[-354,-310,-266][a.bay??0],-143];
      if(groundMove(s,target[0],target[1],dt,8)){
        a.returnStage++;
        if(a.returnStage>=2){
          a.phase="WAREHOUSE";a.mission=false;a.manual=false;a.status="NEEDS CHECK";
          a.clearance="MRO SERVICE";a.waypoint=0;a.returnStage=0;a.landed=false;
          ops.log(a.id+" returned to warehouse");
        }
      }
    }
  }
  const api={stepMission,groundMove,makeApproach,followApproach};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.AeroMission=api;
})(globalThis);

