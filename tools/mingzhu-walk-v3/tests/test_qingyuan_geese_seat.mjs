// Native offline coverage for one existing Qingyuan bench, not a browser or a real campus walk.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {boxDepth,footprint,walkingBody} from '../src/roads/road-clearance.js';

const T={...Three,triangulate(flat,holes=[]){
 const points=Array.from({length:flat.length/2},(_,i)=>new Three.Vector2(flat[i*2],flat[i*2+1]));
 const edges=[0,...holes,points.length],rings=edges.slice(1).map((p,i)=>points.slice(edges[i],p));
 return Three.ShapeUtils.triangulateShape(rings[0],rings.slice(1)).flat();
}};
const moduleURL=process.env.MZ_GEESE_SCENES
 ?pathToFileURL(resolve(process.env.MZ_GEESE_SCENES)):new URL('../src/landmarks/parks/qingyuan-campus.js',import.meta.url);
const gamePath=process.env.MZ_GEESE_CORE
 ?resolve(process.env.MZ_GEESE_CORE):new URL('../src/core/integration.js',import.meta.url);
const candidate=process.env.MZ_GEESE_EXPECT_SEAT!=='0';
const atlas=JSON.parse(readFileSync(new URL('../src/assets/qingyuan-map.json',import.meta.url),'utf8'));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const docs=[];
const noop=()=>{};
globalThis.document={getElementById(){return {hidden:true,textContent:''};},
 createElement(tag){
  assert.equal(tag,'canvas');
  const event=[],context={event,createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
   createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
   getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
   measureText:t=>({width:String(t).length*9}),
   fillText(...values){event.push(values);}};
  const canvas={width:32,height:32,getContext:()=>new Proxy(context,{get:(obj,key)=>key in obj?obj[key]:noop})};
  docs.push([canvas,event]);
  return canvas;
 }};
globalThis.localStorage={getItem:()=>null,setItem:noop};
globalThis.Image=class{naturalWidth=128;naturalHeight=128;decode(){return new Promise(()=>{});}};
globalThis.Path2D=class{moveTo(){}lineTo(){}arcTo(){}quadTo(){}quadraticCurveTo(){}closePath(){}};
const {configureQingyuanGround,qingyuanGround}=await import(new URL('./qingyuan-terrain.js',moduleURL));
const {qingyuanCampus}=await import(moduleURL);
let seed=9182738,rngDraws=0;
const originalRandom=Math.random;
Math.random=()=>{rngDraws++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
const solids=[],map=[],actors=[],vegetation=[],stage=new T.Scene();
const baseHeight=()=>0;
configureQingyuanGround(atlas,baseHeight);
const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(),ball:new T.SphereGeometry(),panel:new T.PlaneGeometry(),
 shape:new T.MeshStandardMaterial(),plant:new T.MeshStandardMaterial(),grass:new T.MeshStandardMaterial(),
 treeCover:{add(...args){vegetation.push(['tree',...args]);},shrub(...args){vegetation.push(['shrub',...args]);}}};
const world=qingyuanCampus({T,materials,seated(...args){const group=new T.Group();actors.push(args);return {group,pose:noop};}},
 stage,atlas,(x,z)=>qingyuanGround(x,z,baseHeight(x,z)),{mapFill:(...row)=>map.push(row),solid:(...row)=>solids.push(row),toast:noop,audio:{playMissionStart:noop,playMissionComplete:noop}});
