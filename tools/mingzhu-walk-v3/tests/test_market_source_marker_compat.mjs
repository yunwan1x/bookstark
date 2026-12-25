// Pinned public street-cart templates. Real old/new source, actual Native
// Canvas, and the r187 engine from a standard package (when available).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {basename} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as r185 from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
import {streetMarket} from '../src/commerce/stall-market.js';
import {stalls,stallSquares} from '../src/roads/street-locations.js';
import {hoursText,servicePhase,shift,streetGoods,trading} from '../src/commerce/city-commerce.js';
import {interiorFinish} from '../src/buildings/interior-finishes.js';
import {seedOf} from '../src/core/city-simulation.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const sha=b=>createHash('sha256').update(b).digest('hex');
const newGuard='(map.source?.isTextureSource===true||map.source?.isSource===true)',oldGuard='map.source?.isSource';
const kitText=read('src/landmarks/landmark-kit.js'),marketText=read('src/commerce/stall-market.js');
const previous=kitText.replace(newGuard,oldGuard);
assert.notEqual(previous,kitText);
const oldKit=new Function(previous.replace(/^export /gm,'')+'\nreturn {landmarkKit,printBoard};')();
const oldMarket=new Function('landmarkKit','printBoard','stalls','stallSquares','hoursText','servicePhase','shift','streetGoods','trading','interiorFinish','seedOf',
 marketText.replace(/^import .*;\n/gm,'').replace(/^export /gm,'')+'\nreturn streetMarket;'
)(oldKit.landmarkKit,oldKit.printBoard,stalls,stallSquares,hoursText,servicePhase,shift,streetGoods,trading,interiorFinish,seedOf);
const enginePath=process.env.MZ_MARKET_R187_GAME??new URL('../release/game.js',import.meta.url);
let r187;
if(existsSync(enginePath)){
 const g=readFileSync(enginePath,'utf8'),a=g.indexOf('var e=`attached`'),b=g.indexOf('var Ds=128',a),n=g.indexOf('const __mzTHREE = {'),ns=g.slice(n,g.indexOf('\n};',n)+3);
 assert(a>=0&&b>a&&n>=0&&g.includes('revision:`187`'));
 assert.equal(sha(g.slice(a,b)),'9b660232a8d0f6546df7178b47b5e0b3bbe96703ef4fe3793eb613ab242ecf01');
 r187=new Function('worldFinish',g.slice(a,b)+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('no GL in Native fixture')});
}
let C;try{C=createRequire(import.meta.url)('@napi-rs/canvas')}catch{}
const jobs=[],allowed=new Set(['venue-finish-details.webp','venue-surfaces.webp','interior-photos.webp']);
let nextFailure=false;
if(C){
 for(const font of ['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc']){
  const p='/usr/share/fonts/opentype/noto/'+font;if(existsSync(p))C.GlobalFonts.registerFromPath(p,'Noto Sans CJK SC');
 }
 globalThis.Image=class extends C.Image{
  set src(v){const name=basename(new URL(String(v)).pathname);assert(allowed.has(name),'only actual original cart finish assets');super.src=readFileSync(new URL('../src/assets/'+name,import.meta.url))}
  get src(){return super.src}
  decode(){const p=super.decode();jobs.push(p);return p}
 };
 globalThis.document={createElement(n){assert.equal(n,'canvas');const c=C.createCanvas(1,1),failure=nextFailure;nextFailure=false;
  if(failure){const original=c.getContext.bind(c),seen=new WeakSet();c.getContext=(...a)=>{const g=original(...a);if(!seen.has(g)){seen.add(g);g.getImageData=()=>{throw Error('controlled readback failure')}}return g;}}
  return c;
 }};
}
const matsFor=T=>({panel:new T.PlaneGeometry(1,1),unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09})});
const sampler=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY','unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
const settings=t=>[sampler.map(k=>t[k]??null),t.offset.toArray(),t.repeat.toArray(),t.center.toArray(),t.matrix.toArray()];
const rgba=t=>{const c=t.image,d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
 assert(d.every((v,i)=>i%4!==3||v===255));return[c.width,c.height,sha(d)]};
