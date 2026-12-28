import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

// This is a map-free production-engine test, not a GPU or city benchmark.
// Set MZ_TREE_TEST_PACK to an actual accepted archive, and optionally
// MZ_TREE_TEST_BASE_REV to the baseline Git revision for an independent old source.
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const candidate=readFileSync(resolve(project,'src/environment/trees.js'),'utf8');
const integration=readFileSync(resolve(project,'src/core/integration.js'),'utf8');
const baselineRev=process.env.MZ_TREE_TEST_BASE_REV;
const baseline=baselineRev?execFileSync('git',['-C',project,'show',`${baselineRev}:tools/mingzhu-walk-v3/src/environment/trees.js`],{encoding:'utf8'}):candidate;
const packed=process.env.MZ_TREE_TEST_PACK;
const enginePath=resolve(project,'release/game.js');
const game=packed?execFileSync('unzip',['-p',resolve(packed),'game.js'],{encoding:'utf8',maxBuffer:12e6}):existsSync(enginePath)?readFileSync(enginePath,'utf8'):null;
const H=b=>createHash('sha256').update(b).digest('hex');
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
let engine;
if(game){
  const start=game.indexOf('var e=`attached`,t=1e3'),end=game.indexOf(',ls=new Map,us={',start);
  assert(start>=0&&end>start,'current Three engine boundary must be verified');
  engine=game.slice(start,end)+';';
}
const exports=';return {Object3D:vn,Group:yn,Mesh:I,InstancedMesh:ri,InstancedBufferAttribute:Zr,BufferGeometry:_r,Float32BufferAttribute:F,Color:P,Vector3:N,CanvasTexture:yi,MeshStandardMaterial:L,MeshDepthMaterial:Vte,MeshBasicMaterial:Dr,Texture:Xt,SRGBColorSpace:Ke,DoubleSide:2};';
const species=['camphor','plane','ginkgo','willow','pine','maple'];
function realm(){
  // Independently seeded test input for each realm; no recorded trace or
  // production seed, no UUID rewriting and no compensation calls.
  let seed=0x3d316a31,draws=0;
  const math=Object.create(Math);
  Object.defineProperty(math,'random',{value:()=>{draws++;return ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}});
  const T=new Function('Math',engine+exports)(math);
  return {T,draws:()=>draws};
}
function factory(source,T){
  // Stub only the non-rendered DOM image/texture upload dependency. All
  // planting, LOD decisions, geometry and instance writes are production code.
  const imports=source.match(/^import .*;$/gm);
  assert.equal(imports.length,4);
  const body=source.replace(/^import .*;$/gm,'').replace(/\bexport function /g,'function ').replace('import.meta.url','"file:///qa/environment/trees.js"');
  const document={createElement(name){assert.equal(name,'canvas');return {width:0,height:0,getContext(mode){assert.equal(mode,'2d');return {drawImage(){}}}}}};
  const textureImage=()=>({decode:()=>Promise.resolve()});
  return new Function('seasonUniform','atmosphere','city','textureImage','document',body+';return createTreeCover;')({value:0},{sun:{value:new T.Vector3()},day:{value:1}},{},textureImage,document);
}
async function owner(source,reuse,configure){
  const {T,draws}=realm();if(configure)configure(T);
  const scene=new T.Group(),weather={wind:{value:0},time:{value:0},dark:{value:0}};
  const cover=factory(source,T)(T,scene,()=>0,weather,new T.Texture(),reuse===undefined?undefined:{reuseImmutableLodBacking:reuse});await cover.ready;
  return {T,cover,scene,root:scene.children[0],draws};
}
function put(o,cx=0,cz=0,count=144){
  for(let k=0;k<count;k++){
    const x=cx+1+(k%12)*8.8,z=cz+1+Math.floor(k/12)*8.8,kind=species[k%species.length];
    if(k%9===0)o.cover.shrub(x,0,z,1.1,1.4,.88,kind,k+17);
    else o.cover.add(x,0,z,3.5+(k%5)*.8,kind,k+17,.9,'soil');
  }
}
const step=(o,level,cx=0,cz=0)=>level===2?o.cover.update(cx,cz,true,true,false):level===1?o.cover.update(cx-100,cz+54,false,true,false):o.cover.update(cx+54,cz+54,false,true,false);
const list=(o,level)=>o.root.children.flatMap(g=>g.children.filter(m=>m.isInstancedMesh&&m.userData.treeDetail===level));
const cellKey=m=>[Math.floor(m.instanceMatrix.array[12]/112),Math.floor(m.instanceMatrix.array[14]/112)].join(',');
const key=m=>[cellKey(m),m.name,m.userData.plantForm].join('|');
const attrs=m=>[m.instanceMatrix,m.instanceColor];
function pairs(o){const far=new Map(list(o,2).map(m=>[key(m),m]));return list(o,1).map(m=>[m,far.get(key(m))]).filter(([,n])=>n);}
function aliasFacts(o){
  const all=pairs(o),shared=[];
  for(const [a,b] of all){
    assert.notEqual(a,b);assert.notEqual(a.uuid,b.uuid);assert.notEqual(a.geometry,b.geometry);
    assert.notEqual(a.instanceMatrix,b.instanceMatrix);assert.notEqual(a.instanceColor,b.instanceColor);
    const mm=a.instanceMatrix.array===b.instanceMatrix.array,cc=a.instanceColor.array===b.instanceColor.array;
    assert.equal(mm,cc,'the pair must share both eligible attributes atomically or neither');
    if(mm)shared.push([a,b]);
  }
  return {pairs:all.length,shared:shared.length,rows:shared.reduce((n,[m])=>n+m.count,0)};
}
function meta(a){return a?{type:a.constructor.name,count:a.count,itemSize:a.itemSize,normalized:a.normalized,usage:a.usage,gpuType:a.gpuType,name:a.name,version:a.version,ranges:a.updateRanges.map(x=>({...x})),meshPerAttribute:a.meshPerAttribute,bytes:H(bytes(a.array))}:null;}
function snapshot(o){
  const out=[];
  o.root.traverse(m=>{
    const g=m.geometry,mat=m.material;
    out.push({id:m.id,uuid:m.uuid,type:m.type,name:m.name,visible:m.visible,cast:m.castShadow,receive:m.receiveShadow,auto:m.matrixAutoUpdate,order:m.renderOrder,info:m.userData,
      matrix:m.matrix.toArray(),sphere:m.boundingSphere?[...m.boundingSphere.center.toArray(),m.boundingSphere.radius]:null,
      geometry:g?{id:g.id,uuid:g.uuid,draw:g.drawRange,index:meta(g.index),attrs:Object.fromEntries(Object.entries(g.attributes).map(([n,a])=>[n,meta(a)])),sphere:g.boundingSphere?[...g.boundingSphere.center.toArray(),g.boundingSphere.radius]:null}:null,
      material:mat?{id:mat.id,uuid:mat.uuid,type:mat.type,color:mat.color?.toArray(),map:mat.map?.uuid,side:mat.side,alpha:mat.alphaTest,key:mat.customProgramCacheKey()}:null,
      instanceMatrix:meta(m.instanceMatrix),instanceColor:meta(m.instanceColor)});
  });
  return {draws:o.draws(),rows:out};
}
const equal=(a,b)=>assert.deepEqual(snapshot(a),snapshot(b),'original objects, flags, every array, bounds, UUIDs and RNG calls must match');
const hidden=o=>o.cover.update(4000,4000,false,true,false);
function noAlias(o){assert.equal(aliasFacts(o).shared,0);}
function unchangedPair(o){const m=aliasFacts(o);assert(m.pairs>0);assert.equal(m.shared,m.pairs);return m;}
async function oldNew(){return [await owner(baseline,false),await owner(candidate,true)];}
function finish(o){o.cover.dispose();assert.equal(o.scene.children.length,0);}

