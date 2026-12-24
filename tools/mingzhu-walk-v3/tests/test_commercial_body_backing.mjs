// The only optimized data is completed fitCommercial cache-miss body arrays.
// Real vendored Three and original source factories; no WebGL hardware/FPS claim.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {forms,trailers,dutyFor,roadProfile,fleetPrint,loadPrints,reserveCampaign} from '../src/vehicles/fleet-art.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),
 wd=fileURLToPath(new URL('../',import.meta.url)),
 core=read('src/core/game.js.in'), fresh=read('src/commerce/commercial.js'),
 sourceFile='src/commerce/commercial.js';
const between=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j)};
const reverse=fresh.replace(/\/\/ A cache entry retains its own geometry and BufferAttributes\.[\s\S]*?(?=export function fitCommercial\()/,'').replace('    shareBodyBacking(spec.model,form,built);\n','');
const official=process.env.MZ_COMMERCIAL_BASE;
if(official)assert.equal(reverse,execFileSync('git',['show',official+':tools/mingzhu-walk-v3/'+sourceFile],{cwd:wd,encoding:'utf8'}));
const load=(s,observe=false)=>{
 const prep=observe?s.replace('    shareBodyBacking(spec.model,form,built);','    const started=performance.now();shareBodyBacking(spec.model,form,built);measured.push(performance.now()-started);'):s;
 return Function('const measured=[];\n'+prep.replace(/^export /gm,'')+'\nreturn {commercialVehicle,fitCommercial,shuttleDoor,haulPose,parkedFleet,bodyCache,measure:measured,share:typeof shareBodyBacking==="function"?shareBodyBacking:null,basis:typeof bodyBacking!=="undefined"?bodyBacking:null};')();
};
const native=process.env.MZ_COMMERCIAL_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_COMMERCIAL_NATIVE_CANVAS):null;
const canvases=[];
function portableCanvas(){
 let canvas; const ctx=new Proxy({},{get(o,p){if(p==='canvas')return canvas;if(p in o)return o[p];
 if(p==='createLinearGradient'||p==='createRadialGradient')return ()=>({addColorStop(){}});
 if(p==='measureText')return s=>({width:String(s).length*10});
 return ()=>{};},set(o,p,v){o[p]=v;return true}});
 canvas={width:1,height:1,getContext:()=>ctx};return canvas;
}
globalThis.document={createElement(tag){assert.equal(tag,'canvas');const c=native?native.createCanvas(1,1):portableCanvas();canvases.push(c);return c;}};
globalThis.matchMedia=()=>({matches:false});
globalThis.Path2D=native?.Path2D??class {};
globalThis.Image=function(){
 if(!native)return {set src(_){}}; // portable fixture intentionally leaves atlas placeholder
 const im=new native.Image(),prop=Object.getOwnPropertyDescriptor(native.Image.prototype,'src');
 Object.defineProperty(im,'src',{set(value){assert.match(String(value),/fleet-brands\.webp$/);prop.set.call(im,readFileSync(new URL('../src/assets/fleet-brands.webp',import.meta.url)));}});
 return im;
};
// Warm the existing one-owner print atlas outside seeded A/B runs. Individual
// root materials/uniform bindings below remain independent.
loadPrints(T);
const sha=x=>createHash('sha256').update(x).digest('hex');
const bits=x=>x?sha(Buffer.from(x.buffer,x.byteOffset,x.byteLength)):null;
const attrs=geo=>Object.entries(geo.attributes).map(([k,v])=>[k,v.constructor.name,v.array.constructor.name,v.itemSize,v.count,v.normalized,v.version,v.usage,v.gpuType,v.updateRanges,bits(v.array)]);
const geom=g=>[attrs(g),bits(g.index?.array),g.drawRange,g.groups,g.boundingBox?.min.toArray()??null,g.boundingBox?.max.toArray()??null,g.boundingSphere?.center.toArray()??null,g.boundingSphere?.radius??null];
const clean=v=>ArrayBuffer.isView(v)?Array.from(v):v?.isColor?v.toArray():v?.isTexture?[v.uuid,v.name,v.image?.width,v.image?.height]:v;
const pixels=new WeakMap();
function imageSignature(texture){
 const im=texture?.image;
 if(!im)return null;
 if(!pixels.has(im))pixels.set(im,[im.width,im.height,native&&im.getContext?sha(Buffer.from(im.getContext('2d').getImageData(0,0,im.width,im.height).data)):null]);
 return pixels.get(im);
}
function shaderState(m){
 const v={vertexShader:'#include <begin_vertex>\n#include <project_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <metalnessmap_fragment>',uniforms:{}};
 m.onBeforeCompile(v);
 return [v.vertexShader,v.fragmentShader,Object.entries(v.uniforms).map(([k,u])=>[k,clean(u.value)])];
}
function snapshot(root){
 const a=[];root.traverse(o=>{
  const m=o.material;
  if(o.geometry){o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();}
  a.push([o.name,o.type,o.uuid,o.position.toArray(),o.rotation.toArray(),o.scale.toArray(),o.visible,o.castShadow,o.receiveShadow,o.userData.direction??null,
   o.geometry&&[o.geometry.uuid,geom(o.geometry)],m&&[m.uuid,m.type,m.color?.toArray(),m.roughness,m.metalness,m.side,m.opacity,m.transparent,m.depthWrite,m.forceSinglePass,m.defines,m.customProgramCacheKey(),m.map?.uuid??null,imageSignature(m.map),shaderState(m)]]);
 }); return a;
}
const Sg=Function('return '+core.slice(core.indexOf('var Sg=[')+7,core.indexOf('],Ofe=',core.indexOf('var Sg=['))+1))();
const mw=core.indexOf('var mtt=['),mtt=Function('return '+core.slice(mw+8,core.indexOf('],htt=',mw)+1))(),htt=mtt.map(e=>e==='1196930333'||e==='1209430392'?22:9);
const row=(model,id,lane=-1)=>({model,id,lane,paint:Sg.at(model==='bus'?-2:-1).colors[id%3]});
const street=htt.flatMap((n,lane)=>Array.from({length:n},(_,i)=>{const id=lane*31+i;return id%11===7?row('truck',id,lane):id%19===2?row('bus',id,lane):null}).filter(Boolean));
const trunks=new Map(JSON.parse(read('base/assets/district.json')).features.filter(r=>r[0]==='road'&&r[2]&&['primary','trunk'].includes(r[3])&&mtt.includes(r[1])).map(r=>[r[1],r[2]]));
const launched=new Set(),rigs=new Map(),longForms=Object.keys(trailers);
for(const v of street){
 const name=trunks.get(mtt[v.lane]);
 if(v.model==='truck'&&name&&!launched.has(name)){launched.add(name);rigs.set(v,longForms[rigs.size]);if(rigs.size===longForms.length)break;}
}
const rows=[row('bus',0),row('truck',5),row('truck',2),...street,...[0,1,2].map(i=>row('bus',i))];
const seq={bus:0,truck:0};
for(const v of rows){const list=forms[v.model].filter(f=>!trailers[f]);v.form=rigs.get(v)??list[seq[v.model]++%list.length];}
const initial=[...new Map(rows.filter(v=>!rigs.has(v)).map(v=>[v.form+'/'+v.paint,v])).values()];
const paints=[0x446d79,0xcc6737,0xbabeb8,0x38735c],eligible=new Map();
for(const zone of ['works','industry','park','lake','business','mixed','home'])
 for(let id=0;id<24;id++){const form=dutyFor(zone,'utility',id,630).form;eligible.set(form+'/'+paints[id%4],{form,model:'truck',paint:paints[id%4],id,zone});}
