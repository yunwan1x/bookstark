// True original source paths and actual kit ownership. r187/packed Native
// coverage is enabled with an exact official archive; no GL/FPS claim.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as legacyT from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {platformScene} from '../src/transit/rail-yard.js';
import {railwaySites} from '../src/transit/regional-rail.js';
import {venueScene} from '../src/landmarks/venues/venue-walk.js';
import {interiorFinish,interiorLight} from '../src/buildings/interior-finishes.js';
import {hubFinish,pivot} from '../src/landmarks/hub-kit.js';
import {southTrain,railShift,coachFloor,coachSpacing} from '../src/landmarks/south/south-rail.js';
import {railCoaches} from '../src/transit/rail-cabin.js';
import {noses} from '../src/world/transport-profiles.js';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';
import {expandMap} from '../src/world/map-paths.js';
import {installDistricts} from '../src/world/district-mods.js';
const read=f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8');
const sha=b=>createHash('sha256').update(b).digest('hex');
const native=process.env.MZ_YARD_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_YARD_NATIVE_CANVAS):null;
let draws=0,readbacks=0;
let made=0;
globalThis.document={createElement(name){
 assert.equal(name,'canvas');
 if(native){
  const c=native.createCanvas(1,1),get=c.getContext.bind(c);
  let wrap;
  c.getContext=(...args)=>{const g=get(...args);if(g&&!wrap){
   const pixel=g.getImageData.bind(g);g.getImageData=(...a)=>{readbacks++;return pixel(...a);};wrap=g;
  }return g;};
  made++;return c;
 }
 const c={width:0,height:0,events:[]},g=new Proxy({},{get:(_,p)=>p==='canvas'?c:(...a)=>c.events.push([p,...a]),set:(_,p,v)=>(c.events.push(['set',p,v]),true)});
 c.getContext=()=>g;made++;return c;
}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
globalThis.matchMedia=()=>({matches:false});
if(native)globalThis.Path2D=native.Path2D;
const source=read('transit/rail-yard.js');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i);return s.slice(i,j);};
const helper=cut(source,'const fixedYardSampling=','function suspended(');
const fixedYardFaces=new Function(helper+'return fixedYardFaces;')();
const oldSource=source.replace(helper,'')
 .replace('const k=v.kit(root),signs=passenger?fixedYardFaces(k,root):k,posts=[]','const k=v.kit(root),posts=[]')
 .replace('stationSigns(signs,','stationSigns(k,').replace('signs.face(own,','k.face(own,').replace('suspended(signs,','suspended(k,');