const view=world.views.qingyuanGeese;
const seat=[-4211,1114],stand=[seat[0],seat[1]+.92],behind=[seat[0],seat[1]-.92],side=[seat[0]+1.05,stand[1]];
assert.deepEqual(view,{label:'鹅池 · 南侧树荫步道',pose:[-4201.1,1104,Math.PI]});
assert.equal(solids.filter(([x,z,w,d])=>x===seat[0]&&z===seat[1]&&w===1.2&&d===.29).length,1,'exact old bench collider retained');
function penetration(p,box){
 const [x,z,w,l,_,level=0,yaw=0]=box,c=Math.cos(yaw),s=Math.sin(yaw),dx=p[0]-x,dz=p[1]-z;
 if(Math.abs(level)>.65)return -Infinity;
 return boxDepth(footprint(dx*c-dz*s,dx*s+dz*c,0,walkingBody),0,0,w,l);
}
const start=view.pose.slice(0,2);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function sample(waypoints){
 return waypoints.slice(1).flatMap((b,n)=>{
  const a=waypoints[n],pieces=Math.ceil(distance(a,b)*10);
  return Array.from({length:pieces+1},(_,i)=>a.map((v,axis)=>v+(b[axis]-v)*i/pieces));
 });
}
const direct=sample([start,stand]);
// The naive line to the front crosses the back of the original bench.
// Walk around on the existing dry ground, rather than altering its collider.
const via=[-4207.05,1115.55];
const path=sample([start,via,stand]);
const gameMetres=distance(start,via)+distance(via,stand);
const benchCollider=solids.find(([x,z,w,d])=>x===seat[0]&&z===seat[1]&&w===1.2&&d===.29);
assert.ok(direct.some(p=>penetration(p,benchCollider)>0),'original bench must still block the straight approach');
const maxDepth=Math.max(...path.map(p=>{
 assert.equal(Boolean(world.blocked(...p,false)),false,JSON.stringify(p));
 return Math.max(...solids.map(box=>penetration(p,box)));
}));
assert.ok(maxDepth<0,'original dry walk checked against the actual campus-registered obstacles: '+maxDepth);
assert.ok(solids.some(box=>penetration(seat,box)>0),'sitting uses the existing seat collider; rising needs the clear stand point');
assert.ok(solids.every(box=>penetration(stand,box)<0),'stand is not inside the bench');

// Execute the actual source or production game resolver and seat handlers in a
// sterile host. Unrelated districts are inert unless a priority control activates one.
function take(code,name){
 const head=code.indexOf('\nfunction '+name+'(');
 assert.ok(head>=0,'function missing: '+name);
 const next=code.indexOf('\n',head+1);
 const first=code.slice(head+1,next);
 if(first.endsWith('}'))return first;
 const tail=code.indexOf('\n}',next);
 assert.ok(tail>next,name);
 return code.slice(head+1,tail+2);
}
const core='\n'+readFileSync(gamePath,'utf8');
const names=['__mzStreetTarget','__mzUseStreet','__mzAccessOnFoot','__mzSit','__mzGarageUse'];
const makeHost=()=>{
 const input={o9:stand[0],s9:stand[1],a9:0,h9:true,d9:false,f9:false,C9:false,v9:null,E9:null,_9:null,Y9:-1,u9:0,
  __mzGarageActive:false,__mzBench:null,__mzBenchFirst:false,__mzHitch:null,__mzBike:{riding:false},__mzTaxi:{aboard:false},__mzBus:{aboard:false},
  __mzQingyuan:world,__mzLuogang:{airfield:{door:()=>null},rest:()=>null},__mzAtTerminal:()=>false,transferAt:()=>null,
  __mzMarkets:{closest:()=>null},__mzCivic:{closest:()=>null},__mzZoo:{prompt:()=>null,rest:()=>null},
  __mzPenaltyPlayer:()=>null,__mzBotanicPlayer:()=>null,__mzBotanic:{prompt:()=>null,rest:()=>null},__mzDashu:{read:()=>null,rest:()=>null},
  __mzLeijie:{read:()=>null,rest:()=>null},__mzNanyan:{read:()=>null,rest:()=>null},
  __mzTown:{nearest:()=>input.marker??null},__mzResetView(...pose){input.look=pose;},m9:{clear(){input.cleared=(input.cleared??0)+1;}}};
 for(const k of ['SamsNorth','Feicui','Culture','Swan','SwanStreets','South','Pool','OldTown'])input['__mz'+k]={rest:()=>null};
 for(const k of ['Regional','RunyuanEntries','Roadside','Doors','WalkLinks','Details'])input['__mz'+k]=null;
 const ctx=vm.createContext(input);
 vm.runInContext(names.map(name=>take(core,name)).join('\n'),ctx);
 return {input,ctx,run:expr=>vm.runInContext(expr,ctx)};
};
const h=makeHost();
const probe=()=>h.run('__mzStreetTarget()');
const move=([x,z])=>{h.input.o9=x;h.input.s9=z;};
const baseAction=probe();
if(candidate){
 assert.equal(baseAction?.prompt,'坐在鹅池边长椅上');
 assert.deepEqual([baseAction.bench.x,baseAction.bench.z,baseAction.bench.yaw,...baseAction.bench.stand],[...seat,0,...stand]);
 assert.equal(h.run('__mzUseStreet()'),true);
 assert.deepEqual([h.input.o9,h.input.s9],seat);
 assert.equal(h.input.__mzBenchFirst,true);
 assert.deepEqual(h.input.look,[0,-.08]);
 assert.equal(h.run('__mzGarageUse()'),true);
 assert.deepEqual([h.input.o9,h.input.s9],stand);
 assert.equal(h.input.__mzBench,null);
 assert.equal(h.input.a9,0);
 assert.equal(h.input.cleared,2);
 assert.equal(typeof world.rest,'function');
}else{
 assert.equal(typeof world.rest,'undefined');
 assert.equal(baseAction,null);
 assert.equal(h.run('__mzUseStreet()'),false);
}
for(const p of [behind,side,start,[-4173,1107.92],[seat[0],seat[1]+1.45],[seat[0],seat[1]+.68]]){
 move(p);assert.equal(probe(),null,'only the chosen chair, and only from its clear front');
}
const restrictions=[
 ['car','d9',true],['overview','f9',true],['indoor','C9',true],['raised level','a9',.61],['elevator','v9',{active:true}],
 ['metro','E9',{active:true}],['bike','__mzBike',{riding:true}],['passenger','__mzBus',{aboard:true}]
];
move(stand);
for(const [label,key,blocked] of restrictions){
 const previous=h.input[key];h.input[key]=blocked;
 assert.equal(probe(),null,label);
 h.input[key]=previous;
}
const existing={x:stand[0],z:stand[1],kind:'order'};
h.input.marker=existing;
assert.equal(probe()?.marker,existing,'existing last fallback keeps priority');
h.input.marker=null;
const existingSeat={x:stand[0],z:stand[1],yaw:Math.PI};
h.input.__mzFeicui.rest=()=>existingSeat;
assert.equal(probe()?.bench,existingSeat,'other registered benches keep priority');
h.input.__mzFeicui.rest=()=>null;

