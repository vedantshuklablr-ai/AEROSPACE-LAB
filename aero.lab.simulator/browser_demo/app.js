/* AeroLab browser command center. All simulation state uses SI units. */
(() => {
  "use strict";
  const el=id=>document.getElementById(id);
  const D=AeroDynamics, M=AeroMission, ops=new AeroOps.Operations();
  let renderer,world,contextLost=false;
  try {
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.35));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.0;
    el("viewport").appendChild(renderer.domElement);
    world=buildAeroWorld(THREE,renderer);
  } catch(error) {
    const detail=error instanceof Error?error.message:String(error);
    const webglFailure=/webgl|context|graphics/i.test(detail);
    el("errorMessage").textContent=webglFailure?
      "3D graphics could not start. Check that WebGL is enabled and your browser and graphics drivers are up to date. "+detail:
      "The 3D scene could not initialize. Refresh to try again. "+detail;
    el("retryGraphics").onclick=()=>window.location.reload();
    el("error").hidden=false;
    if(renderer){
      renderer.dispose();
      if(renderer.domElement.parentNode)renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
    console.error(error);
    return;
  }
  const rendererCanvas=renderer.domElement;
  rendererCanvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();contextLost=true;
    el("errorMessage").textContent="3D graphics were interrupted. Waiting for the browser to restore WebGL.";
    el("retryGraphics").hidden=true;el("error").hidden=false;
  });
  rendererCanvas.addEventListener("webglcontextrestored",()=>{
    renderer.resetState();contextLost=false;
    el("error").hidden=true;el("retryGraphics").hidden=false;
  });
  const {scene,camera,airportLocations,airportMarkers}=world, models=new Map(), keys=new Set();
  const step=1/120, rad=180/Math.PI;
  const defaultOrbit=()=>({theta:2.80,phi:1.35,radius:520,target:new THREE.Vector3(205,12,320)});
  let selected=ops.aircraft[0].id,paused=false,crane=true,gust=0,simTime=0,
      accumulator=0,last=0,uiTime=0,sampleTime=0,rows=[],noticeTimer=0,lastBackdrop="";
  let orbit=defaultOrbit(),cameraMode="",viewMode="3d",selectedAirportLocation="airport-overview";
  const locationById=new Map(airportLocations.map(location=>[location.id,location]));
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
      for(const material of g.userData.ownedMaterials||[])material.dispose();
      for(const texture of g.userData.ownedTextures||[])texture.dispose();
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
    const gravity=Number(el("gravity").value);
    return {gravity:Number.isFinite(gravity)?gravity:9.81,windX:4.12,windZ:Number.isFinite(gust)?gust*2:0};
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
      a.clearance="AIRBORNE";a.phase=s.vertical>0?"CLIMB":"CRUISE";
    }else if(!["TAKEOFF","ATC CLEARED","TAXI","PUSHBACK","ROLLBACK TO BAY"].includes(a.phase)){
      a.phase="LANDING";
    }
    if(a.phase==="LANDING"&&s.speed<1){
      a.manual=false;a.phase="ROLLBACK TO BAY";a.returnStage=0;ops.release(a);
      ops.log(a.id+" manual rollout complete");
    }
  }
  function tick(dt){
    simTime+=dt;gust=Math.max(0,gust-dt);ops.tick(dt);
    const w=weather();
    for(const a of ops.aircraft){
      if(a.manual&&["TAKEOFF","CLIMB","CRUISE","APPROACH","LANDING"].includes(a.phase))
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
  function poseModels(elapsed=0){
    for(const a of ops.aircraft){
      const g=models.get(a.id),s=a.state;
      const compression=a.phase==="LANDING"&&s.speed>25?.11*Math.min(1,s.speed/70):0;
      if(g.userData.displayY===undefined)g.userData.displayY=s.y;
      g.userData.displayY+=(s.y-compression-g.userData.displayY)*(1-Math.exp(-elapsed*16));
      g.position.set(s.x,g.userData.displayY,s.z);
      const flare=["APPROACH","LANDING"].includes(a.phase)?.028*Math.max(0,1-(s.y-1.55)/32):0;
      g.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),-s.heading)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.pitch+flare))
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-s.bank));
      for(const tilt of g.userData.tilts)tilt.rotation.z=-Math.min(1,s.speed/70)*.9;
      g.userData.gear.position.y=-compression;
      g.userData.gear.visible=!(s.y>55&&s.y<900&&!(["APPROACH","LANDING"].includes(a.phase)));
      g.userData.engineOn=(a.phase==="TAKEOFF"||a.phase==="CLIMB"||a.phase==="CRUISE")&&(s.throttle||0)>.58;
      g.userData.flaps.forEach(f=>f.rotation.x=f.userData.aileron?
        f.userData.side*s.bank*.12:(a.phase==="TAKEOFF"||a.phase==="APPROACH"?-.18:0));
    }
    const push=ops.aircraft.find(a=>a.phase==="PUSHBACK");
    world.tug.visible=!!push;
    if(push){
      const s=push.state,len=({Airliner:21,Trainer:9,Prop:12,Evtol:7,Cargo:24})[push.kind];
      world.tug.position.set(s.x+Math.cos(s.heading)*len,0,s.z+Math.sin(s.heading)*len);
      world.tug.rotation.y=-s.heading;
    }
  }
  let lookPoint=new THREE.Vector3();
  function updateCamera(elapsed){
    const a=selectedAircraft(),s=a.state,mode=el("camera").value;
    const aircraft=models.get(a.id),position=new THREE.Vector3(),target=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
    if(mode==="Overview"){
      position.set(-180,2450,-1450);target.set(0,0,240);
    }else if(mode==="Free"){
      const {theta,phi,radius,target:pivot}=orbit;
      position.set(pivot.x+radius*Math.sin(phi)*Math.sin(theta),
        pivot.y+radius*Math.cos(phi),pivot.z+radius*Math.sin(phi)*Math.cos(theta));
      target.copy(pivot);
    }else if(mode==="Warehouse"){
      position.set(-345,2.35,-181);target.set(-307,5,-64);
    }else if(mode==="ATC"){
      position.set(-192,21.9,-104.6);target.set(-135,4,-34);
    }else{
      const f=new THREE.Vector3(Math.cos(s.heading),0,Math.sin(s.heading));
      const pos=new THREE.Vector3(s.x,s.y,s.z);
      if(mode==="Chase"){
        const distance=({Airliner:85,Trainer:40,Prop:55,Evtol:32,Cargo:95})[a.kind];
        position.copy(pos).addScaledVector(f,-distance);position.y+=distance*.32;
        target.copy(pos).addScaledVector(f,distance*.15);
        up.set(0,1,0).applyQuaternion(aircraft.quaternion);
      }else{
        if(mode==="Cockpit"){
          const seat=({Airliner:10,Trainer:3.8,Prop:5.5,Evtol:2.8,Cargo:11.5})[a.kind];
          position.copy(pos).addScaledVector(f,seat);position.y+=1.05;
          target.copy(position).add(new THREE.Vector3(1,0,0).applyQuaternion(aircraft.quaternion).multiplyScalar(120));
          up.set(0,1,0).applyQuaternion(aircraft.quaternion);
        }else if(mode==="Wingtip"){
          const span=({Airliner:35,Trainer:10,Prop:24,Evtol:14,Cargo:42})[a.kind];
          position.set(-2,2,span*.43).applyQuaternion(aircraft.quaternion).add(pos);
          target.copy(pos).add(new THREE.Vector3(12,1,-span*.09).applyQuaternion(aircraft.quaternion));
          up.set(0,1,0).applyQuaternion(aircraft.quaternion);
        }else{
          position.set(-955,3.2,-76);target.set(-520,16,0);
        }
      }
    }
    if(mode==="Chase"&&a.phase==="TAKEOFF"){
      const shake=Math.min(.1,.022+s.speed*.00075);
      position.add(new THREE.Vector3(Math.sin(simTime*69),Math.sin(simTime*113),0)
        .multiplyScalar(shake).applyQuaternion(aircraft.quaternion));
    }
    if(!cameraMode){camera.position.copy(position);lookPoint.copy(target)}
    else{
      const damp=1-Math.exp(-Math.max(elapsed,.001)*5);
      camera.position.lerp(position,damp);lookPoint.lerp(target,damp);
    }
    cameraMode=mode;
    camera.up.lerp(up,1-Math.exp(-Math.max(elapsed,.001)*8)).normalize();
    camera.lookAt(lookPoint);
  }
  function setViewMode(next){
    viewMode=next;
    document.body.classList.toggle("blueprint-mode",next==="blueprint");
    document.body.classList.toggle("panel-open",el("opsPanel").classList.contains("open"));
    el("blueprint").hidden=next!=="blueprint";
    if(next==="overview"){
      el("camera").value="Overview";cameraMode="AirportOverview";
    }else if(next==="blueprint"){
      if(el("camera").value==="Overview")el("camera").value="Free";
      drawBlueprint();cameraMode="Blueprint";
    }else{
      if(el("camera").value==="Overview")el("camera").value="Free";
      cameraMode="AirportNavigation";
    }
    document.querySelectorAll(".view-mode").forEach(button=>{
      const active=button.dataset.view===next;
      button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
    });
    refresh();
  }
  function selectAirportLocation(id){
    const location=locationById.get(id);
    if(!location)return;
    selectedAirportLocation=id;
    document.querySelectorAll("#airportNav [data-location]").forEach(button=>{
      const active=button.dataset.location===id;
      button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
    });
    if(id==="environment-settings"){
      el("environmentDetails").open=true;
      id="airport-overview";
    }else if(id==="camera-settings"){
      el("cameraDetails").open=true;
      id="airport-overview";
    }
    const focus=locationById.get(id)||locationById.get("airport-overview");
    if(id==="airport-overview"){
      setViewMode("overview");
      notify("BLR airport overview · illustrative layout");
      return;
    }
    setViewMode("3d");
    el("camera").value="Free";
    orbit.theta=.53;orbit.phi=1.05;orbit.radius=focus.radius;
    orbit.target.set(focus.x,1.5,focus.z);
    cameraMode="AirportNavigation";
    notify("Camera focus · "+focus.label);
  }
  function buildAirportNavigation(){
    const nav=el("airportNav");
    for(const location of airportLocations){
      const button=document.createElement("button");
      button.type="button";button.dataset.location=location.id;
      button.textContent=location.label;button.setAttribute("aria-pressed","false");
      button.onclick=()=>selectAirportLocation(location.id);
      nav.appendChild(button);
    }
  }
  buildAirportNavigation();
  document.querySelectorAll(".view-mode").forEach(button=>{
    button.onclick=()=>setViewMode(button.dataset.view);
  });
  el("quality").onchange=()=>{
    const level=world.setQuality(el("quality").value);
    el("quality").value=level;
    maxPixelRatio=Math.min(devicePixelRatio||1,{low:.8,medium:1,high:1.35}[level]);
    renderPixelRatio=maxPixelRatio;renderer.setPixelRatio(renderPixelRatio);resize();
    notify("Graphics quality · "+level.toUpperCase());
  };
  const blueprintCanvas=el("blueprint");
  blueprintCanvas.addEventListener("pointerdown",event=>{
    blueprintView.dragging=true;blueprintView.startX=event.clientX;blueprintView.startY=event.clientY;
    blueprintView.lastX=event.clientX;blueprintView.lastY=event.clientY;
    blueprintCanvas.setPointerCapture(event.pointerId);
  });
  blueprintCanvas.addEventListener("pointermove",event=>{
    if(!blueprintView.dragging)return;
    blueprintView.offsetX+=event.clientX-blueprintView.lastX;
    blueprintView.offsetY+=event.clientY-blueprintView.lastY;
    blueprintView.lastX=event.clientX;blueprintView.lastY=event.clientY;drawBlueprint();
  });
  blueprintCanvas.addEventListener("pointerup",event=>{
    const moved=Math.hypot(event.clientX-blueprintView.startX,event.clientY-blueprintView.startY);
    blueprintView.dragging=false;
    if(moved>7)return;
    const rect=blueprintCanvas.getBoundingClientRect(),width=rect.width||innerWidth,height=rect.height||innerHeight;
    const scale=Math.min(width/2700,height/2150)*.96*blueprintView.zoom;
    const worldX=(event.clientX-rect.left-width/2-blueprintView.offsetX)/scale;
    const worldZ=40-(event.clientY-rect.top-height/2-blueprintView.offsetY)/scale;
    const nearest=airportLocations.filter(location=>!location.id.endsWith("settings"))
      .map(location=>({location,distance:Math.hypot(location.x-worldX,location.z-worldZ)}))
      .sort((a,b)=>a.distance-b.distance)[0];
    if(nearest&&nearest.distance<55)selectAirportLocation(nearest.location.id);
  });
  blueprintCanvas.addEventListener("pointercancel",()=>{blueprintView.dragging=false});
  blueprintCanvas.addEventListener("wheel",event=>{
    event.preventDefault();
    blueprintView.zoom=D.clamp(blueprintView.zoom*Math.exp(-event.deltaY*.001),.45,3);
    drawBlueprint();
  },{passive:false});
  function resizeBlueprint(){if(viewMode==="blueprint")drawBlueprint()}
  const blueprintView={zoom:1,offsetX:0,offsetY:0,dragging:false,startX:0,startY:0,lastX:0,lastY:0};
  function drawBlueprint(){
    const canvas=el("blueprint"),ctx=canvas.getContext("2d"),rect=canvas.getBoundingClientRect();
    const width=Math.max(1,rect.width||innerWidth),height=Math.max(1,rect.height||innerHeight);
    const ratio=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){
      canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle="#091722";ctx.fillRect(0,0,width,height);
    ctx.strokeStyle="rgba(90,145,164,.10)";ctx.lineWidth=1;
    for(let x=0;x<width;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke()}
    for(let y=0;y<height;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()}
    const scale=Math.min(width/2700,height/2150)*.96*blueprintView.zoom;
    const centerX=width/2+blueprintView.offsetX,centerY=height/2+blueprintView.offsetY;
    const X=x=>centerX+x*scale,Y=z=>centerY-(z-40)*scale;
    ctx.save();ctx.translate(X(0),Y(0));ctx.scale(scale,-scale);ctx.translate(0,0);
    ctx.strokeStyle="rgba(108,167,174,.34)";ctx.lineWidth=2/scale;ctx.setLineDash([12/scale,9/scale]);
    ctx.strokeRect(-1200,-960,2400,1920);ctx.setLineDash([]);
    ctx.fillStyle="#242d33";ctx.strokeStyle="#72838a";ctx.lineWidth=2/scale;
    for(const z of [0,650]){
      ctx.fillRect(-950,z-29,1900,58);ctx.strokeRect(-950,z-29,1900,58);
      ctx.strokeStyle="#e9e9d8";ctx.lineWidth=1.4/scale;
      ctx.beginPath();ctx.moveTo(-900,z);ctx.lineTo(900,z);ctx.stroke();
      for(let x=-800;x<800;x+=70){ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(x+34,z);ctx.stroke()}
      ctx.strokeStyle="#9fadb0";ctx.lineWidth=1.5/scale;
      ctx.fillStyle="#b9c9cd";ctx.font=`${20/scale}px ui-monospace,Consolas,monospace`;
      ctx.save();ctx.scale(1,-1);ctx.fillText(z===0?"09L / 27R":"09R / 27L",-115,z+5);ctx.restore();
    }
    ctx.strokeStyle="#d3ae50";ctx.lineWidth=13/scale;
    for(const z of [78,285,520,572]){
      ctx.beginPath();ctx.moveTo(-860,z);ctx.lineTo(860,z);ctx.stroke();
    }
    for(const x of [-760,-420,0,420,760]){
      ctx.beginPath();ctx.moveTo(x,78);ctx.lineTo(x,520);ctx.stroke();
    }
    ctx.fillStyle="rgba(202,218,206,.24)";ctx.strokeStyle="#6e9890";ctx.lineWidth=2/scale;
    ctx.fillRect(-380,95,760,175);ctx.strokeRect(-380,95,760,175);
    ctx.fillRect(-350,250,700,170);ctx.strokeRect(-350,250,700,170);
    ctx.fillStyle="rgba(77,119,105,.38)";
    ctx.fillRect(-280,198,250,74);ctx.fillRect(60,291,290,86);
    ctx.fillStyle="rgba(189,202,198,.56)";ctx.strokeStyle="#8eb9ac";
    ctx.fillRect(450,82,190,115);ctx.strokeRect(450,82,190,115);
    ctx.fillStyle="rgba(181,156,102,.14)";ctx.strokeStyle="rgba(213,190,128,.55)";
    ctx.fillRect(-470,-710,940,250);ctx.strokeRect(-470,-710,940,250);
    ctx.strokeStyle="#526c71";ctx.lineWidth=25/scale;
    for(const z of [-800,900]){ctx.beginPath();ctx.moveTo(-1200,z);ctx.lineTo(1200,z);ctx.stroke()}
    ctx.restore();
    ctx.font="700 10px ui-monospace,Consolas,monospace";
    ctx.textAlign="center";ctx.textBaseline="middle";
    const blueprintLocations=airportLocations.filter(location=>
      !["environment-settings","camera-settings"].includes(location.id));
    for(const location of blueprintLocations){
      const x=X(location.x),y=Y(location.z),active=location.id===selectedAirportLocation;
      ctx.fillStyle=active?"#ffc454":"#57d99b";
      ctx.strokeStyle=active?"#ffc454":"rgba(87,217,155,.44)";ctx.lineWidth=1;
      ctx.beginPath();ctx.arc(x,y,active?6:4,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.arc(x,y,active?13:10,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle=active?"#ffdb8d":"#bfd1d3";
      ctx.fillText(location.label.toUpperCase(),x,y-15);
    }
    ctx.textAlign="left";ctx.textBaseline="top";
    ctx.fillStyle="#d6b66e";ctx.font="700 11px ui-monospace,Consolas,monospace";
    ctx.fillText("BLR / VOBL  ·  SCHEMATIC AIRPORT PLAN",18,16);
    ctx.fillStyle="#8ea4a9";ctx.font="10px ui-monospace,Consolas,monospace";
    ctx.fillText("APPROXIMATE, NOT FOR NAVIGATION  ·  WHEEL TO ZOOM  ·  DRAG TO PAN",18,34);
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
    const safe=n=>Number.isFinite(n)?n:0;
    const gs=Math.hypot(safe(s.speed)*Math.cos(safe(s.heading))+4.12,
      safe(s.speed)*Math.sin(safe(s.heading))+safe(gust)*2);
    put("speed",safe(s.speed).toFixed(0)+" / "+gs.toFixed(0)+" m/s");
    put("alt",(Math.max(0,safe(s.y)-1.55)*3.28084).toFixed(0)+" ft / "+Math.max(0,safe(s.y)-1.55).toFixed(1)+" m");
    const heading=safe(s.heading),pitch=safe(s.pitch),bank=safe(s.bank),fuel=safe(s.fuel);
    put("heading",String(Math.round((90-heading*rad+720)%360)%360).padStart(3,"0")+"°");
    put("attitude",(pitch*rad).toFixed(0)+"° / "+(bank*rad).toFixed(0)+"° / "+
      Math.round((90-heading*rad+720)%360)%360+"°");
    put("fuel",(fuel*100).toFixed(1)+"%");put("phase",a.phase);
    put("mode",a.manual?"MANUAL":"AUTO");
    const viewLabel=viewMode==="blueprint"?"BLUEPRINT":viewMode==="overview"?"AERIAL OVERVIEW":"3D AIRPORT";
    put("viewStatus",viewLabel);
    put("cameraStatus",viewMode==="blueprint"?"BLUEPRINT":viewMode==="overview"?"CINEMATIC AERIAL":el("camera").value.toUpperCase());
    document.querySelectorAll("#airportNav [data-location]").forEach(button=>{
      const active=button.dataset.location===selectedAirportLocation;
      button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
    });
    const bay=a.bay===null?"APRON":"BAY "+(a.bay+1);
    put("serviceStatus",bay+" — "+(a.status==="IN SERVICE"?"MRO / ":"")+a.status+
      (a.serviceLeft>0?" · "+Math.ceil(a.serviceLeft)+"s":""));
    el("serviceStatus").className="status "+(a.status==="CLEARED FOR ROLLOUT"?"status-good":"status-warning");
    put("runway",ops.runway?"OCCUPIED":"CLEAR");
    el("runway").className="pill "+(ops.runway?"status-error":"status-good");
    put("owner",ops.runway||"—");put("queue",ops.queue.join(", ")||"Empty");
    put("wind",gust>0?"Wind 270° / 8 kt · gust "+Math.round(gust*2*1.94384)+" kt":"Wind 270° / 8 kt");
    const power=a.manual?(a.manualPower??1):(s.throttle||0);
    el("power").value=String(Math.round(power*100));el("power").disabled=!a.manual;
    put("throttle",Math.round(power*100)+"%");
    el("manual").classList.toggle("active",!!a.manual);
    el("auto").classList.toggle("active",!!a.mission&&!a.manual);
    el("cockpitOverlay").hidden=el("camera").value!=="Cockpit";
    [...el("cameraButtons").children].forEach(button=>{
      const active=button.dataset.camera===el("camera").value;
      button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
    });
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
        if(a.state.y>3&&!(["APPROACH","LANDING"].includes(a.phase))){a.phase="CRUISE";a.waypoint=0}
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
  const cameras=[["Free","1 · Orbit"],["Warehouse","2 · Hangar"],["ATC","3 · Tower"],
    ["Chase","4 · Chase"],["Cockpit","5 · Cockpit"],["Wingtip","6 · Wing"],["Spotter","7 · Spotter"]];
  for(const [mode,label] of cameras){
    const button=document.createElement("button");button.type="button";button.dataset.camera=mode;
    button.textContent=label;button.onclick=()=>{el("camera").value=mode;refresh()};
    el("cameraButtons").appendChild(button);
  }
  el("camera").onchange=()=>{
    if(el("camera").value==="Overview")setViewMode("overview");
    else{
      if(viewMode==="overview")setViewMode("3d");
      refresh();
    }
    el("camera").blur();
  };
  el("cameraReset").onclick=()=>{
    el("camera").value="Free";orbit=defaultOrbit();cameraMode="CameraReset";
    selectedAirportLocation="airport-overview";
    setViewMode("3d");
    camera.position.set(0,0,0);lookPoint.set(0,0,0);refresh();
    notify("Camera view reset");
  };
  el("service").onclick=()=>{ops.service(selectedAircraft());refresh()};
  el("crew").onclick=()=>{
    const a=selectedAircraft();
    if(a.status==="NEEDS CHECK"&&!a.mission){ops.service(a);notify("Maintenance crew dispatched")}
    else notify("Crew dispatch requires an aircraft needing checks");
    refresh();
  };
  el("gantry").onclick=()=>{crane=!crane;el("gantry").textContent=crane?"Stop Gantry Crane":"Run Gantry Crane"};
  el("panelToggle").onclick=()=>{
    const open=el("opsPanel").classList.toggle("open");
    if(open&&!document.body.classList.contains("hud-collapsed")){
      document.body.classList.add("hud-collapsed");
      el("hudToggle").setAttribute("aria-expanded","false");
      el("hudToggle").textContent="HUD +";
      el("telemetryPanel").setAttribute("aria-hidden","true");
      el("atcPanel").setAttribute("aria-hidden","true");
    }
    el("panelToggle").setAttribute("aria-expanded",String(open));
    el("panelToggle").setAttribute("aria-label",open?"Close operations controls":"Open operations controls");
    el("opsPanel").setAttribute("aria-hidden",String(!open));
    document.body.classList.toggle("panel-open",open||!document.body.classList.contains("hud-collapsed"));
    el("panelToggle").textContent=open?"OPS ‹":"OPS ›";
  };
  el("hudToggle").onclick=()=>{
    const open=document.body.classList.toggle("hud-collapsed")===false;
    if(open&&el("opsPanel").classList.contains("open")){
      el("opsPanel").classList.remove("open");
      el("panelToggle").setAttribute("aria-expanded","false");
      el("panelToggle").setAttribute("aria-label","Open operations controls");
      el("panelToggle").textContent="OPS ›";
      el("opsPanel").setAttribute("aria-hidden","true");
    }
    el("hudToggle").setAttribute("aria-expanded",String(open));
    el("telemetryPanel").setAttribute("aria-hidden",String(!open));
    el("atcPanel").setAttribute("aria-hidden",String(!open));
    document.body.classList.toggle("panel-open",open||el("opsPanel").classList.contains("open"));
    el("hudToggle").textContent=open?"HUD −":"HUD +";
  };
  const fullscreenToggle=el("fullscreenToggle");
  function updateFullscreenControl(){
    const active=!!document.fullscreenElement;
    fullscreenToggle.textContent=active?"EXIT FULL":"FULL";
    fullscreenToggle.setAttribute("aria-label",active?"Exit fullscreen":"Enter fullscreen");
    fullscreenToggle.setAttribute("aria-pressed",String(active));
  }
  document.addEventListener("fullscreenchange",updateFullscreenControl);
  fullscreenToggle.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
      else throw new Error("Fullscreen is not supported by this browser");
      updateFullscreenControl();
    }catch(error){
      notify("Fullscreen unavailable: "+(error instanceof Error?error.message:String(error)));
    }
  };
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
    el("live").className="pill "+(paused?"status-warning":"status-good");
    el("live").innerHTML=paused?"PAUSED":"<i></i> SIM LIVE";
  };
  el("reset").onclick=()=>{
    clearModels();ops.reset();selected=ops.aircraft[0].id;simTime=0;accumulator=0;
    sampleTime=0;rows=[];gust=0;keys.clear();paused=false;
    el("pause").textContent="Pause";el("live").innerHTML="<i></i> SIM LIVE";
    el("camera").value="Free";el("power").value="0";
    el("lighting").value="Day";el("gravity").value="9.81";
    crane=true;el("gantry").textContent="Stop Gantry Crane";
    orbit=defaultOrbit();cameraMode="CameraReset";selectedAirportLocation="airport-overview";
    setViewMode("3d");
    ensureModels();updateSelector();refresh();notify("Airfield reset");
  };
  el("export").onclick=()=>{
    if(!rows.length){notify("Run the simulation to collect telemetry");return}
    const header="time_s,aircraft_id,altitude_m,airspeed_m_s,pitch_deg,roll_deg,yaw_deg,fuel_pct,phase";
    const stamp=new Date().toISOString().replace(/[:.]/g,"-");
    const download=(data,type,name)=>{
      const url=URL.createObjectURL(new Blob([data],{type}));
      const link=document.createElement("a");link.href=url;link.download=name;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    download(header+"\n"+rows.join("\n"),"text/csv","aerolab_"+stamp+".csv");
    const parsed=rows.map(row=>row.split(",")),numbers=parsed.map(r=>r.slice(0,1).concat(r.slice(2,8)).map(Number));
    const finite=numbers.every(r=>r.every(Number.isFinite));
    const times=new Map();let monotonic=true;
    for(const row of parsed){const time=Number(row[0]),lastTime=times.get(row[1]);
      if(lastTime!==undefined&&time<lastTime)monotonic=false;times.set(row[1],time)}
    const speeds=numbers.map(r=>r[2]),banks=numbers.map(r=>Math.abs(r[4])),alts=numbers.map(r=>r[1]),fuels=numbers.map(r=>r[6]);
    const checks={finite,time_monotonic:monotonic,speed_limit:speeds.every(v=>v>=0&&v<=350),
      bank_limit:banks.every(v=>v<=60),altitude_limit:alts.every(v=>v>=-1),fuel_range:fuels.every(v=>v>=0&&v<=100)};
    const report={result:Object.values(checks).every(Boolean)?"PASS":"FAIL",generated_at:new Date().toISOString(),
      source:"browser_demo telemetry CSV",samples:rows.length,checks,
      limits:{speed_m_s:350,bank_deg:60,min_altitude_m:-1}};
    download(JSON.stringify(report,null,2),"application/json","flight_test_report_"+stamp+".json");
  };
  const flightKeys=new Set(["KeyW","KeyS","KeyA","KeyD","KeyQ","KeyE","Space","ShiftLeft","ShiftRight","KeyB"]);
  window.addEventListener("keydown",e=>{
    if(["INPUT","SELECT","TEXTAREA","SUMMARY"].includes(e.target.tagName))return;
    const digit=e.code.startsWith("Digit")?Number(e.code.slice(5)):
      e.code.startsWith("Numpad")?Number(e.code.slice(6)):0;
    if(digit>=1&&digit<=7){
      el("camera").value=cameras[digit-1][0];el("camera").blur();refresh();return;
    }
    if(flightKeys.has(e.code)){e.preventDefault();keys.add(e.code)}
  });
  window.addEventListener("keyup",e=>keys.delete(e.code));
  window.addEventListener("blur",()=>keys.clear());
  let dragging=false,panning=false,pickOnRelease=false,px=0,py=0,pointerDownX=0,pointerDownY=0;
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const canvas=renderer.domElement;
  canvas.addEventListener("pointerdown",e=>{
    if(viewMode==="blueprint"||(el("camera").value!=="Free"&&viewMode!=="overview"))return;
    pickOnRelease=true;pointerDownX=e.clientX;pointerDownY=e.clientY;
    dragging=el("camera").value==="Free";panning=dragging&&(e.button===2||e.shiftKey);
    px=e.clientX;py=e.clientY;canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!dragging)return;
    if(panning){
      const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
      const up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
      const scale=orbit.radius*.0016;
      orbit.target.addScaledVector(right,-(e.clientX-px)*scale).addScaledVector(up,(e.clientY-py)*scale);
      orbit.target.x=D.clamp(orbit.target.x,-3000,3000);
      orbit.target.y=D.clamp(orbit.target.y,.6,1600);
      orbit.target.z=D.clamp(orbit.target.z,-3000,3000);
    }else{
      orbit.theta-=(e.clientX-px)*.006;orbit.phi=D.clamp(orbit.phi+(e.clientY-py)*.006,.12,1.48);
    }
    px=e.clientX;py=e.clientY;
  });
  canvas.addEventListener("contextmenu",e=>e.preventDefault());
  canvas.addEventListener("pointerup",e=>{
    dragging=false;panning=false;
    if(pickOnRelease&&Math.hypot(e.clientX-pointerDownX,e.clientY-pointerDownY)<6){
      const rect=canvas.getBoundingClientRect();
      pointer.set((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);
      raycaster.setFromCamera(pointer,camera);
      const hit=raycaster.intersectObjects(airportMarkers,false)[0];
      if(hit&&hit.object.userData.airportLocationId)selectAirportLocation(hit.object.userData.airportLocationId);
    }
    pickOnRelease=false;
  });
  canvas.addEventListener("pointercancel",()=>{dragging=false;panning=false;pickOnRelease=false});
  canvas.addEventListener("wheel",e=>{
    if(el("camera").value!=="Free")return;
    e.preventDefault();orbit.radius=D.clamp(orbit.radius*Math.exp(e.deltaY*.001),25,4000);
  },{passive:false});
  const viewport=el("viewport");
  function resize(){
    const w=Math.max(1,viewport.clientWidth||innerWidth),h=Math.max(1,viewport.clientHeight||innerHeight);
    renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
    resizeBlueprint();
  }
  let resizeObserver=null;
  if(typeof ResizeObserver!=="undefined"){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(viewport)}
  window.addEventListener("resize",resize);resize();
  ensureModels();updateSelector();refresh();
  let performanceElapsed=0,performanceFrames=0,lowFpsSamples=0,highFpsSamples=0;
  let maxPixelRatio=Math.min(devicePixelRatio||1,{low:.8,medium:1,high:1.35}[el("quality").value]);
  world.setQuality(el("quality").value);
  const qualitySelect=el("quality");
  let renderPixelRatio=maxPixelRatio;
  function frame(now){
    const elapsed=last?Math.min((now-last)/1000,.05):0;last=now;
    if(!paused){
      accumulator+=elapsed;
      while(accumulator>=step){tick(step);accumulator-=step}
    }
    poseModels(elapsed);world.update(simTime,el("lighting").value,[...models.values()],crane,elapsed);
    updateCamera(elapsed);
    const lighting=el("lighting").value;
    if(lighting!==lastBackdrop){
      lastBackdrop=lighting;
      el("viewport").style.background=lighting==="Night"?"#202a35":
        lighting==="Dusk"?"#a57b5c":"#d9b89c";
    }
    if(viewMode!=="blueprint"&&!document.hidden&&!contextLost)renderer.render(scene,camera);
    performanceElapsed+=elapsed;performanceFrames++;
    if(performanceElapsed>=1){
      const fps=performanceFrames/performanceElapsed;
      const info=renderer.info&&renderer.info.render;
      const triangles=info&&Number.isFinite(info.triangles)?info.triangles:0;
      el("performance").textContent=Math.round(fps)+" FPS · "+Math.round(triangles/1000)+"K TRI";
      lowFpsSamples=viewMode!=="blueprint"&&fps<38?lowFpsSamples+1:0;
      highFpsSamples=viewMode!=="blueprint"&&fps>56?highFpsSamples+1:0;
      if(lowFpsSamples>=3&&renderPixelRatio>.75){
        renderPixelRatio=Math.max(qualitySelect.value==="low"?.6:.7,renderPixelRatio-.1);
        renderer.setPixelRatio(renderPixelRatio);resize();lowFpsSamples=0;highFpsSamples=0;
      }else if(highFpsSamples>=8&&renderPixelRatio<maxPixelRatio){
        renderPixelRatio=Math.min(maxPixelRatio,renderPixelRatio+.05);
        renderer.setPixelRatio(renderPixelRatio);resize();highFpsSamples=0;
      }
      performanceElapsed=0;performanceFrames=0;
    }
    uiTime+=elapsed;if(uiTime>.25){refresh();uiTime=0}
    requestAnimationFrame(frame);
  }
  window.addEventListener("pagehide",event=>{
    if(event.persisted)return;
    if(resizeObserver)resizeObserver.disconnect();
    world.dispose();renderer.dispose();
  });
  requestAnimationFrame(frame);
})();
