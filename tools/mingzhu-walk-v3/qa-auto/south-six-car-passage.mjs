import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {createCharacterFactory} from '../src/characters/characters.js';
import {railCabin,southPassengerFrame} from '../src/transit/rail-cabin.js';
import {coachDoor,coachSpacing,railRidePhase,railShift,southPassengerTrain,southTrack,southTrain} from '../src/landmarks/south/south-rail.js';

const map=JSON.parse(readFileSync(new URL('../src/assets/hefei-south-map.json',import.meta.url)));
const track=southTrack(map,x=>5.65*Math.min(1,Math.max(.57,(x-4790)*.0017),Math.max(.65,(7370-x)*.0021)));
const no=()=>{};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mark=i=>-i*coachSpacing;

test('the window uses the corresponding measured exterior car; five joints blend without a jump',t=>{
 assert.ok(track.limit>851&&track.limit<852);
 let oldError=0,oldPivotError=0,joins=0;
 for(let run=0;run<=track.limit;run+=2.5){
  for(let i=0;i<6;i++)for(const d of [0,-7,-15]){
   const z=mark(i)+d,a=track.at(run+mark(i)),p=southPassengerFrame(track.at,run,z);
   const real={x:a.x+Math.sin(a.yaw)*d,y:a.y,z:a.z+Math.cos(a.yaw)*d};
   assert.ok(distance(p.eye,real)<1e-8);
   assert.ok(Math.abs(p.eye.yaw-a.yaw)<1e-10);
   const restored={x:p.anchor.x+Math.sin(p.anchor.yaw)*z,y:p.anchor.y,z:p.anchor.z+Math.cos(p.anchor.yaw)*z};
   assert.ok(distance(restored,real)<1e-8,'keep the actual scene camera local coordinate');
   const head=track.at(run),old={x:head.x+Math.sin(head.yaw)*z,y:head.y,z:head.z+Math.cos(head.yaw)*z};
   oldError=Math.max(oldError,distance(old,real));
   if(d===0)oldPivotError=Math.max(oldPivotError,distance(old,real));
  }
  for(let i=0;i<5;i++){
   const c=mark(i)-19.89,half=1.86;
   for(const edge of [c-half,c+half]){
    const a=southPassengerFrame(track.at,run,edge-1e-5).eye,b=southPassengerFrame(track.at,run,edge+1e-5).eye;
    assert.ok(distance(a,b)<.00003&&Math.abs(a.yaw-b.yaw)<1e-8,'no window jump at the joint seam');
    joins++;
   }
  }
 }
 assert.ok(oldPivotError>4.70&&oldPivotError<4.90,'independent per-car pivots matter on these real curves');
 assert.ok(oldError>5.40&&oldError<5.50,'the mismatch is greater at the back of the last car');
 t.diagnostic(joins+' real route/connection boundary pair checks; the old common origin could miss by '+oldError.toFixed(3)+'m.');
});

function canvasFixture(t){
 // Model and walker are production Three/runtime. No native Canvas or GPU in
 // this Node test; independent screenshots cover the actual finish and view.
 const saved={document:globalThis.document,Image:globalThis.Image};
 globalThis.Image=class {width=448;decode(){return Promise.resolve();}};
 globalThis.document={createElement(type){
  assert.equal(type,'canvas');
  const canvas={}, pixels=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
  const g=new Proxy({canvas,createImageData:pixels,getImageData:(_x,_y,w,h)=>pixels(w,h),
   createRadialGradient:()=>({addColorStop:no}),createLinearGradient:()=>({addColorStop:no})},
   {get:(a,k)=>Object.hasOwn(a,k)?a[k]:no});
  canvas.getContext=()=>g;return canvas;
 }};
 t.after(()=>Object.assign(globalThis,saved));
}

const materialKit=()=>({unit:new THREE.BoxGeometry(1,1,1),panel:new THREE.PlaneGeometry(1,1),
 round:new THREE.CylinderGeometry(.5,.5,1,12),shape:new THREE.MeshStandardMaterial({vertexColors:true})});
function cabin(fullSouth,T=THREE){
 const kit=materialKit();
 const notices=[],view={limit:track.limit,pose:track.at,render(_r,camera,run,_t,door,frame){
  this.last={local:camera.position.clone(),run,door,frame};
 }};
 let scene,camera,clock=0;
 const renderer={autoClear:true,clear:no,clearDepth:no,render(s,c){scene=s;camera=c;}};
 const person=()=>({group:new THREE.Group(),rig:{thighL:new THREE.Object3D()},pose:no});
 const room=railCabin(T,kit,{name:'test'},person,{playDoorChime:no},view,{fullSouth});
 const step=(key='',dt=.05)=>room.frame(renderer,1.6,new Set(key?[key]:[]),dt,clock+=dt);
 const turn=yaw=>room.orbit((room.position[2]-yaw)/.005,0,true);
 const move=(key,axis,target)=>{
  const sign=Math.sign(target-room.position[axis]),diff=()=>sign*(target-room.position[axis]);
  let frames=0;
  while(diff()>.012&&frames++<1000)step(key,Math.min(.05,diff()/3.55));
  assert.ok(frames<1000,[key,axis,target,...room.position].join('/'));
 };
 const use=()=>room.use((title,detail)=>notices.push([title,detail]));
 const scan=()=>{
  const out={windows:0,joints:[],cab:[],doors:[],seatGeometries:new Set()};
  scene.traverse(o=>{
   if(o.name==='动车 · 夹胶车窗')out.windows++;
   if(/车贯通风挡$/.test(o.name))out.joints.push(o);
   if(/端驾驶室门/.test(o.name))out.cab.push(o);
   if(o.name==='动车 · 车门')out.doors.push(o);
   if(o.material?.userData?.finish==='coachMoquette')out.seatGeometries.add(o.geometry);
  });
  return out;
 };
 return {room,view,scan,step,turn,move,use,notices,take:()=>({scene,camera})};
}

