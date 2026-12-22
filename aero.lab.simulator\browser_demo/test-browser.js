// Node smoke test for scene construction and UI wiring without a GPU.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const three=require("./vendor/three.min.js");
const gradient={addColorStop(){}};
const ctx2d={fillRect(){},fillText(){},beginPath(){},arc(){},fill(){},
  moveTo(){},lineTo(){},bezierCurveTo(){},stroke(){},
  createLinearGradient(){return gradient},createRadialGradient(){return gradient},
  createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){}};
class Element{
  constructor(id=""){this.id=id;this.value="";this.style={};this.listeners={};
    this.classList={add(){},remove(){},toggle(){}};this.tagName="DIV";this.width=360;this.height=200;
    this.children=[];this.dataset={};this.hidden=true}
  getContext(){return ctx2d}
  addEventListener(name,fn){this.listeners[name]=fn}
  appendChild(child){this.children.push(child)}
  setAttribute(){}
  blur(){}
  replaceChildren(...children){this.children=children}
  setPointerCapture(){}
  click(){if(this.onclick)this.onclick()}
}
const elements=new Map();
function element(id){
  if(!elements.has(id))elements.set(id,new Element(id));
  return elements.get(id);
}
for(const [id,value] of Object.entries({gravity:"9.81",lighting:"Day",camera:"Free",kind:"Airliner",power:"0"}))
  element(id).value=value;
let nextFrame,download;
class Renderer{
  constructor(){this.domElement=new Element("canvas");this.shadowMap={}}
  setPixelRatio(){}setSize(){}render(){}
}
const sandbox={
  THREE:{...three,WebGLRenderer:Renderer},
  document:{getElementById:element,createElement:()=>new Element()},
  window:{addEventListener(){}},innerWidth:1440,innerHeight:900,devicePixelRatio:1,
  requestAnimationFrame:fn=>{nextFrame=fn},setTimeout:()=>0,clearTimeout(){},
  URL:{createObjectURL:blob=>{download=blob;return "blob:test"},revokeObjectURL(){}},Blob,console
};
vm.createContext(sandbox);
for(const file of ["dynamics.js","operations.js","mission.js","world.js","app.js"])
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),"utf8"),sandbox,{filename:file});
assert.equal(typeof nextFrame,"function");
let time=1;
function frames(n){for(let i=0;i<n;i++){const frame=nextFrame;frame(time);time+=50}}
frames(2);
element("crew").click();
frames(245);
element("service").click();
assert.equal(element("serviceStatus").textContent,"CLEARED FOR ROLLOUT");
element("auto").click();frames(5);
assert.equal(element("phase").textContent,"PUSHBACK");
element("export").click();
assert.ok(download instanceof Blob);
element("kind").value="Cargo";element("spawn").click();
assert.equal(element("fleet").value,"Aero-04");
element("reset").click();
assert.equal(element("fleet").value,"Aero-01");
element("cameraButtons").children[6].click();
assert.equal(element("camera").value,"Spotter");
assert.equal(element("cockpitOverlay").hidden,true);
element("cameraButtons").children[4].click();
assert.equal(element("cockpitOverlay").hidden,false);
console.log("Scene and UI smoke test passed.");
