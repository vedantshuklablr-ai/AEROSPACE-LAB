// Node smoke test for scene/UI wiring and WebGL recovery.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const savedWarn=console.warn;console.warn=()=>{};
const three=require("./vendor/three.min.js");
console.warn=savedWarn;
const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
assert.doesNotMatch(html,/Optional local backend|backendConnect|backend_adapter\.js/i,
  "the optional backend connection UI is not exposed in the browser app");
assert.match(html,/ENGINE: LOCAL REAL-TIME/,"the local simulation remains the active engine");
for(const match of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g))
  assert.ok(fs.existsSync(path.join(__dirname,match[1])),"browser asset is present: "+match[1]);
const gradient={addColorStop(){}};
const ctx2d={fillRect(){},fillText(){},beginPath(){},arc(){},fill(){},moveTo(){},lineTo(){},
  clearRect(){},strokeRect(){},setTransform(){},setLineDash(){},save(){},restore(){},translate(){},scale(){},
  bezierCurveTo(){},stroke(){},createLinearGradient(){return gradient},createRadialGradient(){return gradient},
  createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){}};
class Element{
  constructor(id=""){this.id=id;this.value="";this.style={};this.listeners={};this.dataset={};
    const classes=new Set();this.classList={add:n=>classes.add(n),remove:n=>classes.delete(n),
      toggle:(n,force)=>{if(force!==undefined){if(force)classes.add(n);else classes.delete(n);return !!force}
        if(classes.has(n)){classes.delete(n);return false}classes.add(n);return true},contains:n=>classes.has(n)};
    this.tagName="DIV";this.width=360;this.height=200;this.attributes={};
    this.children=[];this.hidden=true;this.disabled=false;this.textContent=""}
  getContext(){return ctx2d} addEventListener(name,fn){this.listeners[name]=fn}
  appendChild(child){this.children.push(child);child.parentNode=this} setAttribute(name,value){this.attributes[name]=String(value)}
  getAttribute(name){return this.attributes[name]} blur(){}
  replaceChildren(...children){this.children=children} setPointerCapture(){}
  getBoundingClientRect(){return {left:0,top:0,width:1440,height:900}}
  click(){if(this.onclick)this.onclick()}
}
const elements=new Map(),downloads=[],urls=new Map(),windowListeners={},documentListeners={};
let rendererRef;
const modeButtons=["3d","blueprint","overview","3d","blueprint","overview"].map(view=>{
  const button=new Element("view-mode");button.dataset.view=view;return button;
});
function element(id){if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id)}
for(const [id,value] of Object.entries({gravity:"9.81",lighting:"Day",camera:"Free",quality:"medium",kind:"Airliner",power:"0"}))
  element(id).value=value;
let nextFrame;
class TestURL extends URL{}
TestURL.createObjectURL=blob=>{const id="blob:"+urls.size;urls.set(id,blob);return id};
TestURL.revokeObjectURL=()=>{};
class Renderer{constructor(){this.domElement=new Element("canvas");this.shadowMap={};rendererRef=this;this.renderCount=0}
  setPixelRatio(value){this.pixelRatio=value}setSize(width,height){this.size=[width,height]}
  render(){this.renderCount++}resetState(){}dispose(){}}
const documentMock={getElementById:element,
  querySelectorAll:selector=>selector===".view-mode"?modeButtons:
    selector==="#airportNav [data-location]"?element("airportNav").children:[],
  createElement:tag=>{const e=new Element(tag);e.tagName=String(tag).toUpperCase();
    if(e.tagName==="A")e.click=()=>downloads.push({name:e.download,blob:urls.get(e.href)});return e},
  addEventListener:(name,fn)=>{documentListeners[name]=fn},
  body:{classList:(()=>{const s=new Set(["hud-collapsed"]);return {toggle:n=>{if(s.has(n)){s.delete(n);return false}s.add(n);return true},contains:n=>s.has(n)}})()},
  fullscreenElement:null};
documentMock.documentElement={requestFullscreen:async()=>{
  documentMock.fullscreenElement=documentMock.documentElement;documentListeners.fullscreenchange();
}};
documentMock.exitFullscreen=async()=>{
  documentMock.fullscreenElement=null;documentListeners.fullscreenchange();
};
const sandbox={THREE:{...three,WebGLRenderer:Renderer},document:documentMock,
  window:{addEventListener:(name,fn)=>{windowListeners[name]=fn}},
  innerWidth:1440,innerHeight:900,devicePixelRatio:1,
  requestAnimationFrame:fn=>{nextFrame=fn},setTimeout:()=>0,clearTimeout(){},
  Blob,URL:TestURL,console};