test('normal coach keys walk from the first end to the sixth and back, sit in each and leave only at a stopped marked door',t=>{
 canvasFixture(t);
 const f=cabin(true),{room,view,step,turn,move,use,scan,notices}=f;
 t.after(()=>room.dispose());
 room.board(0,35);step();
 const model=scan();
 assert.equal(model.windows,120);assert.equal(model.joints.length,5);assert.equal(model.cab.length,2);
 assert.equal(model.seatGeometries.size,1,'all cloth pads share the existing rounded geometry');
 for(const [i,g] of model.joints.entries()){
  const floor=g.children.find(m=>m.isInstancedMesh&&m.material.userData.finish==='rubberDeck');
  const self=new THREE.Matrix4();floor.getMatrixAt(0,self);
  const m=self.elements,mid=g.position.z+m[14],half=m[10]/2;
  assert.equal(g.position.z,mark(i));
  assert.ok(mid+half>mark(i)-18.04&&mid-half<mark(i+1)+1.76,'floor overlaps both actual coach decks');
 }
 assert.equal(room.status.coaches,6);
 assert.equal(use(),0,'the original 01 opening still allows alighting');
 turn(0);move('KeyA',0,0);move('KeyW',1,1.58);
 const nose=room.position[1];assert.match(room.prompt,/驾驶室门/);assert.equal(use(),undefined);assert.match(notices.at(-1)[0],/暂未开放/);
 turn(Math.PI);
 const walked=[];
 for(let i=0;i<6;i++){
  move('KeyW',1,mark(i)-5.71);
  assert.equal(room.status.car,i);
  assert.match(room.prompt,new RegExp(String(i+1).padStart(2,'0')+' 车'));
  use();assert.match(room.status.seat,new RegExp('^0'+(i+1)+' 车'));
  use();turn(Math.PI);assert.equal(room.status.seat,null);
  walked.push(room.status.car+1);
 }
 move('KeyW',1,mark(5)+coachDoor);move('KeyA',0,-.61);
 assert.match(room.prompt,/01 或 02/);assert.equal(use(),undefined);assert.match(notices.at(-1)[0],/不办理/);
 move('KeyD',0,0);move('KeyW',1,-135.34);
 const tail=room.position[1];assert.ok(nose-tail>136);
 assert.match(room.prompt,/驾驶室门/);assert.equal(use(),undefined);
 const p=southPassengerFrame(track.at,view.last.run,view.last.local.z);
 assert.ok(distance(view.last.frame,p.anchor)<1e-9);
 assert.ok(distance(room.windowPose,p.eye)<1e-9);
 const within=room.position.slice(),speed=room.status.speed;
 room.transportView.toggle();step();assert.equal(view.last.frame,undefined,'exterior still follows the whole consist');
 room.transportView.toggle();step();assert.equal(view.last.frame,undefined,'forward track view still uses the head');
 room.transportView.toggle();assert.deepEqual(room.position,within);assert.ok(speed>0,'taken during the ordinary trip');
 turn(0);
 for(let i=5;i>=0;i--){
  move('KeyW',1,mark(i)-1.48);assert.equal(room.status.car,i);
 }
 move('KeyW',1,1.58);
 assert.ok(Math.abs(room.position[1]-nose)<.012);
 turn(Math.PI);move('KeyW',1,mark(1)+coachDoor);move('KeyA',0,-.61);
 while(!room.status.arrived||room.status.door<=.84)step();
 assert.equal(room.status.speed,0);assert.equal(room.status.run,0);assert.equal(use(),1);
 assert.deepEqual(walked,[1,2,3,4,5,6]);
 t.diagnostic('Observed both end doors, '+(nose-tail).toFixed(2)+'m each way and the six real seat groups; the 02 door released only at a stop.');
});

test('the shared regional two-car room does not gain a South-only cab or camera offset',t=>{
 canvasFixture(t);
 const {room,step,scan,view}=cabin(false);
 t.after(()=>room.dispose());
 room.board(1,35);step();
 const model=scan();
 assert.equal(room.status.car,1);
 assert.equal(room.status.coaches,undefined);
 assert.equal(model.windows,40);assert.equal(model.cab.length+model.joints.length,0);
 assert.equal(view.last.frame,undefined);
 assert.deepEqual(room.windowPose,track.at(room.status.run));
  assert.match(room.prompt,/下车到 12A/);
});

