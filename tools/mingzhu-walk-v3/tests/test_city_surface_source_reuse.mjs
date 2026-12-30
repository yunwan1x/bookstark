// Exact immutable building finishes still own separate Texture/UV transforms.
// Only the 7 existing material keys opt into 3 underlying reusable sources.
// Actual Three r185 allocator/refcount code is exercised with a controlled GL
// create/delete counter. It is not an observed GPU memory/FPS measurement.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readBeforeHouseStorage as readFileSync} from './generic-house-storage-legacy-inverse.mjs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
const cases=['all-pending','late-and-dispose','coalesced-failure','fresh-after-failure','other-isolated','renderer-source-cache'];
if(process.env.MZ_SURFACE_NATIVE_CANVAS)cases.push('native-pixels');
const scenario=process.argv[2],read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const wd=fileURLToPath(new URL('../',import.meta.url)),revision=process.env.MZ_SURFACE_BASE;
const props='src/world/city-props.js',loader='src/rendering/texture-image.js';
const legacySurface=`export function surface(T,name,scale=1){
 const key=name+'-'+scale;
 if(!surfaces.has(key)){
  const mat=new T.MeshStandardMaterial({roughness:name==='marble_01'?.32:.78});
  surfaces.set(key,mat);
  const image=textureImage();
  image.onload=()=>{
   const tex=new T.CanvasTexture(image);tex.colorSpace=T.SRGBColorSpace;
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(scale,scale);tex.anisotropy=4;
   mat.map=tex;mat.needsUpdate=true;
  };
  image.src=new URL('./assets/'+name+'.webp',import.meta.url).href;
 }
 return surfaces.get(key);
}
`;
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const sha=v=>createHash('sha256').update(v).digest('hex');
const pairGroups=[['concrete_wall_004',[2,5,10]],['marble_01',[5,6]],['floor_tiles_06',[5,6]]],pairs=pairGroups.flatMap(([n,scales])=>scales.map(scale=>[n,scale]));
const assetSha={concrete_wall_004:'20836045192000c96440b47970d9f3d2cd0bbcb6b52a3bb79a9b6a9bc7dfa31c',marble_01:'55a60092671127a13efa083a0132bdd84725daa622f54d4a80e12b30f3c3466d',floor_tiles_06:'b51210050fead98ec1f4c7a20f2c3420eec63fb109b09ad0a1699ada309da995'};
const assetFile=name=>process.env.MZ_SURFACE_MODULES?resolve(process.env.MZ_SURFACE_MODULES,'assets',name+'.webp'):fileURLToPath(new URL('../src/assets/'+name+'.webp',import.meta.url));
const old=f=>execFileSync('git',['show',revision+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'});
if(!scenario){
 for(const c of cases)test('fixed building surface: '+c,()=>{
  assert.match(execFileSync(process.execPath,[fileURLToPath(import.meta.url),c],{encoding:'utf8'}),/verified immutable surface source/);
 });
 test('only proved source keys opt in; all underlying assets, original scene owners and default/dynamic factory unchanged',()=>{
  for(const [n] of pairGroups)assert.equal(sha(readFileSync(assetFile(n))),assetSha[n]);
  if(!revision)return;
  let s=read(props).replace('textureImage,citySurfaceImage,watchTextureImage','textureImage');
  s=s.replace(cut(s,'// These are the seven original cross-owner material keys.','let pending,paint;'),'');
  s=s.slice(0,s.indexOf('export function surface('))+legacySurface;
  assert.equal(s,old(props));
  assert.equal(read(loader).replace(cut(read(loader),'// Only immutable floor/cladding images','// Independent one-shot subscription'),'').trim(),old(loader).trim());
  // Original public and ordinary owner paths and their lifecycle stay intact.
  for(const f of ['src/buildings/building-life.js','src/buildings/city-rooms.js','src/buildings/facility-annex.js','src/landmarks/venues/special-venue.js',
   'src/landmarks/venues/venue-walk.js','src/buildings/room-surfaces.js','src/core/city-kit.js','src/rendering/city-surfaces.js'])assert.equal(read(f),old(f),f);
 });
}else{
 const moduleUrl=f=>process.env.MZ_SURFACE_MODULES?pathToFileURL(resolve(process.env.MZ_SURFACE_MODULES,f.split('/').at(-1))):new URL('../'+f,import.meta.url);
 const {surface}=await import(moduleUrl(props)),imageLoader=await import(moduleUrl(loader));
 const {textureImage}=imageLoader,requests=[];
 const nativeImages=new Map();
 if(scenario==='native-pixels'){
  const C=createRequire(import.meta.url)(process.env.MZ_SURFACE_NATIVE_CANVAS);
  for(const [name]of pairGroups){
   const bytes=readFileSync(assetFile(name));assert.equal(sha(bytes),assetSha[name]);
   nativeImages.set(name,await C.loadImage(bytes));
  }
 }
 class FakeImage extends EventTarget{
  constructor(){super();this.complete=false;this.width=this.height=this.naturalWidth=this.naturalHeight=0;this.listeners=new Map();}
  set src(url){assert.equal(this.crossOrigin,'anonymous');this.url=url;requests.push(this);}
  get src(){return this.url;}
  get asset(){return this.url.split('/').at(-1).replace('.webp','');}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);super.addEventListener(type,fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);super.removeEventListener(type,fn);}
  get listenerCount(){return [...this.listeners.values()].reduce((n,s)=>n+s.size,0);}
  settle(ok){
   assert(!this.complete);this.complete=true;
   this.native=ok?nativeImages.get(this.asset):null;
   this.width=this.naturalWidth=ok?(this.native?.width??512):0;this.height=this.naturalHeight=ok?(this.native?.height??512):0;
   const ev=new Event(ok?'load':'error');this.dispatchEvent(ev);this['on'+ev.type]?.(ev);
  }
 }
 globalThis.Image=FakeImage;
 function baseline(){
  const src=revision?old(props).slice(old(props).indexOf('export function surface(')):legacySurface;
  const f=src.replace('export function','function').replace('import.meta.url','base');
  return new Function('textureImage','base','surfaces',f+'return surface;')(textureImage,moduleUrl(props),new Map());
 }
 const settle=(images,ok=true)=>images.forEach(i=>i.settle(ok));
 const tick=()=>new Promise(resolve=>queueMicrotask(resolve));
 const byAsset=()=>Object.fromEntries(pairGroups.map(([n])=>[n,requests.filter(i=>i.asset===n)]));
 function setup(fn,group=pairs){return group.map(([n,s])=>fn(T,n,s));}
 const shaderKey=['wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace'];
 function description(m){
  const tx=m.map;assert(tx?.isCanvasTexture);
  tx.updateMatrix();
  return {roughness:m.roughness,matType:m.type,mapType:tx.constructor.name,colorSpace:tx.colorSpace,
   sampler:shaderKey.map(k=>tx[k]??null),repeat:tx.repeat.toArray(),matrix:tx.matrix.toArray(),
   uv:[[-.37,.64],[1.1,1.68],[.04,.93],[12.3,-2.4],[0,0],[1,1]].map(v=>tx.transformUv(new T.Vector2(...v)).toArray()),
   dimensions:[tx.image.naturalWidth,tx.image.naturalHeight],file:tx.image.asset};
 }
 function verifyGroups(ms){
  assert.equal(ms.length,7);assert.equal(new Set(ms).size,7);assert.equal(new Set(ms.map(m=>m.map)).size,7);
  assert.equal(new Set(ms.map(m=>m.map.matrix)).size,7);assert.equal(new Set(ms.map(m=>m.map.repeat)).size,7);
  assert.equal(new Set(ms.map(m=>m.map.source)).size,3);assert.equal(new Set(ms.map(m=>m.map.image)).size,3);
  assert(ms.every(m=>m.map.version===1&&m.map.source.version===1)); // no generation dirty bump
  for(const [n,scales]of pairGroups){
   const subset=ms.filter(m=>m.map.image.asset===n);
   assert.deepEqual(subset.map(m=>m.map.repeat.x),scales);
   assert(subset.every(m=>m.map.source===subset[0].map.source&&m.map.image===subset[0].map.image));
   for(const m of subset)assert.deepEqual(shaderKey.map(k=>m.map[k]),shaderKey.map(k=>subset[0].map[k]));
  }
 }
 function success(fn){
  const start=requests.length,ms=setup(fn);
  assert(ms.every(m=>m.map===null));const made=requests.slice(start);settle(made);
  return {ms,made};
 }
 if(scenario==='all-pending'){
  const b=success(surface);verifyGroups(b.ms);assert.equal(b.made.length,3);
  const a=success(baseline());assert.equal(a.made.length,7);
  assert.equal(new Set(a.ms.map(m=>m.map.source)).size,7);
  assert.deepEqual(b.ms.map(description),a.ms.map(description));
  assert(b.made.every(i=>i.listenerCount===0));
  assert.deepEqual(setup(surface),b.ms);assert.equal(requests.length,10);
 }
 if(scenario==='late-and-dispose'){
  const name='concrete_wall_004',m=surface(T,name,2);assert.equal(m.map,null);
  settle(requests);const tx=m.map,source=tx.source,sv=source.version;
  const late=surface(T,name,5);assert.equal(late.map,null);assert.equal(requests.length,1);
  await tick();assert.equal(late.map.source,source);assert.equal(source.version,sv);
  const last=surface(T,name,10);assert.equal(last.map,null);await tick();assert.equal(last.map.source,source);assert.equal(source.version,sv);
  let textureDisposals=0,materialDisposals=0;
  tx.addEventListener('dispose',()=>textureDisposals++);m.addEventListener('dispose',()=>materialDisposals++);
  // Actual production venue close/re-open doesn't own the cached surface
  // material or texture, only the instances and its own local resources.
  const {venueScene}=await import(moduleUrl('src/landmarks/venues/venue-walk.js'));
  const world={unit:new T.BoxGeometry(),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()};
  for(let i=0;i<3;i++){
   const v=venueScene(T,world,{},0xdddddd);v.kit().finishBox(surface(T,name,2),0,0,0,2,.2,2,'#ffffff');v.finish();v.dispose();
  }
  assert.deepEqual([textureDisposals,materialDisposals],[0,0]);assert.equal(surface(T,name,2).map,tx);
  tx.dispose();assert.equal(textureDisposals,1);
  assert.equal(late.map.source,source);assert.equal(last.map.source,source);assert.equal(source.version,sv);
  assert.equal(requests.length,1);
 }
 if(scenario==='coalesced-failure'){
  const n='concrete_wall_004',m=surface(T,n,2),a=surface(T,n,5),b=surface(T,n,10);
  assert.equal(requests.length,1);requests[0].settle(false);
  assert.equal(requests[0].listenerCount,0);assert.equal(requests.length,3);
  assert([m,a,b].every(v=>v.map===null));
  requests[1].settle(true);requests[2].settle(false);
  assert.equal(m.map,null);assert.equal(b.map,null);assert(a.map?.isCanvasTexture);
  assert.equal(surface(T,n,2),m);assert.equal(surface(T,n,5),a);assert.equal(surface(T,n,10),b);
  assert.equal(requests.length,3);assert(requests.slice(1).every(i=>i.listenerCount===0));
 }
 if(scenario==='fresh-after-failure'){
  const n='marble_01',a=surface(T,n,5);requests[0].settle(false);
  assert.equal(a.map,null);assert.equal(surface(T,n,5),a);assert.equal(requests.length,1);
  const b=surface(T,n,6);assert.equal(requests.length,2);requests[1].settle(true);
  assert(b.map?.isCanvasTexture);assert.equal(a.map,null);assert.equal(requests[0].listenerCount,0);assert.equal(requests[1].listenerCount,0);
 }
 if(scenario==='other-isolated'){
  const u=surface(T,'concrete_wall_004',3),v=surface(T,'concrete_wall_004',4),w=surface(T,'brick_wall_003',2);
  const known=surface(T,'concrete_wall_004',2),known2=surface(T,'concrete_wall_004',5);
  assert.equal(requests.length,4);settle(requests);assert.notEqual(u.map.source,v.map.source);assert.notEqual(u.map.source,known.map.source);
  assert.equal(known.map.source,known2.map.source);assert.notEqual(w.map.source,known.map.source);
  const i=textureImage(),j=textureImage();assert.notEqual(i,j);assert.equal(i.crossOrigin,'anonymous');
  assert.notEqual(imageLoader.satelliteImage(),imageLoader.campaignImage());
  assert.equal(imageLoader.satelliteImage(),imageLoader.satelliteImage());
  assert.equal(imageLoader.campaignImage(),imageLoader.campaignImage());
  assert.equal(imageLoader.citySurfaceImage('not-a-static-city-source'),undefined);
 }
 function cache(){
  // Execute the pinned renderer's actual allocation and deallocation body,
  // with controlled GL calls; the actual upload predicate (not upload itself)
  // is modeled against the real Texture and Source versions.
  assert.equal(T.REVISION,'185');
  const webgl=readFileSync(new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url),'utf8');
  const dispose=cut(webgl,'function U(e){const t=e.target;t.removeEventListener("dispose",U)','function w(t)');
  const release=cut(webgl,'function I(t){const n=r.get(t);e.deleteTexture(n.__webglTexture)','let N=0;');
  const init=cut(webgl,'function z(t,n){let i=!1;void 0===t.__webglInit','function k(e,t,n){');
  assert.match(webgl,/const c=z\(t,n\),d=n.source;i.bindTexture\(l,t.__webglTexture,e.TEXTURE0\+s\);const u=r.get\(d\);if\(d.version!==u.__version\|\|!0===c\)/);
  const props=new WeakMap(),sources=new WeakMap(),live=new Set(),stats={memory:{textures:0}};
  const R={get(o){if(!props.has(o))props.set(o,{});return props.get(o);},remove:o=>props.delete(o)};
  let creates=0,deletes=0,uploads=0;
  const gl={createTexture(){const h={id:++creates};live.add(h);return h;},deleteTexture(h){assert(live.delete(h));deletes++;}};
  const bindings=new Function('e','r','_','s','u','m',dispose+release+init+'return {z,U};')(gl,R,sources,stats,new WeakMap(),new WeakMap());
  return {
   use(t){const p=R.get(t);if(t.version>0&&p.__version!==t.version){
    const c=bindings.z(p,t),d=t.source,u=R.get(d);
    if(d.version!==u.__version||c===true){uploads++;u.__version=d.version;}
    p.__version=t.version;
   }return p.__webglTexture;},
   state:()=>({creates,deletes,uploads,live:live.size,textures:stats.memory.textures}),
   refs(t){const p=R.get(t);return sources.get(t.source)?.[p.__cacheKey]?.usedTimes??0;}
  };
 }
 if(scenario==='renderer-source-cache'){
  const b=success(surface),a=success(baseline());verifyGroups(b.ms);
  const A=cache(),B=cache(),at=a.ms.map(m=>m.map),bt=b.ms.map(m=>m.map);
  const ah=at.map(t=>A.use(t)),bh=bt.map(t=>B.use(t));
  assert.equal(new Set(ah).size,7);assert.equal(new Set(bh).size,3);
  assert.deepEqual(A.state(),{creates:7,deletes:0,uploads:7,live:7,textures:7});
  assert.deepEqual(B.state(),{creates:3,deletes:0,uploads:3,live:3,textures:3});
  assert.deepEqual(bt.map(t=>B.refs(t)),[3,3,3,2,2,2,2]);
  console.log('controlled actual Three cache allocation A/B',A.state(),B.state(), 'shared refs',bt.map(t=>B.refs(t)));
  bt[0].dispose();assert.equal(B.refs(bt[1]),2);assert.equal(B.state().deletes,0);
  assert.equal(B.use(bt[0]),bh[0]);assert.equal(B.refs(bt[1]),3);assert.equal(B.state().uploads,3);
  // Distinct sampler key must allocate separately, even with the same Source.
  const incompatible=new T.CanvasTexture(bt[0].image);incompatible.source=bt[0].source;
  incompatible.colorSpace=bt[0].colorSpace;incompatible.wrapS=incompatible.wrapT=T.RepeatWrapping;
  incompatible.anisotropy=4;incompatible.magFilter=T.NearestFilter;
  assert.notEqual(B.use(incompatible),bh[0]);assert.equal(B.state().creates,4);
  incompatible.dispose();assert.equal(B.state().live,3);assert.equal(B.refs(bt[0]),3);
  for(const t of bt)t.dispose();for(const t of at)t.dispose();
  assert.equal(B.state().live,0);assert.equal(A.state().live,0);
  assert.equal(B.state().deletes,4);assert.equal(A.state().deletes,7);
  console.log('controlled actual disposal complete A/B',A.state(),B.state());
 }
 if(scenario==='native-pixels'){
  const N=createRequire(import.meta.url)(process.env.MZ_SURFACE_NATIVE_CANVAS);
  const b=success(surface),a=success(baseline());verifyGroups(b.ms);
  const draw=m=>{
   const texture=m.map,src=texture.image.native,canvas=N.createCanvas(31,29),ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;texture.updateMatrix();
   for(let y=0;y<29;y++)for(let x=0;x<31;x++){
    const uv=texture.transformUv(new T.Vector2((x+.53)/31,(y+.47)/29));
    ctx.drawImage(src,Math.min(src.width-1,Math.max(0,Math.floor(uv.x*src.width))),Math.min(src.height-1,Math.max(0,Math.floor(uv.y*src.height))),1,1,x,y,1,1);
   }
   return sha(Buffer.from(ctx.getImageData(0,0,31,29).data));
  };
  const A=a.ms.map(draw),B=b.ms.map(draw);assert.deepEqual(B,A);assert.equal(new Set(B).size,7);
  console.log('actual WebP decode, real canvas sampled UV pixel SHA',B);
 }
 console.log('verified immutable surface source',scenario);
}
