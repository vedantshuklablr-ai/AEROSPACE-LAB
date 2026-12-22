// Browser-local fleet scheduling. No server is required.
(function(root){
  const D=typeof module!=="undefined"&&module.exports?require("./dynamics.js"):root.AeroDynamics;
  const statuses=["NEEDS CHECK","IN SERVICE","CLEARED FOR ROLLOUT"];
  class Operations{
    constructor(){this.reset()}
    reset(){
      this.aircraft=[];this.queue=[];this.runway=null;this.logs=[];this.time=0;
      this.spawn("Airliner");this.spawn("Prop");this.spawn("Evtol");
    }
    log(message){this.logs.unshift({time:this.time,message});this.logs.length=Math.min(this.logs.length,40)}
    spawn(kind){
      if(!D.fleet[kind]||this.aircraft.length>=5)return null;
      const id="Aero-"+String(this.aircraft.length+1).padStart(2,"0");
      const bay=[0,1,2].find(i=>!this.aircraft.some(a=>a.bay===i))??null;
      const a={id,kind,status:statuses[0],clearance:"MRO SERVICE",bay,
        state:D.initial(bay===null?-225:[-354,-310,-266][bay],bay===null?-145:-143),
        phase:"WAREHOUSE",serviceLeft:0,crew:false,mission:false};
      if(bay===null){a.phase="APRON";a.state=D.initial(-225,-145-(this.aircraft.length-3)*18)}
      this.aircraft.push(a);this.log(id+" assigned to "+a.phase.toLowerCase());return a;
    }
    claimBay(a){
      if(a.bay!==null)return a.bay;
      const bay=[0,1,2].find(i=>!this.aircraft.some(v=>v.bay===i));
      if(bay===undefined)return null;
      a.bay=bay;return bay;
    }
    service(a){
      if(a.mission||!["WAREHOUSE","APRON"].includes(a.phase))return;
      if(a.status==="NEEDS CHECK"){
        a.status=statuses[1];a.serviceLeft=12;a.crew=true;a.clearance="MRO SERVICE";
      }else if(a.status==="IN SERVICE"&&a.serviceLeft<=0){
        a.status=statuses[2];a.clearance="HOLD";a.crew=false;
      }else if(a.status===statuses[2]){a.status=statuses[0];a.clearance="MRO SERVICE"}
      this.log(a.id+" · "+a.status);
    }
    tick(dt){
      this.time+=dt;
      for(const a of this.aircraft){
        if(a.status==="IN SERVICE"&&a.serviceLeft>0){
          a.serviceLeft=Math.max(0,a.serviceLeft-dt);
          if(!a.serviceLeft)this.log(a.id+" checks complete; confirm clearance");
        }
      }
      if(!this.runway&&this.queue.length){
        const a=this.aircraft.find(v=>v.id===this.queue[0]);
        if(a&&a.phase==="HOLD"){
          this.queue.shift();this.runway=a.id;a.clearance="CLEARED FOR TAKEOFF";
          a.phase="ALIGN";this.log(a.id+", cleared for takeoff Runway 09");
        }
      }
    }
    request(a){
      if(a.status!==statuses[2]||a.mission)return false;
      a.mission=true;a.phase="PUSHBACK";a.clearance="HOLD";this.log(a.id+", pushback authorized");return true;
    }
    hold(a){
      a.phase="HOLD";a.clearance="HOLD";if(!this.queue.includes(a.id))this.queue.push(a.id);
      this.log(a.id+", holding short Runway 09");
    }
    land(a){
      if(this.runway&&this.runway!==a.id){a.clearance="HOLD";return false}
      this.runway=a.id;a.clearance="LANDING";this.log(a.id+", cleared to land Runway 09");return true;
    }
    release(a){if(this.runway===a.id)this.runway=null;a.clearance="MRO SERVICE"}
  }
  const api={Operations,statuses};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.AeroOps=api;
})(globalThis);