test('only the existing internal production call explicitly opts in',()=>{
  assert.match(integration,/createTreeCover\(__mzTHREE,U,K,__mzU,\(__mzGlow\?\?=contactTexture\(__mzTHREE\)\),\{reuseImmutableLodBacking:true\}\)/);
  assert.match(candidate,/\{reuseImmutableLodBacking=false\}=\{\}/);
});

test('real Three: both orders, near, hidden, repeat and default API exactly preserve old data', {skip:!engine},async()=>{
  for(const order of [[1,2],[2,1]]){
    const [a,b]=await oldNew(),legacy=await owner(candidate,undefined);
    for(const o of [a,b,legacy])put(o);for(const l of order){for(const o of [a,b,legacy])step(o,l);equal(a,b);equal(a,legacy);}
    noAlias(a);noAlias(legacy);unchangedPair(b);
    for(const l of [0,1,2,1]){for(const o of [a,b,legacy])step(o,l);equal(a,b);equal(a,legacy);}
    for(const o of [a,b,legacy])hidden(o);equal(a,b);equal(a,legacy);for(const o of [a,b,legacy])step(o,1);equal(a,b);equal(a,legacy);
    const [m,n]=pairs(b)[0],old=n.instanceMatrix.array,attr=n.instanceMatrix;let peerDisposed=0;const h=()=>peerDisposed++;n.addEventListener('dispose',h);m.dispose();assert.equal(peerDisposed,0);assert.equal(n.instanceMatrix,attr);assert.equal(n.instanceMatrix.array,old);n.removeEventListener('dispose',h);
    for(const o of [a,b,legacy])finish(o);
  }
});