const signs=(root,m)=>{const out=[];root.traverse(o=>{if(o.isMesh&&o.geometry===m.panel&&o.material?.map)out.push(o)});assert.equal(out.length,3);return out};
const find=(sc,r)=>sc.children.find(o=>o.name===streetGoods[r.kind].vendor&&o.position.x===r.x&&o.position.z===r.z);
const ground=(x,z)=>Math.sin(x*.0031)*.17+Math.cos(z*.0042)*.21;
const noActor=()=>{throw Error('closed synthetic component must not instantiate actors')};
function run(T,factory,seed,expected){
 const save=Math.random;let n=seed,rng=0;Math.random=()=>{rng++;n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296};
 try{
  const m=matsFor(T),scene=new T.Scene,reg=[],minute=180;
  const owner=factory(T,scene,ground,m,(...a)=>reg.push(a),noActor,()=>minute);
  assert(owner.rows.every(r=>servicePhase(r.hours,minute)===shift.closed));
  const forms=[0,1,2].map(form=>owner.rows.find(r=>r.kind===0&&r.form===form));assert(forms.every(Boolean));
  const all=[],states=[];let time=0;
  for(const r of forms){
   owner.update(r.x,r.z,false,++time,.016,.8);const root=find(scene,r),list=signs(root,m);
   assert(root.getObjectByName('摊车罩布').visible&&!root.getObjectByName('摊头价牌').visible&&!root.getObjectByName('摊位暖灯').visible);
   all.push(...list);states.push({root:root.uuid,pose:[root.position.toArray(),root.rotation.toArray()],draws:[],signs:list.map(o=>{
    const t=o.material.map;assert(t.isCanvasTexture&&t.version===1&&t.source.version===1&&t.source.dataReady);
    return {uuid:t.uuid,material:o.material.uuid,mesh:o.uuid,pose:[o.position.toArray(),o.rotation.toArray(),o.scale.toArray()],rgba:rgba(t),settings:settings(t)};
   })});
   root.traverse(o=>{const g=o.geometry,m=o.material;states.at(-1).draws.push([o.name,o.uuid,o.position.toArray(),o.rotation.toArray(),o.scale.toArray(),o.visible,g?.uuid,m?.uuid,o.isInstancedMesh&&[o.count,sha(o.instanceMatrix.array),o.instanceColor&&sha(o.instanceColor.array)]])});
  }
  const maps=all.map(o=>o.material.map),sources=new Set(maps.map(t=>t.source));
  assert.deepEqual([new Set(maps).size,new Set(all.map(o=>o.material)).size,sources.size],[9,9,expected]);
  for(let role=0;role<3;role++)for(const s of states.slice(1))assert.deepEqual([s.signs[role].rgba,s.signs[role].settings],[states[0].signs[role].rgba,states[0].signs[role].settings]);
  const r=forms[0];let disposed=0;maps.forEach(t=>t.addEventListener('dispose',()=>disposed++));
  owner.update(r.x,r.z,true,++time,.016,.8);assert(!find(scene,r));
  owner.update(r.x,r.z,false,++time,.016,.8);assert.deepEqual(signs(find(scene,r),m).map(o=>o.material.map),maps.slice(0,3));assert.equal(disposed,0);
  const scene2=new T.Scene,peer=factory(T,scene2,ground,m,()=>{},noActor,()=>minute);
  peer.update(r.x,r.z,false,++time,.016,.8);assert(signs(find(scene2,r),m).every(o=>!sources.has(o.material.map.source)));
  peer.update(r.x,r.z,true,++time,.016,.8);owner.update(r.x,r.z,true,++time,.016,.8);
  return {states,reg,rowCount:owner.rows.length,rng,next:Math.random(),nextUUID:new T.BoxGeometry().uuid,count:sources.size};
 }finally{Math.random=save}
}
async function warm(T){for(const key of ['steel','powderCoat','wood','fabric'])interiorFinish(T,key);await Promise.all(jobs);await new Promise(r=>setImmediate(r))}
function direct(T){
 const m=matsFor(T),owner=new Map;
 const draw=(g,w,h)=>{g.fillStyle='#31525d';g.fillRect(0,0,w,h);g.fillStyle='#e8dfcb';g.fillText('固定牌',7,30)};
 const one=(api=T,paint=draw,res=128,key=['fixed'])=>{const root=new T.Group(),kit=landmarkKit(api,m,root,()=>0);kit.matchingStaticFace(owner,key,0,1,0,1,1,paint,0,true,res);return root.children[0].material.map};
 const first=one(),same=one();assert.notEqual(first,same);assert.equal(first.source,same.source);
 for(const marker of ['isSource','isTextureSource']){
  const Wrong={...T,CanvasTexture:class extends T.CanvasTexture{constructor(c){super(c);delete this.source.isSource;delete this.source.isTextureSource;this.source[marker]='true';}}};
  assert.notEqual(one(Wrong).source,first.source,'non-boolean marker');
 }
 const ordinary={...T,CanvasTexture:class extends T.CanvasTexture{constructor(c){super(c);const t=new (Object.getPrototypeOf(T.CanvasTexture))(c);t.needsUpdate=true;return t}}};
 assert.notEqual(one(ordinary).source,first.source,'ordinary Texture is not CanvasTexture');
 const alternate={...T,CanvasTexture:class extends T.CanvasTexture{constructor(c){super(c);this.magFilter=1003;}}};
 assert.notEqual(one(alternate).source,first.source,'different sampler');
 assert.notEqual(one(T,(g,w,h)=>{draw(g,w,h);g.fillStyle='#f40';g.fillRect(0,0,1,1)}).source,first.source,'different pixels');
 assert.notEqual(one(T,(g,w,h)=>{draw(g,w,h);g.clearRect(0,0,1,1)}).source,first.source,'non-opaque');
 nextFailure=true;assert.notEqual(one().source,first.source,'failed actual readback');
 assert.notEqual(one(T,draw,256).source,first.source,'different size');
 assert.notEqual(one(T,draw,128,['different key']).source,first.source,'different semantics');
 const d=new T.Group(),k=landmarkKit(T,m,d,()=>0),repaint=k.face(0,1,0,1,1,draw,0,true,128),dynamic=d.children[0].material.map;
 repaint(draw);assert.equal(dynamic.version,2);assert.notEqual(dynamic.source,first.source);
 assert.equal(one().source,first.source);assert.equal(first.version,1);assert.equal(first.source.version,1);
}
test('matching compatibility changes just its private Source marker; existing three callers remain',()=>{
 assert.equal(kitText.match(/map\.source\?\.isTextureSource===true\|\|map\.source\?\.isSource===true/g)?.length,1);
 assert.equal(marketText.match(/\.matchingStaticFace\(/g)?.length,3);
});
for(const [name,T,prior] of [['r185',r185,3],['actual packed r187',r187,9]]){
 test(name+' exact same three real market forms and owner state; real legacy/current Source counts '+prior+'→3',{skip:!T||!C},async()=>{
  await warm(T);
  const a=run(T,oldMarket,12345,prior),b=run(T,streetMarket,12345,3);
  assert.deepEqual({...a,count:0},{...b,count:0});
  console.log('real market marker compatibility',JSON.stringify({engine:name,oldSources:a.count,newSources:b.count,maps:9,materials:9,forms:3,oldRows:a.rowCount,rng:a.rng,pixels:a.states[0].signs.map(s=>s.rgba)}));
 });
 test(name+' exact sampling/pixels/alpha, failure, invalid marker, ordinary Texture and dynamic negatives',{skip:!T||!C},()=>direct(T));
}
