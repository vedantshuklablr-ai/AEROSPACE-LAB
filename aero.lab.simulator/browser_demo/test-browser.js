// Node smoke test for scene/UI wiring and user-initiated optional backends.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const savedWarn=console.warn;console.warn=()=>{};
const three=require("./vendor/three.min.js");
console.warn=savedWarn;
const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
for(const match of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g))
  assert.ok(fs.existsSync(path.join(__dirname,match[1])),"browser asset is present: "+match[1]);
const gradient={addColorStop(){}};
const ctx2d={fillRect(){},fillText(){},beginPath(){},arc(){},fill(){},moveTo(){},lineTo(){},
  bezierCurveTo(){},stroke(){},createLinearGradient(){return gradient},createRadialGradient(){return gradient},
  createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){}};
class Element{
  constructor(id=""){this.id=id;this.value="";this.style={};this.listeners={};this.dataset={};
    const classes=new Set();this.classList={add:n=>classes.add(n),remove:n=>classes.delete(n),
      toggle:n=>{if(classes.has(n)){classes.delete(n);return false}classes.add(n);return true},contains:n=>classes.has(n)};
    this.tagName="DIV";this.width=360;this.height=200;this.attributes={};
    this.children=[];this.hidden=true;this.disabled=false;this.textContent=""}
  getContext(){return ctx2d} addEventListener(name,fn){this.listeners[name]=fn}
  appendChild(child){this.children.push(child)} setAttribute(name,value){this.attributes[name]=String(value)}
  getAttribute(name){return this.attributes[name]} blur(){}
  replaceChildren(...children){this.children=children} setPointerCapture(){}
  click(){if(this.onclick)this.onclick()}
}
const elements=new Map(),downloads=[],urls=new Map(),windowListeners={},requests=[];
function element(id){if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id)}
for(const [id,value] of Object.entries({gravity:"9.81",lighting:"Day",camera:"Free",kind:"Airliner",power:"0",
  backendKind:"cpp",backendUrl:"http://127.0.0.1:8765"}))element(id).value=value;
let nextFrame,fetchCount=0;
class TestURL extends URL{}
TestURL.createObjectURL=blob=>{const id="blob:"+urls.size;urls.set(id,blob);return id};
TestURL.revokeObjectURL=()=>{};
class Renderer{constructor(){this.domElement=new Element("canvas");this.shadowMap={}}
  setPixelRatio(){}setSize(){}render(){}}
const sandbox={THREE:{...three,WebGLRenderer:Renderer},document:{getElementById:element,
  createElement:tag=>{const e=new Element(tag);e.tagName=String(tag).toUpperCase();
    if(e.tagName==="A")e.click=()=>downloads.push({name:e.download,blob:urls.get(e.href)});return e},
  body:{classList:(()=>{const s=new Set(["hud-collapsed"]);return {toggle:n=>{if(s.has(n)){s.delete(n);return false}s.add(n);return true},contains:n=>s.has(n)}})()}},
  window:{addEventListener:(name,fn)=>{windowListeners[name]=fn}},
  innerWidth:1440,innerHeight:900,devicePixelRatio:1,
  requestAnimationFrame:fn=>{nextFrame=fn},setTimeout:()=>0,clearTimeout(){},
  Blob,AbortController,URL:TestURL,fetch:async(url,options)=>{fetchCount++;requests.push({url,options});
    return {ok:true,json:async()=>({ok:true})}},console};
vm.createContext(sandbox);
for(const file of ["dynamics.js","operations.js","mission.js","world.js","backend_adapter.js","app.js"])
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),"utf8"),sandbox,{filename:file});
async function main(){
assert.equal(typeof nextFrame,"function");
assert.equal(fetchCount,0,"page startup must not contact an optional backend");
assert.equal(element("engineStatus").textContent,"ENGINE: LOCAL REAL-TIME");
element("panelToggle").click();assert.equal(element("panelToggle").getAttribute?.("aria-expanded"),"true");
element("hudToggle").click();assert.equal(element("hudToggle").textContent,"HUD −");element("hudToggle").click();
let time=1;
function frames(n){for(let i=0;i<n;i++){const frame=nextFrame;frame(time);time+=50}}
frames(12);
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
const failed=sandbox.AeroBackend.createAdapter({fetchImpl:async()=>{throw new Error("offline")}});
assert.equal(await failed.connect({kind:"cpp",url:"http://127.0.0.1:8765"}),false);
assert.equal(failed.status().connected,false,"offline bridge falls back cleanly");
const beforeRemote=fetchCount;
assert.equal(await failed.connect({kind:"cpp",url:"https://example.com"}),false,"remote backend URLs are rejected");
assert.equal(fetchCount,beforeRemote,"rejected remote URL is never requested");
const adapter=sandbox.AeroBackend.createAdapter({fetchImpl:sandbox.fetch});
assert.equal(await adapter.connect({kind:"java",url:"http://127.0.0.1:8765"}),true);
assert.equal((await adapter.request({})).ok,true);
assert.equal(requests[1].url,"http://127.0.0.1:8765/api/atc/state");
adapter.disconnect();assert.equal(adapter.status().connected,false);
await element("backendConnect").onclick();
assert.equal(element("engineStatus").textContent,"BACKEND: CONNECTED");
element("backendDisconnect").click();assert.equal(element("engineStatus").textContent,"ENGINE: LOCAL REAL-TIME");
assert.equal(fetchCount,3,"backend is contacted only after explicit connect");
console.log("Browser UI smoke test passed: fleet, controls, cameras, exports, local backend fallback.");
}
main().catch(error=>{console.error(error);process.exitCode=1});

