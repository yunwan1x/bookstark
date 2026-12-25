// Historical plaza palette only. Real embedded r187 rig/stock geometry,
// full typed instance matrices and all unchanged feather/feature rows.
// Packed/actual-ground and renderer acceptance are separate checks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import * as candidate from '../src/environment/plaza-pigeons.js';
const file='src/environment/plaza-pigeons.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const src=read(file);
const edits=[
 [`    // Historical Mingzhu plaza flocks included mostly white pigeons. Retain
    // the original two gray birds and every gray sidewalk-pocket bird.
    const white=!pocket&&i!==1&&i!==7;
    const tint=white?'#e6e7df':['#81858a','#6b7176','#a39e95','#787d7b'][i%4];`,
  "    const tint=['#81858a','#6b7176','#a39e95','#787d7b'][i%4];"],
 ["white?'#d9ddd6':i%2?'#546b68':'#626f73'","i%2?'#546b68':'#626f73'"],
 ["white?'#edf0e9':'#737a7e'","'#737a7e'"],
 ["white?'#d6d9d3':'#62686c'","'#62686c'"],
 ["white?'#c9cfca':'#434c54'","'#434c54'"],
 ["white?'#d6d9d3':'#666c72'","'#666c72'"],
];
let prior=src;for(const [now,old]of edits){assert.equal(prior.split(now).length,2);prior=prior.replace(now,old);}
if(process.env.MZ_PLAZA_PIGEONS_BASE)assert.equal(prior,execFileSync('git',['show',process.env.MZ_PLAZA_PIGEONS_BASE+':tools/mingzhu-walk-v3/'+file],{cwd:new URL('../',import.meta.url),encoding:'utf8'}));
const original=new Function(prior.replace(/^export /gm,'')+';return {plazaPigeons,d1SidewalkPigeons,citySidewalkPigeons,d1BirdPocket};')();
const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('No renderer in Native regression');});
const street=read('src/world/community-street.js');
assert(street.includes('unit:new T.BoxGeometry(1,1,1)')&&street.includes('ball:new T.SphereGeometry(.5,10,6)'));
const buf=x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength);
const sha=x=>createHash('sha256').update(buf(x)).digest('hex');
const whiteBirds=[0,2,3,4,5,6];
const coats=[new Map([[0,'#e6e7df'],[1,'#d9ddd6'],[2,'#edf0e9'],[5,'#e6e7df'],[6,'#d6d9d3'],[9,'#e6e7df'],[10,'#d6d9d3'],...[11,12,13,14,15].map(i=>[i,'#d6d9d3'])]),
 new Map([1,2,5,6].map(i=>[i,'#c9cfca']))];
