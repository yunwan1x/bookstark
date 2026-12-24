// Actual railCabin (six-car and ordinary two-car), real venue ownership and
// Three resources. Controlled seated actors: no renderer or actual FPS claims.
// Native Canvas if available; otherwise deterministic paint/readback fixture.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {test} from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {railCabin} from '../src/transit/rail-cabin.js';
import {vehicleCamera} from '../src/transit/ride-window.js';
import {actor,seatActor,walk} from '../src/gameplay/daily-life.js';
import {interiorFinish,interiorLight} from '../src/buildings/interior-finishes.js';
import {coachDoor,coachSpacing,railRidePhase,southBoardingCars,southCabDrive,southRideCoaches} from '../src/landmarks/south/south-rail.js';
import {clamp01,inRect,venueContactShadow,venueMap,venueScene,venueWalker} from '../src/landmarks/venues/venue-walk.js';
const file='src/transit/rail-cabin.js',rev=process.env.MZ_CABIN_BASE;
const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const pairs=[
 ["    fixedPassengerSign(k,signs,'row:'+row,v.root,x,2.167,Z+z+.24,.39,.105,number(row),'座','#617477',Math.PI,128);", "    k.face(x,2.167,Z+z+.24,.39,.105,(g,w,h)=>cabinArt(g,w,h,number(row),'座','#617477'),Math.PI,true,128);\n    fixedSign(signs,'row:'+row,v.root);"],
 ["  fixedPassengerSign(k,signs,'washroom',v.root,1.18,1.60,Z-17.396,.48,.161,'洗手间','WC','#304b57',0,224);", "  k.face(1.18,1.60,Z-17.396,.48,.161,(g,w,h)=>cabinArt(g,w,h,'洗手间','WC'),0,true,224);\n  fixedSign(signs,'washroom',v.root);"],
 ["  fixedPassengerSign(k,signs,'water',v.root,1.24,1.278,Z-15.355,.44,.13,'饮水','','#304b57',0,192);", "  k.face(1.24,1.278,Z-15.355,.44,.13,(g,w,h)=>cabinArt(g,w,h,'饮水',''),0,true,192);\n  fixedSign(signs,'water',v.root);"]
];
const freshOld='  const fresh=map=>map.isCanvasTexture&&map.source?.isSource&&map.version===1&&map.source.version===1&&\n    map.source.dataReady&&!map.onUpdate&&!map.mipmaps.length;\n';
function reverse(s){for(const [a,b]of pairs)s=s.replace(a,b);return s.replace(/const freshFixedSign=map=>[\s\S]*?(?=\/\/ Three shares a WebGL texture)/,'').replace('  function pixels(map){',freshOld+'  function pixels(map){').replace('    if(!freshFixedSign(first)||!rest.length)continue;\n    // A previously proved and already shared source needs no more readback.\n    const distinct=rest.filter(map=>map.source!==first.source);\n    if(!distinct.length)continue;','    if(!fresh(first)||!rest.length)continue;').replace('for(const map of distinct){\n      if(!freshFixedSign(map)','for(const map of rest){\n      if(!fresh(map)');}
const oldSource=rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+file],{cwd:wd,encoding:'utf8'}):reverse(read(file));
const legacy=new Function('vehicleCamera','actor','seatActor','walk','interiorFinish','interiorLight','coachDoor','coachSpacing','railRidePhase','southBoardingCars','southCabDrive','southRideCoaches','clamp01','inRect','venueContactShadow','venueMap','venueScene','venueWalker',oldSource.replace(/^import .*;\n/gm,'').replace(/^export /gm,'')+'return railCabin;')(vehicleCamera,actor,seatActor,walk,interiorFinish,interiorLight,coachDoor,coachSpacing,railRidePhase,southBoardingCars,southCabDrive,southRideCoaches,clamp01,inRect,venueContactShadow,venueMap,venueScene,venueWalker);
const native=process.env.MZ_CABIN_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_CABIN_NATIVE_CANVAS):null;
const meta=new WeakMap();let active=null;
const hash=d=>createHash('sha256').update(d).digest('hex');
const isFixed=m=>m&&((/^\d\d$/.test(m.text[0])&&m.text[1]==='座')||m.text[0]==='洗手间'||m.text[0]==='饮水'||m.text[0]==='驾驶室');
function onText(m,args){m.text.push(String(args[0]));if(m.text.length===1){m.ordinal=(m.run.labels.get(m.text[0])??0)+1;m.run.labels.set(m.text[0],m.ordinal);}}
function readPixels(m,f,args){const start=performance.now(),isFault=m.run.fault&&m.text[0]==='01'&&m.text[1]==='座'&&m.ordinal===2;m.reads++;
 try{if(isFault&&m.run.fault==='throw')throw Error('controlled readback unavailable');const data=f(...args);if(isFault&&m.run.fault==='pixels'){data.data[0]^=1;}return data;}
 finally{m.readMs+=performance.now()-start;}}
