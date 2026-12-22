// Procedural airfield and MRO scene.
function buildAeroWorld(THREE) {
  const T=THREE;
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0xb9d8e8,.00075);
  const camera=new T.PerspectiveCamera(52,1,.2,6500);
  const hemi=new T.HemisphereLight(0xd4e9ff,0x637757,2.0);scene.add(hemi);
  const sun=new T.DirectionalLight(0xfff0d1,2.4);
  sun.position.set(-250,480,180);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-500,right:500,top:400,bottom:-400,near:1,far:1500});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0003;
  scene.add(sun);scene.add(sun.target);
  const mats=new Map();
  function mat(color,extra={}) {
    const key=color+JSON.stringify(extra);
    if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color,...extra}));
    return mats.get(key);
  }
  const C={grass:0x587a50,grass2:0x69875d,asphalt:0x303b49,concrete:0x8a98a1,
    white:0xe5edf0,yellow:0xf0bd36,steel:0x60798d,roof:0x354c63,
    glass:0x28637c,dark:0x263647,blue:0x287cb7,orange:0xdf7938};
  function mesh(geo,color,parent=scene,extra={}){
    const m=new T.Mesh(geo,mat(color,extra));m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function box(x,y,z,a,b,c,color,parent=scene,extra={}){
    const m=mesh(new T.BoxGeometry(a,b,c),color,parent,extra);m.position.set(x,y,z);return m;
  }
  function cyl(x,y,z,r1,r2,h,color,parent=scene,n=12){
    const m=mesh(new T.CylinderGeometry(r1,r2,h,n),color,parent);m.position.set(x,y,z);return m;
  }
  function beam(a,b,r,color,parent=scene){
    const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A);
    const m=mesh(new T.CylinderGeometry(r,r,d.length(),6),color,parent);
    m.position.copy(A).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return m;
  }
  function sign(text,x,y,z,w,h,rotation=0,parent=scene,bg="#18334a",fg="#eaf4ff",ground=false){
    const c=document.createElement("canvas");c.width=512;c.height=128;
    const g=c.getContext("2d");g.fillStyle=bg;g.fillRect(0,0,512,128);
    g.fillStyle=fg;g.font="bold 68px sans-serif";g.textAlign="center";g.textBaseline="middle";
    g.fillText(text,256,66,490);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
    m.position.set(x,y,z);if(ground)m.rotation.x=-Math.PI/2;m.rotation.order="YXZ";m.rotation.y=rotation;parent.add(m);return m;
  }
  // Airfield terrain and pavement.
  box(0,-2,0,6500,3,6500,C.grass).castShadow=false;
  box(0,-.42,0,1850,.5,54,C.concrete).castShadow=false;
  box(0,-.12,0,1800,.22,36,C.asphalt).castShadow=false;
  box(-305,-.13,-105,150,.2,95,C.concrete).castShadow=false;
  box(-290,-.12,-47,17,.2,66,C.asphalt).castShadow=false;
  box(-290,-.005,-47,.22,.025,66,C.yellow).castShadow=false;
  for(const z of [-17.2,17.2])box(0,.012,z,1790,.025,.3,C.white).castShadow=false;
  for(let x=-820;x<=820;x+=45)box(x,.018,0,22,.025,.55,C.white).castShadow=false;
  for(const end of [-1,1]){
    for(let j=0;j<12;j++)box(end*880,.018,(j-5.5)*2.45,22,.025,1.3,C.white).castShadow=false;
    for(const x of [720,755,790])for(const z of [-9,9])
      box(end*x,.02,z,8,.025,1.5,C.white).castShadow=false;
    sign(end<0?"09":"27",end*846,.045,0,14,11,end<0?-Math.PI/2:Math.PI/2,
         scene,"#303b49","#ffffff",true);
  }
  const lights=new T.InstancedMesh(new T.SphereGeometry(.35,6,5),
    mat(0xf1f6ff,{emissive:0xd8e7ff,emissiveIntensity:1.5}),160);
  let li=0;const tmp=new T.Object3D();
  for(let x=-900;x<=900;x+=24)for(const z of [-19,19]){
    tmp.position.set(x,.32,z);tmp.updateMatrix();lights.setMatrixAt(li++,tmp.matrix);
  }
  lights.count=li;scene.add(lights);
  // Factory high bay, open front, structural beams and assembly floor.
  const fx=-310,fz=-143;
  box(fx,.1,fz,132,.35,70,C.concrete);
  box(fx,10,fz-35,132,20,.7,C.steel);
  for(const x of [fx-65.7,fx+65.7])box(x,10,fz,.7,20,70,C.steel);
  box(fx,20.3,fz,134,1,72,C.roof);
  box(fx,18.7,fz+35,132,2.5,1,C.roof);
  for(const x of [fx-62,fx+62]){
    box(x,8.7,fz+35.5,5,17,.65,C.roof);
    for(let y=2;y<17;y+=2)box(x,y,fz+35.9,5,.14,.12,C.steel);
  }
  for(let x=fx-65;x<=fx+65;x+=13){
    if((x-(fx-65))%44===0 || x===fx+65)box(x,10,fz+35.7,.8,20,.9,C.steel);
    box(x,10,fz-35.2,.65,20,.75,C.steel);
    beam([x,18.3,fz-35],[x,18.3,fz+35],.22,C.steel);
    beam([x,18.3,fz-35],[x,20,fz],.15,C.steel);
    beam([x,20,fz],[x,18.3,fz+35],.15,C.steel);
  }
  for(let x=fx-44;x<=fx+44;x+=44){
    box(x,.31,fz,34,.08,50,C.dark);
    for(const xx of [x-18,x+18])box(xx,.37,fz,.25,.04,52,C.yellow);
  }
  for(let x=fx-62;x<=fx+62;x+=4)box(x,.287,fz,.035,.012,68,C.steel).castShadow=false;
  for(let z=fz-32;z<=fz+32;z+=4)box(fx,.288,z,128,.012,.035,C.steel).castShadow=false;
  for(const z of [fz-30,fz+30])box(fx,17.2,z,128,.35,.5,C.steel);
  const gantry=new T.Group();scene.add(gantry);
  box(0,0,0,2,.7,60,C.yellow,gantry);
  box(0,-1.3,0,1.2,2,1.2,C.orange,gantry);
  sign("AEROLAB  /  MRO",fx,19,fz+35.7,44,2.4);
  for(let x=fx-60;x<fx+64;x+=8){
    box(x,10,fz-34.55,5,3,.08,C.glass);
    box(x,18.8,fz,3,.08,1,C.white,scene,{emissive:0xb9e5ff,emissiveIntensity:1});
  }
  // ATC tower and apron structures.
  const tx=-190,tz=-105;
  box(tx,.3,tz,18,.6,18,C.concrete);
  cyl(tx,9,tz,3.7,5.4,18,C.steel,scene,8);
  cyl(tx,18.4,tz,7,6,1.2,C.roof,scene,8);
  cyl(tx,21.4,tz,6.2,6.7,5,C.glass,scene,8);
  cyl(tx,24.2,tz,7.4,7.4,.8,C.roof,scene,8);
  beam([tx,24.5,tz],[tx,29,tz],.17,C.steel);
  const beacon=mesh(new T.SphereGeometry(.5,10,8),0x56f6a6,scene,{emissive:0x28d778,emissiveIntensity:2});
  beacon.position.set(tx,29,tz);
  sign("ATC",tx,10,tz+4.7,5,1.5);
  for(const x of [-350,-335,-320])box(x,.015,-82,.25,.04,19,C.yellow);
  const bayX=[-354,-310,-266];
  ["01 / ENGINE & AVIONICS","02 / HEAVY INSPECTION","03 / FINAL CHECK"].forEach((s,i)=>
    sign(s,bayX[i],17.8,fz+35.8,29,2.0));
  // Holding point and runway-end lights.
  for(const z of [-27,-28,-30,-31])box(-290,.025,z,16,.025,.24,C.yellow);
  for(const x of [-910,910])for(let z=-16;z<=16;z+=4){
    const m=mesh(new T.SphereGeometry(.42,6,4),0xff382b,scene,{emissive:0xff2010,emissiveIntensity:2});
    m.position.set(x,.35,z);
  }
  for(const x of [-895,895])for(let z=-16;z<=16;z+=4){
    const m=mesh(new T.SphereGeometry(.38,6,4),0x45ff8a,scene,{emissive:0x11e55b,emissiveIntensity:2});
    m.position.set(x,.35,z);
  }
  const radar=new T.Group();radar.position.set(tx,25,tz);scene.add(radar);
  box(0,1,0,.5,2,.5,C.steel,radar);
  const dish=box(0,2,0,5,.3,2.3,C.white,radar);dish.rotation.x=.45;
  cyl(-215,3,-42,.13,.13,6,C.steel);
  const sock=new T.Group();sock.position.set(-215,6,-42);scene.add(sock);
  for(let i=0;i<5;i++){
    const m=cyl(i*.65,0,0,.6-i*.075,.65-i*.075,.7,i%2?C.white:C.orange,sock);
    m.rotation.z=-Math.PI/2;
  }
  // A rolling scaffold and inspection equipment are visual scene props.
  for(const x of [-369,-336]){
    for(const dx of [-1.4,1.4])for(const dz of [-2,2])
      beam([x+dx,.4,fz+dz],[x+dx,4.8,fz+dz],.12,C.yellow);
    box(x,4.6,fz,3,.25,4.5,C.steel);
  }
  for(const x of [-370,-328,-282]){
    box(x,1,fz-25,3,1.7,1.5,C.blue);
    box(x,1.9,fz-25,3.2,.18,1.7,C.dark);
  }
  for(const x of [-318,-302])for(const z of [-149,-136]){
    cyl(x,.7,z,.55,.8,.6,C.yellow);
    cyl(x,1.5,z,.16,.16,1.1,C.steel);
    box(x,2.05,z,.75,.16,.75,C.dark);
  }
  box(-369,1,-165,3,1.6,1.8,C.orange);
  box(-369,1.85,-165,3.1,.15,1.9,C.dark);
  const arm=new T.Group();arm.position.set(-328,.5,fz);scene.add(arm);
  cyl(0,.5,0,1,1,1,C.orange,arm);
  beam([0,1,0],[0,4,0],.35,C.orange,arm);
  beam([0,4,0],[3,5,0],.3,C.orange,arm);
  function vehicle(color,type){
    const g=new T.Group();scene.add(g);
    box(0,.8,0,type==="tug"?4:6,1.1,2.5,color,g);
    box(1,1.8,0,2,1.3,2.3,C.glass,g);
    for(const x of [-1.6,1.6])for(const z of [-1.25,1.25]){
      const w=cyl(x,.5,z,.5,.5,.3,C.dark,g);w.rotation.x=Math.PI/2;
    }
    if(type==="fuel"){const tank=cyl(-1.5,1.9,0,1,1,3,C.white,g);tank.rotation.z=Math.PI/2}
    if(type==="stairs")for(let i=0;i<5;i++)box(-2+i*.6,1+i*.45,0,.65,.45,2,C.white,g);
    batchStatic(g);return g;
  }
  const tug=vehicle(C.yellow,"tug");tug.visible=false;
  const vehicles=[vehicle(C.orange,"fuel"),vehicle(C.yellow,"follow"),vehicle(C.white,"stairs")];
  vehicles.forEach((g,i)=>g.position.set(-230+i*12,0,-72));
  const crew=[];
  for(let i=0;i<9;i++){
    const g=new T.Group();scene.add(g);
    box(0,1.1,0,.48,.65,.3,i%2?C.orange:C.yellow,g);
    const head=mesh(new T.SphereGeometry(.2,8,6),0xd6a680,g);head.position.y=1.63;
    cyl(0,1.8,0,.23,.23,.12,C.yellow,g);
    const legs=[];
    for(const x of [-.14,.14]){
      const leg=box(x,.43,0,.18,.72,.2,C.dark,g);legs.push(leg);
    }
    crew.push({g,legs});
  }
  // Batch stationary meshes by material and shadow flags to reduce draw calls.
  function batchStatic(parent=scene){
    const groups=new Map();
    for(const obj of [...parent.children]){
      if(!obj.isMesh||obj.isInstancedMesh||obj===beacon)continue;
      const key=obj.material.uuid+":"+obj.castShadow+":"+obj.receiveShadow;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(obj);
    }
    for(const objects of groups.values()){
      if(objects.length<2)continue;
      const parts=[];let count=0;
      for(const obj of objects){
        obj.updateMatrix();
        const geo=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();
        geo.applyMatrix4(obj.matrix);parts.push(geo);count+=geo.attributes.position.count;
      }
      const merged=new T.BufferGeometry();
      for(const name of ["position","normal","uv"]){
        if(!parts.every(g=>g.getAttribute(name)))continue;
        const size=parts[0].getAttribute(name).itemSize,arr=new Float32Array(count*size);
        let offset=0;
        for(const g of parts){const a=g.getAttribute(name).array;arr.set(a,offset);offset+=a.length}
        merged.setAttribute(name,new T.BufferAttribute(arr,size));
      }
      const result=new T.Mesh(merged,objects[0].material);
      result.castShadow=objects[0].castShadow;result.receiveShadow=objects[0].receiveShadow;
      for(const obj of objects){parent.remove(obj);obj.geometry.dispose()}
      for(const g of parts)g.dispose();
      parent.add(result);
    }
  }
  batchStatic();
  function createAircraft(kind){
    const g=new T.Group();scene.add(g);
    const dims={Airliner:[38,35,2.1,2],Trainer:[14,10,1,1],Prop:[21,24,1.5,2],
      Evtol:[11,14,1.25,4],Cargo:[43,42,3,4]};
    const [len,span,r,engines]=dims[kind];
    const body=mesh(new T.SphereGeometry(1,28,16),C.white,g);
    body.scale.set(len/2,r,r);
    const cockpit=mesh(new T.SphereGeometry(1,16,8),C.glass,g);
    cockpit.scale.set(len*.09,r*.5,r*.8);cockpit.position.set(len*.36,r*.35,0);
    function wing(points,y,thick,color){
      const verts=[],idx=[],n=points.length;
      for(const yy of [y-thick/2,y+thick/2])for(const [x,z] of points)verts.push(x,yy,z);
      for(let i=1;i<n-1;i++)idx.push(0,i+1,i,n,n+i,n+i+1);
      for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,j,n+j,i,n+j,n+i)}
      const geo=new T.BufferGeometry();geo.setIndex(idx);
      geo.setAttribute("position",new T.Float32BufferAttribute(verts,3));geo.computeVertexNormals();
      return mesh(geo,color,g,{side:T.DoubleSide});
    }
    const high=kind==="Prop"?r*.85:0;
    for(const side of [-1,1]){
      wing([[len*.12,side*r*.3],[-len*.17,side*r*.3],[-len*.22,side*span/2],
        [-len*(kind==="Trainer"?.22:.12),side*span/2]],high,.12*r,C.white);
      wing([[-len*.34,0],[-len*.48,0],[-len*.48,side*span*.18],
        [-len*.38,side*span*.18]],kind==="Cargo"?r*2:r*.5,.1*r,C.blue);
      for(let j=0;j<5;j++){
        const win=box(-len*.22+j*len*.09,r*.35,side*r*.95,len*.026,r*.2,.06,C.glass,g);
        win.castShadow=false;
      }
    }
    const fin=box(-len*.4,r*1.05,0,len*.13,r*2.3,.18*r,C.blue,g);fin.rotation.z=.25;
    const rotors=[],tilts=[];
    for(let i=0;i<engines;i++){
      const side=i%2?1:-1,outer=i>=2;
      const z=side*span*(outer?.36:.19);
      if(kind==="Evtol"){
        const tilt=new T.Group();tilt.position.set(outer?-len*.25:len*.23,r*.8,z);g.add(tilt);tilts.push(tilt);
        const rotor=new T.Group();tilt.add(rotor);
        cyl(0,0,0,r*.25,r*.25,r*.35,C.steel,rotor);
        box(0,r*.2,0,r*2.5,.1,r*.2,C.dark,rotor);rotors.push(rotor);
      }else{
        const nac=cyl(-len*.03,-r*.5,z,r*.48,r*.48,len*.12,C.steel,g);
        nac.rotation.z=Math.PI/2;
        if(kind==="Prop"){
          const rotor=new T.Group();rotor.position.set(len*.05,-r*.5,z);g.add(rotor);
          box(0,0,0,.08,r*2.1,.13,C.dark,rotor);rotors.push(rotor);
        }
      }
    }
    for(const [x,z] of [[len*.28,0],[-len*.12,-r*.8],[-len*.12,r*.8]]){
      beam([x,-r*.4,z],[x,-1.55,z],.13,C.steel,g);
      const wheel=cyl(x,-1.42,z,.28,.28,.25,C.dark,g);wheel.rotation.x=Math.PI/2;
    }
    batchStatic(g);
    g.userData.rotors=rotors;g.userData.tilts=tilts;g.userData.rotorAxis=kind==="Prop"?"x":"y";return g;
  }
  let craneX=fx;
  function update(t,lighting,aircraft,craneRunning=true){
    const night=lighting==="Night",dusk=lighting==="Dusk";
    sun.intensity=night?.12:dusk?.85:2.4;
    hemi.intensity=night?.42:dusk?1.1:2;
    sun.color.setHex(dusk?0xffa969:0xfff0d1);
    sun.position.set(-250,night?50:dusk?130:480,180);
    scene.fog.color.setHex(night?0x17263c:dusk?0xc39b91:0xb9d8e8);
    if(craneRunning)craneX=fx+52*Math.sin(t*.22);
    gantry.position.set(craneX,17,fz);
    arm.rotation.z=Math.sin(t*1.3)*.32;
    radar.rotation.y=t*.8;sock.rotation.y=t*.15;
    beacon.visible=Math.sin(t*4)>0;
    crew.forEach(({g,legs},i)=>{
      const bay=i%3,step=t*.9+i*1.8;
      g.position.set(bayX[bay]+Math.sin(step*.35)*12,0,fz+Math.cos(step*.35)*22);
      g.rotation.y=step*.35;legs[0].rotation.x=Math.sin(step*5)*.45;legs[1].rotation.x=-Math.sin(step*5)*.45;
    });
    for(const obj of aircraft)for(const r of obj.userData.rotors)r.rotation[obj.userData.rotorAxis]=t*32;
  }
  return {scene,camera,createAircraft,update,tug,bayX};
}