const colors=coats.map(m=>new Map([...m].map(([i,c])=>[i,new Float32Array(new T.Color(c).toArray())])));
const timeline=[
 ['ground',[18,1/60,5.8,'sunny',0,5.8]],['peck',[18.1,.1,8,'sunny',8,8]],
 ['startled',[18.4,.3,1,'sunny',0,0]],['midflight',[19,.6,1,'sunny',0,0]],
 ['rain',[20,1,7,'rain',8,8]],['night',[21,.2,8,'night',8,8]],['far',[22,.2,56,'sunny',60,0]],
 ['return',[31,6,8,'sunny',8,8]],['reset',[32,.2,8,'sunny',8,8]],
];
function run(ops,seed){
 const saved=Math.random;let calls=0;Math.random=()=>{calls++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 try{
  const scene=new T.Scene(),materials={ball:new T.SphereGeometry(.5,10,6),unit:new T.BoxGeometry(1,1,1)};
  const root=new T.Group(),pRoot=new T.Group(),cityRoot=new T.Group();scene.add(root,pRoot,cityRoot);
  const floor=(x,z)=>.018*x-.009*z,plaza=ops.plazaPigeons(null,{T,root,materials,floor}),pocket=ops.d1SidewalkPigeons(null,{T,root:pRoot,materials,floor}),
   city=ops.citySidewalkPigeons({T,root:cityRoot,materials,ground:floor});
  function state(r){
   scene.updateMatrixWorld(true);const nodes=[],meshes=[];
   r.traverse(o=>{
    nodes.push([o.uuid,o.parent?.uuid??null,o.name,o.type,o.visible,o.position.toArray(),o.quaternion.toArray(),o.scale.toArray(),sha(new Float64Array(o.matrixWorld.elements)),o.castShadow,o.receiveShadow,o.renderOrder]);
    if(o.isInstancedMesh){
     const g=o.geometry,m=o.material;
     assert(g===materials.ball||g===materials.unit);
     meshes.push({static:[o.uuid,o.count,g.uuid,g.type,g.index.count,sha(g.index.array),Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.count,sha(a.array)]),m.uuid,m.type,m.color.toArray(),m.roughness,m.metalness,m.opacity,o.visible,o.frustumCulled,o.castShadow,o.receiveShadow,o.instanceMatrix.version,o.instanceColor.version],
      matrix:buf(o.instanceMatrix.array).toString('hex'),color:new Float32Array(o.instanceColor.array)});
    }
   });return {nodes,meshes,calls};
  }
  const result=[];
  for(const [name,args]of timeline){
   if(name==='reset')plaza.reset();plaza.update(...args);
   const [time,dt,near,weather]=args;
   pocket.update(time,dt,near,weather,-9.02,2.88);
   const site={x:0,z:0,yaw:0,cos:1,sin:0,source:'curb'};
   city.update(site,time,dt,weather,0,0);
   result.push({name,plaza:state(root),pocket:state(pRoot),city:state(cityRoot)});
  }
  return {result,calls,next:Math.random()};
 }finally{Math.random=saved;}
}
function same(a,b,plaza=false){
 assert.deepEqual(a.nodes,b.nodes);assert.equal(a.calls,b.calls);assert.equal(a.meshes.length,b.meshes.length);
 for(const [j,old]of a.meshes.entries()){
  const now=b.meshes[j];assert.deepEqual(old.static,now.static);assert.equal(old.matrix,now.matrix);
  let changed=0;for(let i=0;i<old.color.length/3;i++){
   const stride=j===0?16:9,role=i%stride,bird=Math.floor(i/stride),
     expected=plaza&&whiteBirds.includes(bird)?colors[j].get(role):undefined;
   const before=old.color.subarray(i*3,i*3+3),after=now.color.subarray(i*3,i*3+3);
   if(expected){assert.deepEqual(buf(after),buf(expected));assert.notDeepEqual(buf(after),buf(before));changed++;}
   else assert.deepEqual(buf(after),buf(before));
  }
  assert.equal(changed,plaza?(j===0?72:24):0);
 }
}
test('only 96 historical plaza feather color rows change; all 8 birds, matrices, and both sidewalk owners survive every state',()=>{
 assert.deepEqual(candidate.d1BirdPocket(),original.d1BirdPocket());
 for(const seed of [41226,76543]){
  const a=run(original,seed),b=run(candidate,seed);
  assert.deepEqual([a.calls,a.next],[b.calls,b.next]);assert.equal(a.result.length,timeline.length);
  for(const [i,aa]of a.result.entries()){
   const bb=b.result[i];assert.equal(aa.name,bb.name);assert.deepEqual(aa.plaza.meshes.map(m=>m.static[1]),[128,72]);
   same(aa.plaza,bb.plaza,true);same(aa.pocket,bb.pocket);same(aa.city,bb.city);
   assert.deepEqual(aa.pocket.meshes.map(m=>m.static[1]),[64,36]);assert.deepEqual(aa.city.meshes.map(m=>m.static[1]),[32,18]);
   assert.equal(aa.plaza.meshes.reduce((s,m)=>s+m.static[1]*m.static[4]/3,0),13664);
   assert.equal(aa.plaza.meshes.reduce((s,m)=>s+m.matrix.length/2+m.color.byteLength,0),15200);
  }
 }
});
