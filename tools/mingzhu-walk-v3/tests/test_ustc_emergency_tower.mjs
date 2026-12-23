import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {emergencyTower as tower,registerEmergencyTower,buildEmergencyTowerFacade} from '../src/landmarks/ustc-emergency-tower.js';
import {hubFinish} from '../src/landmarks/hub-kit.js';

const core=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const integration=readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8');
const flight=readFileSync(new URL('../src/world/flight-city.js',import.meta.url),'utf8');
const section=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i);return s.slice(i,j);};
const {oldRing,oldTop,upper,crown,top,crownTop}=tower;
const name='安徽省急救医学中心',id='468171037',tile='16,-25';
const ground=()=>-3.4;
const materialColor=[12431268,13879733,12698557,13678501][Number(id)%4];
const containment=(ring,x,z)=>{let sign=0,margin=Infinity;for(let i=1;i<ring.length;i++){
 const [a,b]=ring[i-1],[c,d]=ring[i],v=(c-a)*(z-b)-(d-b)*(x-a);
 if(Math.abs(v)>1e-7){if(sign&&Math.sign(v)!==sign)return -1;sign=Math.sign(v);}
 margin=Math.min(margin,Math.abs(v)/Math.hypot(c-a,d-b));}return margin;};
const centre=r=>r.slice(0,-1).reduce(([x,z],[a,b])=>[x+a/4,z+b/4],[0,0]);
function geometry(addTower,level=ground,phase=2){
 const Z=[],J7=new WeakMap(),Y7=new WeakMap(),q7=new Map(),maps=[],pending=[];
 const X=new Function('M','ca','nearGrade','qae','_r','F','or','K','P','q7','Z','J7','Y7','Rs','R','surveyPhase','__mzSurvey','__mzRetail',
  section(core,'function X(e,t,n,r,i,','var X7=')+'\nreturn X;')(
  T.Vector2,T.ShapeUtils,()=>false,()=>[],T.BufferGeometry,T.Float32BufferAttribute,T.Float32BufferAttribute,
  level,T.Color,q7,Z,J7,Y7,()=>false,(...a)=>maps.push(a),phase,{defer(...a){pending.push(a);return true;}},null);
 X(oldRing,oldTop,0,materialColor,tile,[],0,false,false,4,4,undefined,undefined,undefined,4,false,null);
 Z.push(oldRing);
 if(addTower)assert.equal(registerEmergencyTower(id,name,oldRing,oldTop,X),tower);
 return {Z,J7,Y7,q7,maps,pending};
}
function attributes(g){return Object.fromEntries(Object.entries(g.attributes).map(([k,v])=>[k,Array.from(v.array)]));}
function meshes(r){return [...r.q7.values()].flatMap(v=>v[1]);}
function oldFactual(r){return r.Z.map(ring=>({ring,top:r.J7.get(ring),base:r.Y7.get(ring)??0}));}

test('only the exact mapped hospital gets the elevated shell; stock lower geometry and ground-wall registration unchanged',()=>{
 for(const args of [[id,'其他医院',oldRing,oldTop],['other',name,oldRing,oldTop],[id,name,oldRing,oldTop+.1],
  [id,name,oldRing.map(([x,z])=>[x+.1,z]),oldTop]])assert.equal(registerEmergencyTower(...args,()=>assert.fail('unrelated building')),null);
 const a=geometry(false),b=geometry(true);
 assert.deepEqual(attributes(meshes(a)[0]),attributes(meshes(b)[0]));
 assert.deepEqual(oldFactual(a),oldFactual(b).filter(v=>v.base<.2));
 assert.deepEqual(oldFactual(b).map(v=>[v.base,v.top]),[[0,16.2],[16.2,42.8],[16.2,42.8],[42.8,46],[42.8,46]]);
 assert.deepEqual(b.maps[0],a.maps[0]);
 assert.equal(b.maps.length,3);
 const streamed=geometry(true,ground,0);
 assert.equal(streamed.pending.length,1,'only old lower can be deferred');
 assert.equal(meshes(streamed).length,2,'upper and crown must already exist for flight');
 for(const s of [...upper,...crown])assert(containment(oldRing,...s)>1.6,'above original building, no street intrusion');
 const built=meshes(b).slice(1);
 assert.equal(built.length,2);
 for(const [idx,m] of built.entries()){
  const p=m.attributes.position,fa=m.attributes.facadeFamily;
  assert.equal(p.count,30);
  const lo=idx?top:oldTop,hi=idx?crownTop:top;
  for(let i=0;i<p.count;i++){
   assert(containment(oldRing,p.getX(i),p.getZ(i))>1.5);
   assert(Math.abs(p.getY(i)-ground()-lo)<1e-4||Math.abs(p.getY(i)-ground()-hi)<1e-4);
   if(i>=6)assert.equal(fa.getX(i),idx||i>=24?-1:4,'plain walls only on photographed west face and crown');
  }
 }
 assert(integration.includes('W.set(facade,[...__mzEmergencyTower.anchor,__mzEmergencyTower.range])'));
});

