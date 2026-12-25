// Existing street-lighting owner, original embedded r187 and stock allocator.
// This is a deterministic buffer-call recorder test, not a GPU timing test.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {streetLighting,lightUniforms} from '../src/rendering/street-lighting.js';
import {precinct,heldPlot} from '../src/world/district-mods.js';
import {city,streetProfile,roadsideWidths} from '../src/core/city-kit.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {bridgeLightSites,deckAt} from '../src/environment/bridge-weather.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const file='src/rendering/street-lighting.js',source=read(file);
const inverse=[
 [`  function uploadActiveInstances(attribute,count){
    if(!count)return;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count*attribute.itemSize);
    attribute.needsUpdate=true;
  }
`,''],
 ['    for(const mesh of [post,brackets,housing,lenses])uploadActiveInstances(mesh.instanceMatrix,mesh.count);\n    if(lenses.instanceColor)uploadActiveInstances(lenses.instanceColor,lenses.count);',
  '    for(const mesh of [post,brackets,housing,lenses])mesh.instanceMatrix.needsUpdate=true;\n    if(lenses.instanceColor)lenses.instanceColor.needsUpdate=true;'],
 ['      uploadActiveInstances(halos.instanceMatrix,haloCount);uploadActiveInstances(halos.instanceColor,haloCount);',
  '      halos.instanceMatrix.needsUpdate=true;halos.instanceColor.needsUpdate=true;'],
];
let prior=source;
for(const [after,before] of inverse){assert.equal(prior.split(after).length,2);prior=prior.replace(after,before);}
if(process.env.MZ_STREET_LIGHT_UPLOAD_BASE)assert.equal(prior,execFileSync('git',['show',process.env.MZ_STREET_LIGHT_UPLOAD_BASE+':tools/mingzhu-walk-v3/'+file],{cwd:new URL('../',import.meta.url),encoding:'utf8'}));
const old=new Function('precinct','heldPlot','city','streetProfile','roadsideWidths','roadLayout','bridgeLightSites','deckAt','pathLine',prior.replace(/^import .*;\n/gm,'').replace(/^export /gm,'')+'\nreturn {streetLighting,lightUniforms};')(precinct,heldPlot,city,streetProfile,roadsideWidths,roadLayout,bridgeLightSites,deckAt,pathLine);
const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js');
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);}
const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('No renderer in Native test');});
assert.equal(new T.CanvasTexture().source.isTextureSource,true);
const allocator=cut(engine,'function Nne(e){','var fo={alphahash_fragment:');
assert(allocator.includes('a.length===0)e.bufferSubData(r,0,i)')&&allocator.includes('n.start*i.BYTES_PER_ELEMENT,i,n.start,n.count'));
const attributes=new Function(allocator+'return Nne;')();
const raw=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
function recorder(){
 let bound;const memory=new Map(),calls=[],seen=new Set();
 const gl={FLOAT:5126,ARRAY_BUFFER:34962,createBuffer:()=>({}),bindBuffer(_t,b){bound=b;},
  bufferData(_t,a){memory.set(bound,raw(a).slice());calls.push(['full',a.byteLength]);},
  bufferSubData(_t,offset,a,start=0,count=a.length){const b=raw(a).subarray(start*a.BYTES_PER_ELEMENT,(start+count)*a.BYTES_PER_ELEMENT);memory.get(bound).set(b,offset);calls.push(['update',b.byteLength]);},
  deleteBuffer(b){memory.delete(b);}};
 const a=attributes(gl);
 return {submit(v,n){const i=calls.length;a.update(v,gl.ARRAY_BUFFER);seen.add(v);const end=n*v.itemSize*v.array.BYTES_PER_ELEMENT;assert.deepEqual(memory.get(a.get(v).buffer).subarray(0,end),raw(v.array).subarray(0,end));return calls.slice(i);},
  release(){for(const v of seen)a.remove(v);seen.clear();assert.equal(memory.size,0);}};
}
function build(fn,u,seed){
 const orig=Math.random;let calls=0;
 Math.random=()=>{calls++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.25,8600),glow=new T.CanvasTexture();
  // Synthetic independent boundary control, not a reconstruction of a real place.
  const sites=Array.from({length:180},(_,i)=>({x:i*2,y:7,z:2,base:{x:i*2,y:0,z:0},yaw:0,
   kind:i%3?'local':'main',housing:true,form:'straight',dual:i%4===0}));
  const owner=fn(T,scene,[],{},()=>5.5,()=>0,()=>0,()=>false,glow,sites,[]);
  const group=scene.children[0],meshes=group.children;
  assert.equal(meshes.length,5);
  const rng=[calls,Math.random()];
  const staticState={group:group.uuid,glow:glow.uuid,meshes:meshes.map(m=>[m.uuid,m.geometry.uuid,m.material.uuid,m.geometry.index?.count,
    Object.entries(m.geometry.attributes).map(([k,a])=>[k,Array.from(a.array)]),m.frustumCulled,m.castShadow,m.receiveShadow,m.material.type,m.material.transparent,m.material.depthWrite,m.material.blending,m.material.map?.uuid])};
  return {owner,u,scene,camera,glow,group,meshes,rng,staticState};
 }finally{Math.random=orig;}
}
const attrs=p=>p.meshes.flatMap(m=>[['matrix',m,m.instanceMatrix],['color',m,m.instanceColor]]).filter(x=>x[2]);
function release(p){for(const m of p.meshes){m.dispose();m.geometry.dispose();}for(const m of new Set(p.meshes.map(m=>m.material)))m.dispose();p.glow.dispose();p.scene.remove(p.group);}
test('active range keeps every old light, CPU tail and shader state; pending and hidden updates respect two real renderer caches',()=>{
 for(const seed of [18763,41226]){
  const A=build(old.streetLighting,old.lightUniforms,seed),B=build(streetLighting,lightUniforms,seed);
  assert.deepEqual(B.rng,A.rng);assert.deepEqual(B.staticState,A.staticState);assert.deepEqual(B.owner.sites,A.owner.sites);
  const ga=recorder(),gb=recorder(),peer=recorder(),first=new Set();
  const ver=new Map(),pending=new Map();let oldBytes=0,newBytes=0,submitted=0;
  function tick(x,z,overview=false,smooth=false,submit=true,peerDraw=false,dt=.1,dark=1,wet=.3){
   const oldA=new Map(attrs(A).map(([,m,a])=>[a,a.version])),oldB=new Map(attrs(B).map(([,m,a])=>[a,[a.version,a.updateRanges.map(r=>({...r}))]]));
   const run=p=>{p.camera.position.set(x,1.6,z);p.camera.rotation.set(.04,x*.01,0);
    const n=p.owner.update(dt,p.camera,x,1.6,z,dark,wet,overview,smooth,undefined,[],[],[]);
    const u=[p.u.mzLightNight.value,Array.from(p.u.mzLightPose.value),Array.from(p.u.mzLightData.value),p.owner.emitters.slice(),n];
    p.owner.render({render(scene,camera){assert(scene===p.scene&&camera===p.camera);assert.equal(p.u.mzLightCount.value,n);}},p.camera,n);
    assert.equal(p.u.mzLightCount.value,0);return u;};
   assert.deepEqual(run(B),run(A));assert.equal(B.group.visible,A.group.visible);
   assert.deepEqual(B.meshes.map(m=>[m.count,m.visible]),A.meshes.map(m=>[m.count,m.visible]));
   assert.deepEqual(B.meshes[3].material.color.toArray(),A.meshes[3].material.color.toArray());
   assert.equal(B.meshes[4].material.opacity,A.meshes[4].material.opacity);
   const a=attrs(A),b=attrs(B);assert.equal(b.length,a.length);
   for(let i=0;i<a.length;i++){
    const [ak,am,av]=a[i],[bk,bm,bv]=b[i];assert.equal(ak,bk);assert.equal(bv.count,av.count);assert.equal(bv.itemSize,av.itemSize);
    assert.deepEqual(bv.array,av.array); // includes all inactive tail bytes
    const [previous,beforeRanges]=oldB.get(bv)??[0,[]],oldPrevious=oldA.get(av)??0,changed=av.version!==oldPrevious;
    assert.equal(bv.version-previous,changed&&bm.count?1:0);
    if(changed&&bm.count){assert.deepEqual(bv.updateRanges,[{start:0,count:bm.count*bv.itemSize}]);pending.set(bv,true);}
    else assert.deepEqual(bv.updateRanges,beforeRanges);
    if(submit&&!overview&&bm.count){
     const aa=ga.submit(av,am.count),bb=gb.submit(bv,bm.count);
     if(!first.has(bv)){assert.deepEqual(aa,[['full',av.array.byteLength]]);assert.deepEqual(bb,[['full',bv.array.byteLength]]);first.add(bv);}
     else if(pending.get(bv)){assert.deepEqual(aa,[['update',av.array.byteLength]]);assert.deepEqual(bb,[['update',bm.count*bv.itemSize*bv.array.BYTES_PER_ELEMENT]]);oldBytes+=aa[0][1];newBytes+=bb[0][1];submitted++;}
     else { // A may still have a zero-count dirty version from a prior hidden tick.
      assert.deepEqual(bb,[]);assert(aa.length===0||aa[0][1]===av.array.byteLength);
     }
     pending.set(bv,false);
     if(peerDraw)peer.submit(bv,bm.count); // independent renderer: an already consumed range falls back to full
    }
   }
   return B.meshes.map(m=>m.count);
  }
  assert(tick(0,0,false,false,true,true)[4]>0);
  assert(tick(20,0,false,true,false)[4]>0); // positive pending prefix
  assert(tick(80,0,false,false,false)[4]>0); // replace before submit
  const ranges=attrs(B).map(([,m,a])=>a.updateRanges.map(r=>({...r})));
  assert.deepEqual(tick(10000,10000,false,false,false),[0,0,0,0,0]);
  assert.deepEqual(attrs(B).map(([,m,a])=>a.updateRanges.map(r=>({...r}))),ranges);
  assert.deepEqual(tick(10000,10000,true,true,false),[0,0,0,0,0]);
  assert(tick(0,0,false,false,true,true)[4]>0); // replace pending on re-expansion
  assert(tick(14.1,0,false,true,true,true)[4]>0);
  tick(14.1,0,false,true,true,true,1,0,0); // unchanged fixtures, darkness decays
  tick(14.1,0,false,true,true,true,5,0,0); // halo zero
  assert(tick(14.1,0,false,true,true,true,.2,1,.8)[4]>0);
  assert(submitted>5&&newBytes<oldBytes);
  for(const r of [ga,gb,peer])r.release();release(A);release(B);
 }
});