test('the six-car fixed signs share only pixel-identical Sources, retain every render object, and dispose normally',()=>{
 const saved={document:globalThis.document,Image:globalThis.Image,random:Math.random};
 function run(fullSouth,variant){
  let seed=0x837ab27c,random=0,reads=0,root,returnView,room;
  const original=new Map(),pictures=new WeakMap(),created=[],disposals=new Map();
  Math.random=()=>{random++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  globalThis.Image=class {width=448;decode(){return Promise.resolve();}};
  const occurrence=new Map();
  globalThis.document={createElement(){
   const canvas={},text=[],record={text,occurrence:0};pictures.set(canvas,record);
   const g=new Proxy({canvas,fillRect(x,y,w,h){if(!x&&!y&&w===canvas.width&&h===canvas.height)text.length=0;},
    fillText(s){text.push(s);if(text.length===2){const label=text.join('/');record.occurrence=(occurrence.get(label)??0)+1;occurrence.set(label,record.occurrence);}},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient:()=>({addColorStop:no}),createLinearGradient:()=>({addColorStop:no}),
    getImageData(_x,_y,w,h){
     if(text.length)reads++;
     if(variant==='unavailable'&&text.length)throw new Error('readback unavailable');
     const data=new Uint8ClampedArray(w*h*4).fill(255),codes=Buffer.from(text.join('/'));
     for(let i=0;i<codes.length;i++)data[i*4]=codes[i];
     if(variant==='mismatch'&&text.join('/')==='02/座'&&record.occurrence===2)data[0]^=1;
     return {data};
    }},{get:(a,k)=>Object.hasOwn(a,k)?a[k]:no});
   canvas.getContext=()=>g;return canvas;
  }};
  class Captured extends THREE.CanvasTexture{
   constructor(canvas){super(canvas);const rec=pictures.get(canvas);
    if(variant==='different key'&&rec.text.join('/')==='02/座'&&rec.occurrence===2)this.wrapT=THREE.RepeatWrapping;
    if(rec.text.length){
     original.set(this,{source:this.source,name:rec.text.join('/'),freshVersion:this.version});
     created.push(this);this.addEventListener('dispose',()=>disposals.set(this,(disposals.get(this)??0)+1));
    }
   }
  }
  const T={...THREE,CanvasTexture:Captured},kit=materialKit(),outside=[];
  const render={autoClear:true,clear:no,clearDepth:no,render(room){root=room.children[0];}};
  const world={limit:track.limit,pose:track.at,render(_r,c,run,time,door,anchor){
   outside.push([c.position.toArray(),c.quaternion.toArray(),run,door,anchor]);
  }};
  try{
   room=railCabin(T,kit,{name:'test'},()=>{const shape=Math.random();return {group:new T.Group(),rig:{thighL:new T.Object3D()},shape,pose:no};},
    {playDoorChime:no},world,{fullSouth});
   const frame=(dt=0)=>room.frame(render,1.6,new Set(),dt,50+dt);
   room.board(0,35);frame();
   const all=[];root.traverse(o=>{if(o.geometry===kit.panel&&original.has(o.material?.map))all.push(o);});
   assert.equal(all.length,fullSouth?80:26);assert.equal(all.length,created.length);
   assert.equal(new Set(all.map(o=>o.material)).size,all.length);
   assert.equal(new Set(all.map(o=>o.material.map)).size,all.length);
   assert.ok(all.every(o=>o.material.map.anisotropy===4&&o.material.map.colorSpace===THREE.SRGBColorSpace&&o.visible));
   const rows=all.map(o=>o.material.map),first=rows.map(tex=>tex.source),versions=rows.map(tex=>tex.version);
   const mismatched=rows.filter(tex=>original.get(tex).name==='02/座');
   const paintMap=()=>rows.map(tex=>[original.get(tex).name,pictures.get(tex.image).text.slice()]);
   const before=paintMap(),art=all.map(o=>[o.position.toArray(),o.quaternion.toArray(),o.scale.toArray(),o.material.id-all[0].material.id]);
   const dynamic=rows.filter(tex=>/车\/12A$/.test(original.get(tex).name));
   for(const tex of dynamic)assert.equal(tex.source,original.get(tex).source,'never share a repaintable display');
   assert.equal(dynamic.length,fullSouth?6:2);
   assert.equal(new Set(dynamic.map(tex=>tex.source)).size,dynamic.length);
   frame(30);const after=paintMap();
   for(const [i,tex] of rows.entries()){
    assert.equal(tex.source,first[i]);
    if(dynamic.includes(tex))assert.ok(tex.version>versions[i]);
    else {assert.equal(tex.version,original.get(tex).freshVersion);assert.deepEqual(after[i],before[i]);}
   }
   for(let i=0;i<3;i++){room.transportView.toggle();frame();}
   room.board(fullSouth?1:0,35);frame();
   returnView={ownSources:new Set(first).size,mismatchSources:new Set(mismatched.map(tex=>tex.source)).size,reads,art,before,after,outside,random,
    aliases:rows.filter(tex=>tex.source!==original.get(tex).source).length};
  }finally{room?.dispose();}
  assert.equal(disposals.size,created.length);
  assert.ok(created.every(tex=>disposals.get(tex)===1),'Every original map remains owned and disposed once, even when Sources are shared');
  return returnView;
 }
 try{
  const reference=run(true,'unavailable'),shared=run(true,'normal'),again=run(true,'normal'),
   mismatch=run(true,'mismatch'),filterMismatch=run(true,'different key'),regional=run(false,'normal');
  assert.equal(reference.ownSources,80);assert.equal(reference.aliases,0);
  assert.equal(shared.ownSources,19);assert.equal(shared.aliases,61);assert.equal(shared.reads,74);
  assert.deepEqual(again,shared,'a new room has the same independent allocation, art and disposal');
  assert.equal(mismatch.ownSources,20);assert.equal(mismatch.mismatchSources,2);
  assert.equal(filterMismatch.ownSources,20);assert.equal(filterMismatch.mismatchSources,2);
  assert.equal(regional.ownSources,26);assert.equal(regional.reads,0);
  for(const key of ['art','before','after','outside','random'])assert.deepEqual(shared[key],reference[key],key+' is unchanged by Source reuse');
 }finally{Object.assign(globalThis,{document:saved.document,Image:saved.Image});Math.random=saved.random;}
});

test('the second South door cannot unload in motion or at the non-station turnaround',t=>{
 canvasFixture(t);
 const {room,step,use,notices}=cabin(true);
 t.after(()=>room.dispose());
 room.board(1,35);
 while(room.status.time<62)step();
 assert.ok(room.status.speed>1&&room.status.door===0);
 assert.equal(use(),undefined);assert.match(notices.at(-1)[0],/锁定/);
 while(room.status.time<83)step();
 assert.equal(room.status.speed,0);assert.equal(room.status.run,track.limit);assert.equal(room.status.door,0);
 assert.equal(use(),undefined);assert.match(notices.at(-1)[0],/锁定/);
 while(room.status.time<119)step();
 assert.equal(room.status.run,0);assert.equal(room.status.speed,0);assert.equal(use(),1);
});

test('only completed original sky probes may supply the stationary exterior pass',()=>{
 const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8'),start=source.indexOf('function aae(renderer,scene,sky){'),
  end=source.indexOf('}function B(',start)+1;
 assert.ok(start>0&&end>start);
 let current,inside=0,lost=false;
 const renderer={properties:new WeakMap(),getContext:()=>({isContextLost:()=>lost})},scene=new THREE.Scene(),clouds=new THREE.Texture(),
  sky={material:new THREE.ShaderMaterial({uniforms:{clouds:{value:clouds},ibl:{value:0},dusk:{value:0},nightSky:{value:0},
   rainSky:{value:0},sunDirection:{value:new THREE.Vector3(0,1,0)}}})};
 const created=[];
 class Bake{
  constructor(owner){assert.equal(owner,renderer);}
  fromScene(s,_blur,_near,_far,settings){
   assert.equal(s.children.length,1);assert.equal(s.children[0].material.uniforms.ibl.value,1);
   assert.equal(s.children[0].material.uniforms.clouds.value,clouds);assert.deepEqual(settings,{size:128});
   inside++;
   const t=new THREE.WebGLCubeRenderTarget(256);t.texture.isPMREMTexture=true;
   assert.notEqual(current.preparedTexture(renderer,scene),t.texture,'no pending output is certified before fromScene returns');
   renderer.properties.set(t,{__webglFramebuffer:{}});
   renderer.properties.set(t.texture,{__webglTexture:{}});
   created.push(t);return t;
  }
 }
 const producer=new Function('Dn','I','_a','xo','Ke',source.slice(start,end)+'; return aae;')
  (THREE.Scene,THREE.Mesh,THREE.SphereGeometry,Bake,THREE.SRGBColorSpace);
 current=producer(renderer,scene,sky);
 try{
  assert.equal(current.preparedTexture(renderer,scene),null);
  current('sunny');const sunny=scene.environment;assert.equal(inside,1);
  assert.equal(current.preparedTexture(renderer,scene),sunny);assert.equal(scene.environmentIntensity,.83);
  current('sunny');assert.equal(inside,1);
  current('rain');const rain=scene.environment;assert.notEqual(rain,sunny);assert.equal(scene.environmentIntensity,.69);
  assert.equal(current.preparedTexture(renderer,scene),rain);assert.equal(inside,2);
  current('sunny');assert.equal(scene.environment,sunny);assert.equal(inside,2);
  assert.equal(current.preparedTexture({...renderer},scene),null);
  assert.equal(current.preparedTexture(renderer,new THREE.Scene()),null);
  scene.environment=rain;assert.equal(current.preparedTexture(renderer,scene),null,'not any other original bake');scene.environment=sunny;
  sunny.pmremVersion++;assert.equal(current.preparedTexture(renderer,scene),null);sunny.pmremVersion--;
  sunny.source.version++;assert.equal(current.preparedTexture(renderer,scene),null);sunny.source.version--;
  const binding=renderer.properties.get(sunny);renderer.properties.set(sunny,{__webglTexture:{}});
  assert.equal(current.preparedTexture(renderer,scene),null);renderer.properties.set(sunny,binding);
  lost=true;assert.equal(current.preparedTexture(renderer,scene),null);lost=false;
  renderer.properties=new WeakMap();assert.equal(current.preparedTexture(renderer,scene),null,'context restore invalidates old identities');
  clouds.needsUpdate=true;assert.equal(current.preparedTexture(renderer,scene),null);
  current('sunny');const regen=scene.environment;assert.notEqual(regen,sunny);assert.equal(inside,3);
  assert.equal(current.preparedTexture(renderer,scene),regen);
  regen.dispose();assert.equal(current.preparedTexture(renderer,scene),null);assert.equal(scene.environment,regen,'proof loss never alters lighting');
  clouds.needsUpdate=true;current('sunny');assert.equal(inside,4);
  const keep=scene.environment;assert.equal(current.preparedTexture(renderer,scene),keep);
  created.at(-1).dispose();assert.equal(current.preparedTexture(renderer,scene),null);assert.equal(scene.environment,keep);
 }finally{for(const t of created)t.dispose();sky.material.dispose();clouds.dispose();}
});

test('the parked South room only scissors provably overpainted exterior border pixels',t=>{
 canvasFixture(t);
 const kit=materialKit(),city=new THREE.Scene(),outsideCamera=new THREE.PerspectiveCamera(),
  outerMesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial());
 city.add(outerMesh);
 t.after(()=>{outerMesh.geometry.dispose();outerMesh.material.dispose();});
 const W=576,H=360,original=[3,5,22,12],clearState={rect:original,physical:original,test:false},log=[];
 let scissor=original,physical=original,testScissor=false,w=W,h=H,dpr=1,target=null,viewportX=0,roomScene,frameCamera,
  outerThrow=false,askCrop=false,preparedSky=null,rawEnable=false,rawMissing=false,deviceWidth=0;
 const gl={SCISSOR_TEST:3089,SCISSOR_BOX:3088,get drawingBufferWidth(){return w+deviceWidth;},get drawingBufferHeight(){return h;},
  isContextLost:()=>false,isEnabled:()=>rawEnable||testScissor,getParameter(k){assert.equal(k,this.SCISSOR_BOX);return rawMissing?null:Int32Array.from(physical);}};
 const state=()=>({rect:scissor,physical,test:testScissor});
 const renderer={isWebGLRenderer:true,autoClear:true,shadowMap:{enabled:true,autoUpdate:false,needsUpdate:false},capabilities:{},
  xr:{isPresenting:false},clippingPlanes:[],domElement:{width:W,height:H},getRenderTarget:()=>target,getPixelRatio:()=>dpr,getContext:()=>gl,
  state:{scissor:o=>{physical=[o.x,o.y,o.z,o.w];}},
  getScissorTest:()=>testScissor,getCurrentViewport:o=>o.copy({x:viewportX,y:0,z:w,w:h}),
  getScissor:o=>o.copy({x:scissor[0],y:scissor[1],z:scissor[2],w:scissor[3]}),
  setScissor(...r){scissor=r;physical=r.map(v=>Math.round(v*dpr));},setScissorTest(v){testScissor=v;},
  clear(){assert.deepEqual(state(),clearState);},
  clearDepth(){assert.deepEqual(state(),clearState,'the whole buffer depth clear remains unchanged');},
  render(s,c){
   if(s===city){log.push({rect:physical.slice(),test:testScissor});if(outerThrow)throw new Error('fixture outdoor render');return;}
   assert.deepEqual(state(),clearState,'interior and transparent draws see exactly the prior GL state');
   roomScene=s;frameCamera=c;
  }};
 const view={limit:track.limit,pose:track.at,render(r,c,_run,_t,_door,_anchor,clip){
  askCrop=!!clip;
  return clip?clip(r,c,city,outsideCamera,()=>r.render(city,outsideCamera),preparedSky):r.render(city,outsideCamera);
 }};
 const create=(fullSouth)=>railCabin(THREE,kit,{name:'test'},()=>({group:new THREE.Group(),rig:{thighL:new THREE.Object3D()},pose:no}),
   {playDoorChime:no},view,{fullSouth});
 const room=create(true);t.after(()=>room.dispose());
 const step=(key='',dt=0)=>room.frame(renderer,w/h,new Set(key?[key]:[]),dt,40);
 const turn=(yaw,pitch=0)=>{room.orbit((room.position[2]-yaw)/.005,0,true);room.orbit(0,-pitch/.003,false);};
 function move(key,axis,end){
  const d=()=>Math.abs(room.position[axis]-end);let i=0;
  while(d()>.009&&i++<160)step(key,Math.min(.23,d()/3.55));
  assert.ok(i<160);
 }
 function inactive(label,setup,reset){
  setup();step();assert.equal(log.at(-1).test,false,label);reset();
  assert.deepEqual(state(),clearState,label+' restores caller state');
 }
 const matrix=new THREE.Matrix4(),ray=new THREE.Ray(),point=new THREE.Vector3(),dir=new THREE.Vector3(),hit=new THREE.Vector3();
 function verifyCoverage(label,record){
  assert.ok(record.test,label);const [x0,y0,dx,dy]=record.rect;
  assert.ok(dx*dy<w*h*.83&&x0>=0&&y0>=0&&x0+dx<=w&&y0+dy<=h);
  const fixed=[];roomScene.updateMatrixWorld(true);frameCamera.updateMatrixWorld();
  const eye=frameCamera.getWorldPosition(new THREE.Vector3());frameCamera.getWorldDirection(dir);
  kit.unit.computeBoundingBox();
  roomScene.traverseVisible(o=>{
   const m=o.material;
   if(!o.isInstancedMesh||o.geometry!==kit.unit||o.parent.name==='动车 · 车门'||
     !m?.isMeshStandardMaterial||!m.depthWrite||!m.colorWrite||m.transparent||m.opacity!==1||!frameCamera.layers.test(o.layers))return;
   for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld);
    const e=matrix.elements;if(e[1]||e[2]||e[4]||e[6]||e[8]||e[9]||Math.max(e[0],e[5],e[10])<.80)continue;
    const box=kit.unit.boundingBox.clone().applyMatrix4(matrix);
    if(!box.containsPoint(eye))fixed.push(box);
   }
  });
  let checked=0;
  const hitSolid=(x,y)=>{
   point.set(x/w*2-1,y/h*2-1,-1).unproject(frameCamera).sub(eye).normalize();
   ray.set(eye,point);
   return fixed.some(box=>{
    if(!ray.intersectBox(box,hit))return false;
    const depth=hit.sub(eye).dot(dir);
    return depth>frameCamera.near+.004&&depth<frameCamera.far-.004;
   });
  };
  // Every sampled excluded pixel in all four border strips: center as well
  // as its four actual raster corners. The ray proof is independent of the
  // production near/face projection and row-interval method.
  for(let y=0;y<h;y+=5)for(let x=0;x<w;x+=5){
   if(x>=x0&&x<x0+dx&&y>=y0&&y<y0+dy)continue;
   for(const [i,j] of [[0,0],[0,1],[1,0],[1,1],[.5,.5]])assert.ok(hitSolid(x+i,y+j),`${label} uncovered pixel at ${x+i},${y+j}`);
   checked++;
  }
  assert.ok(checked>900,label);return [record.rect,checked];
 }
 room.board(0,35);step();turn(0);move('KeyA',0,0);move('KeyW',1,1.42);turn(Math.PI,-.11);
 step();assert.equal(log.at(-1).test,false,'moving to a new camera always initially draws the full scene');
 step();const first=verifyCoverage('original 576×360 stopped head',log.at(-1));
 assert.ok(log.at(-1).rect[2]*log.at(-1).rect[3]<W*H*.30,'the slow interior view has a real band saving');
 const fixedState=log.at(-1).rect;
 step();assert.deepEqual(log.at(-1).rect,fixedState,'exact still camera uses the same proof');
 for(const [label,set,reset] of [
  ['scheduled city shadow',()=>renderer.shadowMap.needsUpdate=true,()=>renderer.shadowMap.needsUpdate=false],
  ['continuous city shadow',()=>renderer.shadowMap.autoUpdate=true,()=>renderer.shadowMap.autoUpdate=false],
  ['existing post target',()=>target={},()=>target=null],['unproved DPR',()=>dpr=1.5,()=>dpr=1],
  ['physical drawing buffer mismatch',()=>deviceWidth=1,()=>deviceWidth=0],
  ['unreadable GL scissor',()=>rawMissing=true,()=>rawMissing=false],
  ['externally active GL scissor',()=>rawEnable=true,()=>rawEnable=false],
  ['subviewport',()=>viewportX=1,()=>viewportX=0],['XR',()=>renderer.xr.isPresenting=true,()=>renderer.xr.isPresenting=false],
  ['global clipping',()=>renderer.clippingPlanes=[{}],()=>renderer.clippingPlanes=[]],
  ['reflector',()=>outerMesh.isReflector=true,()=>outerMesh.isReflector=false],
  ['transmission',()=>outerMesh.material.transmission=.04,()=>outerMesh.material.transmission=0],
  ['unknown nested draw hook',()=>outerMesh.onBeforeRender=()=>{},()=>delete outerMesh.onBeforeRender],
  ['offscreen texture',()=>outerMesh.material.map={isRenderTargetTexture:true},()=>outerMesh.material.map=null],
  ['environment reflection',()=>outerMesh.material.envMap=new THREE.Texture(),()=>{outerMesh.material.envMap.dispose();outerMesh.material.envMap=null;}]
 ])inactive(label,set,reset);
 const enamel=roomScene.children[0].children.find(o=>o.geometry===kit.unit&&o.material.userData.finish==='powderCoat').material;
 inactive('changed shell opacity',()=>enamel.opacity=.9,()=>enamel.opacity=1);
 inactive('wireframe shell',()=>enamel.wireframe=true,()=>enamel.wireframe=false);
 inactive('additive shell',()=>enamel.blending=THREE.AdditiveBlending,()=>enamel.blending=THREE.NormalBlending);
 clearState.test=testScissor=true;step();assert.deepEqual(log.at(-1),{test:true,rect:original},'never replace already active scissor');
 clearState.test=testScissor=false;
 outerThrow=true;assert.throws(()=>step(),/fixture outdoor render/);outerThrow=false;
 assert.equal(renderer.autoClear,true);assert.deepEqual(state(),clearState,'finally restores both switches even when outside throws');
 const sky=new THREE.WebGLCubeRenderTarget(256);t.after(()=>sky.dispose());sky.texture.isPMREMTexture=true;
 inactive('unverified current sky',()=>city.environment=sky.texture,()=>city.environment=null);
 city.environment=preparedSky=sky.texture;step();assert.equal(log.at(-1).test,true,'this exact producer-certified ready environment is OK');
 assert.equal(city.environment,sky.texture);
 inactive('losing sky approval despite unchanged object',()=>preparedSky=null,()=>preparedSky=sky.texture);
 const foreign=new THREE.WebGLCubeRenderTarget(256);t.after(()=>foreign.dispose());foreign.texture.isPMREMTexture=true;
 inactive('a different identical-looking PMREM is not certified',()=>city.environment=foreign.texture,()=>city.environment=sky.texture);
 // GL intentionally retains the previous 0.6-scale scissor after resizing
 // to 0.8; restore both the logical and the actual physical rectangle.
 clearState.rect=scissor=[0,0,300,150];clearState.physical=physical=[0,0,180,90];
 const ratios=[];
 for(const [r,x,y] of [[.6,576,360],[.8,768,480]]){
  dpr=r;w=renderer.domElement.width=x;h=renderer.domElement.height=y;step();step();
  ratios.push(verifyCoverage('physical pixel ratio '+r,log.at(-1)));assert.deepEqual(state(),clearState);
 }
 inactive('ambiguous previous logical quantization',()=>{clearState.rect=scissor=[2,0,300,150];},
  ()=>{clearState.rect=scissor=[0,0,300,150];});
 dpr=1;clearState.rect=scissor=original;clearState.physical=physical=original;
 city.environment=preparedSky=null;
 w=renderer.domElement.width=390;h=renderer.domElement.height=740;
 step();assert.equal(log.at(-1).test,false);
 step();const portrait=verifyCoverage('portrait stopped head',log.at(-1));
 w=renderer.domElement.width=W;h=renderer.domElement.height=H;
 turn(Math.PI/2,-.09);step();assert.equal(log.at(-1).test,false,'first frame turning is never cropped');
 step();if(log.at(-1).test)verifyCoverage('new side-facing proof',log.at(-1));
 room.transportView.toggle();step();assert.equal(askCrop,false);assert.equal(log.at(-1).test,false);
 room.transportView.toggle();step();assert.equal(askCrop,false);room.transportView.toggle();
 turn(Math.PI);move('KeyW',1,-17.872);move('KeyA',0,-.31);step();step();
 assert.equal(log.at(-1).test,false,'near a real wall the narrow proof must fall back');
 move('KeyD',0,0);move('KeyW',1,-19.89);step();step();
 const join=verifyCoverage('first actual gangway',log.at(-1));
 step('',20);assert.equal(askCrop,false,'moving trip does not try an exterior scissor');
 const regional=create(false);t.after(()=>regional.dispose());regional.board(0,35);
 regional.frame(renderer,1.6,new Set(),0,40);assert.equal(askCrop,false);
 t.diagnostic('Stock single scissor; head / portrait / gangway / fractionally scaled rects and independent pixel samples: '+JSON.stringify([first,portrait,join,...ratios]));
});