vm.createContext(sandbox);
for(const file of ["dynamics.js","operations.js","mission.js","world.js","app.js"])
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),"utf8"),sandbox,{filename:file});
async function main(){
assert.equal(typeof nextFrame,"function");
assert.equal(sandbox.AeroBackend,undefined,"the browser app does not load the optional backend adapter");
assert.equal(element("airportNav").children.length,13,"all airport navigation sections are available");
element("panelToggle").click();
assert.equal(element("panelToggle").getAttribute("aria-expanded"),"true");
assert.equal(element("opsPanel").getAttribute("aria-hidden"),"false");
element("panelToggle").click();
assert.equal(element("opsPanel").getAttribute("aria-hidden"),"true");
element("hudToggle").click();assert.equal(element("hudToggle").textContent,"HUD −");element("hudToggle").click();
assert.equal(element("telemetryPanel").getAttribute("aria-hidden"),"true");
element("panelToggle").click();element("hudToggle").click();
assert.equal(element("opsPanel").getAttribute("aria-hidden"),"true","opening HUD closes the drawer");
assert.equal(element("hudToggle").getAttribute("aria-expanded"),"true");
element("hudToggle").click();
assert.deepEqual(rendererRef.size,[1440,900],"renderer matches the viewport dimensions");
modeButtons.find(button=>button.dataset.view==="blueprint").click();
assert.equal(element("viewStatus").textContent,"BLUEPRINT","blueprint mode activates");
const blueprint=element("blueprint");
blueprint.listeners.pointerdown({clientX:658,clientY:372,pointerId:1});
blueprint.listeners.pointerup({clientX:658,clientY:372});
assert.equal(element("viewStatus").textContent,"3D AIRPORT","blueprint location marker returns to 3D");
assert.match(element("notice").textContent,/Camera focus · Terminal 1/,"blueprint marker focuses its location");
modeButtons.find(button=>button.dataset.view==="blueprint").click();
blueprint.listeners.pointerdown({clientX:100,clientY:200,pointerId:1});
blueprint.listeners.pointermove({clientX:130,clientY:230});
blueprint.listeners.pointerup({clientX:130,clientY:230});
let prevented=false;
blueprint.listeners.wheel({deltaY:-120,preventDefault(){prevented=true}});
assert.equal(prevented,true,"blueprint wheel zoom prevents page scrolling");
assert.equal(element("viewStatus").textContent,"BLUEPRINT","blueprint remains active while panning and zooming");
modeButtons.find(button=>button.dataset.view==="overview").click();
assert.equal(element("viewStatus").textContent,"AERIAL OVERVIEW","aerial overview mode activates");
modeButtons.find(button=>button.dataset.view==="3d").click();
assert.equal(element("viewStatus").textContent,"3D AIRPORT","3D mode returns");
for(const location of element("airportNav").children){
  location.click();
  assert.ok(["3D AIRPORT","AERIAL OVERVIEW"].includes(element("viewStatus").textContent),
    "airport navigation selects a working camera view: "+location.textContent);
}
element("camera").value="ATC";element("cameraReset").click();
assert.equal(element("camera").value,"Free","camera reset returns to free orbit");
await element("fullscreenToggle").onclick();
assert.equal(element("fullscreenToggle").textContent,"EXIT FULL","fullscreen button enters fullscreen");
await element("fullscreenToggle").onclick();
assert.equal(element("fullscreenToggle").textContent,"FULL","fullscreen button exits fullscreen");
element("quality").value="low";element("quality").onchange();
assert.equal(rendererRef.shadowMap.enabled,false,"low graphics disables shadow maps");
element("quality").value="high";element("quality").onchange();
assert.equal(rendererRef.shadowMap.enabled,true,"high graphics enables shadow maps");
element("quality").value="medium";element("quality").onchange();
let time=1;
function frames(n){for(let i=0;i<n;i++){const frame=nextFrame;frame(time);time+=50}}
frames(12);
let contextLossPrevented=false;
rendererRef.domElement.listeners.webglcontextlost({preventDefault(){contextLossPrevented=true}});
assert.equal(contextLossPrevented,true,"WebGL context loss is prevented so the browser can restore it");
assert.equal(element("error").hidden,false,"context loss displays an accessible recovery message");
const renderCountBeforeLoss=rendererRef.renderCount;frames(1);
assert.equal(rendererRef.renderCount,renderCountBeforeLoss,"rendering pauses while WebGL is unavailable");
rendererRef.domElement.listeners.webglcontextrestored();
assert.equal(element("error").hidden,true,"context restoration dismisses the recovery message");
frames(1);assert.ok(rendererRef.renderCount>renderCountBeforeLoss,"rendering resumes after context restoration");
 sandbox.innerWidth=1024;sandbox.innerHeight=768;windowListeners.resize();
assert.deepEqual(rendererRef.size,[1024,768],"resize updates the renderer dimensions");
sandbox.innerWidth=1440;sandbox.innerHeight=900;windowListeners.resize();
for(const [mode] of [["Free"],["Warehouse"],["ATC"],["Chase"],["Cockpit"],["Wingtip"],["Spotter"]]){
  const button=element("cameraButtons").children.find(v=>v.dataset.camera===mode);
  assert.ok(button,"camera button exists: "+mode);button.click();assert.equal(element("camera").value,mode);
}
for(let digit=1;digit<=7;digit++)windowListeners.keydown({code:"Digit"+digit,target:{tagName:"BODY"},preventDefault(){}});
assert.equal(element("camera").value,"Spotter");
for(const lighting of ["Day","Dusk","Night"]){element("lighting").value=lighting;frames(3)}
for(const gravity of ["9.81","3.72","1.62","0"]){element("gravity").value=gravity;frames(3)}
element("gust").click();frames(6);assert.match(element("wind").textContent,/gust/);
element("gantry").click();assert.equal(element("gantry").textContent,"Run Gantry Crane");element("gantry").click();
element("pause").click();assert.equal(element("pause").textContent,"Resume");element("pause").click();
assert.equal(element("pause").textContent,"Pause");
element("crew").click();frames(245);element("service").click();
assert.match(element("serviceStatus").textContent,/BAY 1 — CLEARED FOR ROLLOUT/);
element("auto").click();frames(8);assert.match(element("phase").textContent,/PUSHBACK|TAXI/);
element("manual").click();assert.equal(element("mode").textContent,"MANUAL");
for(const code of ["KeyW","KeyS","KeyA","KeyD","KeyQ","KeyE","Space","ShiftLeft","KeyB"]){
  windowListeners.keydown({code,target:{tagName:"BODY"},preventDefault(){}});
  windowListeners.keyup({code});
}
element("reset").click();
for(const kind of ["Trainer","Cargo"]){element("kind").value=kind;element("spawn").click()}
assert.equal(element("fleet").children.length,5);
assert.ok(rendererRef.pixelRatio<1,"sustained low frame rate lowers render resolution");
const standTest=new sandbox.AeroOps.Operations();standTest.spawn("Trainer");standTest.spawn("Cargo");
for(let i=0;i<standTest.aircraft.length;i++)for(let j=i+1;j<standTest.aircraft.length;j++){
  const a=standTest.aircraft[i].state,b=standTest.aircraft[j].state;
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=40,"spawned aircraft have separated stand positions");
}
for(const id of ["Aero-01","Aero-02","Aero-03","Aero-04","Aero-05"]){
  element("fleet").value=id;element("fleet").onchange();assert.equal(element("fleet").value,id);
}
element("reset").click();frames(12);element("export").click();
assert.equal(downloads.length,2,"CSV and JSON report both download");
assert.ok(urls.size>=2,"CSV and flight-test report blobs created; notice="+element("notice").textContent);
assert.match(downloads[0].name,/\.csv$/);assert.match(downloads[1].name,/flight_test_report_.*\.json$/);
assert.equal(JSON.parse(await downloads[1].blob.text()).result,"PASS");
const failureElements=new Map();
const failureElement=id=>{if(!failureElements.has(id))failureElements.set(id,{hidden:true,textContent:"",onclick:null});
  return failureElements.get(id)};
let retryCount=0;
const failedBoot={THREE:{WebGLRenderer:class{constructor(){throw new Error("WebGL context creation failed")}}},
  document:{getElementById:failureElement},window:{location:{reload(){retryCount++}}},console:{error(){}}};
vm.createContext(failedBoot);
for(const file of ["dynamics.js","operations.js","mission.js","world.js","app.js"])
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),"utf8"),failedBoot,{filename:file});
assert.equal(failureElement("error").hidden,false,"startup failures show an accessible fallback");
assert.match(failureElement("errorMessage").textContent,/WebGL context creation failed/);
failureElement("retryGraphics").onclick();
assert.equal(retryCount,1,"retry refreshes the app to reinitialize graphics");
console.log("Browser UI smoke test passed: fleet, controls, cameras, exports, and WebGL recovery.");
}
main().catch(error=>{console.error(error);process.exitCode=1});