test('actual flight-city height grid uses old and new registered solids with no false ground extension',()=>{
 const setup=r=>{
  const grid=new Map(),key=(x,z)=>Math.floor(x/128)+','+Math.floor(z/128);
  const f=new Function('grid','key','city','runway','datum','shadow',
   section(flight,' function building(',' // No random building heights.')+
   section(flight,' function surface(',' function facadeMap(')+'\nreturn {building,surface};')(
   grid,key,{ground}, {locate:()=>[0,1000],length:2000},()=>ground(),()=>{});
  for(const p of r.Z)f.building(p,r.J7.get(p));
  return f.surface;
 };
 const a=setup(geometry(false)),b=setup(geometry(true));
 const upperPoint=upper[0].map((v,i)=>(v+upper[1][i]+upper[2][i]+upper[3][i])/4);
 const crownPoint=centre(crown);
 const podium=oldRing[0].map((v,i)=>v*.82+oldRing[1][i]*.15+oldRing[3][i]*.03);
 const street=[5821,-8728.62];
 for(const q of [upperPoint,crownPoint,podium])assert(Math.abs(a(...q)-oldTop)<1e-6);
 assert(Math.abs(b(...upperPoint)-top)<1e-6);
 assert(Math.abs(b(...crownPoint)-crownTop)<1e-6);
 assert(Math.abs(b(...podium)-oldTop)<1e-6);
 assert.equal(a(...street),b(...street));
 assert(integration.includes('solids:Z,heights:J7'),'flight uses production registry');
});