if(process.env.MZ_YARD_BASE)assert.equal(oldSource.replace(/\/\/ A yard\x27s original fixed painters[\s\S]*?(?=function suspended\()/,''),
 execFileSync('git',['show',process.env.MZ_YARD_BASE+':tools/mingzhu-walk-v3/src/transit/rail-yard.js'],{cwd:new URL('../',import.meta.url),encoding:'utf8'}));
const legacyPlatform=new Function('interiorFinish','interiorLight','hubFinish','pivot','southTrain','railShift','coachFloor','noses',
 oldSource.replace(/^import .*;\n/gm,'').replace(/^export /gm,'')+'return platformScene;')(interiorFinish,interiorLight,hubFinish,pivot,southTrain,railShift,coachFloor,noses);
const kitStock=T=>({panel:new T.PlaneGeometry(1,1)});
const setup=T=>{const root=new T.Group(),m=kitStock(T);return {root,m,k:landmarkKit(T,m,root,()=>0)};};
function draw(g,w,h){draws++;g.fillStyle='#abbed1';g.fillRect(0,0,w,h);g.fillStyle='#405262';g.fillRect(2,2,4,4);}
const peer=(k,src,w=1,h=.5,lit=true,res=256)=>k.staticFaceFromSource(3,1,4,w,h,src,0,lit,res);
const first=(r,k,paint=draw,capture=false)=>{const repaint=k.face(0,1,0,1,.5,paint,0,true,256,capture);return {map:r.children.at(-1).material.map,repaint};};
const packagePath=process.env.MZ_YARD_PACKAGE;
let modernT,config;
if(packagePath){
 const bytes=n=>execFileSync('unzip',['-p',packagePath,n],{maxBuffer:18*1024*1024});
 const game=bytes('game.js').toString(),i=game.indexOf('const __mzTHREE = {'),ns=game.slice(i,game.indexOf('\n};',i)+3),prefix=game.slice(12174,634361);
 assert.equal(sha(prefix),'3ebf18414ad4967ebd39c52051edaf9fd3a945d0275b5358d09754fa0cde75d2');
 if(process.env.MZ_YARD_PACKAGE_SHA)assert.equal(sha(readFileSync(packagePath)),process.env.MZ_YARD_PACKAGE_SHA);
 modernT=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('no rendering');});
 const data=expandMap(JSON.parse(bytes('assets/district.json')),new Uint8Array(bytes('assets/district-paths.bin'))).infill;installDistricts(data.districts);
 const sites=railwaySites(data.regional,data.transport.rail,()=>0);
 const south=read('landmarks/south/south-concourse.js'),regional=read('transit/regional-rail.js');
 assert(south.includes("yard??=platformScene(v,{name:'合肥南站',service:lines[0][0],number:'12',level:platform,trackZ,doors:boardingDoors})"));
 assert(regional.includes("yard??=platformScene(v,{name:s.name,service:track.number,number:track.platform,level:1.58,doors:freight?[]:[0,-23.5],passenger:!freight})"));
 const p=south.match(/const upper=[^\n]+,platform=([\d.]+);/),z=south.match(/const trackZ=([-\d.]+);/),ls=south.match(/const lines=(\[\[.*?\]\]);/),door=south.match(/const boardX=car=>([\d.]+)-car\*coachSpacing;/);
 config=[{name:'合肥南站',service:JSON.parse(ls[1].replaceAll("'",'"'))[0][0],number:'12',level:Number(p[1]),trackZ:Number(z[1]),doors:Array.from({length:railCoaches},(_,i)=>Number(door[1])-i*coachSpacing),passenger:true},
 ...sites.map(s=>({name:s.name,service:s.track.number,number:s.track.platform,level:1.58,doors:s.kind==='freight'?[]:[0,-23.5],passenger:s.kind!=='freight'}))];
 assert.deepEqual([config.length,config.filter(c=>c.passenger).length],[12,7]);
}
test('r185: original direct legacy cross-kit and duck marker contract, ordinary repaint unchanged',()=>{
 const a=setup(legacyT),b=setup(legacyT),{map,repaint}=first(a.root,a.k);
 assert.equal(map.source.isSource,true);assert.equal(typeof repaint,'function');
 assert(peer(b.k,map.source));assert.equal(b.root.children.at(-1).material.map.source,map.source);
 const duck={isSource:true,version:1,dataReady:true,data:map.image};
 assert(peer(b.k,duck)); assert.equal(b.root.children.at(-1).material.map.source,duck);
 const v=map.version;repaint(draw);assert.equal(map.version,v+1);assert.equal(peer(b.k,map.source),false);
 assert.equal(peer(b.k,{...duck,dataReady:false}),false);assert.equal(peer(b.k,duck,1,.9),false);
});
test('r187: real same-kit opt-in only, ordinary/foreign/modern duck/dual/forged source refused, exact fresh size and invalidation', {skip:!modernT},()=>{
 const T=modernT,a=setup(T),b=setup(T),ordinary=first(a.root,a.k),auth=first(a.root,a.k,draw,true);
 assert.deepEqual([ordinary.map.source.isTextureSource,ordinary.map.source.isSource],[true,undefined]);
 assert.equal(typeof ordinary.repaint,'function');assert.equal(auth.repaint,undefined);
 assert.equal(peer(a.k,ordinary.map.source),false);
 assert.equal(peer(b.k,auth.map.source),false);
 const attrs={isTextureSource:true,version:1,dataReady:true,data:auth.map.image};
 for(const src of [attrs,{...attrs,isSource:true},Object.assign(Object.create(Object.getPrototypeOf(auth.map.source)),attrs)])assert.equal(peer(a.k,src),false);
 assert.equal(peer(a.k,auth.map.source,1,.9),false);
 auth.map.source.dataReady=false;assert.equal(peer(a.k,auth.map.source),false);auth.map.source.dataReady=true;
 assert(peer(a.k,auth.map.source));const o=a.root.children.at(-1);assert.equal(o.material.map.source,auth.map.source);assert.notEqual(o.material.map,auth.map);assert.equal(auth.map.source.version,1);
 const av=ordinary.map.version;ordinary.repaint(draw);assert.equal(ordinary.map.version,av+1);
 a.k.finish();assert.equal(peer(a.k,auth.map.source),false);
});
for(const [label,getT] of [['legacy',()=>legacyT],['modern',()=>modernT]])test(label+': same painter/dim/light only, mutation and false fall back, exception propagates', {skip:label==='modern'&&!modernT},()=>{
 const T=getT(),a=setup(T);let passes=0,forceFalse=false,forceThrow=false;
 const underlying={...a.k,staticFaceFromSource(...args){passes++;if(forceThrow)throw Error('controlled placement error');if(forceFalse)return false;return a.k.staticFaceFromSource(...args);}};
 const k=fixedYardFaces(underlying,a.root),paint=draw,paint2=(...a)=>draw(...a);
 const place=(d=paint,w=1,h=.5,lit=true)=>{k.face(0,1,0,w,h,d,0,lit,256);return a.root.children.at(-1).material.map;};
 const n=draws,m1=place(),m2=place();assert.equal(draws-n,1);assert.equal(m1.source,m2.source);assert.notEqual(m1,m2);
 const m3=place(paint2),m4=place(paint,1,.7),m5=place(paint,1,.5,false);
 for(const x of [m3,m4,m5])assert.notEqual(x.source,m1.source);
 let old=draws;forceFalse=true;const m6=place();assert.equal(draws,old+1);assert.notEqual(m6.source,m1.source);forceFalse=false;
 old=draws;forceThrow=true;const children=a.root.children.length;assert.throws(()=>place(),/controlled placement error/);assert.equal(draws,old);assert.equal(a.root.children.length,children);forceThrow=false;
 m1.anisotropy++;old=draws;assert.notEqual(place().source,m1.source);assert.equal(draws,old+1);
 m1.anisotropy--;m1.offset.x=.1;assert.notEqual(place().source,m1.source);m1.offset.x=0;
 const authentic=m1.source;m1.source=m3.source;assert.notEqual(place().source,m1.source);m1.source=authentic;
 m1.source.dataReady=false;assert.notEqual(place().source,m1.source);m1.source.dataReady=true;m1.source.needsUpdate=true;
 assert.notEqual(place().source,m1.source);assert(passes>=3);
});