test('on each side, the actual 12A door leaves follow the two permitted boarding zones in both models',t=>{
 canvasFixture(t);
 const root=new THREE.Group(),kit=materialKit(),outer=southPassengerTrain(THREE,kit,root);
 const passing=southTrain(THREE,kit,root,5);
 const {room,step,scan}=cabin(true);
 t.after(()=>room.dispose());
 room.board(0,35);step();
 const inner=scan().doors;
 assert.equal(inner.length,24);
 assert.equal(outer.root.children.length,6);assert.equal(passing.root.children.length,5);
 const leaves=(model,index)=>model.root.children[index].children.filter(n=>n.isGroup).slice(0,4);
 function verifyExterior(model,i,value,allows){
  const found=leaves(model,i);assert.equal(found.length,4);
  for(const [j,leaf] of found.entries()){
   const sign=j%2?1:-1,side=j<2?-1:1,travel=allows&&side<0?.67*value:0;
   assert.ok(Math.abs(leaf.position.z-(coachDoor+sign*(.329+travel)))<1e-9);
  }
 }
 function verifyInterior(i,value){
  for(let j=0;j<4;j++){
   const sign=j%2?1:-1,side=j<2?-1:1,travel=i<2&&side<0?.66*value:0;
   assert.ok(Math.abs(inner[i*4+j].position.z-(mark(i)+coachDoor+sign*(.319+travel)))<1e-9);
  }
 }
 for(let i=0;i<6;i++)verifyExterior(outer,i,0,i<2);
 for(const [sec,door] of [[35,1],[62,0],[83,0],[119,1]]){
  while(room.status.time<sec)step();
  assert.equal(room.status.door,door);
  // The platform copies use the original station clock until the same train
  // returns. The vehicle view uses the moving passenger trip's door state.
  for(const command of [door,sec===119?1:railShift(sec).door,railRidePhase(sec,track.limit).door]){
   outer.door(command);passing.door(command);
   for(let i=0;i<6;i++)verifyExterior(outer,i,command,i<2);
   for(let i=0;i<5;i++)verifyExterior(passing,i,command,true);
  }
  for(let i=0;i<6;i++)verifyInterior(i,door);
 }
});