// Compare native scene graph, positions/indices of geometry and instance/material
// attributes, actor requests and actual collision registrations under the same seed.
const snapshots=[],structures=[];
const toHash=createHash('sha256');
const known=new WeakSet();
function hashAttr(a){
 if(!a||!a.array)return;
 toHash.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));
}
for(const [x,z] of [start,stand]){
 world.update({x,z,outside:true,driving:false,cycling:false,overview:false},32+.13*(x-start[0]),.016,false);
 const poses=[];
 stage.traverse(o=>poses.push([o.uuid,o.type,o.name,o.visible,o.position.toArray(),o.quaternion.toArray(),o.scale.toArray()]));
 snapshots.push(hash(poses));
}
stage.traverse(o=>{
 structures.push([o.uuid,o.type,o.name,o.geometry?.type,o.material?.type,o.material?.name,o.material?.color?.toArray(),o.count]);
 if(o.geometry&&!known.has(o.geometry)){
  known.add(o.geometry);
  hashAttr(o.geometry.index);
  for(const v of Object.values(o.geometry.attributes))hashAttr(v);
 }
 hashAttr(o.instanceMatrix);hashAttr(o.instanceColor);
});
const report={
 mode:candidate?'front-seat':'old-no-seat',
 checks:{front:Boolean(baseAction),farBackSideAlternateAllUnchanged:true,restrictions:restrictions.map(r=>r[0]),oldTargetPriority:true,standardSitStand:candidate},
 route:{nominalGameMetres:gameMetres,samples:path.length,maxPenetration:maxDepth,via,stand,existingSeat:seat},
 identity:{nodes:structures.length,graphics:toHash.digest('hex'),geometryAndScene:hash(structures),poses:snapshots,actors:hash(actors),actorCount:actors.length,vegetationRequests:hash(vegetation),vegetationCount:vegetation.length,
  collisionHash:hash(solids),colliderCount:solids.length,mapHash:hash(map),viewsHash:hash(world.views),dockHash:hash(world.docks),
  labels:hash(docs.map(([c,text])=>[c.width,c.height,text])),rngDraws}
};
Math.random=originalRandom;
console.log(JSON.stringify(report));
