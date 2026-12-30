// Wood 5/6 retain the original independent Image requests and load/error
// callbacks. Only successful immutable texture Sources may be shared.
// These controlled event/renderer tests do not certify real browser frames.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readBeforeHouseStorage as readFileSync} from './generic-house-storage-legacy-inverse.mjs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import * as vendor from '../../../static/vendor/three/0.185.1/three.module.min.js';

const name='wood_floor_deck',P='src/world/city-props.js',L='src/rendering/texture-image.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),sha=b=>createHash('sha256').update(b).digest('hex');
const root=fileURLToPath(new URL('../',import.meta.url)),base=process.env.MZ_WOOD_BASE;
const candidate=read(P),loader=read(L),once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
let original=candidate;
for(const [a,b] of [
 ["['floor_tiles_06',new Set([5,6])],['wood_floor_deck',new Set([5,6])]","['floor_tiles_06',new Set([5,6])]"],
 ['const paint=(image,share,sourceKey=image)=>','const paint=(image,share)=>'],
 ['surfaceSources.get(sourceKey)','surfaceSources.get(image)'],
 ['surfaceSources.set(sourceKey,sources=new WeakMap())','surfaceSources.set(image,sources=new WeakMap())'],
 ["image.onload=()=>name==='wood_floor_deck'&&shared?paint(image,true,sharedSurfaceScales.get(name)):paint(image,false);",'image.onload=()=>paint(image,false);'],
 ["if(!shared||name==='wood_floor_deck')ownImage();",'if(!shared)ownImage();']
])original=once(original,a,b);
const file=readFileSync(new URL('../src/assets/'+name+'.webp',import.meta.url));
const imageSHA='5662f9e627ba2646d7d6d656eb4a83485a743f46f09f5dc1b1d120f33e7e5f6d',pixelSHA='57b5f4b5c24ba372bee59d76172bd482be4486a6f45877763b2bf21252a7cddf';
const nativePath=process.env.MZ_WOOD_NATIVE_CANVAS,pack=process.env.MZ_WOOD_PACK;
const native=nativePath?createRequire(import.meta.url)(nativePath):null;
const nativeImage=native?await native.loadImage(file):null;
let T=vendor,rendererCache=null;
function actualRendererFactory(game){
 // For the real packed renderer, execute its actual Source+sampler allocation,
 // refcount/disposal and version predicate with controlled physical handles.
 // The upload itself is NOT observed here; real WebGL acceptance is separate.
 const cut=(a,b)=>{const i=game.indexOf(a),j=game.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return game.slice(i,j);};
 const alloc=cut('function Oe(t,n){let r=!1;t.__webglInit','function ke(');
 const key=cut('function ye(e){let t=[];return t.push(e.wrapS)','function be(');
 const dispose=cut('function de(e){let t=f.get(e);if(t.__webglInit','function pe(');
 const predicate='o.version!==s.__version||a===!0';
 assert(game.includes('if('+predicate+')')&&game.includes('t.version>0&&r.__version!==t.version'));
 const need=new Function('o','s','a','return '+predicate);
 return ()=>{
  let creates=0,deletes=0,uploads=0;const live=new Set(),owners=new WeakMap(),S=new WeakMap(),h={memory:{textures:0}};
  const f={get(t){if(!owners.has(t))owners.set(t,{});return owners.get(t);},remove(t){owners.delete(t);}};
  const e={createTexture(){const handle={id:++creates};live.add(handle);return handle;},deleteTexture(t){assert(live.delete(t));deletes++;}};
  let actual;const oe=event=>{event.target.removeEventListener('dispose',oe);actual.de(event.target);},ie=()=>{};
  actual=new Function('e','S','h','f','oe','ie',alloc+key+dispose+'return {Oe,ye,de};')(e,S,h,f,oe,ie);
  return {
   use(n){const t=f.get(n);if(n.version>0&&t.__version!==n.version){
    const a=actual.Oe(t,n),o=n.source,s=f.get(o);if(need(o,s,a)){uploads++;s.__version=o.version;}t.__version=n.version;
   }return t.__webglTexture;},
   counts:()=>({creates,deletes,uploads,live:live.size,textures:h.memory.textures}),
   key:actual.ye
  };
 };
}
if(pack){
 const get=n=>execFileSync('unzip',['-p',pack,n],{maxBuffer:10e6});
 assert.equal(sha(get('assets/'+name+'.webp')),imageSHA);
 const game=get('game.js').toString(),i=game.indexOf('var e=\x60attached\x60,t=1e3'),j=game.indexOf('function R(e,t,n){Object.hasOwn(us,e)',i);
 assert(i>=0&&j>i);T=new Function(game.slice(i,j)+';return {CanvasTexture:yi,MeshStandardMaterial:L,RepeatWrapping:1000,SRGBColorSpace:Ke};')();
 rendererCache=actualRendererFactory(game);
}
function nativePixels(){
 if(!native)return null;
 const c=native.createCanvas(512,512),ctx=c.getContext('2d');ctx.drawImage(nativeImage,0,0);
 return sha(ctx.getImageData(0,0,512,512).data);
}
function uvPixels(t){
 if(!native)return null;
 const c=native.createCanvas(31,29),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;t.updateMatrix();
 for(let x=0;x<31;x++)for(let y=0;y<29;y++){
  const p=t.transformUv(new vendor.Vector2((x+.53)/31,(y+.47)/29));
  ctx.drawImage(nativeImage,Math.min(511,Math.max(0,Math.floor(p.x*512))),Math.min(511,Math.max(0,Math.floor(p.y*512))),1,1,x,y,1,1);
 }
 return sha(ctx.getImageData(0,0,31,29).data);
}
async function moduleFor(source){
 const requests=[],events=[];
 class ImageFixture extends EventTarget{
  constructor(){super();this.complete=false;this.width=this.height=this.naturalWidth=this.naturalHeight=0;this.listeners=new Map();}
  set src(url){assert.equal(this.crossOrigin,'anonymous');this.url=url;requests.push(this);events.push(['request',this.asset]);}
  get src(){return this.url;}
  get asset(){return this.url.split('/').at(-1).replace('.webp','');}
  addEventListener(t,cb){if(!this.listeners.has(t))this.listeners.set(t,new Set());this.listeners.get(t).add(cb);super.addEventListener(t,cb);}
  removeEventListener(t,cb){this.listeners.get(t)?.delete(cb);super.removeEventListener(t,cb);}
  settle(ok=true){
   assert(!this.complete);this.complete=true;this.width=this.height=this.naturalWidth=this.naturalHeight=ok?512:0;
   this.native=ok&&this.asset===name?nativeImage:null;
   const e=new Event(ok?'load':'error');events.push([e.type,this.asset]);this.dispatchEvent(e);this['on'+e.type]?.(e);
  }
 }
 const context=vm.createContext({URL,Image:ImageFixture,queueMicrotask});
 const map=new Map([[P,source],[L,loader]]),cache=new Map();
 const module=f=>{if(!cache.has(f)){assert(map.has(f));cache.set(f,new vm.SourceTextModule(map.get(f),{
  context,identifier:'file:///'+f,initializeImportMeta(m){m.url='file:///'+f;}
 }));}return cache.get(f);};
 const m=module(P);await m.link((n,p)=>module(new URL(n,p.identifier).pathname.slice(1)));await m.evaluate();
 return {requests,events,surface:(n,s)=>m.namespace.surface(T,n,s),fixed:module(L).namespace.citySurfaceImage};
}
const tick=()=>new Promise(r=>queueMicrotask(r));
const sampler=['wrapS','wrapT','wrapR','minFilter','magFilter','anisotropy','type','format','internalFormat','colorSpace','generateMipmaps','mipmapsAutoUpdate','flipY','premultiplyAlpha','unpackAlignment'];
function describe(m){
 const t=m.map;if(!t)return [m.type,m.roughness,null];t.updateMatrix();
 return [m.type,m.roughness,t.constructor.name,t.repeat.toArray(),t.matrix.toArray(),
  sampler.map(k=>t[k]??null),t.image.naturalWidth,t.image.naturalHeight,t.image.asset,t.version,t.source.version,
  [[.23,.17],[-.42,1.6],[1,1],[0,0],[1.11,.76]].map(v=>t.transformUv(new vendor.Vector2(...v)).toArray()),
  ...(native&&t.image.asset===name?[nativePixels(),uvPixels(t)]:[])];
}
function noLeaks(q){assert(q.requests.every(x=>x.complete&&[...x.listeners.values()].every(s=>s.size===0)));}
async function fixture(src,scales,mode,bits,order){
 const q=await moduleFor(src),snapshots=[],ms=[],gpu=rendererCache?.(),handles=[];
 const snap=phase=>snapshots.push([phase,q.requests.length,ms.map(describe)]);
 const make=s=>{const m=q.surface(name,s);assert.equal(m.map,null);ms.push(m);};
 // No fixed/coalesced loader for wood, even in the hot case.
 assert.equal(q.fixed(name),undefined);
 make(scales[0]);snap('first-created');if(mode==='cold')make(scales[1]);
 snap('pre-event');await tick();snap('pre-event-tick');
 const first=mode==='cold'?order[0]:0,other=1-first;
 q.requests[first].settle(bits[first]);snap('first-event');await tick();snap('first-event-tick');
 const early=ms[first].map;
 if(early){assert.equal(early.version,1);assert.equal(early.source.version,1);if(gpu)handles[first]=gpu.use(early);}
 if(mode==='hot'){make(scales[1]);snap('second-created');await tick();snap('second-created-tick');assert.equal(ms[1].map,null);}
 q.requests[other].settle(bits[other]);snap('second-event');await tick();snap('second-event-tick');
 const late=ms[other].map;
 if(early)assert.equal(early.source.version,1); // later texture must not dirty an existing Source
 if(late){assert.equal(late.version,1);assert.equal(late.source.version,1);if(gpu)handles[other]=gpu.use(late);}
 if(gpu&&early)assert.equal(gpu.use(early),handles[first]);
 assert.equal(q.requests.length,2);assert.equal(q.surface(name,scales[0]),ms[0]);assert.equal(q.surface(name,scales[1]),ms[1]);
 const shared=Boolean(early&&late&&early.source===late.source),success=bits.filter(Boolean).length;
 assert.notEqual(q.requests[0],q.requests[1]);
 if(early&&late){
  assert.notEqual(early,late);assert.notEqual(early.repeat,late.repeat);assert.notEqual(early.matrix,late.matrix);
  const prior=late.repeat.toArray(),vector=early.repeat.toArray();early.repeat.set(vector[0]+.125,vector[1]-.25);
  assert.deepEqual(late.repeat.toArray(),prior);early.repeat.set(...vector);
  if(gpu)assert.equal(gpu.key(early),gpu.key(late));
 }
 const pre=gpu?.counts(),sameHandle=Boolean(gpu&&early&&late&&handles[first]===handles[other]);
 if(pre){assert.equal(pre.creates,shared?1:success);assert.equal(pre.uploads,shared?1:success);assert.equal(pre.deletes,0);}
 const m7=q.surface(name,7);assert.equal(m7.map,null);assert.equal(q.requests.length,3);q.requests[2].settle();
 const h7=gpu?.use(m7.map);
 for(const m of ms)if(m.map){assert.notEqual(m7.map.source,m.map.source);if(gpu)assert.notEqual(h7,gpu.use(m.map));}
 if(early){early.dispose();if(late&&gpu){assert.equal(gpu.counts().deletes,shared?0:1);assert.equal(gpu.use(late),handles[other]);}}
 if(late)late.dispose();m7.map.dispose();
 if(gpu)assert.equal(gpu.counts().live,0);
 noLeaks(q);return {snapshots,events:q.events,shared,sameHandle,success,pre};
}
const cases=26;
if(typeof vm.SourceTextModule!=='function'){
 test('all isolated wood-floor source cases',()=>{
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const output=execFileSync(process.execPath,['--experimental-vm-modules','--test','--test-reporter=tap',fileURLToPath(import.meta.url)],{encoding:'utf8',env});
  assert.match(output,new RegExp('# tests '+cases+'\\s'));assert.match(output,new RegExp('# pass '+cases+'\\s'));console.log(output);
 });
}else{
 test('exact production inverse, unchanged loader and 512-square asset',()=>{
  assert.equal(sha(file),imageSHA);assert.equal(file.length,60074);
  assert.equal(sha(loader),'a8196d2d991b20b3befe7dd11d870f990931a1f9f6366b9f9477de9ebc824589');
  if(native){assert.equal(nativeImage.width,512);assert.equal(nativeImage.height,512);assert.equal(nativePixels(),pixelSHA);}
  if(base){
   const old=f=>execFileSync('git',['show',base+':tools/mingzhu-walk-v3/'+f],{cwd:root,encoding:'utf8'});
   assert.equal(original,old(P));assert.equal(loader,old(L));
   for(const p of ['src/buildings/city-rooms.js','src/landmarks/venues/special-venue.js','src/buildings/room-surfaces.js',
    'src/landmarks/venues/venue-walk.js','src/rendering/city-surfaces.js','tests/test_city_surface_source_reuse.mjs'])assert.equal(read(p),old(p),p);
  }
 });
 for(const scales of [[5,6],[6,5]])for(const mode of ['cold','hot'])for(const bits of [[true,true],[true,false],[false,true],[false,false]])for(const order of mode==='cold'?[[0,1],[1,0]]:[[0,1]]){
  test(mode+' '+scales+' independent load '+order+' outcomes '+bits,async()=>{
   const a=await fixture(original,scales,mode,bits,order),b=await fixture(candidate,scales,mode,bits,order);
   assert.deepEqual(b.snapshots,a.snapshots);assert.deepEqual(b.events,a.events);
   assert.equal(b.shared,b.success===2);assert(!a.shared);
   if(rendererCache){
    assert.equal(b.sameHandle,b.success===2);assert(!a.sameHandle);
    assert.equal(a.pre.uploads-b.pre.uploads,b.success===2?1:0);
   }
  });
 }
 test('the seven earlier keys and other wood scales retain their original independent/shared groups',async()=>{
  const group=[[name,2],[name,4],[name,5],[name,6],[name,7],['concrete_wall_004',2],['concrete_wall_004',5],['concrete_wall_004',10],['marble_01',5],['marble_01',6],['floor_tiles_06',5],['floor_tiles_06',6]];
  const A=await moduleFor(original),B=await moduleFor(candidate),a=group.map(x=>A.surface(...x)),b=group.map(x=>B.surface(...x));
  assert(a.every(m=>!m.map)&&b.every(m=>!m.map));assert.equal(A.requests.length,8);assert.equal(B.requests.length,8);
  A.requests.forEach(x=>x.settle());B.requests.forEach(x=>x.settle());await tick();
  assert.deepEqual(b.map(describe),a.map(describe));assert.deepEqual(B.events,A.events);
  for(const m of [a,b]){
   assert.equal(new Set(m.slice(5).map(t=>t.map.source)).size,3);
   for(const i of [0,1,4])for(let j=0;j<m.length;j++)if(i!==j)assert.notEqual(m[i].map.source,m[j].map.source);
   assert.equal(new Set(m.map(t=>t.map)).size,m.length);
  }
  assert.equal(b[2].map.source,b[3].map.source);assert.notEqual(a[2].map.source,a[3].map.source);noLeaks(A);noLeaks(B);
 });
}