test('real revision negatives: late add and equal-count replacement do not relink stale levels', {skip:!engine},async()=>{
  for(const equalCount of [false,true]){
    const [a,b]=await oldNew();for(const o of [a,b]){put(o);step(o,2);
      if(equalCount)o.cover.reserveRoads({occupied:()=>false},{onPavement:(x,z)=>x===9.8&&z===1});
      o.cover.add(103,0,102,6,equalCount?'plane':'camphor',567890,.85,'soil');step(o,1);}
    equal(a,b);noAlias(b);assert(pairs(b).some(([m,n])=>equalCount?m.count===n.count&&!bytes(m.instanceMatrix.array).equals(bytes(n.instanceMatrix.array)):m.count!==n.count));
    for(const o of [a,b])finish(o);
  }
});

test('unchanged road filtering and blocked insertion preserve eligibility; row exposure is permanent', {skip:!engine},async()=>{
  for(const expose of [false,true]){
    const [a,b]=await oldNew();for(const o of [a,b]){put(o);step(o,1);o.cover.reserveRoads({occupied:()=>false},{onPavement:(x,z)=>x===105&&z===105});o.cover.add(105,0,105,4,'camphor',1);
      if(expose){let calls=0;assert.throws(()=>o.cover.nearbyCrowns(12,12,40,()=>{calls++;throw Error('external callback')}),/external callback/);assert.equal(calls,1);}
      step(o,2);}
    equal(a,b);if(expose)noAlias(b);else unchangedPair(b);for(const o of [a,b])finish(o);
  }
});

test('a retained external row can change a same-count level; explicit read-only scope declines the whole cell', {skip:!engine},async()=>{
  const [a,b]=await oldNew();for(const o of [a,b]){put(o);step(o,2);let row;o.cover.nearbyCrowns(15,15,45,p=>{row??=p});assert(row);row.tone=.27;step(o,1);}equal(a,b);noAlias(b);for(const o of [a,b])finish(o);
});

test('mismatched metadata, exact same-count bit change and unsupported class decline only the pair', {skip:!engine},async()=>{
  for(const mutation of ['version','rawbit','metadata']){
    const [a,b]=await oldNew();for(const o of [a,b]){put(o);step(o,2);const m=list(o,2)[0];if(mutation==='version')m.instanceColor.needsUpdate=true;else if(mutation==='rawbit')new Uint32Array(m.instanceMatrix.array.buffer)[0]^=1;else m.instanceColor.name='external use';step(o,1);}equal(a,b);const q=aliasFacts(b);assert(q.pairs>1&&q.shared===q.pairs-1);for(const o of [a,b])finish(o);
  }
  const o=await owner(candidate,true,T=>{delete T.InstancedBufferAttribute});put(o);step(o,1);step(o,2);noAlias(o);finish(o);
});

