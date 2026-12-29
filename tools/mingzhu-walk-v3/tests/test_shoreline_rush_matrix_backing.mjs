// Actual embedded r187 Native namespace, synthetic anonymous rings only.
// The controlled allocator records real attribute upload logic, not browser GPU time.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {shoreline} from '../src/environment/shoreline.js';
import {atmosphere} from '../src/environment/atmosphere.js';
import {landmarkMatrixStaging} from '../src/landmarks/landmark-kit.js';
import {beforeRushMatrixBacking,beforeRushMatrixIntegration} from './shoreline-rush-matrix-legacy-inverse.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const H=s=>createHash('sha256').update(s).digest('hex');
const src=read('src/environment/shoreline.js'),integration=read('src/core/integration.js');
const oldSrc=beforeRushMatrixBacking(src),oldIntegration=beforeRushMatrixIntegration(integration);
const old=new Function('atmosphere',oldSrc.replace("import {atmosphere} from './atmosphere.js';",'').replace('export function shoreline','function shoreline')+'\nreturn shoreline;')(atmosphere);
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i);return s.slice(i,j);};
const engine=read('src/core/game.js.in');
const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
const tokenStart="Object.defineProperty(__mzTHREE,Symbol.for('mz.landmark.matrix-staging'),";
assert.equal(integration.split(tokenStart).length,2);
const token=cut(integration,tokenStart,'})});')+'})});';
const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';'+token+'\nreturn __mzTHREE;')(()=>{throw Error('No renderer in Native test');});
const key=Symbol.for('mz.landmark.matrix-staging');
assert.equal(T[key].owner,T);assert.equal(T[key].copy,T.InstancedMesh.prototype.setMatrixAt);
assert(landmarkMatrixStaging(T,new T.Object3D()));
const allocator=cut(engine,'function Nne(e){','var fo={alphahash_fragment:');
assert(allocator.includes('a.length===0)e.bufferSubData(r,0,i)')&&allocator.includes('n.start*i.BYTES_PER_ELEMENT,i,n.start,n.count'));
const actualAttributes=new Function(allocator+'return Nne;')();
const raw=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const equalBits=(a,b)=>{assert.equal(a.byteLength,b.byteLength);assert.equal(Buffer.compare(raw(a),raw(b)),0);};
const retainSrc=cut(src,'const rushMatrixPageRows=','// Place small reeds');
const retain=new Function(retainSrc+'\nreturn retainRushMatrix;')();
const rowLimit=(1<<24)/16,pageBytes=256*16*4;
const options={reuseRetainedRushMatrices:true};
function recorder(){
 let bound;const memory=new Map(),calls=[];
 const gl={FLOAT:5126,ARRAY_BUFFER:34962,createBuffer:()=>({}),bindBuffer(_t,b){bound=b;},
  bufferData(_t,a){memory.set(bound,Buffer.from(raw(a)));calls.push(['full',a.byteLength]);},
  bufferSubData(_t,offset,a,start=0,count=a.length){const b=raw(a).subarray(start*a.BYTES_PER_ELEMENT,(start+count)*a.BYTES_PER_ELEMENT);b.copy(memory.get(bound),offset);calls.push(['update',b.byteLength]);},
  deleteBuffer(b){assert(memory.delete(b));}};
 const attrs=actualAttributes(gl);
 return {calls,submit(a,n){const i=calls.length;attrs.update(a,gl.ARRAY_BUFFER);const b=memory.get(attrs.get(a).buffer);assert.equal(Buffer.compare(b.subarray(0,n*a.itemSize*4),raw(a.array).subarray(0,n*a.itemSize*4)),0);return calls.slice(i);},
  dispose(a){if(attrs.get(a))attrs.remove(a);assert.equal(memory.size,0);}};
}
// Every numeric input below is fabricated local geometry; let the real owner
// produce its rows. No map asset, facility record, location, or route is read.
const ring=Array.from({length:48},(_,i)=>{const a=i*Math.PI*2/48;return [1200*Math.cos(a),1200*Math.sin(a)];});
const anonymous=[['water','anonymous-synthetic','synthetic ring','lake',0,ring]];
// Fault-free synthetic input for the existing alternative water branch itself:
// take its original comparison literal internally, never any data record.
const selector=/if\(String\(id\)==='([^']+)'&&kind==='water'\)/.exec(oldSrc);
assert(selector&&selector.length===2);
const oldWaterBranch=[['water',selector[1],'synthetic water branch','lake',0,ring]];
const flat=()=>0,nonflat=(x,z)=>.2+.04*Math.sin(x*.003)+.03*Math.cos(z*.001);
function withProbe(fn,failPage=0){
 const Native=globalThis.Float32Array,oldClone=T.Matrix4.prototype.clone,pages=[];
 let clones=0,tries=0,failed=0;
 const pageStack=()=>/\bat retainRushMatrix\s*\(/.test(new Error().stack??'');
 const newArray=new Proxy(Native,{construct(target,args){
  const page=args.length===1&&args[0]===256*16&&pageStack();
  if(page){tries++;if(tries===failPage){failed++;throw new RangeError('controlled owner page allocation');}}
  const value=Reflect.construct(target,args,target);if(page)pages.push(value);return value;
 }});
 T.Matrix4.prototype.clone=function(...a){if(/\bat rush\s*\(/.test(new Error().stack??''))clones++;return Reflect.apply(oldClone,this,a);};
 globalThis.Float32Array=newArray;
 try{const value=fn();return {value,stats:{clones,tries,failed,pages}};}
 finally{globalThis.Float32Array=Native;T.Matrix4.prototype.clone=oldClone;}
}
function construct(fn,limit,ground,opt=undefined,namespace=T,failPage=0,water=false){
 const random=Math.random;let seed=18373,rng=0,checks=0;const points=[];
 Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{
  const {value,stats}=withProbe(()=>{
   const scene=new namespace.Scene();
   const update=fn(namespace,scene,water?oldWaterBranch:anonymous,ground,(x,z)=>{
    checks++;if(points.length>=limit)return false;points.push([x,z]);return true;
   },opt);
   const mesh=scene.children.find(o=>o.isInstancedMesh),lake=scene.children.find(o=>o.isMesh&&!o.isInstancedMesh);
   assert(mesh?.isInstancedMesh);assert.equal(!!lake,water);assert.equal(points.length,limit);
   assert.equal(mesh.instanceMatrix.count,Math.max(1,limit));assert.equal(mesh.count,0);assert.equal(mesh.visible,false);
   return {scene,mesh,lake,update,a:mesh.instanceMatrix};
  },failPage);
  return {...value,stats,points,checks,seed,rng};
 }finally{Math.random=random;}
}
function staticState(p){
 const geometry=g=>({attributes:Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.count,a.normalized,H(raw(a.array))]),index:g.index&&H(raw(g.index.array))});
 const material=m=>[m.uuid,m.type,m.side,m.vertexColors,m.roughness,m.vertexShader,m.fragmentShader,m.onBeforeCompile.toString()];
 const nodes=p.scene.children.map(o=>[o.uuid,o.geometry.uuid,geometry(o.geometry),material(o.material),o.receiveShadow,o.castShadow,o.frustumCulled,o.position.toArray(),o.rotation.toArray(),o.scale.toArray()]);
 const fake={uniforms:{},vertexShader:'#include <begin_vertex>'};p.mesh.material.onBeforeCompile(fake);
 assert.equal(fake.uniforms.rushTime,atmosphere.time);assert.equal(fake.uniforms.rushRain,atmosphere.wet);
 return {uuid:p.scene.uuid,nodes,shader:fake.vertexShader};
}
function visibleRows(points,x,z,radius){
 const selected=points.map(([px,pz],i)=>({px,pz,i,ix:Math.floor(px/72),iz:Math.floor(pz/72)})).filter(p=>(p.px-x)**2+(p.pz-z)**2<radius*radius);
 selected.sort((a,b)=>a.ix-b.ix||a.iz-b.iz||a.i-b.i);return selected;
}
function comparePair(label,limit,ground,opt,namespace=T,failPage=0,expectedStaged=limit,water=false){
 const A=construct(old,limit,ground,undefined,T,0,water),B=construct(shoreline,limit,ground,opt,namespace,failPage,water);
 const expectedPages=Math.ceil(expectedStaged/256);
 assert.equal(A.stats.clones,limit);assert.equal(A.stats.tries,0);assert.equal(A.stats.pages.length,0);
 assert.equal(B.stats.clones,limit-expectedStaged);assert.equal(B.stats.pages.length,expectedPages);
 assert.equal(B.stats.tries,expectedPages+(failPage?1:0));assert.equal(B.stats.failed,failPage?1:0);
 assert(B.stats.pages.every(p=>p instanceof Float32Array&&p.length===4096&&p.byteLength===pageBytes));
 assert.equal(new Set(B.stats.pages.map(p=>p.buffer)).size,expectedPages);assert(B.stats.pages.every(p=>p.buffer!==B.a.array.buffer));
 assert.deepEqual([A.rng,A.seed,A.checks],[B.rng,B.seed,B.checks]);assert.equal(H(JSON.stringify(A.points)),H(JSON.stringify(B.points)));
 assert.deepEqual(staticState(A),staticState(B));assert.notEqual(A.a.array.buffer,B.a.array.buffer);equalBits(A.a.array,B.a.array);
 const ga=recorder(),gb=recorder(),usedA=new Set(),usedB=new Set(),seen=new Set();let cx=Infinity,cz=Infinity,lastRadius=-1,active=[],ticks=0,visibleUploads=0,submitted=0,first=true;
 const setter=T.InstancedMesh.prototype.setMatrixAt,random=Math.random;let updateRng=0;
 function tick(x,z,overview=false,smooth=false,t=1,stage=1){
  const radius=overview?0:smooth?95:145,refresh=!(lastRadius===radius&&Math.hypot(cx-x,cz-z)<8);
  const av=A.a.version,bv=B.a.version,oldRanges=A.a.updateRanges.map(r=>({...r}));let callsA=0,callsB=0;
  T.InstancedMesh.prototype.setMatrixAt=function(i,m){
   if(this===A.mesh){assert.equal(i,callsA++);usedA.add(m);}
   if(this===B.mesh){assert.equal(i,callsB++);usedB.add(m);}
   return Reflect.apply(setter,this,[i,m]);
  };
  Math.random=()=>{updateRng++;return random();};
  try{A.update(x,z,overview,smooth,t,stage);B.update(x,z,overview,smooth,t,stage);}
  finally{T.InstancedMesh.prototype.setMatrixAt=setter;Math.random=random;}
  if(refresh){cx=x;cz=z;lastRadius=radius;active=radius?visibleRows(A.points,x,z,radius):[];for(const p of active)seen.add(p.i);}
  assert.equal(callsA,refresh?active.length:0);assert.equal(callsB,callsA);
  assert.equal(A.mesh.count,active.length);assert.equal(B.mesh.count,active.length);assert.equal(A.mesh.visible,!!active.length);assert.equal(B.mesh.visible,!!active.length);
  equalBits(A.a.array,B.a.array); // Includes unwritten and stale tail, signed zero and NaN bits.
  for(let i=0;i<active.length;i++){assert(Object.is(A.a.array[16*i+12],Math.fround(active[i].px)));assert(Object.is(A.a.array[16*i+14],Math.fround(active[i].pz)));}
  assert.equal(A.a.version-av,refresh&&active.length?1:0);assert.equal(B.a.version-bv,A.a.version-av);
  assert.deepEqual(A.a.updateRanges,B.a.updateRanges);
  if(refresh&&active.length)assert.deepEqual(A.a.updateRanges,[{start:0,count:active.length*16}]);else assert.deepEqual(A.a.updateRanges,oldRanges);
  if(water){assert.equal(A.lake.visible,B.lake.visible);assert.deepEqual(A.lake.material.uniforms,B.lake.material.uniforms);assert.equal(B.lake.material.uniforms.wave.value,t);assert.equal(B.lake.material.uniforms.daylight.value,[.78,1,.68,.22][stage]??1);}
  if(active.length){const a=ga.submit(A.a,active.length),b=gb.submit(B.a,active.length);assert.deepEqual(a,b);
   if(first){assert.deepEqual(a,[['full',A.a.array.byteLength]]);first=false;}
   else if(refresh){assert.deepEqual(a,[['update',active.length*64]]);visibleUploads++;}
   else assert.deepEqual(a,[]);
   if(a.length)submitted+=a[0][1];
  }
  ticks++;
 }
 const firstPoint=A.points[0]??[0,0];const [x,z]=firstPoint;
 tick(x,z);tick(x+7.5,z,false,false,2,0);tick(x+8,z,false,false,3,2);tick(x,z,false,true,4,3);
 tick(x+10000,z,false,true,5,1);tick(x,z,true,false,6,9);tick(x,z,false,false,7,1);
 // Visit all rows through real distance checks, no direct visibility override.
 for(let i=0;i<A.points.length;i+=12)tick(...A.points[i]);
 for(let i=0;i<A.points.length;i++)if(!seen.has(i))tick(...A.points[i]);
 assert.equal(seen.size,limit);assert.equal(usedA.size,limit);assert.equal(usedB.size,limit-expectedStaged+(expectedStaged?1:0));assert.equal(updateRng,0);
 const endStaticA=staticState(A),endStaticB=staticState(B);assert.deepEqual(endStaticA,endStaticB);
 let disposal=0;
 for(const p of [A,B]){for(const o of p.scene.children){o.geometry.addEventListener('dispose',()=>disposal++);o.material.addEventListener('dispose',()=>disposal++);o.geometry.dispose();o.material.dispose();}}
 assert.equal(disposal,water?8:4);ga.dispose(A.a);gb.dispose(B.a);
 for(const p of B.stats.pages)assert.equal(p.byteLength,pageBytes);
 return {label,rows:limit,staged:expectedStaged,oldClones:A.stats.clones,newClones:B.stats.clones,actualPages:expectedPages,pageBytes:expectedPages*pageBytes,oldLogicalMatrixNumberBytes:limit*128,newLogicalMatrixBytes:(limit-expectedStaged)*128+expectedPages*pageBytes,allocationFailures:B.stats.failed,actualScratchIdentities:expectedStaged?1:0,allVisibleRows:seen.size,ticks,controlledVisibleUploads:visibleUploads,controlledSubmittedBytes:submitted,assetDisposes:disposal,rng:A.rng,updateRng};
}
test('known whole raw inverses, one real production opt-in, and actual finite/page/cap boundary checks',()=>{
 assert.equal(H(oldSrc),'5172e9c395e09011886efbc35aae3bc050885beb1af04f6b6e09c23e78464889');assert.equal(H(oldIntegration),'14994492ba63647fbacef3acac7ec113b74d4cd1abde26ced631e8439cdae47a');
 assert.equal(integration.split('{reuseRetainedRushMatrices:true}').length,2);assert(!oldIntegration.includes('reuseRetainedRushMatrices'));
 assert.throws(()=>beforeRushMatrixBacking(src+'\n'));assert.throws(()=>beforeRushMatrixIntegration(integration+'\n'));
 const store={pages:[],count:0,blocked:false},m=new T.Matrix4();m.elements[0]=-0;m.elements[1]=1/3;m.elements[2]=2**-145;
 for(let i=0;i<257;i++){assert.equal(retain(store,m),i);const page=store.pages[Math.floor(i/256)];const scratch=new T.Matrix4().fromArray(page,(i%256)*16);const a=new Float32Array(16),b=new Float32Array(16);m.toArray(a);scratch.toArray(b);equalBits(a,b);assert(Object.is(b[0],-0));}
 assert.equal(store.pages.length,2);assert.equal(store.count,257);assert(store.pages.every(p=>p.byteLength===pageBytes));
 let coercions=0;const cases=[Infinity,-Infinity,NaN,Number.MAX_VALUE,-Number.MAX_VALUE,undefined,'1',1n,{valueOf(){coercions++;return 1;}}];
 for(const v of cases){const bad=new T.Matrix4();bad.elements[1]=v;assert.equal(retain(store,bad),-1);assert.equal(store.count,257);}
 const sparse=new T.Matrix4();delete sparse.elements[1];assert.equal(retain(store,sparse),-1);
 for(const values of [null,{},new Float32Array(16),Array(15).fill(1)])assert.equal(retain(store,{elements:values}),-1);
 assert.equal(coercions,0);assert.equal(retain(null,m),-1);assert.equal(retain({pages:[],count:rowLimit,blocked:false},m),-1);assert.equal(retain({pages:[],count:0,blocked:true},m),-1);
 const Native=globalThis.Float32Array;globalThis.Float32Array=new Proxy(Native,{construct(){throw new TypeError('controlled non-RangeError');}});
 try{assert.throws(()=>retain({pages:[],count:0,blocked:false},m),TypeError);}finally{globalThis.Float32Array=Native;}
});
test('real r187 owner / unsigned F32 bytes, original setter and dirty uploads at page boundaries',()=>{
 const results=[comparePair('empty',0,flat,options),comparePair('255',255,flat,options),comparePair('256',256,nonflat,options),comparePair('257',257,nonflat,options,T,0,257,true)];
 console.log('controlled anonymous owner actual row/page/allocator aggregates',JSON.stringify(results));
});
test('true default and strict namespace plus malformed-number / page allocation fallback',()=>{
 const untokened={...T};assert.equal(untokened[key],undefined);
 const wrongCtor={...T,Matrix4:class extends T.Matrix4{}};Object.defineProperty(wrongCtor,key,{value:Object.freeze({...T[key],owner:wrongCtor})});
 const wrongSetter={...T};Object.defineProperty(wrongSetter,key,{value:Object.freeze({...T[key],owner:wrongSetter,copy:()=>{throw Error('bad token');}})});
 const results=[comparePair('default',17,flat,undefined,T,0,0),comparePair('false',17,flat,{reuseRetainedRushMatrices:false},T,0,0),comparePair('noToken',17,flat,options,untokened,0,0),comparePair('wrongCtor',17,flat,options,wrongCtor,0,0),comparePair('wrongSetter',17,flat,options,wrongSetter,0,0),comparePair('NaN',17,()=>NaN,options,T,0,0),comparePair('Float32 overflow',17,()=>Number.MAX_VALUE,options,T,0,0),comparePair('mixed page RangeError',257,nonflat,options,T,2,256)];
 console.log('controlled explicit old fallback aggregate',JSON.stringify(results));
});
