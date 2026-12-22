const assert=require("node:assert/strict");
const D=require("./dynamics.js");
const {Operations}=require("./operations.js");
const M=require("./mission.js");
for(const gravity of [9.81,3.72,1.62,0]){
  for(const kind of Object.keys(D.fleet)){
    const ops=new Operations();ops.aircraft=[];
    const a=ops.spawn(kind);
    const phases=new Set();
    assert.equal(ops.request(a),false);
    ops.service(a);
    assert.equal(a.phase,"BAY SERVICE");phases.add(a.phase);
    for(let i=0;i<241;i++)ops.tick(.05);
    ops.service(a);
    assert.equal(a.status,"CLEARED FOR ROLLOUT");
    assert.equal(ops.request(a),true);
    for(let i=0;i<60000&&a.mission;i++){
      ops.tick(.05);M.stepMission(a,ops,.05,{gravity,windX:4.12,windZ:0});
      phases.add(a.phase);
      assert.ok(Object.values(a.state).every(Number.isFinite));
    }
    assert.equal(a.phase,"WAREHOUSE",kind+" gravity "+gravity);
    for(const phase of ["PUSHBACK","TAXI","ATC CLEARED","TAKEOFF","CRUISE","APPROACH","LANDING","ROLLBACK TO BAY"])
      assert.ok(phases.has(phase),kind+" missing "+phase);
    assert.equal(ops.runway,null);
  }
}
const broken=D.initial();broken.x=NaN;broken.y=Infinity;
D.step(broken,D.fleet.Airliner,.01,{throttle:NaN,pitch:Infinity,gravity:NaN});
assert.ok(Object.values(broken).every(Number.isFinite),"non-finite state and commands are sanitized");
console.log("Fleet missions passed for all five aircraft and four gravity presets; phases and finite-state guard passed.");