const combined=[...new Map([...initial.map(v=>[v.form+'/'+v.paint,v]),...eligible]).values()];
function factory(lib){
 // These are the *original* Fg/Ig/Pfe/plate/lamp/distant bodies, not reimplemented logic.
 // Renderer environment is null in this native geometry fixture; it never draws.
 const src=[
  between(core,'function Ss(','function ws('),
  between(core,'var bfe=','function Sfe('),
  between(core,'var cg=new L','function xg('),
  between(core,'var Sg=[','function Ffe(')
 ].join('\n');
 return Function('T','commercialVehicle','document',
  'const _r=T.BufferGeometry,or=T.BufferAttribute,F=T.Float32BufferAttribute,I=T.Mesh,yn=T.Group,Dr=T.MeshBasicMaterial,L=T.MeshStandardMaterial,P=T.Color,xi=T.BoxGeometry,ma=T.PlaneGeometry,Ci=T.CylinderGeometry,Oa=T.MeshLambertMaterial,yi=T.CanvasTexture,Ke=T.SRGBColorSpace,Yce=null;\n'+src+'\nreturn {Fg,Ig,Ng,Pg};')(T,lib.commercialVehicle,document);
}
function seeded(callback){const old=Math.random;let n=0,s=432198;Math.random=()=>{n++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};try{const result=callback();return {...result,rng:[n,s]};}finally{Math.random=old;}}
function readStats(library){
 const geos=new Set(),wrapper=new Set(),arrays=new Set(),colorArrays=new Set();let wrapperBytes=0,backingBytes=0;
 for(const x of library.bodyCache.values())
  for(const g of [x.near,x.far,x.glass])if(g){geos.add(g);for(const [name,a] of Object.entries(g.attributes)){
   assert(!wrapper.has(a));wrapper.add(a);wrapperBytes+=a.array.byteLength;
   if(name==='color'){assert(!colorArrays.has(a.array));colorArrays.add(a.array)}
   if(!arrays.has(a.array)){arrays.add(a.array);backingBytes+=a.array.byteLength;}
  }}
 return {keys:library.bodyCache.size,geos:geos.size,wrappers:wrapper.size,wrapperBytes,arrays:arrays.size,backingBytes};
}
function checkBacking(lib,canShare){
 const groups=new Map(),seen=new Map();
 for(const [key,entry] of lib.bodyCache){
  const [form]=key.split('/'),model=forms.bus.includes(form)?'bus':'truck';
  for(const [role,g] of Object.entries(entry))if(g)
   for(const [name,a] of Object.entries(g.attributes)){
    const sig=[model,form,role,name,a.itemSize,a.count,a.normalized,a.usage,a.gpuType,a.version,bits(a.array)].join('/');
    if(seen.has(a.array))assert(canShare&&name!=='color'&&seen.get(a.array)===sig,'Only same form, role, exact attr signature may share');
    else seen.set(a.array,sig);
    if(name!=='color'&&groups.has(sig)&&canShare)assert.strictEqual(a.array,groups.get(sig),'Same exact array should be reused');
    if(!groups.has(sig))groups.set(sig,a.array);
   }
 }
}
function whole(kind,order){
 return seeded(()=>{
  const lib=load(kind,true),model=factory(lib),roots=[],s=[];
  for(const v of order){
   const root=model.Fg(v.model==='bus'?model.Ng:model.Pg,v.id);
   const originalChildren=root.children.slice(),originalLamp=root.userData.roadLamps,originalDetail=root.userData.detail,originalRoll=root.userData.roll;
   if(v.model==='bus')root.userData.openDoors=model.Ig(root,'80','紫蓬山风景区');
   const doors=root.userData.openDoors,profile=roadProfile(root.userData.plateLabel,v.model,{form:v.form});
   const at=performance.now();lib.fitCommercial(T,root,profile);s.push(performance.now()-at);
   if(!profile.trailer){assert.deepEqual(root.children,originalChildren.concat(doors?root.children.slice(originalChildren.length):[]));assert.equal(root.userData.roadLamps,originalLamp);assert.equal(root.userData.detail,originalDetail);assert.equal(root.userData.roll,originalRoll);assert.equal(root.userData.openDoors,doors);}
   reserveCampaign(profile);fleetPrint(T,root,v.model,profile.plate,{profile});
   roots.push({root,profile});
  }
  const result=roots.map(({root,profile})=>{
   const first=snapshot(root);
   for(const [d,t] of [[0,false],[90**2,false],[43**2,false],[40**2,false],[0,true],[0,false]])root.userData.detail(d,t);
   root.userData.roll(1.4);root.userData.openDoors?.(.73);root.userData.roadLamps(0,true,true,1,true);
   if(profile.trailer){const p={x:2,z:3,y:0,heading:.4,speed:1.2};lib.haulPose(p,{trailer:{x:0,z:-4},x:1,z:2},profile.trailer);root.userData.articulate(p);}
   const second=snapshot(root);
   return {first,second,profile,bounds:root.userData.roadSize,doorAngles:root.children.filter(m=>m.name==='公交车门').map(m=>m.rotation.y)};
  });
  return {lib,roots,result,fitMs:s.reduce((a,b)=>a+b,0)};
 });
}
let initialA,initialB;
test('real original street actor roster and exact Fg, lantern/plate, rigid/three semi/bus door+LOD+wheel+collision-size equivalence',()=>{
 assert.equal(rows.filter(v=>v.model==='bus').length,10);assert.equal(rows.filter(v=>v.model==='truck').length,14);
 assert.deepEqual([...launched],['翡翠路','蓬莱路','繁华大道']);assert.equal(initial.length,15);
 initialA=whole(reverse,rows);initialB=whole(fresh,rows);
 assert.deepEqual(initialA.result,initialB.result);assert.deepEqual(initialA.rng,initialB.rng);
 checkBacking(initialA.lib,false);checkBacking(initialB.lib,true);
 const a=readStats(initialA.lib),b=readStats(initialB.lib);
 assert.deepEqual([a.keys,a.geos,a.wrappers,a.backingBytes],[15,35,170,7438320]);
 assert.deepEqual([b.keys,b.geos,b.wrappers,b.backingBytes],[15,35,170,6610632]);assert.equal(a.wrapperBytes,b.wrapperBytes);
 console.log('ACTUAL INITIAL CONFIG',JSON.stringify({A:a,B:b,fitMs:[initialA.fitMs,initialB.fitMs],sharingOnlyMs:initialB.lib.measure.reduce((a,b)=>a+b,0),rng:initialA.rng}));
});
function buildPairs(src,order,observe=true){
 return seeded(()=>{
  const lib=load(src,observe),roots=[],ms=[];
  for(const v of order){
   const root=lib.commercialVehicle(T,v.model,v.paint);
   // Swan truck callers have no far object, but the original fitCommercial
   // builds/stores far unconditionally; inspect the actual cache entry below.
   const profile=roadProfile('P27-'+v.form+'/'+v.paint,v.model,{form:v.form});
   const start=performance.now();lib.fitCommercial(T,root,profile);ms.push(performance.now()-start);
   roots.push(root);
  }
  return {lib,roots,ms:ms.reduce((a,b)=>a+b,0)};
 });
}
function cacheSnapshot(lib){return [...lib.bodyCache].map(([k,x])=>[k,...Object.entries(x).map(([r,g])=>[r,g&&[g.uuid,geom(g)]])]);}
let fullB;
test('actual source-constrained Swan duty+paint eligibility, forward/reverse exact native arrays+UUIDs and no cross-variant wrappers',()=>{
 assert.equal(eligible.size,28);assert.equal(combined.length,43);
 const order=[combined,[...combined].reverse()];
 for(const rs of order){
  const a=buildPairs(reverse,rs),b=buildPairs(fresh,rs);
  assert.deepEqual(cacheSnapshot(a.lib),cacheSnapshot(b.lib));assert.deepEqual(a.rng,b.rng);
  checkBacking(a.lib,false);checkBacking(b.lib,true);
  const as=readStats(a.lib),bs=readStats(b.lib);
  assert.deepEqual([as.keys,as.geos,as.wrappers,as.backingBytes],[43,91,450,20262768]);
  assert.deepEqual([bs.keys,bs.geos,bs.wrappers,bs.backingBytes],[43,91,450,9358728]);assert.equal(as.wrapperBytes,bs.wrapperBytes);
  console.log('SOURCE ELIGIBILITY ONLY',JSON.stringify({order:rs===combined?'forward':'reverse',A:as,B:bs,fitMs:[a.ms,b.ms],sharingOnlyMs:b.lib.measure.reduce((a,b)=>a+b,0),maxShareMs:Math.max(...b.lib.measure),rng:a.rng}));
  if(rs===combined)fullB=b;
 }
});
test('exact bit/layout/type/version/role mismatch, interleaved, dynamic and unknown form stay independent; colour never aliases',()=>{
 const lib=load(fresh),share=lib.share;
 const create=(arr=[1,2,3,0,-0,4])=>{
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.setAttribute('color',new T.Float32BufferAttribute(arr,3));return g;
 };
 const key='truck/box',basis=create(),base={near:basis,far:create(),glass:null};share('truck','box',base);
 const make=(arr,edit)=>{const g=create(arr);edit?.(g);const before=g.attributes.position.array;const b={near:g,far:null,glass:null};share('truck','box',b);return {g,before};};
 const match=make();assert.equal(match.g.attributes.position.array,basis.attributes.position.array);assert.notEqual(match.g.attributes.color.array,basis.attributes.color.array);assert.notEqual(match.g.attributes.position,basis.attributes.position);
 for(const [arr,edit] of [
  [[1,2,3,-0,-0,4],null],[[1,2,3,0,-0,5],null],[[1,2,3],null],
  [undefined,g=>g.attributes.position.normalized=true],[undefined,g=>g.attributes.position.setUsage(T.DynamicDrawUsage)],
  [undefined,g=>g.attributes.position.needsUpdate=true],[undefined,g=>g.attributes.position.addUpdateRange(0,3)],
  [undefined,g=>g.attributes.position.gpuType=T.IntType],[undefined,g=>g.setAttribute('position',new T.Uint16BufferAttribute([1,2,3,0,0,4],3))],
  [undefined,g=>g.setAttribute('position',new T.Float32BufferAttribute([1,2,3,0,-0,4],2))],
  [undefined,g=>g.setAttribute('position',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Float32Array([1,2,3,0,-0,4]),3),3,0))]
 ]){const r=make(arr,edit);assert.equal(r.g.attributes.position.array,r.before);}
 const other=()=>({near:create(),far:null,glass:null});
 for(const [model,form] of [['bus','bus'],['truck','chill'],['truck','freightSemi'],['shuttle','bus'],['truck','invented']]){
  const v=other(),prior=v.near.attributes.position.array;share(model,form,v);assert.equal(v.near.attributes.position.array,prior);
 }
 const far=other();far.far=far.near;far.near=null;share('truck','box',far);assert.equal(far.far.attributes.position.array,base.far.attributes.position.array);assert.notEqual(far.far.attributes.position.array,basis.attributes.position.array);
 assert.equal(lib.basis.get(key),base);assert(!lib.basis.has('truck/freightSemi'));assert(!lib.basis.has('shuttle/bus'));
 // Isolated negative control: a previously retained attribute that now
 // reports pending edits is no longer eligible for a subsequent source.
 basis.attributes.position.addUpdateRange(0,3);const later=make();assert.equal(later.g.attributes.position.array,later.before);
 const dyn1=create(),dyn2=create();for(const g of [dyn1,dyn2])g.attributes.position.setUsage(T.DynamicDrawUsage);
 const own=dyn2.attributes.position.array;
 share('truck','cage',{near:dyn1,far:null,glass:null});share('truck','cage',{near:dyn2,far:null,glass:null});
 assert.equal(dyn2.attributes.position.array,own);assert.notEqual(dyn2.attributes.position.array,dyn1.attributes.position.array);
});
test('actual vendored attribute and geometry-dispose key paths retain separate GL buffer handles in controlled driver, not a GPU measurement',()=>{
 assert(fullB);
 const a=fullB.lib.bodyCache.get('bus/4097135').near,b=fullB.lib.bodyCache.get('bus/5013879').near;
 assert.equal(a.attributes.position.array,b.attributes.position.array);
 assert.notEqual(a.attributes.position,b.attributes.position);
 const vend=readFileSync(new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url),'utf8');
 // Real vendor code, bounded by the next known declaration.
 const src=between(vend,'function Fn(e){const t=new WeakMap;return{get:','const Bn={');
 const create=Function(src+'\nreturn Fn;')();
 let id=0,deleted=[];const uploads=[];
 const gl={ARRAY_BUFFER:34962,FLOAT:5126,createBuffer:()=>++id,bindBuffer(){},bufferData(t,arr){uploads.push(arr)},deleteBuffer(h){deleted.push(h)}};
 const gpu=create(gl),x=a.attributes.position,y=b.attributes.position;
 const geoFactory=Function('z','k',between(vend,'function pi(e,t,n,i){','function mi(e,t,n){')+'\nreturn pi;')(T.Uint32BufferAttribute,T.Uint16BufferAttribute);
 const info={memory:{geometries:0}},released=[];
 const geometryCache=geoFactory(gl,gpu,info,{releaseStatesOfGeometry:g=>released.push(g)});
 geometryCache.get(null,a);geometryCache.get(null,b);geometryCache.update(a);geometryCache.update(b);
 assert.equal(info.memory.geometries,2);assert.equal(uploads.length,Object.keys(a.attributes).length+Object.keys(b.attributes).length);
 assert.notEqual(gpu.get(x).buffer,gpu.get(y).buffer);
 const handle=gpu.get(y).buffer,allB=Object.values(b.attributes).map(q=>gpu.get(q).buffer);
 // Actual vendored WebGLGeometries attaches the listener and removes concrete
 // BufferAttribute handles. The controlled driver only records calls.
 a.dispose();assert.equal(info.memory.geometries,1);assert.equal(gpu.get(x),undefined);assert.equal(gpu.get(y).buffer,handle);
 assert(allB.every(h=>!deleted.includes(h)));assert.equal(bits(x.array),bits(y.array));
 assert.deepEqual(released,[a]);
 geometryCache.get(null,a);geometryCache.update(a);
 assert.notEqual(gpu.get(x).buffer,handle);assert.equal(gpu.get(y).buffer,handle);
 a.dispose();b.dispose();
 assert.equal(info.memory.geometries,0);assert.deepEqual(released,[a,a,b]);
 assert.equal(gpu.get(x),undefined);assert.equal(gpu.get(y),undefined);
 assert.equal(deleted.length,uploads.length);assert.equal(new Set(deleted).size,deleted.length);
});
test('same-colour cache hits, ordinary shuttle/parking and articulated trailer do not consult rigid backing',()=>{
 const a=load(reverse),b=load(fresh);
 for(const lib of [a,b]){
  const root=lib.commercialVehicle(T,'truck',5404042);const spec=roadProfile('P27-repeat','truck',{form:'box'});
  lib.fitCommercial(T,root,spec);const before=root.children[0].geometry,attr=before.attributes.position;
  lib.fitCommercial(T,root,spec);assert.equal(root.children[0].geometry,before);assert.equal(root.children[0].geometry.attributes.position,attr);
  const same=lib.commercialVehicle(T,'truck',5404042);lib.fitCommercial(T,same,spec);assert.equal(same.children[0].geometry,before);
  lib.shuttleDoor(T,0x406d6e,.2,1);lib.parkedFleet(T,'truck',1);
  const original=factory(lib),semi=original.Fg(original.Pg,0);
  lib.fitCommercial(T,semi,roadProfile('P27-long','truck',{form:'freightSemi'}));
  assert.equal(lib.bodyCache.size,1);
  if(lib.basis)assert.equal(lib.basis.size,1);
 }
});

