// Actual stock shoreline and current embedded Three. Controlled buffer-call
// recorder verifies transferred bytes, not a claim about GPU time or FPS.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {test} from 'node:test';
import {shoreline} from '../src/environment/shoreline.js';
import {atmosphere} from '../src/environment/atmosphere.js';
import {beforeRushMatrixBacking} from './shoreline-rush-matrix-legacy-inverse.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const file='src/environment/shoreline.js';
const oldDirty='    mesh.count=count;mesh.visible=!!count;mesh.instanceMatrix.needsUpdate=true;';
const activeDirty=`    mesh.count=count;mesh.visible=!!count;
    if(count){
      const a=mesh.instanceMatrix;
      a.clearUpdateRanges();
      a.addUpdateRange(0,count*a.itemSize);
      a.needsUpdate=true;
    }`;
const src=beforeRushMatrixBacking(read(file));
assert.equal(src.split(activeDirty).length,2);
const prior=src.replace(activeDirty,oldDirty);
if(process.env.MZ_SHORE_UPLOAD_BASE)assert.equal(prior,execFileSync('git',['show',process.env.MZ_SHORE_UPLOAD_BASE+':tools/mingzhu-walk-v3/'+file],{cwd:new URL('../',import.meta.url),encoding:'utf8'}));
const old=new Function('atmosphere',prior.replace("import {atmosphere} from './atmosphere.js';",'').replace('export function shoreline','function shoreline')+'\nreturn shoreline;')(atmosphere);
const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('No renderer in Native test');});
assert.equal(new T.CanvasTexture().source.isTextureSource,true);
const allocator=cut(engine,'function Nne(e){','var fo={alphahash_fragment:');
assert(allocator.includes('a.length===0)e.bufferSubData(r,0,i)')&&allocator.includes('n.start*i.BYTES_PER_ELEMENT,i,n.start,n.count'));
const actualAttributes=new Function(allocator+'return Nne;')();
const water=JSON.parse(read('base/assets/district.json')).features.filter(f=>f[0]==='water');
const maps=['swan','feicui','nanyan','botanic'].map(k=>JSON.parse(read('src/assets/'+k+'-map.json')));
for(const [i,ring] of [maps[0].outer,maps[1].outer,maps[2].outer,maps[3].reservoir].entries())water.push(['water','test-map-'+i,'','lake',0,ring]);
const lakeRow=water.find(f=>String(f[1])==='304107293');
assert(lakeRow&&water.length>40);
const raw=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
function recorder(){
 let buffer;const memory=new Map(),calls=[];
 const gl={FLOAT:5126,ARRAY_BUFFER:34962,createBuffer:()=>({}),bindBuffer(_t,b){buffer=b;},
  bufferData(_t,a){memory.set(buffer,raw(a).slice());calls.push(['full',a.byteLength]);},
  bufferSubData(_t,offset,a,start=0,count=a.length){
   const bytes=raw(a).subarray(start*a.BYTES_PER_ELEMENT,(start+count)*a.BYTES_PER_ELEMENT);
   memory.get(buffer).set(bytes,offset);calls.push(['update',bytes.byteLength]);
  },deleteBuffer(b){memory.delete(b);}};
 const attributes=actualAttributes(gl);
 return {calls,submit(a,n){const i=calls.length;attributes.update(a,gl.ARRAY_BUFFER);
    assert.deepEqual(memory.get(attributes.get(a).buffer).subarray(0,n*a.itemSize*4),raw(a.array).subarray(0,n*a.itemSize*4));
    return calls.slice(i);},
  dispose(a){attributes.remove(a);assert.equal(memory.size,0);}};
}
function create(fn,ground){
 const scene=new T.Scene(),update=fn(T,scene,water,ground,()=>true);
 const mesh=scene.getObjectByName('水岸 · 芦苇浅滩'),lake=scene.getObjectByName('奥体人工湖水面');
 assert(mesh?.isInstancedMesh&&lake?.isMesh);
 return {scene,update,mesh,lake,a:mesh.instanceMatrix};
}
function staticState(p){
 const data=o=>({name:o.name,visible:o.visible,count:o.count,shadow:o.receiveShadow,
   geo:Object.entries(o.geometry.attributes).map(([k,v])=>[k,Array.from(v.array)]),indices:o.geometry.index&&Array.from(o.geometry.index.array),
   material:[o.material.type,o.material.side,o.material.vertexColors,o.material.roughness,o.material.vertexShader,o.material.fragmentShader,o.material.onBeforeCompile.toString()]});
 const fake={uniforms:{},vertexShader:'#include <begin_vertex>'};
 p.mesh.material.onBeforeCompile(fake);
 assert.equal(fake.uniforms.rushTime,atmosphere.time);assert.equal(fake.uniforms.rushRain,atmosphere.wet);
 return {count:p.scene.children.length,reed:data(p.mesh),lake:data(p.lake),shader:fake.vertexShader};
}
test('real shoreline owner and stock r187 allocator: full first allocation, exact active range and complete CPU parity',()=>{
 const totals=[];
 for(const ground of [()=>0,(x,z)=>.23*Math.sin(x*.16)+.27*Math.cos(z*.13)]){
  const counted=fn=>{
   const original=Math.random;let seed=18763,n=0;
   Math.random=()=>{n++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   try{const p=create(fn,ground);return {p,n,next:Math.random(),uuids:[p.scene.uuid,...p.scene.children.flatMap(o=>[o.uuid,o.geometry.uuid,o.material.uuid])]};}
   finally{Math.random=original;}
  };
  const a=counted(old),b=counted(shoreline),A=a.p,B=b.p,ga=recorder(),gb=recorder();
  assert.deepEqual([b.n,b.next,b.uuids],[a.n,a.next,a.uuids]);
  assert.deepEqual(staticState(B),staticState(A));assert.equal(A.a.count,B.a.count);
  let pending=false,first=true,oldBytes=0,newBytes=0,visibleUploads=0;
  function tick(x,z,overview=false,smooth=false,t=1,stage=1,submit=true){
   const av=A.a.version,bv=B.a.version,previousRanges=B.a.updateRanges.map(r=>({...r}));
   A.update(x,z,overview,smooth,t,stage);B.update(x,z,overview,smooth,t,stage);
   const n=A.mesh.count,refresh=A.a.version!==av;
   assert.equal(B.mesh.count,n);assert.equal(B.mesh.visible,A.mesh.visible);
   assert.deepEqual(B.a.array,A.a.array);
   assert.equal(B.lake.visible,A.lake.visible);assert.deepEqual(B.lake.material.uniforms,A.lake.material.uniforms);
   assert.equal(B.lake.material.uniforms.wave.value,t);
   assert.equal(B.lake.material.uniforms.daylight.value,[.78,1,.68,.22][stage]??1);
   assert.equal(B.a.version-bv,refresh&&n?1:0);
   if(refresh&&n){assert.deepEqual(B.a.updateRanges,[{start:0,count:n*B.a.itemSize}]);pending=true;}
   else assert.deepEqual(B.a.updateRanges,previousRanges);
   if(submit&&n){const a=ga.submit(A.a,n),b=gb.submit(B.a,n);
    if(first){assert.deepEqual(a,[['full',A.a.array.byteLength]]);assert.deepEqual(b,[['full',B.a.array.byteLength]]);first=false;}
    else if(pending){assert.deepEqual(a,[['update',A.a.array.byteLength]]);assert.deepEqual(b,[['update',n*B.a.itemSize*4]]);
     oldBytes+=a[0][1];newBytes+=b[0][1];visibleUploads++;assert.equal(B.a.updateRanges.length,0);}
    else{assert.deepEqual(a,[]);assert.deepEqual(b,[]);}
    pending=false;
   }
   return n;
  }
  const [x,z]=maps[0].outer[Math.floor(maps[0].outer.length/2)];
  assert(tick(x,z)>0);
  assert(tick(x+9,z)>0);assert(tick(x+9,z,false,true)>0);
  assert(tick(x+18,z,false,false,1,1,false)>0);
  assert(tick(x+18,z,false,true,1,1,false)>0);
  assert.equal(tick(x+18,z,true,false),0); // retain pending metadata when hidden
  assert(tick(x+18,z,false,false)>0); // replace old pending prefix before actual draw
  assert(tick(x+18,z,false,false,6,0)>0); // no motion/version change
  const [lx,lz]=lakeRow[5][Math.floor(lakeRow[5].length/2)];
  assert(tick(lx,lz)>0);assert(B.lake.visible);
  const v=B.a.version;tick(lx,lz,false,false,9.25,3);
  assert.equal(B.a.version,v);assert.equal(B.lake.material.uniforms.wave.value,9.25);assert.equal(B.lake.material.uniforms.daylight.value,.22);
  assert.equal(tick(lx,lz,true),0);
  assert(tick(lx,lz,false,false)>0);
  assert(visibleUploads>=5&&newBytes<oldBytes);
  ga.dispose(A.a);gb.dispose(B.a);
  totals.push({capacity:A.a.count,visibleUploads,oldBytes,newBytes});
  for(const p of [A,B])for(const o of p.scene.children){o.geometry.dispose();o.material.dispose();}
 }
 console.log('controlled real r187 buffer calls, tracked water rings with flat and synthetic nonflat ground:',totals);
});
