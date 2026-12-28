// Scope: the fixed internal renderer's contiguous CPU instance staging.
// Optional MZ_LANDMARK_PACK supplies the real packed r187 classes and old kit.
// The ordinary vendor/custom namespaces retain their original Matrix4 path.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as vendor from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';

const tokenKey=Symbol.for('mz.landmark.matrix-staging');
const P='src/landmarks/landmark-kit.js',I='src/core/integration.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read(P),integration=read(I),base=process.env.MZ_LANDMARK_BASE,pack=process.env.MZ_LANDMARK_PACK;
const root=fileURLToPath(new URL('../',import.meta.url)),H=b=>createHash('sha256').update(b).digest('hex');
const originalSource=base?execFileSync('git',['show',base+':tools/mingzhu-walk-v3/'+P],{cwd:root,encoding:'utf8'}):source;
const sourceKit=(src,storage=Float32Array)=>new Function('Float32Array',src.replace(/export function /g,'function ')+';return landmarkKit;')(storage);
const tokenStart=integration.indexOf("Object.defineProperty(__mzTHREE,Symbol.for('mz.landmark.matrix-staging')");
const tokenEnd=integration.indexOf('loadCitySurfaces(__mzTHREE);',tokenStart);
assert(tokenStart>=0&&tokenEnd>tokenStart);
const grantBody=integration.slice(tokenStart,tokenEnd);
function grant(T){new Function('__mzTHREE','ri','P',grantBody)(T,T.InstancedMesh,T.Color);return T;}
let T0={...vendor},original=sourceKit(originalSource);
if(pack){
 const bytes=n=>execFileSync('unzip',['-p',pack,n],{maxBuffer:10e6});
 const engine=bytes('game.js').toString(),begin=engine.indexOf('var e=\x60attached\x60,t=1e3'),end=engine.indexOf('function R(e,t,n){Object.hasOwn(us,e)',begin);
 assert(begin>=0&&end>begin);
 T0=new Function(engine.slice(begin,end)+';return {Object3D:vn,Group:yn,Mesh:I,InstancedMesh:ri,BoxGeometry:xi,CylinderGeometry:Ci,SphereGeometry:_a,PlaneGeometry:ma,MeshStandardMaterial:L,Color:P,Vector3:N,Matrix4:new vn().matrix.constructor};')();
 const old=bytes('landmark-kit.js').toString();assert.equal(H(bytes('landmark-kit.js')),'d6f78c29cbb61811cae65c550636ff640f56ba5fec91624446aabc67751771f0');
 const tail=old.lastIndexOf('export{');assert(tail>0&&old.includes('jq as landmarkKit'));
 original=new Function(old.slice(0,tail)+';return jq;')();
}
const T=grant({...T0}),legacyT={...T0};
const m={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),panel:new T.PlaneGeometry(1,1),
 shape:new T.MeshStandardMaterial({roughness:.71}),plant:new T.MeshStandardMaterial(),grass:new T.MeshStandardMaterial()};
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
function snapshots(root){return root.children.map(mesh=>{
 assert(mesh.isInstancedMesh);
 return {geometry:mesh.geometry.id,material:mesh.material.id,count:mesh.count,
  matrix:bytes(mesh.instanceMatrix.array).toString('hex'),color:bytes(mesh.instanceColor.array).toString('hex'),
  shadow:mesh.castShadow,receive:mesh.receiveShadow,frustum:mesh.frustumCulled,
  bound:mesh.boundingSphere?[...mesh.boundingSphere.center.toArray(),mesh.boundingSphere.radius]:null};
});}
function make(kit,t=T){const root=new t.Group();return {root,k:kit(t,m,root,()=>.027)};}
const both=(a,b,fn)=>{fn(a.k);fn(b.k);};
const equal=(a,b)=>assert.deepEqual(snapshots(b.root),snapshots(a.root));
const tracked=({failAt=Infinity,throwOther=false}={})=>{
 const sizes=[];function F(n){sizes.push(n);if(n>=failAt){if(throwOther)throw Error('non-range sentinel');throw RangeError('controlled allocation denial');}return new Float32Array(n);}
 return {sizes,kit:sourceKit(source,F)};
};
test('actual core token is nonenumerable, immutable, exact-owner and stock-class identity',()=>{
 const token=T[tokenKey],p=Object.getOwnPropertyDescriptor(T,tokenKey);
 assert(token.owner===T&&Object.isFrozen(token));assert(token.mesh===T.InstancedMesh&&token.copy===T.InstancedMesh.prototype.setMatrixAt&&token.matrix===T.Matrix4&&token.color===T.Color);
 assert.deepEqual([p.enumerable,p.writable,p.configurable],[false,false,false]);
 assert.equal({...T}[tokenKey],undefined);
 assert.equal(Object.create(T)[tokenKey].owner,T);
 assert.match(T.InstancedMesh.prototype.setMatrixAt.toString(),/toArray\s*\(\s*this\.instanceMatrix\.array\s*,/);
 if(base){
  const before=execFileSync('git',['show',base+':tools/mingzhu-walk-v3/'+I],{cwd:root,encoding:'utf8'});
  const start=integration.indexOf('// Only this stable, internal renderer opts into early Float32 instance staging.');
  assert(start>=0&&start<tokenStart);
  assert.equal(integration.slice(0,start)+integration.slice(tokenEnd),before);
 }
});
test('unregistered, copied and identity-mismatched namespaces use original distinct Matrix4 clones',()=>{
 const t=tracked(),seen=[];
 class Witness extends T0.InstancedMesh{
  setMatrixAt(i,matrix){seen.push({i,matrix,originalX:matrix.elements[12]});return super.setMatrixAt(i,matrix);}
 }
 for(const namespace of [{...T0,InstancedMesh:Witness},{...T,InstancedMesh:Witness},Object.assign(Object.create(T),{InstancedMesh:Witness})]){
  const run=kit=>{const start=seen.length,q=make(kit,namespace);q.k.box(1.234567891234,0,0,1,1,1,'#112233');q.k.box(2.4567891234,1,0,1,1,1,'#445566');q.k.finish();return seen.slice(start);};
  const a=run(original),b=run(t.kit);
  // Some real Three releases also call setMatrixAt(identity) in their own
  // constructor. Compare that unchanged prefix as well as our last two rows.
  assert.deepEqual(b.map(x=>[x.i,x.originalX]),a.map(x=>[x.i,x.originalX]));
  assert.notEqual(b.at(-2).matrix,b.at(-1).matrix);assert.equal(b.at(-2).originalX,1.234567891234);assert.equal(b.at(-1).originalX,2.4567891234);
 }
 assert.equal(t.sizes.length,0);
});
test('actual numeric transforms, material order, early Float32, late mutable Color, repeat, clear and append',()=>{
 const a=make(original,legacyT),b=make(landmarkKit),ca=new T.Color('#abce12'),cb=new T.Color('#abce12');
 a.k.box(-0,.05,123.456789123,1.01,.36,.45,ca,.317,-.271,.458);
 b.k.box(-0,.05,123.456789123,1.01,.36,.45,cb,.317,-.271,.458);
 both(a,b,k=>{k.finishBox(m.plant,.2,1.22,3.34,.23,.36,.46,'#111923',.37,.15,-.12);k.cyl(1.2,3.4,5.5,.31,.52,.77,0x9b7c55,0,.4,0);k.ball(.15,.19,.5,.23,.57,.24,undefined);k.box(2,3,5,.25,.47,.59,'#fcb584');});
 ca.set('#765432');cb.set('#765432');a.k.finish();b.k.finish();equal(a,b);
 const first=snapshots(b.root);ca.set('#348ac2');cb.set('#348ac2');a.k.finish();b.k.finish();equal(a,b);
 assert.deepEqual(snapshots(b.root).slice(0,first.length),first);
 both(a,b,k=>k.box(2.32,.59,4.77,.12,.61,.72,'#12abde',.13,.71,.38));a.root.clear();b.root.clear();a.k.finish();b.k.finish();equal(a,b);
 assert.equal(b.root.children.length,first.length);assert.equal(b.root.children[0].count,first[0].count+1);
});
test('non-Number matrix components defer coercion and preserve sparse mixed rows and Color order',()=>{
 const a=make(original,legacyT),b=make(landmarkKit),ea=[],eb=[];
 function run(q,events){
  let late=7.123456789;
  const x={valueOf(){events.push('matrix-coerce');return late;}};
  const color={isColor:true,get r(){events.push('color-r');return .1;},g:.4,b:.7};
  q.k.box(.11,1,2,.32,.53,.71,'#315672');q.k.box(x,.12,.23,.36,.24,.54,color);q.k.box(.34,.43,.56,.25,.58,.26,'#9acdfe');
  assert.deepEqual(events,[]);late=2.321987654;
  q.k.finish();
 }
 run(a,ea);run(b,eb);equal(a,b);assert.deepEqual(eb,ea);assert.deepEqual(eb,['matrix-coerce','color-r']);
});
test('capacity doubles, keeps active prefix, no allocations on repeated finish, and grows after append',()=>{
 const track=tracked(),a=make(original,legacyT),b=make(track.kit);
 for(let i=0;i<9;i++)both(a,b,k=>k.box(i*.123456789,.023,i*.387,.12,.9,.6,'#afa3b2',i*.23));
 assert.deepEqual(track.sizes,[16,32,64,128,256]);a.k.finish();b.k.finish();equal(a,b);assert.equal(b.root.children[0].instanceMatrix.array.length,9*16);
 a.k.finish();b.k.finish();equal(a,b);assert.deepEqual(track.sizes,[16,32,64,128,256]);
 for(let i=9;i<17;i++)both(a,b,k=>k.box(i*.14,.33,i*.59,.19,.99,.62,'#aabbcc',i*.15));
 a.k.finish();b.k.finish();equal(a,b);assert.deepEqual(track.sizes,[16,32,64,128,256,512]);
});
test('controlled typed allocation RangeError falls back to original rows without retry; non-RangeError propagates',()=>{
 const track=tracked({failAt:32}),a=make(original,legacyT),b=make(track.kit);
 for(let i=0;i<7;i++)both(a,b,k=>k.box(i*.123456789,.023,i*.387,.12,.9,.6,'#afa3b2',i*.23));
 assert.deepEqual(track.sizes,[16,32]);a.k.finish();b.k.finish();equal(a,b);
 both(a,b,k=>k.box(9.87654321,1,2,3,4,5,'#123456'));a.k.finish();b.k.finish();equal(a,b);assert.deepEqual(track.sizes,[16,32]);
 const err=tracked({failAt:16,throwOther:true}),bad=make(err.kit);
 assert.throws(()=>bad.k.box(0,0,0,1,1,1,'#fff'),/non-range sentinel/);assert.equal(bad.root.children.length,0);
});
test('original Color errors leave preceding batch mounted, failed and later batch unmounted; retry same order',()=>{
 const a=make(original,legacyT),b=make(landmarkKit),marker=Error('deliberate color failure');
 let fail=true;const col={isColor:true,get r(){if(fail)throw marker;return .31;},g:.33,b:.42};
 both(a,b,k=>{k.box(1,2,3,.9,1.2,1.3,'#123456');k.cyl(2,3,4,.2,.3,.4,col);k.ball(3,4,5,.4,.5,.6,'#abcdef');});
 for(const q of [a,b])assert.throws(()=>q.k.finish(),e=>e===marker);
 assert.equal(a.root.children.length,1);assert.equal(b.root.children.length,1);equal(a,b);
 fail=false;a.k.finish();b.k.finish();equal(a,b);assert.equal(b.root.children.length,4);
});
test('empty kits and nonfinite/signed-zero matrix conversion retain exact old Float32 rows',()=>{
 const a=make(original,legacyT),b=make(landmarkKit);a.k.finish();b.k.finish();equal(a,b);assert.equal(b.root.children.length,0);
 const x=new T.Matrix4(),vals=[-0,Number.NaN,Infinity,-Infinity,1e-46,-1e-46,1.23456789,-1.23456789,5e37,-5e37,.1,-.1,1,-1,0,2.718281828];x.fromArray(vals);
 const mesh=new T.InstancedMesh(m.unit,m.shape,1);mesh.setMatrixAt(0,x);assert(bytes(mesh.instanceMatrix.array).equals(bytes(new Float32Array(vals))));mesh.dispose();
 let err=0;const log=console.error;
 console.error=()=>{err++;};
 try{
  both(a,b,k=>k.box(NaN,-0,Infinity,1,2,3,'#bbccdd'));a.k.finish();const countA=err;err=0;b.k.finish();assert.equal(err,countA);equal(a,b);
 }finally{console.error=log;}
});