test('partially built throwing level is not a donor, and old failure semantics are preserved', {skip:!engine},async()=>{
  async function failing(source,reuse){let calls=0,fail=true;const o=await owner(source,reuse,T=>{const Stock=T.InstancedMesh;T.InstancedMesh=class extends Stock{constructor(...a){super(...a);if(fail&&++calls===2)throw Error('local batch failure')}}});put(o);assert.throws(()=>step(o,2),/local batch failure/);fail=false;step(o,1);return o;}
  const a=await failing(baseline,false),b=await failing(candidate,true);equal(a,b);noAlias(b);for(const o of [a,b])finish(o);
});

test('independent reflection and stand owners never share instance backing', {skip:!engine},async()=>{
  const [a,b]=await oldNew();for(const o of [a,b]){put(o);step(o,1);step(o,2);const root=new o.T.Group(),rows=[{x:1,y:0,z:1,h:3,kind:'camphor',width:1,depth:1,yaw:0,tone:.9,variation:0,site:'soil'}];o.cover.stand(root,rows,1);o.cover.stand(root,rows,2);const stand=root.children.filter(m=>m.isInstancedMesh);assert.equal(stand.length,2);assert.notEqual(stand[0].instanceMatrix.array,stand[1].instanceMatrix.array);assert.notEqual(stand[0].instanceColor.array,stand[1].instanceColor.array);const r=o.cover.reflection(rows,()=>0);const reflect=r.root.children[0];for(const m of list(o,2)){assert.notEqual(m.instanceMatrix.array,reflect.instanceMatrix.array);assert.notEqual(m.instanceColor.array,reflect.instanceColor.array);}for(const m of stand)m.dispose();reflect.dispose();r.material.dispose();}equal(a,b);for(const o of [a,b])finish(o);
});

function backing(o){const map=new Map();for(const m of [...list(o,1),...list(o,2)])for(const a of attrs(m))map.set(a.array.buffer,a.array.buffer.byteLength);return {buffers:map.size,bytes:[...map.values()].reduce((x,y)=>x+y,0)};}

test('map-free real retained sample, paired memory/time; no full-city/GPU/FPS claim', {skip:!engine||!global.gc},async()=>{
  const grid=[];for(let i=0;i<7;i++)for(let j=0;j<7;j++)grid.push([(i-3)*336,(j-3)*336]);
  const result=[];
  for(const order of [[false,true],[true,false]]){
    const row={};
    for(const reuse of order){
      global.gc();const o=await owner(reuse?candidate:baseline,reuse);for(const [x,z] of grid)put(o,x,z);global.gc();const mem0=process.memoryUsage();const t=performance.now();step(o,2);for(const [x,z]of grid)step(o,1,x,z);const elapsed=performance.now()-t;global.gc();const mem1=process.memoryUsage();const count=aliasFacts(o),logical=backing(o),digest=H(JSON.stringify(snapshot(o)));row[reuse?'B':'A']={elapsedMS:elapsed,logical,aliases:count,actualArrayBuffersDelta:mem1.arrayBuffers-mem0.arrayBuffers,actualHeapDelta:mem1.heapUsed-mem0.heapUsed,digest};finish(o);
    }
    assert.equal(row.A.digest,row.B.digest);assert.equal(row.A.aliases.shared,0);assert.equal(row.B.aliases.shared,row.B.aliases.pairs);assert.equal(row.A.logical.bytes-row.B.logical.bytes,row.B.aliases.rows*76);result.push({order,row});global.gc();
  }
  console.log('TREE_LOD_REAL_PAIRED '+JSON.stringify({scope:'49 synthetic map-free cells *144 plants; actual engine/production source; CPU only',gameSHA:H(game),actualPairs:result}));
});