test('real Swan assign/freight pool uses four original paint slots, independent per-plate materials and original disposal on reassignment',()=>{
 const swan=read('src/landmarks/swan/swan-traffic.js');
 const plateFn=Function(between(read('src/world/neighborhoods.js'),'export function plateNumber(','export function carPool(').replace('export ','')+'\nreturn plateNumber;')();
 const plate=Function('document',between(read('src/gameplay/gameplay.js.in'),'export function makePlateTexture(','export function createGameplay(').replace('export ','')+'\nreturn makePlateTexture;')(document);
 const run=src=>seeded(()=>{
  const lib=load(src),scene=new T.Scene(),scope=Function('T','commercialVehicle','fitCommercial','fleetPrint','dutyFor','roadProfile','reserveCampaign','plateNumber','makePlate','scene',
   between(swan,'  const paint=[','  const cars=routes.flatMap')+'\nreturn {assign,freight,vans};')(T,lib.commercialVehicle,lib.fitCommercial,fleetPrint,dutyFor,roadProfile,reserveCampaign,plateFn,plate,scene);
  const states=[],previous=new Map(),slotMaterials=new Map(),disposals=[];
  for(const [i,v] of [...eligible.values()].entries()){
   for(const slots of scope.vans)for(const slot of slots)slot.visible=false;
   const car={index:v.id,role:'utility',truck:true,model:'truck',ambient:true,cruise:9,style:{id:v.id},pose:{x:i*2,y:0,z:2*i,heading:.18},speed:2};
   scope.assign(car,v.zone,630);
   assert.equal(car.profile.form,v.form);
   const p=scope.vans[v.id%4][0],old=p?.getObjectByName('物流车牌').material.map;
   let disposed=0;old?.addEventListener('dispose',()=>disposed++);
   const slot=scope.freight(car,.05),mat=slot.getObjectByName('物流车牌').material;
   if(p){assert.equal(slot,p);assert.equal(mat,slotMaterials.get(p));assert.equal(disposed,old&&old!==mat.map?1:0);}
   else slotMaterials.set(slot,mat);
   disposals.push(disposed);
   states.push([car.profile,slot.userData.plateLabel,snapshot(slot)]);
   previous.set(slot,slot.children[0].geometry);
  }
  assert.deepEqual(scope.vans.map(v=>v.length),[1,1,1,1]);assert.equal(scene.children.length,4);
  return {states,disposals,stats:readStats(lib)};
 });
 const a=run(reverse),b=run(fresh);
 assert.deepEqual(a.states,b.states);assert.deepEqual(a.disposals,b.disposals);assert.deepEqual(a.rng,b.rng);
 assert.equal(a.stats.keys,b.stats.keys);assert.equal(a.stats.wrappers,b.stats.wrappers);assert(b.stats.backingBytes<a.stats.backingBytes);
 console.log('CONTROLLED SOURCE-CONFIG SWAN SLOT VISITS',JSON.stringify({A:a.stats,B:b.stats,disposals:a.disposals.reduce((a,b)=>a+b,0),actualNormalWorld:false}));
});

test('balanced controlled cache-miss cost, actual initial and eligible config counts (diagnostic timings only)',()=>{
 for(const [label,order] of [['initial',initial],['eligible',combined]]){
  const samples=[];
  // Earlier correctness tests already warmed the real builder. Alternate
  // A/B, B/A to distinguish JIT/order noise; share-only cost is measured
  // inside fitCommercial only on new cache misses, no per-frame observer.
  for(const kinds of [[reverse,fresh],[fresh,reverse]]){
   for(const src of kinds){
    const r=buildPairs(src,order,true),isB=src===fresh,shareMs=r.lib.measure;
    samples.push({version:isB?'B':'A',fitMs:r.ms,sharingOnlyMs:shareMs.reduce((a,b)=>a+b,0),
     maxShareMs:Math.max(0,...shareMs),newBackings:readStats(r.lib).arrays});
    assert.equal(shareMs.length,isB?order.length:0);
   }
  }
  console.log('BALANCED DIAGNOSTIC ONLY',label,JSON.stringify(samples));
 }
});
