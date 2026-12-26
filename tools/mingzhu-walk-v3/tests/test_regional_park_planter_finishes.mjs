// Anonymous virtual parks opt into a shared stone/flower profile. Other
// landmarkKit planter callers keep their original footprint and behavior.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';

const C=createRequire(import.meta.url)(process.env.MZ_PARK_PAVING_CANVAS??'@napi-rs/canvas');
globalThis.document={createElement(n){assert.equal(n,'canvas');return C.createCanvas(1,1);}};
const typed=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const row=(a,i,n)=>Array.from(a.subarray(i*n,(i+1)*n));
const paint=s=>Array.from(new Float32Array(new T.Color(s).toArray()));
const profile=[
 {tone:'#705546',ground:'#d4bfa9',flower:'#e793af'},
 {tone:'#255365',ground:'#d0d6d5',flower:'#ec8751'},
 {tone:'#453c3a',ground:'#d3be9d',flower:'#ecc050'},
 {tone:'#303865',ground:'#c4cbd6',flower:'#bdacd9'}
];
function build(seed,style,args=[2.3,-4.1,3.6,1.13,301]){
 const original=Math.random;let r=seed,calls=0;Math.random=()=>{calls++;r=(Math.imul(r,1664525)+1013904223)>>>0;return r/2**32;};
 try{
  const materials=streetMaterials(T,contactTexture(T)),root=new T.Group(),barriers=[],k=landmarkKit(T,materials,root,()=>0,(...a)=>barriers.push(a));
  if(style)k.planter(...args,style);else k.planter(...args);
  k.finish();
  const batches=root.children.map(o=>({id:[o.uuid,o.geometry.uuid,o.material.uuid],kind:o.geometry===materials.unit?'box':o.geometry===materials.ball?'ball':o.material===materials.plant?'plant':'grass',rows:o.count,matrices:o.instanceMatrix.array.slice(),colors:o.instanceColor.array.slice(),flags:[o.castShadow,o.receiveShadow,o.frustumCulled],geo:Object.entries(o.geometry.attributes).map(([n,a])=>[n,typed(a.array)]),index:typed(o.geometry.index.array)}));
  const box=root.children.find(o=>o.geometry===materials.unit),m=new T.Matrix4();box.geometry.computeBoundingBox();
  const bounds=(ids)=>{const b=new T.Box3();for(const i of ids){box.getMatrixAt(i,m);b.union(box.geometry.boundingBox.clone().applyMatrix4(m));}return [...b.min.toArray(),...b.max.toArray()];};
  const out={batches,barriers,rng:calls,next:Math.random(),outer:bounds(style?[0,1,2]:[0])};
  for(const o of root.children)o.dispose();
  for(const x of new Set(Object.values(materials)))if(x?.isMaterial){x.map?.dispose();x.dispose();}else if(x?.isBufferGeometry)x.dispose();
  return out;
 }finally{Math.random=original;}
}
test('existing shared planter defaults, exact stone envelope and old plant rows stay intact',()=>{
 for(const seed of [39411,831079]){
  const old=build(seed),b=old.batches.find(o=>o.kind==='box'),oldFlower=old.batches.find(o=>o.kind==='ball');
  assert.equal(b.rows,2);assert.equal(oldFlower.rows,30);assert.deepEqual(row(b.colors,0,3),paint('#a89d88'));assert.deepEqual(row(b.colors,1,3),paint('#574e3e'));
  assert.deepEqual(old.barriers,[[2.3,-4.1,1.8,.565,.69]]);
  for(const style of profile){
   const n=build(seed,style),box=n.batches.find(o=>o.kind==='box'),flower=n.batches.find(o=>o.kind==='ball');
   assert.deepEqual(n.outer,old.outer);assert.deepEqual(n.barriers,old.barriers);assert.equal(n.rng,old.rng);assert.equal(n.next,old.next);
   assert.deepEqual(n.batches.map(o=>[o.id,o.kind,o.flags,o.geo,o.index]),old.batches.map(o=>[o.id,o.kind,o.flags,o.geo,o.index]));
   assert.equal(box.rows,4);assert.deepEqual(row(box.matrices,3,16),row(b.matrices,1,16));assert.deepEqual(row(box.colors,3,3),row(b.colors,1,3));
   assert.deepEqual([0,1,2].map(i=>row(box.colors,i,3)),[paint(style.tone),paint('#a89d88'),paint(style.ground)]);
   const tier=[0,1,2].map(i=>row(box.matrices,i,16));assert.equal(tier[0][13]+tier[0][5]/2,tier[1][13]-tier[1][5]/2);assert.equal(tier[1][13]+tier[1][5]/2,tier[2][13]-tier[2][5]/2);
   assert.equal(tier[0][0],tier[2][0]);assert.equal(tier[0][10],tier[2][10]);assert.equal(tier[1][0],Math.fround(3.6-.12));assert.equal(tier[1][10],Math.fround(1.13-.12));
   assert.deepEqual(flower.matrices,oldFlower.matrices);let changed=0;for(let i=0;i<flower.rows;i++){const c=row(oldFlower.colors,i,3);if(c.every((v,j)=>v===paint('#dbb7bb')[j])){assert.deepEqual(row(flower.colors,i,3),paint(style.flower));changed++;}else assert.deepEqual(row(flower.colors,i,3),c);}assert.equal(changed,18);
   assert.deepEqual(n.batches.filter(o=>o.kind==='plant'||o.kind==='grass'),old.batches.filter(o=>o.kind==='plant'||o.kind==='grass'));
  }
  // Existing non-regional callers use five args, including narrow beds.
  for(const args of [[1,2,.69,.77,60],[-7,2,1.15,1.04,87],[0,0,5.2,1.32,12]]){
   const d=build(seed,undefined,args),e=build(seed,undefined,args);assert.deepEqual(d,e);assert.equal(d.batches.find(o=>o.kind==='box').rows,2);
  }
 }
});
