// Lightweight civilian flight simulation. Coordinates are metres, Y up.
(function(root) {
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const approach=(v,t,rate,dt)=>v+clamp(t-v,-rate*dt,rate*dt);
  class Flight {
    constructor(){this.reset()}
    reset(){
      this.x=-335;this.z=0;this.y=1.55;this.heading=0;
      this.pitch=0;this.bank=0;this.speed=0;this.vertical=0;
      this.throttle=0;this.mode="MANUAL";this.phase="PARKED";
      this.time=0;this.waypoint=0;this.paused=false;this.ground=true;
      this.brake=true;this.wind=0;this.gust=0;
    }
    auto(){
      this.mode="AUTO MISSION";this.paused=false;
      if(this.ground && this.speed<5 && this.x<0 && Math.abs(this.z)<25){
        this.phase="TAKEOFF";this.waypoint=0;
      }else{this.phase="CLIMB";this.waypoint=0}
      this.brake=false;
    }
    manual(){this.mode="MANUAL";this.brake=false}
    step(dt,keys={}){
      dt=clamp(dt,0,.05);
      if(this.paused || !dt)return;
      this.time+=dt;
      let targetPitch=0,targetBank=0,steer=0;
      if(this.mode==="AUTO MISSION"){
        if(this.phase==="TAKEOFF"){
          this.throttle=1;this.brake=false;
          targetPitch=this.speed>38?.19:0;
          steer=clamp(wrap(-this.heading)*1.5,-.6,.6);
          if(!this.ground){this.phase="CLIMB"}
        }else if(this.phase==="CLIMB"){
          this.throttle=.8;targetPitch=clamp((90-this.y)*.007,.04,.22);
          targetBank=clamp(wrap(-this.heading),-.65,.65);
          if(this.y>82){this.phase="CIRCUIT";this.waypoint=0}
        }else if(this.phase==="CIRCUIT"){
          const points=[[550,0],[650,440],[-100,650],[-850,420],[-1050,0]];
          let [x,z]=points[this.waypoint];
          let dx=x-this.x,dz=z-this.z;
          if(Math.hypot(dx,dz)<235){
            if(this.waypoint===points.length-1){this.phase="APPROACH"}
            else {this.waypoint++;[x,z]=points[this.waypoint];dx=x-this.x;dz=z-this.z}
          }
          const error=wrap(Math.atan2(dz,dx)-this.heading);
          targetBank=clamp(error*1.7,-.85,.85);
          targetPitch=clamp((95-this.y)*.009-this.vertical*.025,-.15,.18);
          this.throttle=clamp(.48+(55-this.speed)*.025,.18,1);
        }else if(this.phase==="APPROACH" || this.phase==="LANDING"){
          this.phase="LANDING";
          const desiredHeading=Math.atan2(-this.z,Math.max(90,-300-this.x));
          targetBank=clamp(wrap(desiredHeading-this.heading)*1.8,-.65,.65);
          const targetY=1.55+Math.max(0,-270-this.x)*.15;
          const descent=this.x < -270 ? -this.speed*.15 : 0;
          const desiredV=clamp((targetY-this.y)*.7+descent,-9,2);
          targetPitch=clamp((desiredV-this.vertical)*.065,-.18,.18);
          this.throttle=clamp(.34+(40-this.speed)*.035,.08,.85);
          if(this.ground){this.phase="ROLLOUT";this.throttle=0;this.brake=true}
        }else if(this.phase==="ROLLOUT"){
          this.throttle=0;this.brake=true;
          targetPitch=0;targetBank=0;steer=clamp(-this.z*.02-this.heading,-.4,.4);
          if(this.speed<.5){this.phase="COMPLETE";this.mode="MANUAL";this.brake=true}
        }
      }else{
        this.throttle=clamp(this.throttle+((keys.Space?1:0)-(keys.Shift?1:0))*.4*dt,0,1);
        targetPitch=((keys.w?1:0)-(keys.s?1:0))*.28;
        targetBank=((keys.d?1:0)-(keys.a?1:0))*.9;
        steer=((keys.e?1:0)-(keys.q?1:0))*.65;
        this.brake=!!keys.b;
        this.phase=this.ground?(this.speed>1?"TAXI":"PARKED"):(this.vertical<-.8?"DESCENT":"FLIGHT");
      }
      const drag=.0008*this.speed*this.speed+(this.ground?.22:.13);
      this.speed=clamp(this.speed+(5.5*this.throttle-drag-(this.brake&&this.ground?4:0))*dt,0,90);
      this.pitch=approach(this.pitch,targetPitch,1.1,dt);
      this.bank=approach(this.bank,this.ground?0:targetBank,1.5,dt);
      if(this.ground){
        this.heading=wrap(this.heading+steer*Math.min(1,this.speed/5)*dt);
        if(this.speed>=38 && this.pitch>.09)this.ground=false;
      }else{
        const turn=9.81*Math.tan(this.bank)/Math.max(30,this.speed);
        this.heading=wrap(this.heading+(turn+steer*.12)*dt);
      }
      this.gust=Math.max(0,this.gust-dt*.18);
      this.x+=Math.cos(this.heading)*this.speed*dt;
      this.z+=(Math.sin(this.heading)*this.speed+this.wind*this.gust)*dt;
      if(!this.ground){
        const liftFactor=clamp((this.speed-24)/14,0,1);
        const targetV=Math.sin(this.pitch)*this.speed*liftFactor-(1-liftFactor)*9*dt;
        this.vertical=approach(this.vertical,targetV,7,dt);
        this.y+=this.vertical*dt;
        if(this.y<=1.55){
          this.y=1.55;this.vertical=0;this.ground=true;this.pitch=0;this.bank=0;
        }
      }else{this.y=1.55;this.vertical=0}
    }
  }
  const api={Flight,clamp,wrap};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.AeroFlight=api;
})(globalThis);
