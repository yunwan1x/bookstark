// Static owner-local instance colour sharing keeps the original BufferAttribute
// and the exact view length, not a common GPU buffer or a streamed tile.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
const source=readFileSync(new URL('../src/landmarks/parks/dashu-park.js',import.meta.url),'utf8');
const start=source.indexOf('function shareStaticCanopyColors('),end=source.indexOf('function greenCanopy(');
assert(start>=0&&end>start);
const {shareStaticCanopyColors:share}=await import('data:text/javascript;base64,'+Buffer.from(source.slice(start,end)+'\nexport {shareStaticCanopyColors};').toString('base64'));
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const bits=a=>new Uint32Array(a.buffer,a.byteOffset,a.length);
function owner(){
 const geometry=new T.PlaneGeometry(1,1),material=new T.MeshStandardMaterial({alphaTest:.4}),scene=new T.Group();
 const make=(n,alt=false)=>{const o=new T.InstancedMesh(geometry,material,n);
  for(let i=0;i<n;i++){const c=new T.Color();c.setRGB(i%2?.5:0,alt?.125:.25,.75);o.setColorAt(i,c);o.setMatrixAt(i,new T.Matrix4().makeTranslation(i,3,-2))}
  o.computeBoundingSphere();scene.add(o);return o;
 };
 return {geometry,material,scene,make};
}
function state(o){return {matrix:Buffer.from(bytes(o.instanceMatrix.array)),color:o.instanceColor?Buffer.from(bytes(o.instanceColor.array)):null,count:o.count,uuid:o.uuid,geometry:o.geometry,material:o.material,bound:o.boundingSphere?.clone(),attr:o.instanceColor,matrixAttr:o.instanceMatrix,version:o.instanceColor?.version,usage:o.instanceColor?.usage,gpuType:o.instanceColor?.gpuType,viewLength:o.instanceColor?.array.byteLength}}
test('same owner longest exact prefix gains distinct short/equal views and no scene reorder',()=>{
 const f=owner(),short=f.make(2),long=f.make(6),equal=f.make(6),other=f.make(3,true),empty=f.make(0);
 const list=[short,long,equal,other,empty],old=list.map(state),before=f.scene.children.slice(),master=long.instanceColor.array.buffer;
 share(T,list,f.geometry,f.material);
 assert.deepEqual(f.scene.children,before);assert.deepEqual(list,before);assert.equal(empty.instanceColor,null);
 assert.equal(short.instanceColor.array.buffer,master);assert.equal(equal.instanceColor.array.buffer,master);assert.notEqual(short.instanceColor.array,long.instanceColor.array);
 assert.notEqual(equal.instanceColor.array,long.instanceColor.array);assert.notEqual(other.instanceColor.array.buffer,master);
 list.forEach((o,i)=>assert.deepEqual(state(o),old[i]));
 const clone=short.instanceColor.clone();assert.equal(clone.array.length,6);assert.deepEqual(bytes(clone.array),bytes(short.instanceColor.array));assert.notEqual(clone.array.buffer,master);
 clone.setX(0,.125);assert.equal(short.instanceColor.getX(0),0);assert.equal(long.instanceColor.getX(0),0);assert.equal(equal.instanceColor.getX(0),0);
 let a=0,b=0;short.addEventListener('dispose',()=>a++);long.addEventListener('dispose',()=>b++);short.dispose();assert.deepEqual([a,b],[1,0]);assert.equal(long.instanceColor.array.buffer,master);
});
test('actual static guard retains independent arrays on bit or metadata mismatch',()=>{
 for(const mutation of [
  o=>{bits(o.instanceColor.array)[1]^=1},
  o=>{o.instanceColor.array[0]=-0},
  o=>{o.instanceColor.needsUpdate=true},
  o=>o.instanceColor.setUsage(T.DynamicDrawUsage),
  o=>o.instanceColor.addUpdateRange(0,1),
  o=>{o.instanceColor.normalized=true},
  o=>{o.instanceColor.gpuType=T.IntType},
  o=>{o.instanceColor.meshPerAttribute=2},
  o=>{o.instanceColor.name='other'},
  o=>{o.instanceColor.onUploadCallback=()=>{}},
  o=>{const a=o.instanceColor,p=new Float32Array(a.array.length+1);p.set(a.array);a.array=p.subarray(0,a.array.length)},
  o=>{o.count--},
  o=>{o.material=new T.MeshStandardMaterial()},
  o=>{o.geometry=new T.PlaneGeometry(1,1)}
 ]){
  const f=owner(),short=f.make(2),long=f.make(6);
  mutation(short);const a=short.instanceColor.array,b=long.instanceColor.array,values=Buffer.from(bytes(a));
  share(T,[short,long],f.geometry,f.material);
  assert.equal(short.instanceColor.array,a);assert.equal(long.instanceColor.array,b);assert.deepEqual(bytes(a),values);
 }
});
test('same material within two separately prepared owners is not a global cache',()=>{
 const f=owner(),g=owner(),a=f.make(2),b=f.make(6),c=g.make(2),d=g.make(6);
 share(T,[a,b],f.geometry,f.material);share(T,[c,d],g.geometry,g.material);
 assert.equal(a.instanceColor.array.buffer,b.instanceColor.array.buffer);assert.equal(c.instanceColor.array.buffer,d.instanceColor.array.buffer);
 assert.notEqual(a.instanceColor.array.buffer,c.instanceColor.array.buffer);
 assert.equal(a.instanceColor.count,2);assert.equal(c.instanceColor.count,2);
});