test('shared stone/window batches and single transparent two-column title stay attached above the original entrance',()=>{
 const texts=[],canvasStub={createElement(type){
  assert.equal(type,'canvas');const canvas={};
  canvas.getContext=()=>({clearRect(){},fillText(ch,x,y,w){texts.push({ch,x,y,w,color:this.fillStyle});}});
  return canvas;
 }};
 const old=globalThis.document;globalThis.document=canvasStub;
 try{
  const m={unit:new T.BoxGeometry(1,1,1),shape:new T.MeshStandardMaterial(),panel:new T.PlaneGeometry(1,1)};
  const level=(x,z)=>-3.4+(z+8730)*.02;
  const root=buildEmergencyTowerFacade(T,m,level);root.updateMatrixWorld(true);
  const batches=root.children.filter(c=>c.isInstancedMesh),boards=root.children.filter(c=>!c.isInstancedMesh);
  assert.equal(batches.length,2);assert.equal(boards.length,1);
  const glass=batches.find(o=>o.material===hubFinish(T,'window'));assert(glass);assert.equal(glass.count,31);
  const sign=boards[0];assert.equal(sign.material.alphaTest,.35);assert(!sign.material.transparent&&sign.material.depthWrite);
  assert.equal(texts.slice(0,14).map(t=>t.ch).join(''),'中国科学技术大学附属第一医院');
  assert.equal(texts.slice(14).map(t=>t.ch).join(''),'安徽急救医学中心');
  for(const column of [texts.slice(0,14),texts.slice(14)]){
   assert(column.every(t=>t.x===column[0].x&&t.color===column[0].color));
   assert(column.every((t,i)=>!i||t.y>column[i-1].y+t.w*.8));
  }
  const v=new T.Vector3(),matrix=new T.Matrix4();let vertices=0;
  const start=upper[0],end=upper[3],d=tower.westSpan;
  const planeY=(x,z)=>level(...start)+(level(...end)-level(...start))*((x-start[0])*(end[0]-start[0])+(z-start[1])*(end[1]-start[1]))/(d*d);
  for(const obj of root.children){
   const pos=obj.geometry.attributes.position;
   for(let instance=0;instance<(obj.isInstancedMesh?obj.count:1);instance++){
    if(obj.isInstancedMesh)obj.getMatrixAt(instance,matrix);
    for(let i=0;i<pos.count;i++){
     v.fromBufferAttribute(pos,i);if(obj.isInstancedMesh)v.applyMatrix4(matrix);v.applyMatrix4(obj.matrixWorld);
     assert(containment(oldRing,v.x,v.z)>1.5);
     assert(v.y-planeY(v.x,v.z)>=oldTop-.02&&v.y-planeY(v.x,v.z)<=crownTop+.02);
     vertices++;
    }
   }
  }
  assert(vertices>1500);
  console.log('emergency facade batches and instances',batches.map(x=>x.count),'actual vertices',vertices,'one canvas',sign.material.map.image.width,sign.material.map.image.height);
 }finally{globalThis.document=old;}
});

// The generated project engine can be supplied for native WASM verification.
// This exercises the exact existing Vet/Het and production X registrations,
// not a separate mock collision implementation.
if(process.env.MZ_EMERGENCY_ENGINE)test('native Rapier: original ground collision, positive elevated hulls and negative exterior air',async()=>{
 const R=(await import(process.env.MZ_EMERGENCY_ENGINE)).default,fetch0=globalThis.fetch;
 try{
  globalThis.fetch=async url=>new Response(readFileSync(url));
  await R.init();
 }finally{globalThis.fetch=fetch0;}
 const Het=new Function('M','ca',section(core,'function Vet(','var p1=')+'\nreturn Het;')(T.Vector2,T.ShapeUtils);
 const build=(r)=>{
  const world=new R.World({x:0,y:0,z:0}),bounds=[];
  const index={createCollider(desc,b){bounds.push(b);return world.createCollider(desc);}};
  for(const p of r.Z)Het(R,index,p,r.J7.get(p),r.Y7.get(p)??0);
  world.step();
  const hit=(x,y,z)=>!!world.intersectionWithShape({x,y,z},{x:0,y:0,z:0,w:1},new R.Ball(.08));
  return {world,bounds,hit};
 };
 const a=build(geometry(false)),b=build(geometry(true));
 try{
  assert.deepEqual(a.bounds,b.bounds.filter(x=>x[1]<.2));
  const mid=centre(upper),cap=centre(crown),oldF=[5830.25,-8728.62],street=[5821,-8728.62],shoulder=[5830.5,-8740];
  for(const [x,z] of [mid,cap,oldF,street,shoulder])
   for(const y of [.5,1.5,3,8,15.8])assert.equal(a.hit(x,y,z),b.hit(x,y,z),JSON.stringify([x,y,z]));
  for(const [p,y] of [[mid,20],[mid,35],[cap,45]]){assert(!a.hit(p[0],y,p[1]));assert(b.hit(p[0],y,p[1]));}
  assert(!b.hit(...[mid[0],45,mid[1]]));assert(!b.hit(cap[0],47,cap[1]));
  assert(!b.hit(street[0],25,street[1]));
  assert(!a.hit(shoulder[0],30,shoulder[1])&&!b.hit(shoulder[0],30,shoulder[1]));
  console.log('Rapier genuine hull bounds',b.bounds);
 }finally{a.world.free();b.world.free();}
});
