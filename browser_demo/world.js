// Procedural airfield and MRO scene.
function buildAeroWorld(THREE,renderer) {
  const T=THREE;
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0xc3d0d6,.00008);
  const camera=new T.PerspectiveCamera(43,1,.2,6500);
  const hemi=new T.HemisphereLight(0xdce8f0,0x515d50,1.18);scene.add(hemi);
  const sun=new T.DirectionalLight(0xfff5e6,2.65);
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
  const C={grass:0x526149,grass2:0x68745b,asphalt:0x34393d,concrete:0x777d7a,
    white:0xe6e4de,yellow:0xd4a017,steel:0x535b5c,roof:0x363a39,
    glass:0x42565b,dark:0x252827,blue:0x53656a,orange:0xc56c38};
  function canvasTexture(draw,repeatX=1,repeatY=1,color=false){
    const c=document.createElement("canvas");c.width=c.height=512;
    draw(c.getContext("2d"),512);
    const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;
    t.repeat.set(repeatX,repeatY);t.anisotropy=4;
    if(color)t.colorSpace=T.SRGBColorSpace;
    return t;
  }
  function grainCanvas(base,spread,seed,lines=false){
    return (ctx,size)=>{
      const img=ctx.createImageData(size,size),data=img.data;
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        let h=Math.sin((x+seed)*12.9898+(y-seed)*78.233)*43758.5453;
        h=h-Math.floor(h);
        let v=base+(h-.5)*spread;
        if(lines&&((x+seed)%128<2||(y+seed)%128<2))v-=38;
        const i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=Math.max(0,Math.min(255,v));data[i+3]=255;
      }
      ctx.putImageData(img,0,0);
      if(lines){
        ctx.strokeStyle="rgba(22,28,31,.48)";ctx.lineWidth=5;
        for(let x=32;x<size;x+=96){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,size);ctx.stroke()}
        ctx.strokeStyle="rgba(6,10,13,.24)";ctx.lineWidth=13;
        for(const y of [380,398]){ctx.beginPath();ctx.moveTo(35,y);ctx.bezierCurveTo(165,y-10,310,y+11,485,y-3);ctx.stroke()}
      }
    };
  }
  const surfaceMats=new Map();
  function makeSurface(name,color,repeat,base,spread,metalness,roughness,panels=false){
    const map=canvasTexture(grainCanvas(base,spread,17,panels),repeat[0],repeat[1],true);
    const roughnessMap=canvasTexture(grainCanvas(205,55,43,panels),repeat[0],repeat[1]);
    const bumpMap=canvasTexture(grainCanvas(128,104,71,panels),repeat[0],repeat[1]);
    surfaceMats.set(color,new T.MeshStandardMaterial({color,map,roughnessMap,bumpMap,
      bumpScale:name==="runway"?.065:.04,metalness,roughness,envMapIntensity:.65}));
  }
  makeSurface("runway",C.asphalt,[48,3],186,34,.04,.91);
  makeSurface("concrete",C.concrete,[24,12],146,25,.16,.72,true);
  makeSurface("steel",C.steel,[4,2],136,24,.68,.48,true);
  makeSurface("aluminum",C.white,[4,2],192,30,.72,.29,true);
  const groundCanvas=document.createElement("canvas");groundCanvas.width=groundCanvas.height=512;
  const groundCtx=groundCanvas.getContext("2d"),groundImage=groundCtx.createImageData(512,512);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const wave=Math.sin(x*.027+Math.sin(y*.018))*Math.cos(y*.021+x*.009);
    let noise=Math.sin(x*12.9898+y*78.233)*43758.5453;noise-=Math.floor(noise);
    const green=78+wave*7+(noise-.5)*13,index=(y*512+x)*4;
    groundImage.data[index]=Math.max(0,Math.min(255,green*.70));
    groundImage.data[index+1]=Math.max(0,Math.min(255,green));
    groundImage.data[index+2]=Math.max(0,Math.min(255,green*.62));
    groundImage.data[index+3]=255;
  }
  groundCtx.putImageData(groundImage,0,0);
  const groundMap=new T.CanvasTexture(groundCanvas);groundMap.colorSpace=T.SRGBColorSpace;
  groundMap.wrapS=groundMap.wrapT=T.RepeatWrapping;groundMap.repeat.set(72,72);groundMap.anisotropy=4;
  const groundRough=canvasTexture(grainCanvas(225,25,53),72,72);
  const groundBump=canvasTexture(grainCanvas(132,72,81),72,72);
  surfaceMats.set(C.grass,new T.MeshStandardMaterial({color:0xffffff,map:groundMap,
    roughnessMap:groundRough,bumpMap:groundBump,bumpScale:.07,roughness:.92,metalness:0}));
  const environmentCanvas=document.createElement("canvas");
  environmentCanvas.width=1024;environmentCanvas.height=512;
  const envctx=environmentCanvas.getContext("2d");
  const envGradient=envctx.createLinearGradient(0,0,0,512);
  envGradient.addColorStop(0,"#2b3d54");envGradient.addColorStop(.56,"#8b9fa9");
  envGradient.addColorStop(.82,"#c3d0d2");envGradient.addColorStop(1,"#687669");
  envctx.fillStyle=envGradient;envctx.fillRect(0,0,1024,512);
  const sunGlow=envctx.createRadialGradient(770,176,2,770,176,145);
  sunGlow.addColorStop(0,"rgba(255,246,212,.96)");sunGlow.addColorStop(.12,"rgba(255,228,177,.75)");
  sunGlow.addColorStop(1,"rgba(255,222,175,0)");
  envctx.fillStyle=sunGlow;envctx.fillRect(625,31,290,290);
  const envTexture=new T.CanvasTexture(environmentCanvas);
  envTexture.mapping=T.EquirectangularReflectionMapping;envTexture.colorSpace=T.SRGBColorSpace;
  if(renderer&&typeof renderer.getContext==="function"){
    const pmrem=new T.PMREMGenerator(renderer);pmrem.compileEquirectangularShader();
    const environment=pmrem.fromEquirectangular(envTexture);scene.environment=environment.texture;
    envTexture.dispose();pmrem.dispose();
  }else scene.environment=envTexture;
  const skyMaterial=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{uSun:{value:new T.Vector3(-.35,.88,.28).normalize()},uDusk:{value:0},uNight:{value:0}},
    vertexShader:`varying vec3 vDirection;void main(){vDirection=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`varying vec3 vDirection;uniform vec3 uSun;uniform float uDusk;uniform float uNight;
      void main(){vec3 d=normalize(vDirection);float h=clamp(d.y,0.0,1.0);
      vec3 day=mix(vec3(.72,.81,.84),vec3(.16,.31,.46),smoothstep(0.0,1.0,h));
      vec3 dusk=mix(vec3(.74,.49,.31),vec3(.19,.25,.30),smoothstep(0.0,1.0,h));
      vec3 col=mix(day,dusk,uDusk);col=mix(col,vec3(.015,.027,.075),uNight);
      float sunDot=max(dot(d,normalize(uSun)),0.0);
      float halo=pow(sunDot,26.0)*(1.0-uNight);float disk=smoothstep(.9992,.9997,sunDot)*(1.0-uNight);
      col+=vec3(1.0,.70,.40)*halo*.75+vec3(1.0,.89,.69)*disk*4.0;
      float haze=pow(1.0-max(d.y,0.0),5.0);col=mix(col,mix(vec3(.72,.79,.79),vec3(.72,.48,.30),uDusk),haze*.18*(1.0-uNight));
      gl_FragColor=vec4(col,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>}`});
  const sky=new T.Mesh(new T.SphereGeometry(5200,32,20),skyMaterial);sky.frustumCulled=false;scene.add(sky);
  function mesh(geo,color,parent=scene,extra={}){
    const m=new T.Mesh(geo,surfaceMats.get(color)||mat(color,extra));m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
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
  for(const side of [-1,1])box(0,-.45,side*36,1850,.06,12,0x4b483a).castShadow=false;
  box(0,-.42,0,1850,.5,54,C.concrete).castShadow=false;
  box(0,-.12,0,1800,.22,36,C.asphalt).castShadow=false;
  box(-305,-.13,-105,150,.2,95,C.concrete).castShadow=false;
  box(-275,-.13,-235,270,.2,160,C.concrete).castShadow=false;
  for(const x of [-395,-315,-235,-155])box(x,-.005,-235,.22,.025,126,C.yellow).castShadow=false;
  box(-290,-.12,-47,17,.2,66,C.asphalt).castShadow=false;
  box(-290,-.005,-47,.22,.025,66,C.yellow).castShadow=false;
  for(const z of [-17.2,17.2])box(0,.012,z,1790,.025,.3,C.white).castShadow=false;
  for(let x=-820;x<=820;x+=45)box(x,.018,0,22,.025,.55,C.white).castShadow=false;
  for(const end of [-1,1]){
    for(let j=0;j<12;j++)box(end*880,.018,(j-5.5)*2.45,22,.025,1.3,C.white).castShadow=false;
    for(const x of [720,755,790])for(const z of [-9,9])
      box(end*x,.02,z,8,.025,1.5,C.white).castShadow=false;
    sign(end<0?"09L":"27R",end*846,.045,0,14,11,end<0?-Math.PI/2:Math.PI/2,
         scene,"#303b49","#ffffff",true);
  }
  const skidCanvas=document.createElement("canvas");skidCanvas.width=512;skidCanvas.height=128;
  const skidCtx=skidCanvas.getContext("2d");
  for(let tire=0;tire<4;tire++){
    const y=25+tire*25;skidCtx.strokeStyle=`rgba(11,12,13,${.28+tire%2*.12})`;
    skidCtx.lineWidth=6+tire%2*4;skidCtx.lineCap="round";skidCtx.beginPath();
    skidCtx.moveTo(8,y+8);skidCtx.bezierCurveTo(145,y-5,326,y+6,504,y-4);skidCtx.stroke();
  }
  const skidMap=new T.CanvasTexture(skidCanvas);skidMap.colorSpace=T.SRGBColorSpace;
  const skidGeometry=new T.PlaneGeometry(230,24);
  const skidMaterial=new T.MeshBasicMaterial({map:skidMap,transparent:true,opacity:.62,
    depthWrite:false,side:T.DoubleSide,toneMapped:false});
  for(const x of [-680,680]){
    const skid=new T.Mesh(skidGeometry,skidMaterial);skid.rotation.x=-Math.PI/2;
    skid.position.set(x,.014,0);if(x>0)skid.rotation.z=Math.PI;scene.add(skid);
  }
  const lights=new T.InstancedMesh(new T.SphereGeometry(.35,6,5),
    mat(0xf1f6ff,{emissive:0xd8e7ff,emissiveIntensity:1.5}),160);
  let li=0;const tmp=new T.Object3D();
  for(let x=-900;x<=900;x+=24)for(const z of [-19,19]){
    tmp.position.set(x,.32,z);tmp.updateMatrix();lights.setMatrixAt(li++,tmp.matrix);
  }
  lights.count=li;scene.add(lights);
  const glowCanvas=document.createElement("canvas");glowCanvas.width=glowCanvas.height=128;
  const glowCtx=glowCanvas.getContext("2d");
  const glow=glowCtx.createRadialGradient(64,64,1,64,64,63);
  glow.addColorStop(0,"rgba(255,255,255,.76)");glow.addColorStop(.17,"rgba(255,255,255,.42)");
  glow.addColorStop(1,"rgba(255,255,255,0)");glowCtx.fillStyle=glow;glowCtx.fillRect(0,0,128,128);
  const glowTexture=new T.CanvasTexture(glowCanvas);glowTexture.colorSpace=T.SRGBColorSpace;
  const glowGroups={};
  for(const [name,color] of [["white",0xddeeff],["green",0x42ff9b],["red",0xff3e32]]){
    const positions=[];
    if(name==="white")for(let x=-865;x<=865;x+=90)for(const z of [-19,19])positions.push([x,.45,z,4.4]);
    if(name==="green"||name==="red")for(const x of name==="green"?[-895,895]:[-910,910])
      for(let z=-12;z<=12;z+=4)positions.push([x,.47,z,3.5]);
    const instances=new T.InstancedMesh(new T.PlaneGeometry(1,1),
      new T.MeshBasicMaterial({map:glowTexture,color,transparent:true,opacity:.66,depthWrite:false,side:T.DoubleSide,toneMapped:false}),positions.length);
    positions.forEach(([x,y,z,size],i)=>{tmp.position.set(x,y,z);tmp.rotation.set(-Math.PI/2,0,0);
      tmp.scale.set(size,size,1);tmp.updateMatrix();instances.setMatrixAt(i,tmp.matrix)});
    instances.frustumCulled=false;glowGroups[name]=instances;scene.add(instances);
  }
  // Perimeter fence, service road and distant terrain establish scale.
  const fencePosts=new T.InstancedMesh(new T.CylinderGeometry(.07,.09,2.5,5),
    mat(C.steel),740);let fi=0;
  for(let x=-1200;x<=1200;x+=12)for(const z of [-960,960]){
    tmp.position.set(x,1.25,z);tmp.rotation.set(0,0,0);tmp.scale.set(1,1,1);tmp.updateMatrix();fencePosts.setMatrixAt(fi++,tmp.matrix);
  }
  for(let z=-960;z<=960;z+=12)for(const x of [-1200,1200]){
    tmp.position.set(x,1.25,z);tmp.updateMatrix();fencePosts.setMatrixAt(fi++,tmp.matrix);
  }
  fencePosts.count=fi;scene.add(fencePosts);
  for(const z of [-960,960])for(const y of [.5,2.25]){
    const rail=box(0,y,z,2400,.07,.07,C.steel);rail.castShadow=false;
  }
  box(0,-.15,-364,2200,.15,13,C.asphalt).castShadow=false;
  box(0,-.045,-355,2180,.035,.22,C.yellow).castShadow=false;
  for(const x of [205,225,245]){
    box(x,.3,-170,12,.6,9,C.concrete);
    for(const z of [-176,-164]){
      const tank=cyl(x,5,z,3.2,3.2,10,C.steel);tank.rotation.x=Math.PI/2;
      cyl(x,8.25,z,3.2,3.2,.22,C.white,scene,12).rotation.x=Math.PI/2;
    }
    for(const z of [-180,-160])beam([x-5,1,z],[x+5,1,z],.12,C.yellow);
  }
  for(const x of [205,225,245])for(const z of [-176,-164]){
    beam([x,1.2,z],[x,1.2,z+2.2],.08,C.steel);
    cyl(x,1.2,z+2.2,.09,.09,.1,C.yellow,scene,8).rotation.x=Math.PI/2;
  }
  for(const [z,phase] of [[2650,0],[-2650,1.7]]){
    const ridge=new T.Shape();ridge.moveTo(-3300,-.4);
    for(let x=-3300;x<=3300;x+=70){
      const height=14+17*Math.sin(x*.0016+phase)+8*Math.sin(x*.004+phase*.9)+4*Math.cos(x*.009+phase);
      ridge.lineTo(x,Math.max(6,height));
    }
    ridge.lineTo(3300,-.4);ridge.lineTo(-3300,-.4);
    const terrain=new T.ExtrudeGeometry(ridge,{depth:220,bevelEnabled:true,
      bevelSegments:3,steps:1,bevelSize:8,bevelThickness:5,curveSegments:5});
    terrain.translate(0,0,z-110);
    const distantTerrain=mesh(terrain,C.grass2,scene,{side:T.DoubleSide});
    distantTerrain.castShadow=false;distantTerrain.receiveShadow=false;
  }
  for(let i=0;i<48;i++){
    const x=-2900+i*124,h=18+(i*47%44),z=i%2?2750:-2750,width=56+(i*13%42);
    const building=box(x,h/2-1,z,width,h,52,i%4?0x59645c:0x6c7672);
    building.castShadow=false;building.receiveShadow=false;
    if(i%7===0)box(x,h+1.5,z,width*.48,3,24,0x4b5d61);
  }
  // Factory high bay, open front, structural beams and assembly floor.
  const fx=-310,fz=-143;
  box(fx,.1,fz,132,.35,70,C.concrete);
  box(fx,10,fz-35,132,20,.7,C.steel);
  for(const x of [fx-65.7,fx+65.7])box(x,10,fz,.7,20,70,C.steel);
  box(fx,20.3,fz,134,1,72,C.roof);
  for(const x of [fx-42,fx-14,fx+14,fx+42]){
    const lightwell=box(x,20.87,fz,9,.035,65,C.glass,scene,
      {emissive:0x94cee8,emissiveIntensity:.36,metalness:.15,roughness:.2,transparent:true,opacity:.65});
    lightwell.castShadow=false;
  }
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
  for(let x=fx-56;x<=fx+56;x+=14)box(x,.287,fz,.055,.012,64,C.dark).castShadow=false;
  for(const z of [fz-24,fz,fz+24])box(fx,.288,z,126,.012,.055,C.dark).castShadow=false;
  for(const z of [fz-30,fz+30])box(fx,17.2,z,128,.35,.5,C.steel);
  const floodlights=[];
  const gantry=new T.Group();scene.add(gantry);
  box(0,0,0,2,.7,60,C.yellow,gantry);
  box(0,-1.3,0,1.2,2,1.2,C.orange,gantry);
  sign("AEROLAB  /  MRO",fx,19,fz+35.7,44,2.4);
  for(let x=fx-60;x<fx+64;x+=8){
    box(x,10,fz-34.55,5,3,.08,C.glass);
    box(x,18.8,fz,3,.08,1,C.white,scene,{emissive:0xb9e5ff,emissiveIntensity:1});
  }
  for(const x of [-350,-310,-270]){
    const fixture=box(x,19.2,fz,.9,.25,2.4,C.white,scene,{emissive:0xe8f5ff,emissiveIntensity:1.1});
    fixture.castShadow=false;
    const flood=new T.SpotLight(0xddeeff,280,95,.63,.65,2);
    flood.position.set(x,18.4,fz+5);flood.target.position.set(x,0,fz+12);flood.castShadow=false;
    scene.add(flood,flood.target);floodlights.push(flood);
  }
  // ATC tower and apron structures.
  const tx=-190,tz=-105;
  box(tx,.3,tz,18,.6,18,C.concrete);
  cyl(tx,9,tz,3.7,5.4,18,C.steel,scene,8);
  cyl(tx,18.4,tz,7,6,1.2,C.roof,scene,8);
  cyl(tx,21.4,tz,6.2,6.7,5,C.glass,scene,8);
  cyl(tx,24.2,tz,7.4,7.4,.8,C.roof,scene,8);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
    for(const y of [19.15,21.15])
      beam([tx+7*Math.cos(a),y,tz+7*Math.sin(a)],
        [tx+7*Math.cos(b),y,tz+7*Math.sin(b)],.075,C.white);
    beam([tx+7*Math.cos(a),19.15,tz+7*Math.sin(a)],
      [tx+7*Math.cos(a),21.15,tz+7*Math.sin(a)],.065,C.steel);
  }
  for(const x of [-193,-190,-187]){
    box(x,21.15,tz+.4,1.8,.55,1.2,C.dark);
    box(x,21.48,tz+.4,1.65,.1,1,C.blue);
  }
  beam([tx,24.5,tz],[tx,29,tz],.17,C.steel);
  beam([tx-2,24.5,tz],[tx-2,27.5,tz],.09,C.steel);
  beam([tx+2,24.5,tz],[tx+2,26,tz],.08,C.steel);
  const beacon=mesh(new T.SphereGeometry(.5,10,8),0x56f6a6,scene,{emissive:0x28d778,emissiveIntensity:2});
  beacon.position.set(tx,29,tz);
  sign("ATC",tx,10,tz+4.7,5,1.5);
  for(const x of [-350,-335,-320])box(x,.015,-82,.25,.04,19,C.yellow);
  for(const x of [-850,-600,-350,350,600,850]){
    const side=x<0?-1:1;
    sign(String(Math.round(Math.abs(x)/100)),x,.7,side*31,5.5,2,0,scene,"#173249","#f4f7ef",true);
  }
  for(const side of [-1,1])for(const color of [0x63e777,0xff4a45]){
    const lens=mesh(new T.SphereGeometry(.38,10,8),color,scene,
      {emissive:color,emissiveIntensity:1.7});
    lens.position.set(-840,.55,side*30);
  }
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const x=-795,z=side*(25+i*2);
    box(x,.65,z,.65,.7,.8,C.dark);
    const lampColor=i<2?0xfff5de:0xff322b;
    const lamp=mesh(new T.SphereGeometry(.22,8,6),lampColor,scene,
      {emissive:lampColor,emissiveIntensity:1.6});
    lamp.position.set(x+.3,1,z);
  }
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
  for(let i=0;i<6;i++){
    const cabinet=box(-374+i*1.05,1.15,-159,.88,2.2,.55,i%2?C.blue:C.dark);
    cabinet.castShadow=false;
    for(const y of [.62,1.15,1.68])box(-374+i*1.05,y,-158.68,.63,.035,.035,C.steel).castShadow=false;
  }
  for(const x of [-275,-271]){
    const reel=cyl(x,1.4,-161,.65,.65,.34,C.dark);reel.rotation.z=Math.PI/2;
    const rim=mesh(new T.TorusGeometry(.54,.08,7,18),C.yellow);rim.position.set(x,1.4,-161);rim.rotation.y=Math.PI/2;
    beam([x,1.4,-160.7],[x+2.8,.18,-158.1],.045,C.orange);
  }
  for(const x of [-374,-370,-266,-262])for(const z of [-166,-119]){
    const cone=new T.Mesh(new T.CylinderGeometry(.035,.25,.72,8),mat(C.orange));
    cone.position.set(x,.36,z);scene.add(cone);
    cyl(x,.48,z,.18,.18,.08,C.white);
  }
  const engineStand=new T.Group();engineStand.position.set(-282,.6,-160);scene.add(engineStand);
  for(const z of [-1.3,1.3]){
    beam([-1,0,z],[1,0,z],.13,C.steel,engineStand);
    beam([-1,0,z],[0,1,z],.1,C.yellow,engineStand);
  }
  const openCowling=mesh(new T.TorusGeometry(1.05,.19,8,24),C.steel,engineStand);
  openCowling.position.set(0,1.4,0);openCowling.rotation.y=Math.PI/2;
  const armRail=new T.Group();armRail.position.set(0,.35,fz-22);scene.add(armRail);
  box(-328,.16,0,92,.22,.9,C.steel,armRail);
  const armBase=new T.Group();armRail.add(armBase);
  cyl(0,.45,0,.65,.85,.7,C.orange,armBase);
  const shoulder=new T.Group();shoulder.position.set(0,.8,0);armBase.add(shoulder);
  beam([0,0,0],[0,2.7,0],.3,C.orange,shoulder);
  cyl(0,2.7,0,.43,.43,.55,C.yellow,shoulder);
  const elbow=new T.Group();elbow.position.set(0,2.7,0);shoulder.add(elbow);
  beam([0,0,0],[1.9,.8,0],.22,C.orange,elbow);
  cyl(1.9,.8,0,.33,.33,.38,C.steel,elbow);
  beam([1.9,.8,0],[2.7,1.5,0],.12,C.white,elbow);
  for(const side of [-1,1])box(2.72,1.52,side*.15,.2,.38,.12,C.yellow,elbow);
  function vehicle(color,type){
    const g=new T.Group();scene.add(g);
    const width=type==="tug"?2.5:type==="gpu"?1.7:2.5;
    const length=type==="tug"?4:type==="gpu"?3:6;
    const chassis=mesh(new T.SphereGeometry(1,16,10),color,g);
    chassis.scale.set(length*.52,.65,width*.48);chassis.position.y=.95;
    const cab=mesh(new T.SphereGeometry(1,16,10),C.glass,g);
    cab.scale.set(type==="tug"?1.15:1.65,.72,width*.40);cab.position.set(.8,1.75,0);
    box(-length*.43,1.35,0,.12,.33,width*.76,C.dark,g);
    box(length*.45,.8,0,.12,.35,width*.78,C.dark,g);
    for(const x of [-length*.32,length*.30])for(const z of [-width*.46,width*.46]){
      const tyre=new T.Mesh(new T.TorusGeometry(.43,.17,7,12),mat(C.dark));
      tyre.rotation.y=Math.PI/2;tyre.position.set(x,.50,z);g.add(tyre);
      const hub=new T.Mesh(new T.CylinderGeometry(.16,.16,.38,8),mat(C.steel));
      hub.rotation.x=Math.PI/2;hub.position.set(x,.5,z);g.add(hub);
    }
    for(const z of [-.63,.63]){
      const lamp=mesh(new T.SphereGeometry(.16,8,6),0xffefbd,g,
        {emissive:0xffce78,emissiveIntensity:1.2});
      lamp.position.set(length*.49,1,z);
    }
    if(type==="tug"){
      beam([-length*.55,.7,0],[-length*.95,.4,0],.14,C.steel,g);
      beam([-length*.95,.4,0],[-length*1.10,.4,0],.10,C.yellow,g);
    }
    if(type==="fuel"){
      const tank=cyl(-1.25,1.75,0,.88,.88,3.4,C.white,g,18);tank.rotation.z=Math.PI/2;
      for(const z of [-.55,.55])beam([-2.75,1.1,z],[-2.75,2.75,z],.06,C.steel,g);
      const hose=cyl(-2.85,1.45,.73,.15,.15,.3,C.dark,g,10);hose.rotation.x=Math.PI/2;
      beam([-2.85,1.6,.85],[-2.15,.8,.9],.045,C.dark,g);
    }
    if(type==="stairs")for(let i=0;i<5;i++)box(-2+i*.6,1+i*.45,0,.65,.45,2,C.white,g);
    if(type==="gpu"){
      box(-.6,1.1,0,1.4,.65,1.05,C.blue,g);
      for(let i=0;i<5;i++)box(-1.27,1.1,-.38+i*.19,.05,.43,.035,C.dark,g);
      cyl(-1.4,1.3,.92,.25,.25,.3,C.dark,g,12).rotation.x=Math.PI/2;
      beam([-1.45,1.3,1.1],[-.7,.35,1.3],.045,C.yellow,g);
    }
    const beacon=new T.Mesh(new T.SphereGeometry(.18,8,6),
      new T.MeshBasicMaterial({color:type==="follow"?0x5bceff:0xffb629,toneMapped:false}));
    beacon.position.set(0,2.43,0);g.add(beacon);g.userData.beacon=beacon;g.userData.vehicleType=type;
    batchStatic(g);return g;
  }
  const tug=vehicle(C.yellow,"tug");tug.visible=false;
  const vehicles=[vehicle(C.orange,"fuel"),vehicle(C.yellow,"follow"),vehicle(C.white,"stairs"),
    vehicle(C.orange,"gpu")];
  vehicles.forEach((g,i)=>g.position.set(-230+i*12,0,-72));
  const crew=[];
  for(let i=0;i<9;i++){
    const g=new T.Group();scene.add(g);
    cyl(0,1.15,0,.25,.37,.78,i%2?C.orange:C.yellow,g,8);
    const arms=[];
    for(const side of [-1,1]){
      beam([0,1.35,side*.17],[0,.95,side*.17],.035,C.white,g);
      const arm=new T.Group();arm.position.set(.03,1.38,side*.28);g.add(arm);
      beam([0,0,0],[.03,-.56,0],.09,C.orange,arm);
      cyl(.03,-.56,0,.105,.105,.12,0xd4ad8e,arm,7);
      const fist=mesh(new T.SphereGeometry(.12,7,6),0xd4ad8e,arm);fist.position.set(.03,-.62,0);
      arms.push({arm,side});
    }
    const head=mesh(new T.SphereGeometry(.2,10,8),0xd6a680,g);head.position.y=1.68;
    const hat=mesh(new T.SphereGeometry(.24,10,6),C.yellow,g);hat.position.set(0,1.82,0);hat.scale.set(1,.43,1);
    const legs=[];
    for(const x of [-.14,.14]){
      const hip=new T.Group();hip.position.set(x,.76,0);g.add(hip);
      beam([0,0,0],[0,-.58,0],.11,C.dark,hip);
      beam([0,-.58,0],[.1,-.72,.02],.10,C.steel,hip);legs.push(hip);
    }
    crew.push({g,arms,legs,index:i});
  }
  // Schematic BLR-inspired public-airport campus; dimensions and siting are illustrative.
  const airportLocations=[
    {id:"airport-overview",label:"Airport Overview",x:0,z:240,radius:2450},
    {id:"terminal-1",label:"Terminal 1",x:-155,z:235,markerY:15,radius:370},
    {id:"terminal-2",label:"Terminal 2",x:205,z:334,markerY:15,radius:440},
    {id:"runway-1",label:"Runway 1 · 09L/27R",x:0,z:0,radius:1050},
    {id:"runway-2",label:"Runway 2 · 09R/27L",x:0,z:650,radius:1050},
    {id:"taxiways",label:"Taxiways",x:0,z:435,radius:700},
    {id:"aircraft-parking",label:"Aircraft Parking",x:-35,z:118,radius:420},
    {id:"control-tower",label:"Control Tower",x:-190,z:-105,markerY:31,radius:145},
    {id:"maintenance-hangars",label:"Maintenance Hangars",x:-310,z:-143,markerY:24,radius:190},
    {id:"cargo-terminal",label:"Cargo Terminal",x:545,z:160,markerY:20,radius:340},
    {id:"airport-vehicles",label:"Airport Vehicles",x:-10,z:52,radius:360},
    {id:"environment-settings",label:"Environment Settings",x:0,z:240,radius:700},
    {id:"camera-settings",label:"Camera Settings",x:0,z:240,radius:520}
  ];
  const airportMarkers=[],boardingBridges=[];
  const asphaltMat=mat(0x3b4144,{roughness:.92});
  const apronMat=surfaceMats.get(C.concrete);
  const glassMat=mat(0x31535b,{metalness:.32,roughness:.24,transparent:true,opacity:.88});
  const roofGardenMat=mat(0x526d46,{roughness:.94});
  const runwayLights=[];
  const addAirportRunway=(z,label,offset)=>{
    box(0,-.17,z,1900,.24,42,C.asphalt).castShadow=false;
    box(0,-.28,z,1940,.06,58,C.concrete).castShadow=false;
    for(const side of [-1,1])box(0,-.115,z+side*22,1880,.018,.22,C.white).castShadow=false;
    for(let x=-850;x<=850;x+=44)box(x,-.103,z,21,.018,.65,C.white).castShadow=false;
    for(const end of [-1,1]){
      for(let i=0;i<10;i++)box(end*900,-.10,z+(i-4.5)*2.8,20,.02,1.35,C.white).castShadow=false;
      sign(end<0?label.split("/")[0]:label.split("/")[1],end*870,.02,z,16,9,
        end<0?-Math.PI/2:Math.PI/2,scene,"#303b49","#ffffff",true);
    }
    const edgeLights=new T.InstancedMesh(new T.SphereGeometry(.32,5,4),
      mat(0xe4f0ff,{emissive:0x9bbdff,emissiveIntensity:1.6}),160);
    let count=0;
    for(let x=-900;x<=900;x+=24)for(const side of [-1,1]){
      tmp.position.set(x,.22,z+side*25);tmp.scale.set(1,1,1);tmp.updateMatrix();
      edgeLights.setMatrixAt(count++,tmp.matrix);
    }
    edgeLights.count=count;scene.add(edgeLights);runwayLights.push(edgeLights);
    sign("BLR  /  "+label,0,.03,z+34,72,5,0,scene,"#153042","#eff7e7",true);
  };
  addAirportRunway(0,"09L/27R",0);
  addAirportRunway(650,"09R/27L",1);
  // Parallel taxi spines, connecting links and runway holding markings.
  for(const z of [78,285,520,572]){
    box(0,-.19,z,1740,.18,21,C.asphalt).castShadow=false;
    for(const side of [-1,1])box(0,-.085,z+side*10,1700,.018,.2,C.yellow).castShadow=false;
    for(let x=-840;x<=840;x+=92)box(x,-.07,z,.55,.018,.55,C.yellow).castShadow=false;
  }
  for(const x of [-760,-420,0,420,760]){
    const z1=x===0?78:78,z2=x===0?572:520;
    box(x,-.19,(z1+z2)/2,19,.18,z2-z1,C.asphalt).castShadow=false;
    box(x-9,-.08,(z1+z2)/2,.18,.018,z2-z1,C.yellow).castShadow=false;
    box(x+9,-.08,(z1+z2)/2,.18,.018,z2-z1,C.yellow).castShadow=false;
  }
  // Terminal aprons and access roads.
  box(0,-.34,183,760,.12,175,C.concrete).castShadow=false;
  box(0,-.33,335,700,.12,168,C.concrete).castShadow=false;
  box(0,-.16,-800,2450,.22,26,asphaltMat).castShadow=false;
  box(0,-.04,-800,2400,.025,.35,C.yellow).castShadow=false;
  box(0,-.16,900,2450,.22,22,asphaltMat).castShadow=false;
  box(0,-.04,900,2400,.025,.35,C.yellow).castShadow=false;
  box(0,-.17,-475,1120,.22,20,asphaltMat).castShadow=false;
  box(0,-.17,-690,1120,.22,20,asphaltMat).castShadow=false;
  for(const x of [-520,520]){
    box(x,-.17,-582,18,.22,230,asphaltMat).castShadow=false;
    for(const z of [-690,-475])box(x,-.04,z,18,.025,.28,C.yellow).castShadow=false;
  }
  // Terminal structures use layered glazed halls and planted roof gardens.
  function terminal(centerX,centerZ,width,depth,name,accent){
    box(centerX,-.12,centerZ,width+16,.24,depth+16,C.concrete).castShadow=false;
    box(centerX,2.4,centerZ,width,4.8,depth,glassMat);
    box(centerX,5.1,centerZ,width+10,.65,depth+8,accent);
    box(centerX,7.2,centerZ,width+7,3.8,depth+6,glassMat);
    box(centerX,9.25,centerZ,width+14,.5,depth+12,0x293d3b);
    box(centerX,9.55,centerZ,width+11,.12,depth+9,roofGardenMat);
    const facadeMaterial=0x34464c;
    for(const side of [-1,1]){
      const facadeZ=centerZ+side*(depth*.5+3.1);
      for(let x=centerX-width*.48;x<=centerX+width*.48;x+=10)
        box(x,4.6,facadeZ,.16,8.5,.22,facadeMaterial).castShadow=false;
      for(const y of [1.3,3.4,5.5,7.6])
        box(centerX,y,facadeZ,width,.14,.24,facadeMaterial).castShadow=false;
    }
    for(const side of [-1,1]){
      const facadeX=centerX+side*(width*.5+3.1);
      for(let z=centerZ-depth*.46;z<=centerZ+depth*.46;z+=9)
        box(facadeX,4.6,z,.22,8.5,.16,facadeMaterial).castShadow=false;
      for(const y of [1.3,3.4,5.5,7.6])
        box(facadeX,y,centerZ,.24,.14,depth,facadeMaterial).castShadow=false;
    }
    for(const x of [-.42,-.22,0,.22,.42]){
      const xx=centerX+x*width;
      box(xx,4.5,centerZ,1.6,8.7,depth-8,0x4c7370).castShadow=false;
      box(xx,10.05,centerZ,Math.max(4,width*.08),.18,depth-14,0x617b50).castShadow=false;
    }
    for(let i=0;i<7;i++){
      const gateX=centerX-width*.39+i*width*.13;
      const gateZ=centerZ-depth*.5-23;
      box(gateX,.08,gateZ,28,.12,35,C.concrete).castShadow=false;
      box(gateX,.025,gateZ-13,.25,.04,24,C.yellow).castShadow=false;
      box(gateX,.18,gateZ-12,5,.3,7,C.white);
      box(gateX,.13,gateZ-28,16,.22,2.2,C.steel);
      box(gateX,.8,gateZ-28,14,1.3,1.8,C.blue);
      beam([gateX,.2,gateZ-26],[gateX,.65,gateZ-18],.65,C.steel);
      if(i===2||i===5){
        const facadeZ=centerZ-depth*.5;
        const bridge=new T.Group();bridge.position.set(gateX,0,facadeZ-6);scene.add(bridge);
        box(0,4.7,0,5,3.2,12,C.glass,bridge);
        const telescoping=new T.Group();telescoping.position.set(0,4.7,-12);bridge.add(telescoping);
        box(0,0,-6,5,3.2,12,C.glass,telescoping);
        box(0,-2.4,-7,1.2,.25,1.2,C.steel,telescoping);
        boardingBridges.push({bridge,telescoping,phase:i+centerX*.01});
      }
    }
    sign(name+"  ·  BLR",centerX,12.5,centerZ+depth*.5+1,Math.min(width*.55,100),6);
  }
  terminal(-155,235,250,74,"TERMINAL 1",0x6e6753);
  terminal(205,334,290,86,"TERMINAL 2",0x6b776b);
  // Landscaped roof gardens and campus tree belts are instanced for low draw-call cost.
  const treeTrunkGeo=new T.CylinderGeometry(.28,.48,5,5);
  const treeCanopyGeo=new T.SphereGeometry(2.8,7,5);
  const trunkInstances=new T.InstancedMesh(treeTrunkGeo,mat(0x604733),108);
  const canopyInstances=new T.InstancedMesh(treeCanopyGeo,mat(0x426b4c,{roughness:.96}),108);
  let treeCount=0;
  for(let i=0;i<54;i++){
    const x=-940+(i*137)%1880,z=i%2?108:432;
    tmp.position.set(x,2.5,z);tmp.scale.set(1,1,1);tmp.updateMatrix();trunkInstances.setMatrixAt(treeCount,tmp.matrix);
    tmp.position.set(x,6,z);tmp.scale.set(1,1,1);tmp.updateMatrix();canopyInstances.setMatrixAt(treeCount,tmp.matrix);
    treeCount++;
  }
  for(let i=0;i<54;i++){
    const terminalInfo=i<27?[-155,235,250,74]:[205,334,290,86];
    const idx=i%27,x=terminalInfo[0]-terminalInfo[2]*.42+(idx*23%(terminalInfo[2]*.84));
    const z=terminalInfo[1]-terminalInfo[3]*.35+(idx%5)*terminalInfo[3]*.17;
    tmp.position.set(x,10.5,z);tmp.scale.set(.4,.4,.4);tmp.updateMatrix();canopyInstances.setMatrixAt(treeCount,tmp.matrix);
    treeCount++;
  }
  trunkInstances.count=54;canopyInstances.count=treeCount;scene.add(trunkInstances,canopyInstances);
  // Passenger car parks, entry forecourt, service/cargo campus and MRO signage.
  box(0,-.32,-586,940,.18,250,C.concrete).castShadow=false;
  for(let row=0;row<8;row++){
    const z=-485-row*27;
    box(0,-.19,z,900,.03,1,C.white).castShadow=false;
    for(let col=0;col<24;col++){
      const x=-425+col*37;
      box(x,-.16,z-10,1,.025,15,C.white).castShadow=false;
    }
  }
  box(0,.15,-765,180,.3,30,C.steel);
  for(const x of [-82,-41,0,41,82])box(x,3.4,-765,2,6,2,C.orange);
  sign("KEMPEGOWDA INTERNATIONAL AIRPORT",0,6,-782,128,8,Math.PI,scene,"#173249","#f3daaa");
  box(545,-.12,142,190,.24,115,C.concrete).castShadow=false;
  box(545,8,160,168,16,80,C.steel);
  box(545,16.3,160,176,.65,88,C.roof);
  box(545,5,118,170,7,1.2,glassMat);
  for(let x=470;x<=620;x+=25)box(x,10,160,.8,15,82,C.white);
  sign("BLR  /  CARGO",545,17,205,80,5);
  box(-365,-.12,-135,138,.24,82,C.concrete).castShadow=false;
  sign("CIVIL MRO  /  HANGARS",fx,22,fz+37,76,4);
  // Low-profile apron lighting; only the existing runway/beacon lights animate at night.
  const terminalLights=[];
  for(const x of [-310,-120,70,260,450]){
    const mast=box(x,9,65,.65,18,.65,C.steel);mast.castShadow=false;
    const head=box(x,18.3,65,4,.65,1.3,C.white,scene,
      {emissive:0xffe7b0,emissiveIntensity:.3});
    head.castShadow=false;terminalLights.push(head);
  }
  // Location marker meshes remain individually raycastable (not merged into static batches).
  for(const location of airportLocations){
    if(location.id.endsWith("settings"))continue;
    const marker=new T.Mesh(new T.SphereGeometry(1.8,8,6),
      new T.MeshStandardMaterial({color:0xe5a00d,emissive:0x8c5300,emissiveIntensity:.8,
        roughness:.34,metalness:.18}));
    marker.position.set(location.x,location.markerY||2.8,location.z);marker.userData.airportLocationId=location.id;
    marker.castShadow=false;marker.receiveShadow=false;scene.add(marker);airportMarkers.push(marker);
    const ring=new T.Mesh(new T.TorusGeometry(4.2,.22,5,16),
      new T.MeshBasicMaterial({color:0xf5bd4b,transparent:true,opacity:.72}));
    ring.rotation.x=Math.PI/2;ring.position.set(location.x,.2,location.z);ring.userData.airportLocationId=location.id;
    scene.add(ring);airportMarkers.push(ring);
  }
  // Batch stationary meshes by material and shadow flags to reduce draw calls.
  function batchStatic(parent=scene){
    const groups=new Map();
    for(const obj of [...parent.children]){
      if(!obj.isMesh||obj.isInstancedMesh||obj===beacon||obj.userData.airportLocationId)continue;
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
    const [len,span,r,engineCount]=dims[kind],rotors=[],tilts=[],flaps=[],nav=[],glows=[];
    const civilPalette={Airliner:0xd7e5ee,Trainer:0xf0eee3,Prop:0xe1e9e4,
      Evtol:0xdde9ee,Cargo:0xcdd7df},paint=civilPalette[kind]||C.white;
    const alloyBase=surfaceMats.get(C.white);
    const fuselageMaterial=alloyBase.clone();fuselageMaterial.color.setHex(paint);
    fuselageMaterial.metalness=.72;fuselageMaterial.roughness=.29;fuselageMaterial.bumpScale=.026;
    const wingMaterial=alloyBase.clone();wingMaterial.color.setHex(paint);
    wingMaterial.metalness=.28;wingMaterial.roughness=.45;wingMaterial.bumpScale=.022;
    const ownedMaterials=[fuselageMaterial,wingMaterial],ownedTextures=[];
    const loft=(length,radius,color,parent,x,y,z,detail=24)=>{
      const profile=[[.04,-.5],[.44,-.47],[.78,-.36],[.96,-.2],[1,-.04],
        [.94,.16],[.78,.34],[.48,.46],[.05,.5]].map(([q,t])=>new T.Vector2(q*radius,t*length));
      const shape=new T.LatheGeometry(profile,detail);shape.rotateZ(-Math.PI/2);
      const part=mesh(shape,color,parent);part.position.set(x,y,z);return part;
    };
    // A ring loft keeps the nose and tail tapered and rounded at scale.
    const fuselage=loft(len,r,paint,g,0,0,0,32);fuselage.material=fuselageMaterial;
    const clear=new T.MeshStandardMaterial({color:0x17394d,metalness:.34,roughness:.19,
      transparent:true,opacity:.88,envMapIntensity:1.3});
    ownedMaterials.push(clear);
    const windshield=new T.Mesh(new T.SphereGeometry(1,24,16),clear);
    windshield.scale.set(len*.105,r*.42,r*.74);windshield.position.set(len*.327,r*.48,0);
    windshield.castShadow=false;g.add(windshield);
    for(const side of [-1,1]){
      const edge=beam([len*.235,r*.53,side*r*.44],[len*.43,r*.28,side*r*.25],.045,C.steel,g);
      edge.castShadow=false;
      for(let j=0;j<7;j++){
        const x=len*.17-j*len*.075;
        const wx=box(x,r*.18,side*(r*.86),len*.035,r*.2,.055,C.glass,g);
        wx.castShadow=false;
      }
      // Slim livery bands follow the curved fuselage section.
      for(const [x,color] of [[-.24*len,0x2b7aa5],[-.20*len,0xecb844]]){
        const stripe=mesh(new T.TorusGeometry(r*.85,.035,5,28),color,g);
        stripe.position.set(x,0,0);stripe.rotation.y=Math.PI/2;stripe.castShadow=false;
      }
    }
    function wing(points,y,thick,color,parent=g){
      const verts=[],idx=[],n=points.length;
      for(const yy of [y-thick/2,y+thick/2])for(const [x,z] of points)verts.push(x,yy,z);
      for(let i=1;i<n-1;i++)idx.push(0,i+1,i,n,n+i,n+i+1);
      for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,j,n+j,i,n+j,n+i)}
      const geo=new T.BufferGeometry();geo.setIndex(idx);
      geo.setAttribute("position",new T.Float32BufferAttribute(verts,3));geo.computeVertexNormals();
      const part=mesh(geo,color,parent,{side:T.DoubleSide});
      if(color===paint)part.material=wingMaterial;
      return part;
    }
    const wingY=kind==="Prop"?r*.84:kind==="Cargo"?r*.16:0;
    const sweep=kind==="Trainer"?.30:kind==="Evtol"?.20:.14;
    for(const side of [-1,1]){
      wing([[len*.15,side*r*.36],[-len*.22,side*r*.34],
        [-len*(.41-sweep*.35),side*span*.49],[-len*(.31-sweep*.35),side*span*.49]],wingY,r*.075,paint);
      const flap=new T.Group();g.add(flap);flap.position.set(-len*.20,wingY,side*span*.25);
      wing([[len*.012,0],[-len*.19,0],[-len*.24,side*span*.19],[-len*.045,side*span*.19]],
        .045,.035,C.steel,flap);flaps.push(flap);
      const aileron=new T.Group();g.add(aileron);aileron.position.set(-len*.24,wingY,side*span*.35);
      wing([[len*.018,0],[-len*.10,0],[-len*.20,side*span*.13],[-len*.055,side*span*.13]],
        .05,.027,0x334c60,aileron);
      aileron.userData.side=side;aileron.userData.aileron=true;flaps.push(aileron);
      // Small upturned tip fences and flap-track fairings.
      beam([-len*.33,wingY,side*span*.49],[-len*.35,wingY+r*.72,side*span*.51],.105,C.steel,g);
      for(let j=0;j<3;j++){
        const fx=-len*(.04+j*.067),fz=side*(span*.28+j*span*.035);
        beam([fx,wingY-.05,fz],[fx-len*.11,wingY-.27,fz],.12,C.steel,g);
      }
      const redGreen=side<0?0xe3343f:0x47e48a;
      const tip=new T.Mesh(new T.SphereGeometry(.17,8,6),
        new T.MeshBasicMaterial({color:redGreen,toneMapped:false}));
      tip.position.set(-len*.30,wingY+.09,side*span*.49);g.add(tip);nav.push(tip);
    }
    // Horizontal tailplanes and a shaped fin replace the solid block tail.
    wing([[-len*.31,0],[-len*.46,0],[-len*.48,-span*.16],[-len*.39,-span*.16]],
      kind==="Cargo"?r*1.82:r*.62,r*.055,C.blue);
    wing([[-len*.31,0],[-len*.46,0],[-len*.48,span*.16],[-len*.39,span*.16]],
      kind==="Cargo"?r*1.82:r*.62,r*.055,C.blue);
    const finShape=new T.Shape();finShape.moveTo(-len*.46,0);finShape.lineTo(-len*.43,r*2.25);
    finShape.lineTo(-len*.30,r*1.75);finShape.lineTo(-len*.25,r*.35);finShape.lineTo(-len*.29,0);
    const finGeo=new T.ExtrudeGeometry(finShape,{depth:.13,bevelEnabled:true,bevelSegments:2,
      steps:1,bevelSize:.045,bevelThickness:.035});finGeo.translate(0,0,-.065);
    mesh(finGeo,C.blue,g);
    // Cowlings, seven-blade compressor fans, spinner hubs and exhaust rings.
    const engineSides=kind==="Trainer"?[0]:kind==="Cargo"?[-.38,-.19,.19,.38]:[-.34,.34];
    for(let i=0;i<engineCount;i++){
      if(kind==="Evtol"){
        const side=i%2?1:-1,outer=i>=2;
        const tilt=new T.Group();tilt.position.set(outer?-len*.25:len*.23,r*.82,side*span*(outer?.39:.36));
        g.add(tilt);tilts.push(tilt);
        const rotor=new T.Group();tilt.add(rotor);
        const hub=new T.Mesh(new T.SphereGeometry(r*.25,12,8),mat(C.steel));rotor.add(hub);
        for(let j=0;j<4;j++){
          const blade=box(r*1.15,0,0,r*2.45,.085,r*.20,C.dark,rotor);
          blade.rotation.y=j*Math.PI/2+.18;
        }
        rotor.userData.axis="y";rotors.push(rotor);continue;
      }
      const z=engineSides[i]*span,engineR=kind==="Trainer"?r*.34:r*.46,
        engineLen=kind==="Cargo"?len*.14:len*.13,engineX=len*.055,engineY=-r*.35;
      const nacelle=loft(engineLen,engineR,C.steel,g,engineX,engineY,z,20);
      const cowling=mesh(new T.TorusGeometry(engineR*.91,.075,7,24),paint,g);
      cowling.material=wingMaterial;
      cowling.position.set(engineX+engineLen*.19,engineY,z);cowling.rotation.y=Math.PI/2;
      const fan=new T.Group();fan.position.set(engineX+engineLen*.21,engineY,z);g.add(fan);
      const hub=mesh(new T.SphereGeometry(engineR*.23,12,8),C.white,fan);
      hub.scale.set(1,1,1);
      for(let j=0;j<7;j++){
        const blade=box(0,engineR*.58,0,.055,engineR*1.08,.045,C.dark,fan);
        blade.rotation.x=j*Math.PI*2/7;
      }
      fan.userData.axis="x";rotors.push(fan);
      const exhaust=mesh(new T.TorusGeometry(engineR*.72,.11,7,20),0xff8d48,g,
        {emissive:0xff5a25,emissiveIntensity:1.1,transparent:true,opacity:.66});
      exhaust.position.set(engineX-engineLen*.48,engineY,z);exhaust.rotation.y=Math.PI/2;
      const core=mesh(new T.SphereGeometry(engineR*.47,12,8),0xff812e,g,
        {emissive:0xff3d10,emissiveIntensity:1.8,transparent:true,opacity:.42});
      core.scale.set(.23,1,1);core.position.set(engineX-engineLen*.57,engineY,z);
      glows.push(exhaust,core);
    }
    const gear=new T.Group();g.add(gear);
    const wheelMat=mat(C.dark),hubMat=mat(C.white);
    const gearPoints=[[len*.30,0],[-len*.14,-span*.105],[-len*.14,span*.105]];
    gearPoints.forEach(([x,z],i)=>{
      const radius=kind==="Cargo"?.47:kind==="Airliner"?.38:.25, strutY=i===0?1.15:1.4;
      beam([x,-r*.42,z],[x-.05,-strutY,z],.11,C.steel,gear);
      beam([x-.05,-strutY,z],[x-.13,-strutY-.22,z],.07,C.white,gear);
      const count=i===0?1:2;
      for(let j=0;j<count;j++){
        const zz=z+(j-(count-1)/2)*radius*1.65;
        const wheel=new T.Mesh(new T.TorusGeometry(radius*.72,radius*.28,8,16),wheelMat);
        wheel.rotation.y=Math.PI/2;wheel.position.set(x-.13,-strutY-.26,zz);gear.add(wheel);
        const hub=new T.Mesh(new T.CylinderGeometry(radius*.20,radius*.20,.06,10),hubMat);
        hub.rotation.x=Math.PI/2;hub.position.set(x-.13,-strutY-.26,zz);gear.add(hub);
      }
    });
    const pitot=beam([len*.36,-r*.11,span*.46],[len*.59,-r*.11,span*.46],.035,C.white,g);
    pitot.castShadow=false;
    beam([-len*.18,r*.85,0],[-len*.19,r*1.42,0],.055,C.steel,g);
    const tailLamp=new T.Mesh(new T.SphereGeometry(.15,8,6),
      new T.MeshBasicMaterial({color:0xe8f7ff,toneMapped:false}));tailLamp.position.set(-len*.49,.1,0);
    g.add(tailLamp);tailLamp.userData.strobe=true;nav.push(tailLamp);
    if(kind!=="Prop"&&kind!=="Evtol"){
      const logoCanvas=document.createElement("canvas");logoCanvas.width=512;logoCanvas.height=96;
      const ctx=logoCanvas.getContext("2d");ctx.fillStyle="#163853";ctx.font="bold 37px sans-serif";
      ctx.fillText("AEROLAB   "+kind.toUpperCase(),12,61);
      const logoTex=new T.CanvasTexture(logoCanvas);logoTex.colorSpace=T.SRGBColorSpace;
      ownedTextures.push(logoTex);
      const decal=new T.Mesh(new T.PlaneGeometry(len*.28,.75),
        new T.MeshBasicMaterial({map:logoTex,transparent:true,side:T.DoubleSide,toneMapped:false}));
      ownedMaterials.push(decal.material);
      decal.position.set(-len*.16,r*.57,r*.82);g.add(decal);
      const opposite=decal.clone();opposite.position.z=-r*.82;opposite.rotation.y=Math.PI;g.add(opposite);
    }
    batchStatic(g);
    g.userData.rotors=rotors;g.userData.tilts=tilts;g.userData.gear=gear;
    g.userData.flaps=flaps;g.userData.nav=nav;g.userData.glows=glows;
    g.userData.ownedMaterials=ownedMaterials;g.userData.ownedTextures=ownedTextures;return g;
  }
  const demoAircraft=[
    {group:createAircraft("Airliner"),phase:0},
    {group:createAircraft("Airliner"),phase:Math.PI}
  ];
  demoAircraft.forEach(({group})=>{group.userData.airportDemonstration=true;group.position.y=1.55});
  const defaultQuality={low:{ratio:.8,shadows:false},medium:{ratio:1,shadows:true},high:{ratio:1.35,shadows:true}};
  function setQuality(level){
    const setting=defaultQuality[level]||defaultQuality.medium;
    renderer.shadowMap.enabled=setting.shadows;
    sun.shadow.mapSize.set(level==="high"?1536:1024,level==="high"?1536:1024);
    sun.shadow.needsUpdate=true;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,setting.ratio));
    return level in defaultQuality?level:"medium";
  }
  let craneX=fx,dayLevel=1,duskLevel=0,nightLevel=0;
  const fogDay=new T.Color(0xc3d0d6),fogDusk=new T.Color(0xc5a080),fogNight=new T.Color(0x17212b);
  function update(t,lighting,aircraft,craneRunning=true,dt=1/60){
    const targetNight=lighting==="Night"?1:0,targetDusk=lighting==="Dusk"?1:0,
      rate=1-Math.exp(-Math.max(0,dt)*1.8);
    nightLevel+= (targetNight-nightLevel)*rate;duskLevel+=(targetDusk-duskLevel)*rate;
    dayLevel=1-nightLevel-duskLevel;
    sun.intensity=dayLevel*2.65+duskLevel*1.15+nightLevel*.12;
    hemi.intensity=dayLevel*1.18+duskLevel*.78+nightLevel*.35;
    sun.color.set(0xfff0d1).lerp(new T.Color(0xffa969),duskLevel)
      .lerp(new T.Color(0x7487b5),nightLevel);
    sun.position.set(-280,dayLevel*235+duskLevel*105+nightLevel*42,165);
    scene.fog.color.copy(fogDay).lerp(fogDusk,duskLevel).lerp(fogNight,nightLevel);
    scene.fog.density=dayLevel*.00010+duskLevel*.00028+nightLevel*.00008;
    sky.position.copy(camera.position);
    sky.material.uniforms.uSun.value.copy(sun.position).normalize();
    sky.material.uniforms.uDusk.value=duskLevel;sky.material.uniforms.uNight.value=nightLevel;
    for(const light of floodlights)light.intensity=60+dayLevel*25+duskLevel*210+nightLevel*430;
    for(const light of terminalLights)light.material.emissiveIntensity=.08+nightLevel*1.8+duskLevel*.65;
    for(const lights of runwayLights)lights.material.emissiveIntensity=.45+nightLevel*2.2+duskLevel*1.1;
    for(const [name,obj] of Object.entries(glowGroups))
      obj.material.opacity=nightLevel*.8+duskLevel*.48+dayLevel*.18;
    if(craneRunning)craneX=fx+52*Math.sin(t*.22);
    gantry.position.set(craneX,17,fz);
    armBase.position.x=-328+Math.sin(t*.38)*24;
    shoulder.rotation.z=Math.sin(t*1.25)*.36;elbow.rotation.z=Math.cos(t*.9)*.52;
    armRail.position.x=18*Math.sin(t*.2);
    radar.rotation.y=t*.8;sock.rotation.y=t*.15;
    beacon.visible=Math.sin(t*4)>0;
    beacon.material.emissiveIntensity=nightLevel*3+duskLevel*1.8+.7;
    for(const v of vehicles)v.userData.beacon.visible=Math.sin(t*6+(v.userData.vehicleType==="follow"?Math.PI:0))>-.15;
    vehicles.forEach((v,i)=>{
      const phase=t*.018+i*Math.PI/2;
      v.position.set(-15+Math.cos(phase)*248,0,118+Math.sin(phase)*20);
      v.rotation.y=-Math.atan2(Math.cos(phase)*20,-Math.sin(phase)*248);
    });
    boardingBridges.forEach(({bridge,telescoping,phase})=>{
      telescoping.position.z=-12+Math.sin(t*.34+phase)*1.25;
      telescoping.rotation.y=Math.sin(t*.34+phase)*.045;
      bridge.visible=true;
    });
    tug.userData.beacon.visible=tug.visible&&Math.sin(t*7)>-.1;
    crew.forEach(({g,legs,arms,index})=>{
      const bay=index%3,step=t*.9+index*1.8;
      g.position.set(bayX[bay]+Math.sin(step*.35)*12,0,fz+Math.cos(step*.35)*22);
      g.rotation.y=step*.35;legs[0].rotation.z=Math.sin(step*5)*.45;legs[1].rotation.z=-Math.sin(step*5)*.45;
      arms.forEach(({arm,side})=>{arm.rotation.z=side*(Math.sin(t*1.4+index)>-.3?-.95:Math.sin(step*3)*.26)});
    });
    for(const obj of aircraft){
      for(const r of obj.userData.rotors)r.rotation[r.userData.axis||"x"]=t*38;
      for(const light of obj.userData.nav)if(light.userData.strobe)
        light.visible=Math.sin(t*10)>-.35;
      const engineOn=!!obj.userData.engineOn;
      for(const glow of obj.userData.glows)glow.visible=engineOn;
    }
    demoAircraft.forEach(({group,phase})=>{
      const p=t*.009+phase;
      group.position.set(Math.sin(p)*620,1.55,430+Math.cos(p)*88);
      group.rotation.y=-Math.atan2(-Math.sin(p)*88,Math.cos(p)*620);
      for(const rotor of group.userData.rotors)rotor.rotation[rotor.userData.axis||"x"]=t*38;
      for(const light of group.userData.nav)if(light.userData.strobe)light.visible=Math.sin(t*10)>-.35;
    });
  }
  function dispose(){
    const geometries=new Set(),materials=new Set(),textures=new Set();
    scene.traverse(obj=>{
      if(obj.geometry)geometries.add(obj.geometry);
      if(obj.material)(Array.isArray(obj.material)?obj.material:[obj.material]).forEach(material=>{
        materials.add(material);
        for(const value of Object.values(material))if(value&&value.isTexture)textures.add(value);
      });
    });
    geometries.forEach(geometry=>geometry.dispose());
    materials.forEach(material=>material.dispose());
    textures.forEach(texture=>texture.dispose());
    if(scene.environment)scene.environment.dispose();
  }
  return {scene,camera,createAircraft,update,tug,bayX,airportLocations,airportMarkers,setQuality,dispose};
}
