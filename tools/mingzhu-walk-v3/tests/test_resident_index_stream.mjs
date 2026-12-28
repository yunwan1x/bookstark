// Native source regression only; real shader/VAO buffers, release and visual
// parity are independently tested against the built package.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {makeCartoonMesh,cartoonRig,createResidentIndexOwner} from '../src/characters/cartoon-mesh.js';
import {createCharacterFactory} from '../src/characters/characters.js';
import {residentProfiles,residentFaceVariants,alternateResidentFace,swimmerProfiles} from '../src/characters/cartoon-population.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const engine=read('src/core/game.js.in'),start=engine.indexOf('var e='+String.fromCharCode(96)+'attached'+String.fromCharCode(96)+',t=1e3'),end=engine.indexOf('function R(e,t,n){Object.hasOwn(us,e)',start);
assert(start>=0&&end>start);
const T=new Function(engine.slice(start,end)+';return {BufferGeometry:_r,BufferAttribute:or,Float32BufferAttribute:F,Uint16BufferAttribute:sr,Color:P,Group:yn,Bone:Jr,SkinnedMesh:Ree,Skeleton:Bee,Vector3:N,MeshStandardMaterial:L,MeshPhysicalMaterial:Ea,CanvasTexture:yi,PlaneGeometry:ma,Sphere:ur,DoubleSide:2,SRGBColorSpace:Ke};')();
const raw=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const byteEqual=(a,b)=>raw(a).equals(raw(b));
const attrMeta=a=>[a.array.constructor,a.itemSize,a.count,a.normalized,a.gpuType,a.usage,a.version,a.name,a.updateRanges];
const ownKey=l=>l===residentProfiles[l.design]||l.cut==='swim'?l.design:l.faceIdentity;
const lookFor=(design,variant=0)=>alternateResidentFace(residentProfiles[design],variant);
const ref=process.env.MZ_RESIDENT_INDEX_BASE_COMMIT;
let reference=(T,l,m,d)=>makeCartoonMesh(T,l,m,d);
if(ref){
  assert(/^[a-f0-9]{40}$/.test(ref));
  const original=execFileSync('git',['show',ref+':tools/mingzhu-walk-v3/src/characters/cartoon-mesh.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'});
  assert(!original.includes('createResidentIndexOwner'),'reference must be pre-sharing production');
  const url=new URL('../src/characters/cartoon-faces.js',import.meta.url).href;
  const a=await import('data:text/javascript;base64,'+Buffer.from(original.replace("'./cartoon-faces.js'",JSON.stringify(url))).toString('base64'));
  reference=(T,l,m,d)=>a.makeCartoonMesh(T,l,m,d);
}
function roster(){
 const distinct=new Map(),families=new Map();
 for(const look of [...residentProfiles.flatMap(l=>Array.from({length:residentFaceVariants},(_,i)=>alternateResidentFace(l,i))),...swimmerProfiles]){
  const k=ownKey(look);if(distinct.has(k))continue;distinct.set(k,look);
  if(!families.has(look.design))families.set(look.design,[]);
  families.get(look.design).push(look);
 }
 return families;
}
function geometryMetaEqual(a,b){
 assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes));
 assert.deepEqual(a.groups,b.groups);assert.deepEqual(a.drawRange,b.drawRange);assert.deepEqual(a.boundingSphere,b.boundingSphere);
 assert.deepEqual(a.morphAttributes,b.morphAttributes);
}
function bytesEqual(a,b){
 geometryMetaEqual(a,b);
 const counts={indexValues:0,otherBytes:0};
 assert(a!==b&&a.index!==b.index);
 for(const [name,x] of Object.entries({...a.attributes,index:a.index})){
  const y=name==='index'?b.index:b.attributes[name];assert(x&&y&&x!==y);
  assert.deepEqual(attrMeta(x),attrMeta(y));assert(byteEqual(x.array,y.array),name);
  if(name==='index')counts.indexValues+=x.array.length;
  else{
   assert.equal(x.constructor,y.constructor);assert.notEqual(x.array.buffer,y.array.buffer);
   counts.otherBytes+=x.array.byteLength;
  }
 }
 return counts;
}
function cloneIndependent(a){
 const b=a.clone();assert(a!==b&&a.array!==b.array&&byteEqual(a.array,b.array));
 const first=a.array[0];b.array[0]=first===0?1:0;assert(Object.is(a.array[0],first));
}
function close(...g){for(const x of g)x.dispose();}
const build=(f,l,d=.59,peers=[])=>f(l,cartoonRig(l),d,peers);

