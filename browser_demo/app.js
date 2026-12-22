/* AeroLab browser command center. All simulation state uses SI units. */
(() => {
  "use strict";
  const el=id=>document.getElementById(id);
  const D=AeroDynamics, M=AeroMission, ops=new AeroOps.Operations();
  let renderer,world;
  try {
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.35));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.15;
    el("viewport").appendChild(renderer.domElement);
    world=buildAeroWorld(THREE);
  } catch(error) {
    el("error").hidden=false;
    console.error(error);
    return;
  }
  const {scene,camera}=world, models=new Map(), keys=new Set();
  const step=1/120, rad=180/Math.PI;
  let selected=ops.aircraft[0].id,paused=false,crane=true,gust=0,simTime=0,
      accumulator=0,last=0,uiTime=0,sampleTime=0,rows=[],noticeTimer=0;
  let orbit={theta:.53,phi:.92,radius:850,target:new THREE.Vector3(-175,0,-40)};
  const selectedAircraft=()=>ops.aircraft.find(a=>a.id===selected);
  function notify(message){
    el("notice").textContent=message;el("notice").classList.add("show");
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el("notice").classList.remove("show"),2800);
  }
  function ensureModels(){
    for(const a of ops.aircraft){
      if(!models.has(a.id))models.set(a.id,world.createAircraft(a.kind));
    }
  }
  function clearModels(){
    for(const g of models.values()){
      scene.remove(g);
      g.traverse(o=>{if(o.geometry)o.geometry.dispose()});
    }
    models.clear();
  }
  function updateSelector(){
    el("fleet").replaceChildren(...ops.aircraft.map(a=>{
      const option=document.createElement("option");option.value=a.id;
      option.textContent=a.id+" · "+D.fleet[a.kind].label;return option;
    }));
    el("fleet").value=selected;
  }
  function weather(){
    return {gravity:Number(el("gravity").value),windX:4.12,windZ:gust*2};
  }
  function manualStep(a,dt,w){
    const s=a.state;
    const active=key=>keys.has(key)?1:0;
    let power=a.manualPower??1;
    if(active("Space")||active("ShiftLeft")||active("ShiftRight")){
      power=D.clamp(power+(active("Space")-Math.max(active("ShiftLeft"),active("ShiftRight")))*dt*.3,0,1);
      a.manualPower=power;
    }
    D.step(s,D.fleet[a.kind],dt,{throttle:power,pitch:(active("KeyW")-active("KeyS"))*.27,
      bank:(active("KeyA")-active("KeyD"))*.8,yaw:(active("KeyE")-active("KeyQ"))*.55,
      brake:!!active("KeyB"),windX:s.y>3?w.windX:0,windZ:s.y>3?w.windZ:0,gravity:w.gravity});
    if(s.y>3){
      if(ops.runway===a.id)ops.runway=null;
      a.clearance="AIRBORNE";a.phase=s.vertical>0?"CLIMB":"CIRCUIT";
    }else if(a.phase!=="TAKEOFF"&&a.phase!=="ALIGN"){
      a.phase="ROLLOUT";
    }
    if(a.phase==="ROLLOUT"&&s.speed<1){
      a.manual=false;a.phase="EXIT";a.returnStage=0;
      ops.log(a.id+" manual rollout complete");
    }
  }
  function tick(dt){
    simTime+=dt;gust=Math.max(0,gust-dt);ops.tick(dt);
    const w=weather();
    for(const a of ops.aircraft){
      if(a.manual&&["TAKEOFF","CLIMB","CIRCUIT","APPROACH","ROLLOUT"].includes(a.phase))
        manualStep(a,dt,w);
      else M.stepMission(a,ops,dt,w);
    }
    sampleTime+=dt;
    if(sampleTime>=.2){
      sampleTime=0;
      for(const a of ops.aircraft){
        const s=a.state;
        if(rows.length>=200000)rows.shift();
        rows.push([simTime.toFixed(2),a.id,Math.max(0,s.y-1.55).toFixed(2),s.speed.toFixed(2),
          (s.pitch*rad).toFixed(2),(s.bank*rad).toFixed(2),((90-s.heading*rad+720)%360).toFixed(2),
          (s.fuel*100).toFixed(2),a.phase].join(","));
      }
    }
  }
  function poseModels(){
    for(const a of ops.aircraft){
      const g=models.get(a.id),s=a.state;
      g.position.set(s.x,s.y,s.z);
      g.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),-s.heading)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.pitch))
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-s.bank));
      for(const tilt of g.userData.tilts)tilt.rotation.z=-Math.min(1,s.speed/70)*.9;
    }
    const push=ops.aircraft.find(a=>a.phase==="PUSHBACK");
    world.tug.visible=!!push;
    if(push){
      const s=push.state,len=({Airliner:21,Trainer:9,Prop:12,Evtol:7,Cargo:24})[push.kind];
      world.tug.position.set(s.x+Math.cos(s.heading)*len,0,s.z+Math.sin(s.heading)*len);
      world.tug.rotation.y=-s.heading;
    }
  }
  function updateCamera(){
    const a=selectedAircraft(),s=a.state,mode=el("camera").value;
    if(mode==="Free"){
      const {theta,phi,radius,target}=orbit;
      camera.position.set(target.x+radius*Math.sin(phi)*Math.sin(theta),
        target.y+radius*Math.cos(phi),target.z+radius*Math.sin(phi)*Math.cos(theta));
      camera.lookAt(target);
    }else if(mode==="Warehouse"){
      camera.position.set(-310,8,-170);camera.lookAt(-310,5,-105);
    }else if(mode==="ATC"){
      camera.position.set(-190,24,-105);camera.lookAt(-100,0,0);
    }else{
      const f=new THREE.Vector3(Math.cos(s.heading),0,Math.sin(s.heading));
      const pos=new THREE.Vector3(s.x,s.y,s.z);
      if(mode==="Chase"){
        const distance=({Airliner:85,Trainer:40,Prop:55,Evtol:32,Cargo:95})[a.kind];
        camera.position.copy(pos).addScaledVector(f,-distance);camera.position.y+=distance*.32;
        camera.lookAt(pos.clone().addScaledVector(f,distance*.15));
      }else{
        const nose=({Airliner:17,Trainer:6,Prop:9,Evtol:5,Cargo:19})[a.kind];
        camera.position.copy(pos).addScaledVector(f,nose);camera.position.y+=1;
        const g=models.get(a.id);
        const aim=new THREE.Vector3(1,0,0).applyQuaternion(g.quaternion);
        camera.up.set(0,1,0).applyQuaternion(g.quaternion);
        camera.lookAt(camera.position.clone().add(aim));
      }
    }
    if(mode!=="Cockpit")camera.up.set(0,1,0);
  }
  function map(){
    const c=el("map"),ctx=c.getContext("2d"),w=c.width,h=c.height;
    ctx.fillStyle="#102236";ctx.fillRect(0,0,w,h);
    const a=selectedAircraft(),wide=a.state.y>3;
    const xmin=wide?-4200:-1000,xmax=wide?2400:1000,zmin=wide?-350:-200,zmax=wide?3100:200;
    const X=x=>(x-xmin)/(xmax-xmin)*w,Y=z=>h-(z-zmin)/(zmax-zmin)*h;
    ctx.fillStyle="#53677c";ctx.fillRect(X(-900),Y(18),X(900)-X(-900),Y(-18)-Y(18));
    ctx.fillStyle="#8099a9";ctx.fillRect(X(-376),Y(-108),X(-244)-X(-376),Y(-178)-Y(-108));
    ctx.fillStyle="#53677c";ctx.fillRect(X(-298),Y(-18),X(-282)-X(-298),Y(-108)-Y(-18));
    for(const v of ops.aircraft){
      ctx.fillStyle=v.id===selected?"#83e7cb":"#e6b965";
      ctx.beginPath();ctx.arc(X(v.state.x),Y(v.state.z),v.id===selected?5:3,0,Math.PI*2);ctx.fill();
    }
  }
  let radioVersion="";
  function refresh(){
    const a=selectedAircraft(),s=a.state;
    const put=(id,value)=>{el(id).textContent=value};
    put("speed",(s.speed*1.94384).toFixed(0)+" kt / "+s.speed.toFixed(0)+" m/s");
    put("alt",(Math.max(0,s.y-1.55)*3.28084).toFixed(0)+" ft / "+Math.max(0,s.y-1.55).toFixed(1)+" m");
    put("heading",String(Math.round((90-s.heading*rad+720)%360)%360).padStart(3,"0")+"°");
    put("attitude",(s.pitch*rad).toFixed(0)+"° / "+(s.bank*rad).toFixed(0)+"° / "+
      Math.round((90-s.heading*rad+720)%360)%360+"°");
    put("fuel",(s.fuel*100).toFixed(1)+"%");put("phase",a.phase);
    put("mode",a.manual?"MANUAL":"AUTO");put("serviceStatus",a.status+(a.serviceLeft>0?" · "+Math.ceil(a.serviceLeft)+"s":""));
    put("runway",ops.runway?"OCCUPIED":"CLEAR");el("runway").classList.toggle("occupied",!!ops.runway);
    put("owner",ops.runway||"—");put("queue",ops.queue.join(", ")||"Empty");
    put("wind",gust>0?"Wind 270° / 8 kt · gust "+Math.round(gust*2*1.94384)+" kt":"Wind 270° / 8 kt");
    const power=a.manual?(a.manualPower??1):(s.throttle||0);
    el("power").value=String(Math.round(power*100));el("power").disabled=!a.manual;
    put("throttle",Math.round(power*100)+"%");
    el("manual").classList.toggle("active",!!a.manual);
    el("auto").classList.toggle("active",!!a.mission&&!a.manual);
    const version=JSON.stringify(ops.logs);
    if(version!==radioVersion){
      radioVersion=version;
      el("radio").replaceChildren(...ops.logs.slice(0,12).map(l=>{
        const d=document.createElement("div");d.textContent=l.time.toFixed(0)+"s · "+l.message;return d;
      }));
    }
    map();
  }
  function requestAuto(){
    const a=selectedAircraft();
    if(a.mission){
      if(a.manual){
        a.manual=false;
        if(a.state.y>3){a.phase="CIRCUIT";a.waypoint=0}
        notify("Automatic guidance resumed");
      }else notify("Mission already active");
    }else if(ops.request(a)){notify("Pushback authorized")}
    else notify("Complete maintenance and clear the aircraft first");
    refresh();
  }
  el("spawn").onclick=()=>{
    const a=ops.spawn(el("kind").value);
    if(!a){notify("Fleet capacity is five aircraft");return}
    selected=a.id;ensureModels();updateSelector();refresh();notify(a.id+" spawned");
  };
  el("fleet").onchange=()=>{selected=el("fleet").value;keys.clear();refresh()};
  el("service").onclick=()=>{ops.service(selectedAircraft());refresh()};
  el("crew").onclick=()=>{
    const a=selectedAircraft();
    if(a.status==="NEEDS CHECK"&&!a.mission){ops.service(a);notify("Maintenance crew dispatched")}
    else notify("Crew dispatch requires an aircraft needing checks");
    refresh();
  };
  el("gantry").onclick=()=>{crane=!crane;el("gantry").textContent="Gantry: "+(crane?"on":"off")};
  el("send").onclick=requestAuto;el("auto").onclick=requestAuto;
  el("manual").onclick=()=>{
    const a=selectedAircraft();
    if(!a.mission&&!ops.request(a)){notify("Clear the aircraft for rollout first");return}
    a.manualPower=a.mission&&a.state.y>3?(a.state.throttle||.7):1;
    a.manual=true;el("power").value=String(Math.round(a.manualPower*100));
    notify("Manual control engages at takeoff");refresh();
  };
  el("power").oninput=()=>{selectedAircraft().manualPower=Number(el("power").value)/100;refresh()};
  el("gust").onclick=()=>{gust=15;notify("Crosswind gust active for 15 seconds")};
  el("pause").onclick=()=>{
    paused=!paused;el("pause").textContent=paused?"Resume":"Pause";
    el("live").innerHTML=paused?"PAUSED":"<i></i> LIVE";
  };
  el("reset").onclick=()=>{
    clearModels();ops.reset();selected=ops.aircraft[0].id;simTime=0;accumulator=0;
    sampleTime=0;rows=[];gust=0;keys.clear();paused=false;
    el("pause").textContent="Pause";el("live").innerHTML="<i></i> LIVE";
    el("camera").value="Free";el("power").value="0";
    el("lighting").value="Day";el("gravity").value="9.81";
    crane=true;el("gantry").textContent="Gantry: on";
    orbit={theta:.53,phi:.92,radius:850,target:new THREE.Vector3(-175,0,-40)};
    ensureModels();updateSelector();refresh();notify("Airfield reset");
  };
  el("export").onclick=()=>{
    if(!rows.length){notify("Run the simulation to collect telemetry");return}
    const header="time_s,aircraft_id,altitude_m,airspeed_m_s,pitch_deg,roll_deg,yaw_deg,fuel_pct,phase";
    const url=URL.createObjectURL(new Blob([header+"\n"+rows.join("\n")],{type:"text/csv"}));
    const link=document.createElement("a");link.href=url;link.download="aerolab_"+new Date().toISOString().replace(/[:.]/g,"-")+".csv";
    link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const flightKeys=new Set(["KeyW","KeyS","KeyA","KeyD","KeyQ","KeyE","Space","ShiftLeft","ShiftRight","KeyB"]);
  window.addEventListener("keydown",e=>{
    if(["INPUT","SELECT","TEXTAREA","SUMMARY"].includes(e.target.tagName))return;
    if(flightKeys.has(e.code)){e.preventDefault();keys.add(e.code)}
  });
  window.addEventListener("keyup",e=>keys.delete(e.code));
  window.addEventListener("blur",()=>keys.clear());
  let dragging=false,px=0,py=0;
  const canvas=renderer.domElement;
  canvas.addEventListener("pointerdown",e=>{
    if(el("camera").value!=="Free")return;
    dragging=true;px=e.clientX;py=e.clientY;canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!dragging)return;
    orbit.theta-=(e.clientX-px)*.006;orbit.phi=D.clamp(orbit.phi+(e.clientY-py)*.006,.12,1.48);
    px=e.clientX;py=e.clientY;
  });
  canvas.addEventListener("pointerup",()=>dragging=false);
  canvas.addEventListener("pointercancel",()=>dragging=false);
  canvas.addEventListener("wheel",e=>{
    if(el("camera").value!=="Free")return;
    e.preventDefault();orbit.radius=D.clamp(orbit.radius*Math.exp(e.deltaY*.001),25,4000);
  },{passive:false});
  function resize(){
    const w=innerWidth,h=innerHeight;
    renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  window.addEventListener("resize",resize);resize();
  ensureModels();updateSelector();refresh();
  function frame(now){
    const elapsed=last?Math.min((now-last)/1000,.05):0;last=now;
    if(!paused){
      accumulator+=elapsed;
      while(accumulator>=step){tick(step);accumulator-=step}
    }
    poseModels();world.update(simTime,el("lighting").value,[...models.values()],crane);
    updateCamera();
    const night=el("lighting").value==="Night",dusk=el("lighting").value==="Dusk";
    el("viewport").style.background=night?"linear-gradient(#101b31,#34445b)":
      dusk?"linear-gradient(#805e77,#e6ad8e 60%,#a2a88f)":"linear-gradient(#4985b4,#bddbec 58%,#9aaf94)";
    renderer.render(scene,camera);
    uiTime+=elapsed;if(uiTime>.25){refresh();uiTime=0}
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
