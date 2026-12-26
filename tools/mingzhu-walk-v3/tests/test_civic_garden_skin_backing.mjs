// Retain independent geometry/attribute ownership while sharing only exact
// immutable gardening CPU backing. No real GPU savings are asserted here.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {civicGeometry} from '../src/landmarks/civic-models.js';
import {civicCatalog} from '../src/landmarks/civic-catalog.js';
const source=readFileSync(new URL('../src/landmarks/civic-life.js',import.meta.url),'utf8');
const helper=source.slice(source.indexOf('function shareGardenSkinBacking('),source.indexOf('const cellSize=120;'));
const draw=source.slice(source.indexOf(' function drawBatch('),source.indexOf(' function update('));
assert(helper.startsWith('function shareGardenSkinBacking(')&&draw.startsWith(' function drawBatch('));
const {shareGardenSkinBacking:share,makeBatch}=await import('data:text/javascript;base64,'+Buffer.from(helper+'\nexport {shareGardenSkinBacking};\nexport function makeBatch(T,scene,shapes,art,civicGeometry){const batches=new Map();'+draw+'return {drawBatch,batches};}').toString('base64'));
const names=['position','normal','uv'],all=[...names,'color'];
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
function fixture(){
 const g=new T.BufferGeometry();
 for(const [name,size] of [['position',3],['normal',3],['uv',2],['color',3]])g.setAttribute(name,new T.Float32BufferAttribute(Array.from({length:size*3},(_,i)=>i===0?0:i*.125),size));
 return [g,null];
}
function independent(a,b){for(const n of all){assert.notEqual(a[0].getAttribute(n),b[0].getAttribute(n));assert.notEqual(a[0].getAttribute(n).array,b[0].getAttribute(n).array)}}
function negative(mutate){const a=fixture(),b=fixture();mutate(a,b);const old=all.map(n=>a[0].getAttribute(n).array);
 share(T,a,b);all.forEach((n,i)=>assert.equal(a[0].getAttribute(n).array,old[i]));independent(a,b);}