test('all stock catalog topology and independent typed attributes exactly match the pre-sharing source',t=>{
 const owner=createResidentIndexOwner(T),families=roster(),logical=createHash('sha256');let grids=0,indices=0,other=0,hits=0,bytes=0;
 for(const [design,looks] of families)for(const d of [.59,.88]){
  const kept=[],seen=new Set();
  for(const look of looks){
   const model=cartoonRig(look),a=reference(T,look,model,d),b=owner(look,model,d,kept);
   const count=bytesEqual(a,b);indices+=count.indexValues;other+=count.otherBytes;grids++;
   logical.update(JSON.stringify([design,ownKey(look),d])).update(raw(b.index.array));
   for(const prev of kept){
    assert.notEqual(prev.index,b.index);
    for(const n of Object.keys(b.attributes)){assert.notEqual(prev.attributes[n],b.attributes[n]);assert.notEqual(prev.attributes[n].array.buffer,b.attributes[n].array.buffer);}
   }
   if(seen.has(b.index.array.buffer)){hits++;bytes+=b.index.array.byteLength;assert.equal(b.index.constructor,T.BufferAttribute);}
   else assert.equal(a.index.constructor,b.index.constructor);
   seen.add(b.index.array.buffer);cloneIndependent(b.index);kept.push(b);a.dispose();
  }
  close(...kept);
 }
 assert.equal(grids,356);assert.equal(indices,16305852);assert.equal(other,249398339);assert.equal(hits,100);assert.equal(bytes,9019020);
 t.diagnostic(JSON.stringify({scope:'catalog, not simultaneous',geometries:grids,indexValues:indices,unchangedOtherBytes:other,reusedIndexArrays:hits,grossBackingBytesSaved:bytes,indexDigest:logical.digest('hex')}));
});

test('the default builder, unavailable namespace, changed index metadata and unrelated owners remain independent',()=>{
 const a=lookFor(24,0),b=lookFor(24,2),detail=.59,refb=reference(T,b,cartoonRig(b),detail);
 const x=makeCartoonMesh(T,a,cartoonRig(a),detail),y=makeCartoonMesh(T,a,cartoonRig(a),detail);
 assert.notEqual(x.index.array,y.index.array);x.index.array[0]=1;assert.equal(y.index.array[0],0);
 close(x,y);
 const old={...T,BufferAttribute:undefined},legacy=createResidentIndexOwner(old),l0=build(legacy,a,detail),l1=build(legacy,b,detail,[l0]);
 const rawLegacy=reference(old,b,cartoonRig(b),detail);bytesEqual(rawLegacy,l1);assert.notEqual(l0.index.array,l1.index.array);close(l0,l1,rawLegacy);
 const controls=[
  g=>{g.index.needsUpdate=true;},
  g=>{g.index.usage=35048;},
  g=>{g.index.normalized=true;},
  g=>{g.index.itemSize=2;},
  g=>{g.index.count--;},
  g=>{g.index.gpuType=1013;},
  g=>{g.index.name='mutable';},
  g=>{g.index.updateRanges.push({start:0,count:1});},
  g=>{g.index.onUploadCallback=()=>{};},
  g=>{g.index.array=new Uint16Array(g.index.array);},
  g=>{g.setIndex(g.index.clone());},
  g=>{g.setIndex(new T.BufferAttribute(new Uint32Array(g.index.array),1,false));}
 ];
 for(const change of controls){
  const owner=createResidentIndexOwner(T),a0=build(owner,a,detail);change(a0);const b0=build(owner,b,detail,[a0]);
  bytesEqual(refb,b0);assert.notEqual(a0.index.array,b0.index.array);close(a0,b0);
 }
 const owner=createResidentIndexOwner(T),second=createResidentIndexOwner(T),a0=build(owner,a,detail),b0=build(second,b,detail,[a0]);
 assert.notEqual(a0.index.array,b0.index.array);bytesEqual(refb,b0);
 // Different LOD and different signatures in the same outfit never alias.
 const a1=build(owner,lookFor(24,1),detail,[a0]),near=build(owner,b,.88,[a0]);
 assert.notEqual(a0.index.array,a1.index.array);assert.notEqual(a0.index.array,near.index.array);
 // Different designs with genuinely identical old index sequences still
 // do not share, even if a caller mistakenly passes a cross-design peer.
 const q0=build(owner,lookFor(36,0)),q1=build(owner,lookFor(39,0),.59,[q0]);
 assert(byteEqual(q0.index.array,q1.index.array));assert.notEqual(q0.index.array,q1.index.array);
 close(a0,b0,a1,near,refb,q0,q1);
});

