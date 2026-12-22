const assert=require("node:assert/strict");
const {Flight}=require("./flight.js");
const sim=new Flight();
sim.auto();
const phases=new Set();
for(let i=0;i<120*600;i++){
  sim.step(1/120);
  phases.add(sim.phase);
  if(sim.phase==="COMPLETE")break;
}
for(const phase of ["TAKEOFF","CLIMB","CIRCUIT","LANDING","ROLLOUT","COMPLETE"]){
  assert(phases.has(phase),"Missing phase: "+phase);
}
assert(Math.abs(sim.z)<20,"Aircraft should finish near runway centerline");
const manual=new Flight();
manual.manual();
for(let i=0;i<1200;i++)manual.step(1/120,{Space:true,w:true});
assert(manual.y>1.55,"Manual takeoff should climb");
console.log("Flight tests passed. Auto mission:",sim.time.toFixed(1),"seconds.");