test('all rejected seat parts are outside the camera or behind an actual wall, and retained instances are byte-identical',t=>{
 canvasFixture(t);
 class Trace extends THREE.InstancedMesh{
  setMatrixAt(i,m){
   super.setMatrixAt(i,m);
   (this.sourceMatrix??=[])[i]=this.instanceMatrix.array.slice(i*16,(i+1)*16);
  }
  setColorAt(i,c){
   super.setColorAt(i,c);
   (this.sourceColor??=[])[i]=this.instanceColor.array.slice(i*3,(i+1)*3);
  }
 }
 const {room,step,turn,move,take}=cabin(true,{...THREE,InstancedMesh:Trace});
 t.after(()=>room.dispose());
 const {Vector3,Vector4,Matrix4,Ray}=THREE;
 const corners=q=>[q.min.x,q.max.x].flatMap(x=>[q.min.y,q.max.y].flatMap(y=>[q.min.z,q.max.z].map(z=>new Vector3(x,y,z))));
 const equal=(src,dst,at)=>src.every((x,i)=>Object.is(x,dst[at+i]));
 function audit(){
  const {scene,camera}=take(),walls=[],batches=[],c={total:0,visible:0,offscreen:0,occluded:0,windows:0};
  scene.updateMatrixWorld(true);camera.updateMatrixWorld();
  const eye=camera.position.clone(),dir=camera.getWorldDirection(new Vector3()),
    vp=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  scene.traverse(o=>{
   if(o.name==='动车 · 夹胶车窗'){assert.ok(o.visible);c.windows++;}
   if(!o.isInstancedMesh)return;
   if(o.geometry.parameters?.widthSegments===6){batches.push(o);return;}
   if(o.material.userData.finish!=='powderCoat')return;
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
   for(let i=0;i<o.count;i++){
    const m=new Matrix4();o.getMatrixAt(i,m);const a=m.elements;
    if(Math.abs(a[0]-1.11)<1e-5&&Math.abs(a[5]-2.28)<1e-5&&Math.abs(a[10]-.126)<1e-5){
     assert.ok(o.material.depthWrite&&!o.material.transparent,'real stock bulkhead is opaque');
     walls.push(o.geometry.boundingBox.clone().applyMatrix4(m.premultiply(o.matrixWorld)));
    }
   }
  });
  assert.equal(walls.length,24);
  assert.equal(batches.length,12);assert.equal(c.windows,120);
  for(const o of batches){
   let next=0;
   for(const [i,source] of o.sourceMatrix.entries()){
    c.total++;
    if(next<o.count&&equal(source,o.instanceMatrix.array,next*16)&&equal(o.sourceColor[i],o.instanceColor.array,next*3)){
     next++;c.visible++;continue;
    }
    const box=o.geometry.boundingBox.clone().applyMatrix4(new Matrix4().fromArray(source).premultiply(o.matrixWorld)).expandByScalar(.001);
    const points=corners(box), projected=points.map(p=>new Vector4(p.x,p.y,p.z,1).applyMatrix4(vp));
    const off=['x','y'].some(axis=>[-1,1].some(s=>projected.every(p=>p.w+s*p[axis]<1e-7)));
    if(off){c.offscreen++;continue;}
    // Independent ray/AABB verification built from the actual model matrices,
    // without using the optimizer's plane or visibility function.
    const hidden=walls.some(q=>points.every(p=>{
     const delta=new Vector3().subVectors(p,eye),len=delta.length();
     const hit=new Ray(eye,delta.divideScalar(len)).intersectBox(q,new Vector3());
     return !!hit&&hit.distanceTo(eye)<len-1e-4&&hit.sub(eye).dot(dir)>camera.near+.004;
    }));
    assert.ok(hidden,'only a complete solid wall can hide an in-view rounded seat part');
    c.occluded++;
   }
   assert.equal(next,o.count,'compacted matrices and colors retain their original order and bytes');
  }
  assert.equal(c.total,900);assert.equal(c.total,c.visible+c.offscreen+c.occluded);
  return c;
 }
 room.board(0,35);step();
 turn(0);move('KeyA',0,0);move('KeyW',1,1.428);turn(Math.PI);step();
 const head=audit();
 assert.ok(head.occluded>430&&head.visible>430&&head.offscreen===0);
 move('KeyW',1,-17.88);audit(); // the near face can be clipped here
 move('KeyW',1,-19.89);const joint=audit();
 assert.ok(joint.visible>300&&joint.occluded>300);
 move('KeyW',1,-90.0);turn(Math.PI/2);step();const side=audit();
 assert.ok(side.offscreen>0);
 turn(Math.PI);move('KeyW',1,-135.34);turn(0);step();const tail=audit();
 assert.ok(tail.visible>430&&tail.occluded>430);
 move('KeyW',1,1.428);turn(Math.PI);
 while(room.status.time<119)step();
 const back=audit();
 assert.deepEqual(back,head,'parts return when the same camera comes back');
 t.diagnostic('Head: '+head.total+' exact rounded-seat parts -> '+head.visible+
   '; '+head.occluded+' independently ray-proved hidden. Near clips, gangway, seat side and reverse passed.');
});