test('only complete bit-identical normal/position/UV stream pairs are shared, never the attribute',()=>{
 const a=fixture(),b=fixture(),attrs=all.map(n=>a[0].getAttribute(n)),ids=attrs.map(q=>q.id),gpu=attrs.map(q=>[q.usage,q.gpuType,q.version,q.updateRanges,q.onUploadCallback]),color=attrs[3].array;
 const before=all.map(n=>Buffer.from(bytes(a[0].getAttribute(n))));
 share(T,a,b);
 all.forEach((n,i)=>{const x=a[0].getAttribute(n),y=b[0].getAttribute(n);assert.equal(x,attrs[i]);assert.equal(x.id,ids[i]);assert.deepEqual([x.usage,x.gpuType,x.version,x.updateRanges,x.onUploadCallback],gpu[i]);assert.deepEqual(bytes(x),before[i]);assert.notEqual(x,y);if(n==='color'){assert.equal(x.array,color);assert.notEqual(x.array,y.array)}else assert.equal(x.array,y.array)});
 const copy=a[0].clone();copy.getAttribute('position').setX(0,.125);assert.notEqual(copy.getAttribute('position').array,a[0].getAttribute('position').array);assert.equal(a[0].getAttribute('position').getX(0),0);assert.equal(b[0].getAttribute('position').getX(0),0);
 let disposeA=0,disposeB=0;a[0].addEventListener('dispose',()=>disposeA++);b[0].addEventListener('dispose',()=>disposeB++);a[0].dispose();assert.deepEqual([disposeA,disposeB],[1,0]);assert.equal(b[0].getAttribute('position').getX(0),0);copy.dispose();
});
test('fail closed without partial sharing on one ULP, signed zero, metadata or backing shape mismatch',()=>{
 negative((a,b)=>new Uint32Array(b[0].getAttribute('uv').array.buffer)[1]^=1);
 negative((a,b)=>b[0].getAttribute('normal').array[0]=-0);
 negative((a,b)=>b[0].getAttribute('uv').setUsage(T.DynamicDrawUsage));
 negative((a,b)=>{b[0].getAttribute('uv').needsUpdate=true});
 negative((a,b)=>b[0].getAttribute('uv').addUpdateRange(0,2));
 negative((a,b)=>{b[0].getAttribute('uv').normalized=true});
 negative((a,b)=>{b[0].getAttribute('normal').gpuType=T.IntType});
 negative((a,b)=>{b[0].getAttribute('uv').name='other'});
 negative((a,b)=>{b[0].getAttribute('uv').onUploadCallback=()=>{}});
 negative((a,b)=>{const q=b[0].getAttribute('uv'),z=new Float32Array(q.array.length+1);z.set(q.array,1);q.array=z.subarray(1)});
 negative((a,b)=>{b[1]=new T.BufferGeometry()});
});
const shapes=()=>({box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(.5,.5,1,10),ball:new T.SphereGeometry(.5,8,6),panel:new T.PlaneGeometry(1,1)});
const keys=[...civicCatalog.map(r=>r[0]),'map','paper0','paper1','paper2','dial','panel','postal','bookmark','route','water','glass','empty','railcode','bolt'];
function makeOwner(){const scene=new T.Scene(),stock=shapes(),uv=Object.fromEntries(keys.map((k,i)=>{const x=i%6*240,y=Math.floor(i/6)*160,h=Math.ceil(keys.length/6)*160;return [k,(x+2)/1440,1-(y+h-2)/h,(x+238)/1440,1-(y+2)/h]}).map(([k,...r])=>[k,r]));const art={uv,material:new T.MeshStandardMaterial(),glass:new T.MeshStandardMaterial({transparent:true})};return {...makeBatch(T,scene,stock,art,civicGeometry),scene,stock,art}}
function rows(kind,skin,n=1){const spec=civicCatalog[kind],key=spec[0];return Array.from({length:n},(_,i)=>({type:kind,key,skin,spec,matrix:new T.Matrix4().makeTranslation(i,0,0)}))}
test('synthetic count-pressure uses the exact production drawBatch, all original construction and resize ownership, both skin orders and owner isolation',()=>{
 for(const kind of [9,20])for(const firstSkin of [0,1]){
  const x=makeOwner(),y=makeOwner(),ids=[kind*2+firstSkin,kind*2+(firstSkin^1)];x.drawBatch(ids[0],rows(kind,firstSkin));const first=x.batches.get(ids[0]),original=first.geo[0],attrs=all.map(n=>original.getAttribute(n)),firstMesh=first.meshes[0];x.drawBatch(ids[1],rows(kind,firstSkin^1));const peer=x.batches.get(ids[1]),second=peer.geo[0];
  assert.notEqual(original,second);for(const n of names){assert.notEqual(original.getAttribute(n),second.getAttribute(n));assert.equal(original.getAttribute(n).array,second.getAttribute(n).array)}assert.notEqual(original.getAttribute('color').array,second.getAttribute('color').array);
  y.drawBatch(ids[1],rows(kind,firstSkin^1));y.drawBatch(ids[0],rows(kind,firstSkin));for(const n of all)assert.notEqual(original.getAttribute(n).array,y.batches.get(ids[0]).geo[0].getAttribute(n).array);
  let removed=0;firstMesh.addEventListener('dispose',()=>removed++);x.drawBatch(ids[0],rows(kind,firstSkin,9));assert.equal(removed,1);assert.equal(first.capacity,18);assert.equal(first.geo[0],original);assert.notEqual(first.meshes[0],firstMesh);assert.equal(first.meshes[0].count,9);assert.equal(peer.meshes[0].count,1);all.forEach((n,i)=>assert.equal(original.getAttribute(n),attrs[i]));
  for(const n of names)assert.equal(original.getAttribute(n).array,second.getAttribute(n).array);
  x.drawBatch(36,rows(18,0));x.drawBatch(37,rows(18,1));independent(x.batches.get(36).geo,x.batches.get(37).geo);
  x.scene.clear();y.scene.clear();
 }
});