for(const [label,getT]of [['legacy',()=>legacyT],['modern',()=>modernT]])test(label+': simultaneous real venue owners independently dispose and reopen the same fixed painter', {skip:label==='modern'&&!modernT},()=>{
 const T=getT(),materials=kitStock(T),make=()=>{
  const v=venueScene(T,materials,{},0x123456),k=fixedYardFaces(v.kit(v.root),v.root);
  for(const x of [0,1])k.face(x,1,2,1,.5,draw,0,true,256);
  v.finish();const [a,b]=v.root.children,maps=[a.material.map,b.material.map],events={mat:0,tex:0};
  maps.forEach(t=>t.addEventListener('dispose',()=>events.tex++));[a,b].forEach(o=>o.material.addEventListener('dispose',()=>events.mat++));
  assert.equal(maps[0].source,maps[1].source);assert.notEqual(maps[0],maps[1]);assert.notEqual(a.material,b.material);
  return {v,source:maps[0].source,events};
 };
 const a=make(),b=make();assert.notEqual(a.source,b.source);a.v.dispose();assert.deepEqual(a.events,{mat:2,tex:2});assert.deepEqual(b.events,{mat:0,tex:0});
 const c=make();assert.notEqual(c.source,a.source);assert.notEqual(c.source,b.source);b.v.dispose();assert.deepEqual(b.events,{mat:2,tex:2});assert.deepEqual(c.events,{mat:0,tex:0});
 c.v.dispose();assert.deepEqual(c.events,{mat:2,tex:2});
});