test('real character factory shares only stock index backing and preserves LOD/caches',async t=>{
 // These minimal DOM objects only permit texture object construction. No
 // pixel, browser or GPU claim is made from this native factory-control test.
 const doc=globalThis.document,img=globalThis.Image;
 globalThis.document={createElement:n=>{assert.equal(n,'canvas');return {width:1,height:1,getContext:()=>({drawImage(){}})};}};
 globalThis.Image=class {constructor(){this.naturalWidth=1;this.naturalHeight=1;}decode(){return Promise.resolve();}};
 try{
  for(const [design,pair] of [[24,[0,2]],[25,[3,0]]]){
   let face=0,bag=0;const factory=createCharacterFactory(T,{faceRandom:()=>{face++;return .3;},bagRandom:()=>{bag++;return .7;}});await factory.ready;
   const [a,b]=pair.map(v=>factory.fromDesign(design,v)),find=x=>x.group.children.find(o=>o.isSkinnedMesh);
   const ma=find(a),mb=find(b);a.group.updateMatrixWorld(true);b.group.updateMatrixWorld(true);
   const a0=ma.geometry,b0=mb.geometry;assert(a0!==b0&&a0.index!==b0.index);assert.equal(a0.index.array,b0.index.array);
   assert(!byteEqual(a0.attributes.position.array,b0.attributes.position.array));cloneIndependent(b0.index);
   const copied=b0.clone(),first=b0.index.array[0];assert.notEqual(copied.index.array,b0.index.array);copied.index.array[0]=1;assert.equal(a0.index.array[0],first);assert.equal(b0.index.array[0],first);copied.dispose();
   const eye=new T.Group();eye.position.set(0,1,2);eye.updateMatrixWorld(true);ma.onBeforeRender(null,null,eye);mb.onBeforeRender(null,null,eye);
   const a1=ma.geometry,b1=mb.geometry;assert(a1!==a0&&b1!==b0&&a1.index!==b1.index);assert.equal(a1.index.array,b1.index.array);assert.notEqual(a0.index.array,a1.index.array);
   eye.position.z=8;eye.updateMatrixWorld(true);ma.onBeforeRender(null,null,eye);mb.onBeforeRender(null,null,eye);assert.equal(ma.geometry,a0);assert.equal(mb.geometry,b0);
   eye.position.z=2;eye.updateMatrixWorld(true);ma.onBeforeRender(null,null,eye);mb.onBeforeRender(null,null,eye);assert.equal(ma.geometry,a1);assert.equal(mb.geometry,b1);
   const other=factory.fromDesign(design,1),om=find(other);assert.notEqual(om.geometry.index.array,a0.index.array);
   assert.equal(face,residentProfiles.length);assert.equal(bag,0);
   for(const x of [a,b,other])x.group.userData.releaseBones();
   const independent=createCharacterFactory(T,{faceRandom:()=>.3,bagRandom:()=>.7});await independent.ready;
   const outsider=independent.fromDesign(design,pair[0]);assert.notEqual(find(outsider).geometry.index.array,a0.index.array);outsider.group.userData.releaseBones();
  }
  t.diagnostic('actual createCharacterFactory, ordinary adult variants 24/25; real lazy geometry and 5/6.2m LOD hysteresis; CPU only');
 }finally{globalThis.document=doc;globalThis.Image=img;}
});

test('actual grid emission order and the Uint16 cutoff stay on the old index path',()=>{
 const source=read('src/characters/cartoon-mesh.js');
 const at=source.indexOf('function residentCodeAttribute('),end=source.indexOf('function dress(',at);
 assert(at>=0&&end>at);
 const make=new Function('const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));'+source.slice(at,end)+';return geometryWriter;')();
 const projection=(x,y,z)=>[x,y,z],tone='#c48651';
 function nested(owner){
  const g=make(T,1,projection,owner);let first=true;
  g.grid(4,8,(v,u)=>{
   if(first){first=false;g.grid(4,9,(x,y)=>g.vertex(x,y,.2,tone,1,0));}
   g.vertex(v,u,.4,tone,1,0);
  });
  return g.finish();
 }
 let observed=null,recorded=null;
 const a=nested(null),b=nested({find(s){observed=Array.from(s);return null;},remember(_g,s){recorded=Array.from(s);}});
 assert.deepEqual(observed,[0,4,9,0,4,8]);assert.deepEqual(recorded,observed);bytesEqual(a,b);close(a,b);
 // Stock r187 setIndex switches to Uint32 when an index reaches 65535.
 // No signature can qualify the wide topology, even if a peer is offered.
 function wide(owner){
  const g=make(T,1,projection,owner);g.grid(256,256,(v,u)=>g.vertex(v,u,.3,tone,1,0));return g.finish();
 }
 const w0=wide(null),w1=wide({find(){assert.fail('wide index cannot share');},remember(){assert.fail('wide signature cannot be remembered');}});
 assert(w0.index.array instanceof Uint32Array&&w1.index.array instanceof Uint32Array);assert.equal(w0.attributes.position.count,65536);
 assert.notEqual(w0.index.array,w1.index.array);bytesEqual(w0,w1);close(w0,w1);
});