function nativeContext(c,m){const get=c.getContext.bind(c),patched=new WeakSet();c.getContext=(...args)=>{const g=get(...args);if(!patched.has(g)){patched.add(g);const f=g.fillText.bind(g),r=g.getImageData.bind(g),fill=g.fillRect.bind(g);g.fillText=(...a)=>{onText(m,a);const st=performance.now();try{return f(...a)}finally{m.drawMs+=performance.now()-st}};g.fillRect=(...a)=>{const st=performance.now();try{return fill(...a)}finally{m.drawMs+=performance.now()-st}};g.getImageData=(...a)=>readPixels(m,r,a);}return g;};}
function portableCanvas(m){let c,stored;const ops=[],state={};const context=new Proxy(state,{get(o,k){if(k==='canvas')return c;if(k==='getContextAttributes')return ()=>({colorSpace:'srgb'});if(k==='createImageData')return (w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)});if(k==='putImageData')return data=>{stored=new Uint8ClampedArray(data.data);};if(k==='fillText')return (...a)=>{onText(m,a);ops.push([k,...a]);};if(k==='getImageData')return (...a)=>readPixels(m,(_x,_y,w,h)=>{if(stored?.length===w*h*4)return {data:new Uint8ClampedArray(stored)};const d=new Uint8ClampedArray(w*h*4),seed=Buffer.from(hash(JSON.stringify(ops)),'hex');for(let i=0;i<d.length;i+=4){d[i]=seed[i%seed.length];d[i+1]=seed[(i+1)%seed.length];d[i+2]=seed[(i+2)%seed.length];d[i+3]=255;}return {data:d};},a);if(k in o)return o[k];return (...a)=>ops.push([k,...a]);},set(o,k,v){o[k]=v;ops.push(['set',k,v]);return true;}});c={width:0,height:0,getContext:()=>context};return c;}
globalThis.document={createElement(n){assert.equal(n,'canvas');const run=active??{made:[],labels:new Map()},m={text:[],ordinal:0,reads:0,readMs:0,drawMs:0,run};const c=native?native.createCanvas(1,1):portableCanvas(m);if(native)nativeContext(c,m);meta.set(c,m);run.made.push(c);return c;}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
const tex=o=>o.material.map;
const shapeT=T=>({panel:new T.PlaneGeometry(),unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial()});
function build(fn,{fullSouth=true,driveSouth=false,fault=null}={}){
 const run={made:[],labels:new Map(),fault},scenes=[];active=run;
 class Scene extends THREE.Scene{constructor(){super();scenes.push(this);}}
 class Basic extends THREE.MeshBasicMaterial{constructor(opts){super(opts);const m=meta.get(opts?.map?.image);if(fault==='sampler'&&m?.text[0]==='01'&&m.text[1]==='座'&&m.ordinal===2)opts.map.anisotropy=2;}}
 const T={...THREE,Scene,...(fault==='sampler'?{MeshBasicMaterial:Basic}:{})},m=shapeT(T),view={limit:900,platform:'12A',label:'动车',pose:run=>({x:0,z:run,y:0,yaw:0})},audio={playDoorChime:()=>{}};
 const makePerson=()=>({group:new T.Group(),pose:()=>{},stride:1,rig:{}});
 const start=performance.now();let cab;try{cab=fn(T,m,{},makePerson,audio,view,{fullSouth,driveSouth});}finally{active=null;}
 const totalMs=performance.now()-start;assert.equal(scenes.length,1);
 const scene=scenes[0],mesh=[],fixed=[],dynamic=[];scene.traverse(o=>{if(o.isMesh){mesh.push(o);const c=meta.get(o.material.map?.image);if(isFixed(c))fixed.push(o);else if(c?.text[0]?.endsWith(' 车'))dynamic.push(o);}});
 assert.equal(fixed.length,fullSouth?74:24);assert.equal(dynamic.length,fullSouth?6:2);
 const generated=run.made.filter(c=>isFixed(meta.get(c))),stats={canvas:generated.length,readbacks:generated.reduce((n,c)=>n+meta.get(c).reads,0),paintMs:generated.reduce((n,c)=>n+meta.get(c).drawMs,0),readMs:generated.reduce((n,c)=>n+meta.get(c).readMs,0),fullFixtureMs:totalMs};
 return {T,m,cab,scene,mesh,fixed,dynamic,generated,stats};
}
const sampler=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY','unpackAlignment','colorSpace','matrixAutoUpdate','rotation'];
const bitmapMemo=new WeakMap(),geoMemo=new WeakMap(),arrayHash=a=>a&&hash(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
function bitmap(t){const c=t.image,m=meta.get(c);if(!bitmapMemo.has(c)){const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;bitmapMemo.set(c,[c.width,c.height,hash(Buffer.from(d)),m?.text]);}return bitmapMemo.get(c);}
function geom(g){if(!geoMemo.has(g))geoMemo.set(g,[Object.entries(g.attributes).map(([k,v])=>[k,arrayHash(v.array)]),arrayHash(g.index?.array)]);return geoMemo.get(g);}
function describe(o){const m=o.material,t=m.map;return {name:o.name,pos:o.position.toArray(),rot:o.rotation.toArray(),scale:o.scale.toArray(),visible:o.visible,shadow:[o.castShadow,o.receiveShadow],geometry:geom(o.geometry),instances:o.isInstancedMesh?[o.count,arrayHash(o.instanceMatrix.array),arrayHash(o.instanceColor?.array)]:null,mat:[m.type,m.color?.toArray(),m.side,m.roughness,m.transparent,m.toneMapped,m.depthWrite],tex:t?.isCanvasTexture&&meta.has(t.image)?[bitmap(t),sampler.map(k=>t[k]??null),t.repeat.toArray(),t.offset.toArray(),t.center.toArray()]:null};}
function counted(fn,opts){const random=Math.random;let n=0,s=1123;Math.random=()=>{n++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};try{const p=build(fn,opts);return {p,n,next:Math.random(),uuids:p.mesh.map(o=>[o.uuid,o.geometry.uuid,o.material.uuid,o.material.map?.uuid??null])};}finally{Math.random=random;}}
let suite;
test('actual six-car railCabin 74 fixed signs, exact old pixel/shape/content and preserved independent allocations; first two verified real draws per group, 26 canvas/readback vs 74',()=>{
 const a=counted(legacy),b=counted(railCabin),A=a.p,B=b.p;suite={A,B};
 assert.deepEqual([A.stats.canvas,A.stats.readbacks,B.stats.canvas,B.stats.readbacks],[74,74,26,26]);
 assert.equal(new Set(A.fixed.map(o=>tex(o).source)).size,13);assert.equal(new Set(B.fixed.map(o=>tex(o).source)).size,13);
 for(const p of [A,B]){assert.equal(new Set(p.fixed.map(tex)).size,74);assert.equal(new Set(p.fixed.map(o=>o.material)).size,74);assert.equal(new Set(p.dynamic.map(o=>tex(o).source)).size,6);assert(p.fixed.every(o=>tex(o).version===1&&tex(o).source.version===1));}
 assert.deepEqual(B.mesh.map(describe),A.mesh.map(describe));assert.deepEqual([b.n,b.next,b.uuids],[a.n,a.next,a.uuids]);
 assert.equal(B.generated.filter(c=>meta.get(c).text[0]==='驾驶室').length,2);assert.equal(B.generated.filter(c=>meta.get(c).text[0]==='洗手间').length,2);assert.equal(B.generated.filter(c=>meta.get(c).text[0]==='饮水').length,2);
 console.log('actual full six-car fixed canvas/readback, measured native/portable fixture milliseconds A/B',A.stats,B.stats,'meshes',A.mesh.length,B.mesh.length,'RNG',a.n,b.n,'source count both',13);
 console.log('fixed native/portable representative hashes',[...new Map(B.fixed.map(o=>[meta.get(tex(o).image).text.join('/'),bitmap(tex(o))])).values()]);
 // True public board/menu logic with original normal station time, no render.
 const prompts=p=>{const out=[];p.cab.board(0,32);out.push(p.cab.position,p.cab.status,p.cab.prompt,p.cab.use((...a)=>out.push(a)));p.cab.board(2,32);out.push(p.cab.status,p.cab.prompt,p.cab.use((...a)=>out.push(a)));return out;};
 assert.deepEqual(prompts(B),prompts(A));assert.equal(B.cab.status.coaches,6);
});
test('normal ordinary two-car original path unchanged; full drivable state has independent visit sources, raw staff text and dynamic car headers intact',()=>{
 const a=build(legacy,{fullSouth:false}),b=build(railCabin,{fullSouth:false});assert.deepEqual([a.stats.canvas,a.stats.readbacks,b.stats.canvas,b.stats.readbacks],[24,0,24,0]);assert.equal(new Set(b.fixed.map(o=>tex(o).source)).size,24);assert.deepEqual(a.mesh.map(describe),b.mesh.map(describe));a.cab.dispose();b.cab.dispose();
 const c=build(railCabin,{driveSouth:true});assert.deepEqual([c.stats.canvas,c.stats.readbacks],[26,26]);assert(c.generated.filter(x=>meta.get(x).text[0]==='驾驶室').every(x=>meta.get(x).text[1]==='游戏模拟'));
 assert(suite.B.generated.filter(x=>meta.get(x).text[0]==='驾驶室').every(x=>meta.get(x).text[1]==='暂未开放'));
 assert(c.fixed.every(o=>suite.B.fixed.every(p=>tex(p).source!==tex(o).source)));assert(c.dynamic.every(o=>c.fixed.every(p=>tex(p).source!==tex(o).source)));c.cab.dispose();
});
test('real separate failed readback, pixel mismatch and sampler mismatch each fall back to all original six draws for that key and old late validation',()=>{
 for(const fault of ['throw','pixels','sampler']){
  const b=build(railCabin,{fault}),a=build(legacy,{fault});const group=p=>p.generated.filter(c=>meta.get(c).text[0]==='01'&&meta.get(c).text[1]==='座');
  assert.equal(group(b).length,6);assert.equal(group(a).length,6);assert.equal(b.stats.canvas,30);assert.equal(a.stats.canvas,74);
  const matching=p=>p.fixed.filter(o=>meta.get(tex(o).image).text[0]==='01'&&meta.get(tex(o).image).text[1]==='座');
  assert.equal(new Set(matching(b).map(o=>tex(o).source)).size,new Set(matching(a).map(o=>tex(o).source)).size);
  assert.equal(matching(b).length,6);assert.notEqual(tex(matching(b)[0]).source,tex(matching(b)[1]).source);
  console.log('fallback fault actual A/B old/new canvases and readbacks',fault,a.stats.canvas,b.stats.canvas,a.stats.readbacks,b.stats.readbacks);a.cab.dispose();b.cab.dispose();
 }
});

const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
function cache(){
 assert.equal(THREE.REVISION,'185');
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
  use(t){const p=R.get(t);if(t.version>0&&p.__version!==t.version){const c=bindings.z(p,t),d=t.source,u=R.get(d);if(d.version!==u.__version||c===true){uploads++;u.__version=d.version;}p.__version=t.version;}return p.__webglTexture;},
  state:()=>({creates,deletes,uploads,live:live.size,textures:stats.memory.textures}),
  refs(t){const p=R.get(t);return sources.get(t.source)?.[p.__cacheKey]?.usedTimes??0;}
 };
}
test('real venue disposal semantics: original both 13 renderer sources, every 74 independent maps/materials disposed once; other visit/reopen and explicit invalid source cannot leak',()=>{
 const {A,B}=suite;
 function track(p){const c=cache(),events=p.fixed.map(o=>{const e={texture:0,material:0};tex(o).addEventListener('dispose',()=>e.texture++);o.material.addEventListener('dispose',()=>e.material++);c.use(tex(o));return e;});return {c,events};}
 const a=track(A),b=track(B);assert.equal(a.c.state().live,13);assert.equal(b.c.state().live,13);
 const fresh=build(railCabin),f=track(fresh);assert(fresh.fixed.every(o=>B.fixed.every(p=>tex(p).source!==tex(o).source)));
 A.cab.dispose();B.cab.dispose();assert.equal(a.c.state().live,0);assert.equal(b.c.state().live,0);assert(a.events.every(e=>e.texture===1&&e.material===1));assert(b.events.every(e=>e.texture===1&&e.material===1));assert.equal(f.c.state().live,13);assert(f.events.every(e=>e.texture===0&&e.material===0));fresh.cab.dispose();assert.equal(f.c.state().live,0);assert(f.events.every(e=>e.texture===1&&e.material===1));
 const v=venueScene(THREE,shapeT(THREE),{},'#112233'),k=v.kit();k.face(0,1,0,1,.5,(g,w,h)=>g.fillRect(0,0,w,h),0,true,128);const source=tex(v.root.children[0]).source;
 assert.equal(k.staticFaceFromSource(1,1,0,1,.5,source,0,true,256),false);assert.equal(v.root.children.length,1);assert.equal(k.staticFaceFromSource(1,1,0,1,.5,source,0,true,128),true);assert.equal(tex(v.root.children[1]).source,source);assert.notEqual(tex(v.root.children[1]),tex(v.root.children[0]));v.finish();v.dispose();
});
// Native timing is not run in the portable operation-recording mode.
if(native)test('bounded alternating native timing sample after both factories warmed: record actual fixed-paint/readback work, not browser FPS',()=>{
 const samples={old:[],new:[]};
 for(const order of [['new','old'],['old','new'],['new','old']])for(const name of order){
  const p=build(name==='old'?legacy:railCabin);
  assert.deepEqual([p.stats.canvas,p.stats.readbacks],name==='old'?[74,74]:[26,26]);
  samples[name].push(p.stats);p.cab.dispose();
 }
 const median=v=>v.slice().sort((a,b)=>a-b)[Math.floor(v.length/2)];
 console.log('actual warmed alternating native fixture timing samples',JSON.stringify(samples));
 console.log('native controlled timing medians, not browser startup or actual FPS',JSON.stringify(Object.fromEntries(Object.entries(samples).map(([name,arr])=>[name,{fixedPaintAndReadbackMs:median(arr.map(x=>x.paintMs+x.readMs)),fullFixtureMs:median(arr.map(x=>x.fullFixtureMs))}]))));
});
test('production changes only three static passenger call sites and prior equivalence check; original driver, dynamic and ordinary routes remain byte-identical',()=>{
 assert.equal(reverse(read(file)),oldSource);
 if(rev)for(const f of ['src/landmarks/south/south-rail.js','src/landmarks/south/south-concourse.js','src/landmarks/south/hefei-south.js','src/transit/ride-window.js','src/airport/airport-aircraft.js'])assert.equal(read(f),execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'}),f);
});