test('exact authorized scope: original helper outside opt-in provenance branches and original yard outside fixed paint calls',()=>{
 const full=read('landmarks/landmark-kit.js'),start='  // Modern renderer sources are accepted only when this kit authored an',end='  // The caller owns both this small cache';
 const guard='    // r187 renamed the marker.',beforeGuard=`    if(!source?.isSource||source.version!==1||!source.dataReady||typeof source.data?.getContext!=='function'||
      source.data.width!==resolution||source.data.height!==height)return false;`;
 assert.match(full,/fixedPrints=fixedTransitSources=fixedFaceSources=undefined/);
 assert.equal((source.match(/fixedYardFaces\(k,root\)/g)||[]).length,2);
 assert.equal((source.match(/signs\.face\(/g)||[]).length,1);
 assert.equal((source.match(/stationSigns\(signs,/g)||[]).length,1);
 assert.equal((source.match(/suspended\(signs,/g)||[]).length,1);
 if(process.env.MZ_YARD_BASE){
  const original=execFileSync('git',['show',process.env.MZ_YARD_BASE+':tools/mingzhu-walk-v3/src/landmarks/landmark-kit.js'],{cwd:new URL('../',import.meta.url),encoding:'utf8'});
  const oldFace=cut(original,'  function face(',end);
  const changedGuard=cut(full,guard,'    const {mat}=paintFace(null');
  const inverse=full.replace(cut(full,start,end),oldFace).replace(changedGuard,beforeGuard+'\n')
   .replace('fixedPrints=fixedTransitSources=fixedFaceSources=undefined','fixedPrints=fixedTransitSources=undefined');
  assert.equal(inverse,original);
 }
});

const sampler=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY','unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
const pixel=map=>sha(map.image.getContext('2d').getImageData(0,0,map.image.width,map.image.height).data);
const arr=a=>a?sha(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)):null;
function describe(root,faces){
 root.updateMatrixWorld(true);
 const out=[],faceSet=new Set(faces),geos=new WeakMap();
 root.traverse(o=>{
  const row=[o.type,o.uuid,o.name,o.position.toArray(),o.rotation.toArray(),o.scale.toArray(),o.matrixWorld.toArray(),o.visible,o.castShadow,o.receiveShadow,o.renderOrder];
  if(o.geometry){const g=o.geometry;if(!geos.has(g))geos.set(g,[g.uuid,g.type,arr(g.index?.array),Object.entries(g.attributes).map(([k,v])=>[k,v.itemSize,v.normalized,arr(v.array)]),g.groups,g.drawRange.start,g.drawRange.count]);row.push(geos.get(g));}
  if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];row.push(mats.map(m=>{
   const t=m.map;return [m.uuid,m.type,m.color?.toArray(),m.roughness,m.metalness,m.side,m.toneMapped,m.transparent,m.opacity,m.depthWrite,m.alphaTest,m.blending,m.defines??null,t?[t.uuid,t.version,t.source.version,...sampler.map(k=>t[k]),...t.offset.toArray(),...t.repeat.toArray(),...t.center.toArray(),...t.matrix.toArray(),t.image.width,t.image.height,faceSet.has(o)?pixel(t):null]:null];
  }));}
  if(o.isInstancedMesh)row.push([o.count,arr(o.instanceMatrix.array),arr(o.instanceColor?.array)]);
  out.push(row);
 });
 return sha(JSON.stringify(out));
}
function seeded(fn){
 const old=Math.random;let s=352117,calls=0;
 Math.random=()=>{calls++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 try{return {value:fn(),calls};}finally{Math.random=old;}
}
function instantiate(T,materials,c,build,inspect=true){
 return seeded(()=>{
  const v=venueScene(T,materials,{},0xc5dae6),orig=v.kit,faces=[],first=made,startRead=readbacks;
  v.kit=(...args)=>{
   const k=orig(...args),f=k.face,s=k.staticFaceFromSource,r=args[0];
   k.face=(...a)=>{const ret=f(...a);faces.push(r.children.at(-1));return ret;};
   k.staticFaceFromSource=(...a)=>{const ret=s(...a);if(ret)faces.push(r.children.at(-1));return ret;};
   return k;
  };
  const room=build(v,c),stats={created:made-first,readbacks:readbacks-startRead},textures=faces.map(o=>o.material.map),sources=new Set(textures.map(t=>t.source));
  const record=inspect?{scene:describe(v.root,faces),faceCount:faces.length,matCount:new Set(faces.map(o=>o.material)).size,textureCount:new Set(textures).size,sourceCount:sources.size,facePixelSHA:faces.map(o=>pixel(o.material.map)),stats,camera:[v.camera.far,v.camera.projectionMatrix.toArray()],free:[-27,-9,0,9,140].flatMap(x=>[-170,-12,0,12,170].map(z=>room.free(x,z)))}:null;
  if(inspect)record.phases=[0,33,90].map(t=>{room.update(true,t);return describe(v.root,faces);});
  room.update(false,0);
  let texReleased=0,matReleased=0;
  textures.forEach(t=>t.addEventListener('dispose',()=>texReleased++));faces.forEach(o=>o.material.addEventListener('dispose',()=>matReleased++));
  v.dispose();
  if(inspect){record.disposals=[texReleased,matReleased];assert.deepEqual(record.disposals,[faces.length,faces.length]);}
  return {record,sources};
 });
}
for(const [label,getT]of [['r185',()=>legacyT],['r187',()=>modernT]])test(label+': all twelve packed source platform constructors, exact old/new scene, draw/readback count, same owner disposal and fresh visits', {skip:!packagePath||!native},()=>{
 const T=getT(),materials=streetMaterials(T,contactTexture(T));
 // Warm pre-existing unrelated train and finish caches symmetrically.
 for(const c of config)instantiate(T,materials,c,legacyPlatform,false);
 let oldCount=0,newCount=0;const totals=[];
 for(const [ordinal,c]of config.entries()){
  const a=instantiate(T,materials,c,legacyPlatform),b=instantiate(T,materials,c,platformScene);
  const A=a.value.record,B=b.value.record,expected=c.passenger?(ordinal===0?8:11):2;
  assert.equal(A.sourceCount,A.faceCount);assert.equal(B.sourceCount,expected);
  assert.equal(A.faceCount,ordinal===0?28:c.passenger?32:2);
  assert.equal(A.matCount,A.faceCount);assert.equal(B.matCount,B.faceCount);assert.equal(A.textureCount,A.faceCount);assert.equal(B.textureCount,B.faceCount);
  assert.deepEqual([A.scene,A.phases,A.facePixelSHA,A.free,A.camera,A.disposals,a.calls],[B.scene,B.phases,B.facePixelSHA,B.free,B.camera,B.disposals,b.calls]);
  assert.equal(A.stats.created-B.stats.created,A.sourceCount-B.sourceCount);
  assert.equal(A.stats.readbacks,B.stats.readbacks);
  assert([...a.value.sources].every(s=>!b.value.sources.has(s)));
  oldCount+=A.sourceCount;newCount+=B.sourceCount;
  totals.push([ordinal,A.sourceCount,B.sourceCount,A.stats.created,B.stats.created,A.stats.readbacks,B.stats.readbacks,a.calls]);
 }
 const again=instantiate(T,materials,config[0],platformScene),separate=instantiate(T,materials,config[0],platformScene);
 assert([...again.value.sources].every(s=>!separate.value.sources.has(s)));
 assert.deepEqual([oldCount,newCount],[230,84]);
 console.log(label+' actual old/new source/draw/readback/random per twelve visits',JSON.stringify(totals));
});
