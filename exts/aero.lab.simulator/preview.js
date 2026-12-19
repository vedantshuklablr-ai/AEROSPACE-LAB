// Isometric illustration of the procedural scene layout.
const fs=require('fs');
let out=['<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760"><rect width="1200" height="760" fill="#101d30"/>'];
const p=([x,y,z])=>[590+(x-y)*2.65,440-(x+y)*1.32-z*3.9];
const poly=(pts,c)=>out.push('<polygon points="'+pts.map(p).map(v=>v.join(',')).join(' ')+'" fill="'+c+'" stroke="#17283a" stroke-width=".7"/>');
function box(x,y,z,a,b,c,colors){
 let X=x+a,Y=y+b,Z=z+c;
 poly([[x,y,z],[X,y,z],[X,y,Z],[x,y,Z]],colors[0]);
 poly([[X,y,z],[X,Y,z],[X,Y,Z],[X,y,Z]],colors[1]);
 poly([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]],colors[2]);
}
const ground=['#45674f','#385940','#577b5c'],steel=['#637b91','#40596e','#8ca1b3'],dark=['#263446','#202b3a','#36485a'];
box(-110,-13,-1,180,75,1,ground);
box(-60,-7,.01,120,14,.03,dark);
box(-60,37,.01,23,10,.04,dark);box(-46,0,.01,9,42,.04,dark);
for(let x=-42;x<45;x+=6)box(x,-.09,.06,3,.18,.02,['#ddd','#ddd','#fff']);
for(let e of [-57,53])for(let j=0;j<8;j++)box(e,-5.4+j*1.5,.07,4,.65,.02,['#ddd','#ddd','#fff']);
for(let x=-59;x<=59;x+=6)for(let y of [-7.4,7.4])box(x,y,.05,.25,.25,.22,['#a6bbcc','#b8c9d7','#fff5c9']);
box(-108,30,.05,48,24,.12,steel);
box(-108,53.5,.2,48,.5,14,steel);
box(-108,30,.2,.5,24,14,steel);
// Cutaway roof exposes assembly stations.
for(let x=-108;x<=-60;x+=6){
 box(x,30,.2,.4,.5,14,steel);
 box(x,53,.2,.4,.5,14,steel);
}
box(-108,49,14,48,5,.4,dark);
box(-95,30,12,1,23,.6,['#d1a52e','#97751b','#f6c342']);
for(let x of [-100,-85,-70]){
 box(x-4,40,.2,8,4,.2,dark);
 box(x-3.7,41.5,1.3,7.4,1,1,['#a8bacb','#7e91a4','#e1e8ee']);
 poly([[x+1,42,2.5],[x-1,37.5,2.5],[x-2,37.5,2.5],[x-1,42,2.5],[x-2,46.5,2.5],[x-1,46.5,2.5]],'#c4d2df');
 box(x-3.4,41.8,2.2,.8,.4,1.4,steel);
 box(x+1.3,41.65,2.2,1.2,.7,.45,['#294c65','#1a374d','#4c98bd']);
}
box(-15,33,.1,6,6,.5,steel);
box(-13,35,.6,2,2,10,steel);
box(-15,33,10.5,6,6,2.5,['#3b829f','#245775','#69a5bd']);
box(-15.5,32.5,13,7,7,.5,dark);
// Foreground aircraft on apron.
box(-32,15,.02,20,12,.04,dark);
box(-30,20,1.3,8,1.3,1.2,['#a8bacb','#7e91a4','#e1e8ee']);
poly([[-25,20,2.2],[-28,15.5,2.2],[-29,15.5,2.2],[-27,20,2.2],[-29,24.5,2.2],[-28,24.5,2.2]],'#c4d2df');
box(-30,20.5,2.2,.8,.35,1.5,['#376d9e','#26517a','#5c96c2']);
out.push('<g font-family="Segoe UI,Arial" fill="#e5efff"><text x="32" y="45" font-size="28" font-weight="700">AeroLab | Factory &amp; Airfield</text><text x="33" y="73" font-size="15" fill="#9db6d1">Illustrative layout · isometric cutaway</text><text x="33" y="722" font-size="16">Assembly hangar · Taxiways · Runway 09/27 · ATC tower · Aircraft apron</text><text x="33" y="746" font-size="12" fill="#9db6d1">Concept preview generated from the scene layout. Live Isaac Sim rendering is unverified.</text></g></svg>');
fs.writeFileSync('exts/aero.lab.simulator/scene-preview.svg',out.join(''));
