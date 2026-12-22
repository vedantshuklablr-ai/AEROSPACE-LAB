// Browser demonstration of the staged docking controller. Units are SI.
(function (root) {
  const add = (a,b) => a.map((v,i)=>v+b[i]);
  const sub = (a,b) => a.map((v,i)=>v-b[i]);
  const mul = (a,s) => a.map(v=>v*s);
  const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
  const norm = a => Math.sqrt(dot(a,a));
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const limit = (a,n) => mul(a,Math.min(1,n/Math.max(norm(a),1e-12)));
  const qmul = (a,b) => {
    const v=add(add(mul(b.slice(0,3),a[3]),mul(a.slice(0,3),b[3])),cross(a,b));
    return [...v,a[3]*b[3]-dot(a.slice(0,3),b.slice(0,3))];
  };
  const conj = q => [-q[0],-q[1],-q[2],q[3]];
  const rotate = (q,v) => qmul(qmul(q,[...v,0]),conj(q)).slice(0,3);
  const exp = v => {
    const n=norm(v);
    return n<1e-12 ? [0,0,0,1] : [...mul(v,Math.sin(n/2)/n),Math.cos(n/2)];
  };
  const log = q => {
    if(q[3]<0) q=mul(q,-1);
    const v=q.slice(0,3), n=norm(v);
    return n<1e-12 ? mul(v,2) : mul(v,2*Math.atan2(n,q[3])/n);
  };
  class DockingSim {
    constructor() { this.reset(); }
    reset() {
      this.p=[7,1.5,0.8]; this.v=[0,0,0];
      this.q=exp([0.25,-0.2,0.6]); this.w=[0,0,0];
      this.time=0; this.phase="ALIGN"; this.standoff=3; this.capture=0;
      this.distance=0; this.thrust=0; this.angle=0;
      this.updateMetrics();
    }
    updateMetrics() {
      this.tip=add(this.p,rotate(this.q,[0.25,0,0]));
      this.port=[0.5,0,0];
      this.distance=norm(sub(this.tip,this.port));
      this.angle=norm(log(qmul([0,0,1,0],conj(this.q))));
    }
    step(dt) {
      if(!(dt>0 && dt<=0.05)) throw Error("Use a timestep between 0 and 0.05 s");
      this.updateMetrics();
      const desiredQ=[0,0,1,0];
      const err=log(qmul(desiredQ,conj(this.q)));
      const tipV=add(this.v,cross(this.w,rotate(this.q,[0.25,0,0])));
      const stage=[3.75,0,0];
      if(this.phase==="ALIGN" && norm(sub(stage,this.p))<0.12 &&
          this.angle<0.08 && norm(tipV)<0.08) this.phase="APPROACH";
      if(this.phase==="APPROACH") {
        if(this.angle<0.15) this.standoff=Math.max(0,this.standoff-0.12*dt);
        if(this.distance<0.04 && norm(tipV)<0.05 && this.angle<0.08) {
          this.capture+=dt;
          if(this.capture>=0.5) this.phase="SOFT DOCK";
        } else this.capture=0;
      }
      const offset=this.phase==="ALIGN"?3:this.standoff;
      const goal=[0.75+offset,0,0];
      const feed=this.phase==="APPROACH" && this.standoff>0 && this.angle<0.15 ? [-0.12,0,0] : [0,0,0];
      const accel=limit(add(mul(sub(goal,this.p),0.35),mul(sub(feed,this.v),0.9)),0.5);
      const fb=rotate(conj(this.q),mul(accel,4));
      const tb=rotate(conj(this.q),limit(add(mul(err,0.08),mul(this.w,-0.08)),0.2));
      // Independent centerline nozzles and torque couples, matching Python.
      const clamp=(v,n)=>Math.max(-n,Math.min(n,v));
      const force=rotate(this.q,fb.map(v=>clamp(v,0.15)));
      const torque=rotate(this.q,tb.map(v=>clamp(v,0.045)));
      this.thrust=norm(force);
      this.v=add(this.v,mul(force,dt/4));
      this.p=add(this.p,mul(this.v,dt));
      // Spherical inertia model, 0.04 kg m².
      this.w=add(this.w,mul(torque,dt/0.04));
      this.q=qmul(exp(mul(this.w,dt)),this.q);
      this.q=mul(this.q,1/norm(this.q));
      this.time+=dt;
      this.updateMetrics();
    }
  }
  if(typeof module!=="undefined" && module.exports) module.exports={DockingSim,add,sub,mul,dot,norm,cross,rotate};
  else root.AeroPhysics={DockingSim,add,sub,mul,dot,norm,cross,rotate};
})(globalThis);