test('skip only wall-hidden panes and previously drawn 03–06 figures without changing surviving order',t=>{
 canvasFixture(t);
 const {Vector3,Matrix4,Frustum,Ray}=THREE;
 function trace(seed,reference){
  const savedRandom=Math.random;
  let draws=0;
  Math.random=()=>{draws++;seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  const first=[],lod=[],frames={},world=[],geometryBytes=new WeakMap(),proof={actors:0,vertices:0,triangles:0,panes:0};
  const bodyKey=o=>o.parent.name;
  const bytes=g=>{
   if(!geometryBytes.has(g)){
    const h=createHash('sha256');
    for(const a of [g.index,...Object.values(g.attributes)])h.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));
    geometryBytes.set(g,h.digest('hex'));
   }
   return geometryBytes.get(g);
  };
  const eye=new Vector3(),dir=new Vector3(),point=new Vector3(),ray=new Ray(),hit=new Vector3(),delta=new Vector3(),
    frustum=new Frustum(),matrix=new Matrix4(),place=new Matrix4();
  let frame=0,clock=0,sample='',room,stage,stageCamera,opaque,aspect=1.6;
  const renderer={isWebGLRenderer:true,autoClear:true,clippingPlanes:reference?[{}]:[],shadowMap:{enabled:true},
   clear:no,clearDepth:no,render(scene,camera){
    stage=scene;stageCamera=camera;scene.updateMatrixWorld(true);camera.updateMatrixWorld();
    eye.copy(camera.position);camera.getWorldDirection(dir);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const actors=[],skipped=[],originals=[],panes=[],transparent=[];
    let glass=0;
    scene.traverse(o=>{
     if(o.name==='动车 · 夹胶车窗'){glass++;if(sample)panes.push(o);}
     if(o.material?.name==='室内 · 软接触阴影')assert.ok(o.visible,'no painted floor shadow is masked');
     if(sample&&o.isMesh&&o.material?.transparent)transparent.push(o);
     if(!o.isSkinnedMesh||!o.parent?.userData.mzPortrait)return;
     originals.push(o.parent.userData.mzPortrait);
     if(!o.parent.visible||!frustum.intersectsObject(o))return;
     if(!o.visible){if(sample)skipped.push(o);return;}
     const g=o.geometry; // Three queues this geometry before its LOD callback
     o.onBeforeRender(this,scene,camera,g,o.material,null);
     if(o.geometry!==g)lod.push([frame,bodyKey(o),bytes(g),bytes(o.geometry)]);
     if(!o.skeleton.boneTexture){
      o.skeleton.computeBoneTexture();
      first.push([frame,bodyKey(o),bytes(g),o.parent.userData.mzPortrait.id,draws]);
     }
     if(sample)actors.push([bodyKey(o),bytes(g),o.skeleton.bones.flatMap(b=>b.matrixWorld.elements)]);
     o.onAfterRender(this,scene,camera,g,o.material,null);
    });
    assert.equal(originals.length,54);
    assert.equal(glass,120);
    if(!sample)return;
    const walls=[],leafPositions=[];
    scene.traverse(o=>{
     if(o.name==='动车 · 车门')leafPositions.push(o.position.z);
     if(!o.isInstancedMesh||o.material?.userData?.finish!=='powderCoat'||o.geometry!==kit.unit)return;
     opaque=o.material;
     if(!o.visible||!opaque.visible)return;
     if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
     for(let j=0;j<o.count;j++){
      o.getMatrixAt(j,place);const a=place.elements;
      if(Math.abs(a[0]-1.11)<1e-5&&Math.abs(a[5]-2.28)<1e-5&&Math.abs(a[10]-.126)<1e-5)
       walls.push(o.geometry.boundingBox.clone().applyMatrix4(place.premultiply(o.matrixWorld)));
     }
    });
    const hits=(wall,p)=>{
     delta.subVectors(p,eye);const n=delta.length();
     const crossed=ray.set(eye,delta.multiplyScalar(1/n)).intersectBox(wall,hit);
     return !!crossed&&hit.distanceTo(eye)+.001<n&&hit.sub(eye).dot(dir)>camera.near+.004;
    };
    const corners=box=>[box.min.x,box.max.x].flatMap(x=>[box.min.y,box.max.y].flatMap(y=>[box.min.z,box.max.z].map(z=>new Vector3(x,y,z))));
    const omitted=[];
    for(const mesh of skipped){
     const name=bodyKey(mesh);
     assert.match(name,/0[3-6] 车/);
     assert.ok(mesh.skeleton.boneTexture, 'never force or skip a body\'s first draw');
     const geom=mesh.geometry;
     const box=new THREE.Box3().makeEmpty(),positions=[];
     for(let i=0;i<geom.attributes.position.count;i++){
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
      box.expandByPoint(point);positions.push(point.clone());
     }
     const points=corners(box),w=walls.find(w=>points.every(p=>hits(w,p)));
     assert.ok(w,'a single drawn opaque panel must cover the deformed complete body, including when the camera nears a partition');
     assert.ok(positions.every(p=>hits(w,p)),'the production skin vertices must stay behind that panel');
     omitted.push(name);proof.actors++;proof.vertices+=positions.length;proof.triangles+=geom.index.count/3;
    }
    const paneProof=panes.map((o,i)=>{
     const m=o.material;
     assert.ok(m.transparent&&m.depthTest&&!m.depthWrite&&m.forceSinglePass);
     assert.ok(!o.castShadow&&o.children.length===0);
     if(!o.visible){
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      const points=corners(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).expandByScalar(.002));
      assert.ok(walls.some(w=>points.every(p=>hits(w,p))),'one real wall in front of every glass corner');
      proof.panes++;
     }
     return [i,o.matrixWorld.elements.slice(),bytes(o.geometry),m.vertexShader,m.fragmentShader,m.uniforms.tint.value.toArray()];
    });
    // Three r185 keeps group/render order, then sorts by back-to-front
    // projected depth and finally by object id. Use relative creation rank
    // so two separately constructed rooms can be compared byte for byte.
    const transparentKeys=new Map(transparent.sort((a,b)=>a.id-b.id).map((o,i)=>[o,i]));
    const hiddenPanes=panes.filter(o=>!o.visible).map(o=>transparentKeys.get(o));
    const transparentOrder=transparent.filter(o=>o.visible&&o.material.visible&&
      camera.layers.test(o.layers)&&(!o.frustumCulled||frustum.intersectsObject(o))).map(o=>{
     const g=o.geometry;
     if(!g.boundingSphere)g.computeBoundingSphere();
     const centre=(o.boundingSphere??g.boundingSphere).center;
     let parent=o.parent;while(parent&&!parent.isGroup)parent=parent.parent;
     return [transparentKeys.get(o),parent?.renderOrder??0,o.renderOrder,
      point.copy(centre).applyMatrix4(o.matrixWorld).applyMatrix4(matrix).z];
    }).sort((a,b)=>a[1]-b[1]||a[2]-b[2]||b[3]-a[3]||a[0]-b[0]).map(x=>x[0]);
    frames[sample]={actors,omitted,originals,eye:eye.toArray(),dir:dir.toArray(),draws,leafPositions,world:world.at(-1),
     paneProof,hiddenPanes,transparentOrder,panesSubmitted:panes.filter(o=>o.visible&&frustum.intersectsObject(o)).length};
   }};
  const kit=materialKit(),person=createCharacterFactory(THREE);
  const outside={limit:track.limit,pose:track.at,render(_r,c,run,time,door,anchor){
   if(sample)world.push([sample,c.position.toArray(),c.quaternion.toArray(),run,time,door,anchor]);
  }};
  try{
   room=railCabin(THREE,kit,{name:'test'},person,{playDoorChime:no},outside,{fullSouth:true});
   const step=(key='',dt=.05,name='')=>{
    sample=name;++frame;room.frame(renderer,aspect,new Set(key?[key]:[]),dt,clock+=dt);
    if(stage)stage.traverse(o=>{if(o.name==='动车 · 夹胶车窗'||(o.isSkinnedMesh&&o.parent?.userData.mzPortrait))
     assert.ok(o.visible,'temporary draw mask is restored after this pass');});
   };
   const turn=(yaw,pitch=0)=>{
    const delta=(room.position[2]-yaw)/.005;
    room.orbit(delta,0,true);room.orbit(0,-pitch/.003,false);
   };
   const move=(key,axis,target)=>{
    const d=()=>Math.abs(target-room.position[axis]);
    let j=0;while(d()>.012&&j++<220)step(key,Math.min(.25,d()/3.55));
    assert.ok(j<220,[key,axis,target,...room.position].join('/'));
   };
   room.board(0,35);step('',.05,'first');turn(0);
   move('KeyA',0,0);move('KeyW',1,1.55);turn(Math.PI,-.11);
   for(let i=0;i<16;i++)step();
   step('',.05,'head');step('',.05,'repeat head');turn(Math.PI-.29,-.193);step('',.05,'slant');turn(Math.PI,-.11);
   aspect=.68;step('',.05,'portrait');aspect=1.6;
   stageCamera.near=.25;stageCamera.updateProjectionMatrix();step('',.05,'different near');
   stageCamera.near=.07;stageCamera.updateProjectionMatrix();
   const shifted=stage.children[0].children.find(o=>o.name==='动车 · 夹胶车窗'&&o.position.x<0&&Math.abs(o.position.z+37.8)<1e-5);
   assert.ok(shifted);
   const originalGlassPosition=shifted.position.clone();
   shifted.position.set(.15,1.4,-2.8);step('',.05,'moved pane fallback');
   shifted.position.copy(originalGlassPosition);
   const glassDepth=shifted.material.depthFunc,wallDepth=opaque.depthFunc;
   shifted.material.depthFunc=THREE.AlwaysDepth;step('',.05,'glass depth fallback');shifted.material.depthFunc=glassDepth;
   opaque.depthFunc=THREE.AlwaysDepth;step('',.05,'wall depth fallback');opaque.depthFunc=wallDepth;
   const key=stage.children.find(o=>o.isDirectionalLight);
   key.castShadow=true;step('',.05,'shadow fallback');key.castShadow=false;
   opaque.visible=false;step('',.05,'opaque fallback');opaque.visible=true;
   step('',.05,'restored wall');
   move('KeyW',1,-17.88);step('',.05,'near plane');
   move('KeyW',1,-19.89);step('',.05,'gangway');
   move('KeyW',1,-43.39);step('',.05,'02–03 gangway');
   move('KeyW',1,-52.703);turn(Math.PI/2,-.09);room.use(no);
   step('',.05,'seated at window');room.use(no);turn(Math.PI,-.11);
   room.transportView.toggle();step('',.05,'exterior');
   room.transportView.toggle();step('',.05,'track');
   room.transportView.toggle();step('',.05,'interior restored');
   move('KeyW',1,-66.89);step('',.05,'03–04 gangway');
   move('KeyW',1,-90.39);step('',.05,'04–05 gangway');
   move('KeyW',1,-99.5);turn(Math.PI/2,-.09);step('',.05,'05 side');
   turn(Math.PI,-.11);
   move('KeyW',1,-135.34);turn(0,-.11);step('',.05,'tail initial');
   for(let i=0;i<12;i++)step();
   step('',.05,'tail');
   move('KeyW',1,1.55);turn(Math.PI,-.11);
   while(room.status.time<119)step('',.25);
   step('',.05,'return initial');
   for(let i=0;i<12;i++)step();
   step('',.05,'return');
   room.board(1,35);step('',.05,'reboard');
   turn(0);move('KeyA',0,0);move('KeyW',1,1.55);turn(Math.PI,-.11);
   for(let i=0;i<12;i++)step();
   step('',.05,'head again');
   return {frames,first,lod,world,draws,proof};
  }finally{room?.dispose();Math.random=savedRandom;}
 }
 for(const seed of [0x57a07cb1,0xa0842ed1]){
  const a=trace(seed,true),b=trace(seed,false);
  assert.deepEqual(b.first,a.first,'never change initial texture/mesh creation order or random consumption');
  assert.deepEqual(b.lod,a.lod,'retain the original near/far detail-switch frames');
  assert.deepEqual(b.world,a.world,'no changes to camera transforms, glazing content, external cameras or bent line poses');
  assert.equal(b.draws,a.draws,'no random draws consumed or skipped by the optimisation');
  for(const [name,out] of Object.entries(b.frames)){
   const orig=a.frames[name], {actors,omitted,transparentOrder,hiddenPanes,panesSubmitted,...rest}=out;
   assert.deepEqual(rest,(({actors:_a,omitted:_b,transparentOrder:_c,hiddenPanes:_d,panesSubmitted:_e,...c})=>c)(orig));
   assert.deepEqual(actors,orig.actors.filter(([name])=>!omitted.includes(name)),name+': same painted geometry and exact animated matrices');
   assert.deepEqual(transparentOrder,orig.transparentOrder.filter(id=>!hiddenPanes.includes(id)),name+': original surviving glass/shadow sort order');
   assert.equal(panesSubmitted,orig.panesSubmitted-hiddenPanes.filter(id=>orig.transparentOrder.includes(id)).length,
    name+': only independently proven glass submissions were removed');
  }
  for(const name of ['first','seated at window','shadow fallback','opaque fallback'])assert.equal(b.frames[name].omitted.length,0,name);
  for(const name of ['seated at window','05 side','shadow fallback','opaque fallback','glass depth fallback','wall depth fallback'])
   assert.equal(b.frames[name].panesSubmitted,a.frames[name].panesSubmitted,name+': preserve all visible side glass or disable the proof');
  assert.equal(a.frames.head.panesSubmitted,120);assert.equal(b.frames.head.panesSubmitted,20);
  assert.equal(b.frames['repeat head'].panesSubmitted,b.frames.head.panesSubmitted,'unchanged camera uses the same proof');
  assert.ok(b.frames['moved pane fallback'].panesSubmitted>b.frames.head.panesSubmitted,'window transform changes invalidate its proof');
  assert.ok(b.frames.gangway.panesSubmitted>0&&b.frames.gangway.panesSubmitted<a.frames.gangway.panesSubmitted);
  assert.ok(b.proof.panes>600);
  for(const name of ['head','restored wall','gangway','tail','return','head again'])
   assert.ok(b.frames[name].omitted.length>=10,name+' omitted '+b.frames[name].omitted.length+' independently checked figures');
  assert.ok(b.proof.vertices>80000);
  t.diagnostic('Seed '+seed.toString(16)+': physical head view '+a.frames.head.actors.length+'→'+b.frames.head.actors.length+
   ' body and '+a.frames.head.panesSubmitted+'→'+b.frames.head.panesSubmitted+' pane submissions; independently checked '+
   b.proof.vertices+' deformed vertices, '+b.proof.triangles+' triangles and '+b.proof.panes+' complete pane bounds across fixed camera samples.');
 }
});
