// Fixed fictional vehicle artwork only. The complete packed Native test is
// opt-in via an official archive and actual Canvas. No rendering/FPS claim.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import * as legacyT from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,transitPanel} from '../src/landmarks/landmark-kit.js';
import {panel,paiheRailKey} from '../src/landmarks/hub-kit.js';
import {railClass,rollingStock} from '../src/transit/rolling-stock.js';
import {railwaySites} from '../src/transit/regional-rail.js';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';
import {expandMap} from '../src/world/map-paths.js';
import {installDistricts} from '../src/world/district-mods.js';

const sha=b=>createHash('sha256').update(b).digest('hex');
const bufferView=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const bytes64=a=>sha(bufferView(Float64Array.from(a)));
const sourceUrl=new URL('../src/transit/rolling-stock.js',import.meta.url);
const source=readFileSync(sourceUrl,'utf8');
const before="k.face(a*1.62,2.808,-8,L*.39,1.178,panel('和 谐    '+p.stock+' · '+p.serial,'',paint,paint),a*Math.PI/2,true,384);";
const after="k.staticTransitPanel(a*1.62,2.808,-8,L*.39,1.178,{title:'和 谐    '+p.stock+' · '+p.serial,bg:paint,accent:paint},a*Math.PI/2,true,384);";
assert.equal(source.split(after).length,2);
const ref=process.env.MZ_LOCOMOTIVE_BASE;
const oldSource=ref?execFileSync('git',['show',ref+':tools/mingzhu-walk-v3/src/transit/rolling-stock.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}):source.replace(after,before);
assert.equal(source.replace(after,before),oldSource,'only the existing fixed side paint call');
const original=(await import('data:text/javascript;base64,'+Buffer.from(oldSource.replace(/from ('|")(\.\.?\/[^'"]+)\1/g,(_,q,relative)=>'from '+q+new URL(relative,sourceUrl).href+q)).toString('base64'))).rollingStock;
assert.equal(panel,transitPanel,'existing fixed panel uses the original painter');

const native=process.env.MZ_LOCOMOTIVE_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_LOCOMOTIVE_NATIVE_CANVAS):null;
let canvases=0,readbacks=0;
globalThis.document={createElement(name){
 assert.equal(name,'canvas');canvases++;
 if(native){
  const c=native.createCanvas(1,1),get=c.getContext.bind(c);let wrap;
  c.getContext=(...args)=>{const g=get(...args);if(g&&!wrap){const pixel=g.getImageData.bind(g);g.getImageData=(...a)=>{readbacks++;return pixel(...a);};wrap=g;}return g;};return c;
 }
 const c={width:0,height:0,events:[]},g=new Proxy({},{get:(_,p)=>p==='canvas'?c:(...a)=>c.events.push([p,...a]),set:(_,p,v)=>(c.events.push(['set',p,v]),true)});c.getContext=()=>g;return c;
}};
globalThis.matchMedia=()=>({matches:false});
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
if(native)globalThis.Path2D=native.Path2D;
const sampling=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY','unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
const sampler=t=>[sampling.map(x=>t[x]),t.repeat.toArray(),t.offset.toArray(),t.center.toArray(),t.matrix.toArray(),t.version,t.source.version];
const bitmap=t=>{
 const c=t.image;
 return [c.width,c.height,native?sha(c.getContext('2d').getImageData(0,0,c.width,c.height).data):sha(JSON.stringify(c.events))];
};
const map=o=>o.material.map;
const signFaces=m=>m.root.children[0].children.filter(o=>o.isMesh&&!o.isInstancedMesh&&o.material?.toneMapped===false&&map(o)?.isCanvasTexture);
const events=faces=>faces.map(o=>{
 const n={texture:0,material:0};map(o).addEventListener('dispose',()=>n.texture++);o.material.addEventListener('dispose',()=>n.material++);return n;
});
function counted(build){
 const old=Math.random;let n=0,s=713;
 Math.random=()=>{n++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const c=canvases,r=readbacks;try{
  const model=build(),used=n,next=Math.random();
  return {model,used,next,canvases:canvases-c,readbacks:readbacks-r};
 }finally{Math.random=old;}
}
function checkFixedFaces(T){
 const make=()=>{const root=new T.Group(),k=landmarkKit(T,{panel:new T.PlaneGeometry(1,1)},root,()=>0);return {root,k};};
 const {root,k}=make(),p={title:'fictional fixed panel',bg:'#263846',accent:'#263846'};
 k.staticTransitPanel(0,0,0,4,1,p,0,true,384);
 k.staticTransitPanel(1,0,0,4,1,p,Math.PI,true,384);
 k.staticTransitPanel(2,0,0,4,1,{...p,title:'different plate'},0,true,384);
 k.staticTransitPanel(3,0,0,4,1,{...p,bg:'#112233'},0,true,384);
 k.staticTransitPanel(4,0,0,4,2,p,0,true,384);
 const repaint=k.face(5,0,0,4,1,panel(p.title,'',p.bg,p.accent),0,true,384);
 const [a,b,c,d,e,f]=root.children.map(map);
 assert.equal(a.source,b.source);assert.equal(a.source.version,1);
 assert.deepEqual(bitmap(a),bitmap(b));assert.deepEqual(sampler(a),sampler(b));
 assert.equal(new Set([a,b,c,d,e,f]).size,6);assert.equal(new Set(root.children.map(o=>o.material)).size,6);
 assert.equal(new Set([a,b,c,d,e,f].map(t=>t.source)).size,5);
 assert.equal(typeof repaint,'function');repaint(panel('changed ordinary face'));
 assert.equal(f.version,2);assert.equal(a.source.version,1);
 const other=make();other.k.staticTransitPanel(0,0,0,4,1,p,0,true,384);
 assert.notEqual(a.source,map(other.root.children[0]).source);
 const ev=events(root.children),otherEv=events(other.root.children);
 map(root.children[0]).dispose();root.children[0].material.dispose();assert.deepEqual(ev[0],{texture:1,material:1});assert.deepEqual(ev[1],{texture:0,material:0});
 assert.deepEqual(bitmap(b),bitmap(a));assert.equal(b.source.version,1);
 k.finish();const previous=b.source;k.staticTransitPanel(6,0,0,4,1,p,0,true,384);assert.notEqual(previous,map(root.children.at(-1)).source);
 for(const o of root.children.slice(1)){map(o).dispose();o.material.dispose();}
 for(const o of other.root.children){map(o).dispose();o.material.dispose();}
 assert(ev.every(e=>e.texture===1&&e.material===1));assert(otherEv.every(e=>e.texture===1&&e.material===1));
}
test('single side call substitutes the identical original panel recipe; front, load and all other source byte-identical',()=>{
 assert.equal(source.replace(after,before),oldSource);
 assert(source.includes("k.face(0,2.019,ends-7.96,1.61,.47,panel(p.stock+'  '+p.serial,'',p.ink),0,true,192)"));
});
test('existing r185 fixed panel: separate textures/materials, title/paint/size and normal repaint negatives, finish/reentry and disposal',()=>checkFixedFaces(legacyT));

let modernT,slots;
const packagePath=process.env.MZ_LOCOMOTIVE_PACKAGE;
if(packagePath){
 const read=n=>execFileSync('unzip',['-p',packagePath,n],{maxBuffer:18*1024*1024});
 const game=read('game.js').toString(),i=game.indexOf('const __mzTHREE = {'),prefix=game.slice(12174,634361),ns=game.slice(i,game.indexOf('\n};',i)+3);
 assert.equal(sha(prefix),'3ebf18414ad4967ebd39c52051edaf9fd3a945d0275b5358d09754fa0cde75d2');
 if(process.env.MZ_LOCOMOTIVE_PACKAGE_SHA)assert.equal(sha(readFileSync(packagePath)),process.env.MZ_LOCOMOTIVE_PACKAGE_SHA);
 modernT=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('Native source test does not render');});
 const d=expandMap(JSON.parse(read('assets/district.json')),new Uint8Array(read('assets/district-paths.bin'))).infill;installDistricts(d.districts);
 const sites=railwaySites(d.regional,d.transport.rail,()=>0);
 slots=[...d.transport.train.map(x=>({kind:railClass(x[0]),id:x[0],paihe:false})),...sites.map(s=>({kind:s.kind,id:s.stockId,paihe:s.key===paiheRailKey}))];
 assert.deepEqual([slots.length,slots.filter(c=>c.kind==='freight'||c.kind==='express').length,slots.filter(c=>c.paihe).length],[18,12,1]);
 slots.push({...slots.find(s=>s.paihe),loading:true});
}
test('existing actual r187 fixed panel: same API/owner/sampler/ready behavior and negative controls', {skip:!modernT},()=>checkFixedFaces(modernT));
const gHashes=new WeakMap();
function snapshot(model,faces){
 const root=model.root;root.updateMatrixWorld(true);
 const records=[],privateMaps=new Set(faces.map(map));
 root.traverse(o=>{
  const row=[o.type,o.name,o.uuid,o.visible,o.castShadow,o.receiveShadow,bytes64(o.matrix.elements),bytes64(o.matrixWorld.elements)];
  if(o.isMesh){
   const g=o.geometry,m=Array.isArray(o.material)?o.material:[o.material];
   if(!gHashes.has(g)){
    const attr=Object.entries(g.attributes).map(([n,a])=>[n,a.itemSize,a.count,a.normalized,sha(bufferView(a.array))]);
    gHashes.set(g,sha(JSON.stringify([g.type,g.drawRange.start,g.drawRange.count,g.groups,attr,g.index?sha(bufferView(g.index.array)):null])));
   }
   row.push(gHashes.get(g),m.map(x=>[x.uuid,x.type,x.color?.toArray(),x.emissive?.toArray(),x.emissiveIntensity,x.opacity,x.transparent,x.toneMapped,x.side,x.roughness,x.metalness,x.depthWrite,x.depthTest,x.alphaTest,x.blending,x.visible,x.map?[x.map.uuid,sampler(x.map),privateMaps.has(x.map)?bitmap(x.map):[x.map.image?.width??null,x.map.image?.height??null]]:null]),o.count??1,o.instanceMatrix?sha(bufferView(o.instanceMatrix.array)):null,o.instanceColor?sha(bufferView(o.instanceColor.array)):null);
  }
  records.push(row);
 });
 return {records,kind:model.kind,spacing:model.spacing,speed:model.speed,variant:root.userData.variant};
}
function fullPacked(T){
 const mats=streetMaterials(T,contactTexture(T));
 const target=c=>c.kind==='freight'||c.kind==='express';
 const make=(create,c)=>create({T,materials:mats},new T.Group(),c.kind,c.id,undefined,{paihe:c.paihe,loading:!!c.loading});
 // Warm shared finish and shell caches before comparing the real original UUID
 // and allocator sequence. The two builds both use all original constructors.
 for(const c of slots){make(original,c).dispose?.();make(rollingStock,c).dispose?.();}
 let eligible=0,negatives=0,loading=0,oldCanvases=0,newCanvases=0,doorChanged=0;
 for(const c of slots){
  const a=counted(()=>make(original,c)),b=counted(()=>make(rollingStock,c)),af=signFaces(a.model),bf=signFaces(b.model);
  const ae=events(af),be=events(bf);
  assert.deepEqual([a.used,a.next,a.readbacks],[b.used,b.next,b.readbacks]);assert.equal(a.readbacks,0);
  if(target(c)){
   assert.equal(af.length,3);assert.equal(bf.length,3);
   assert.equal(new Set(af.map(map)).size,3);assert.equal(new Set(bf.map(map)).size,3);
   assert.equal(new Set(af.map(o=>map(o).source)).size,3);assert.equal(new Set(bf.map(o=>map(o).source)).size,2);
   assert.equal(map(bf[0]).source,map(bf[1]).source);assert.notEqual(map(bf[0]).source,map(bf[2]).source);
   assert.notEqual(map(af[0]).source,map(bf[0]).source);
   assert.equal(new Set(bf.map(o=>o.material)).size,3);
   assert.deepEqual(af.map(o=>bitmap(map(o))),bf.map(o=>bitmap(map(o))));
   assert.deepEqual(af.map(o=>sampler(map(o))),bf.map(o=>sampler(map(o))));
   assert.deepEqual(bitmap(map(bf[0])).slice(0,2),[384,128]);
   assert.notEqual(bitmap(map(bf[0]))[2],bitmap(map(bf[2]))[2]);
   assert.equal(a.canvases,b.canvases+1);if(!c.loading){eligible++;oldCanvases+=a.canvases;newCanvases+=b.canvases;}
  }else{negatives++;assert.equal(a.canvases,b.canvases);assert.equal(af.length,bf.length);}
  const originalState=snapshot(a.model,af);assert.deepEqual(snapshot(b.model,bf),originalState);
  let previous=originalState;
  for(const f of [0,.5,1,0]){
   a.model.door?.(f);b.model.door?.(f);
   const aa=snapshot(a.model,af);assert.deepEqual(snapshot(b.model,bf),aa,'original exact same door state');if(f===1&&c.kind==='express'&&JSON.stringify(previous)!==JSON.stringify(aa))doorChanged++;previous=aa;
  }
  if(c.loading){
   assert.equal(typeof a.model.loadingGate,'function');assert.equal(typeof b.model.loadingGate,'function');loading++;
   let half,full;
   for(const f of [0,.5,1,0]){
    a.model.loadingGate(f);b.model.loadingGate(f);const aa=snapshot(a.model,af);assert.deepEqual(snapshot(b.model,bf),aa,'exact old loading state/typed matrices, including signed zero');
    if(f===.5)half=aa;if(f===1)full=aa;
   }assert.notDeepEqual(half,full,'actual original moving props');
  }
  a.model.dispose?.();b.model.dispose?.();
  if(target(c)){assert(ae.every(x=>x.texture===1&&x.material===1));assert(be.every(x=>x.texture===1&&x.material===1));}
 }
 assert.deepEqual([eligible,negatives,loading,doorChanged,oldCanvases-newCanvases],[12,6,1,3,12]);
 // Two genuine concurrent and reopened visits must never share between owners.
 const c=slots.find(target),a=make(rollingStock,c),b=make(rollingStock,c),af=signFaces(a),bf=signFaces(b);
 assert(af.every(o=>bf.every(q=>map(o).source!==map(q).source)));
 const aEvents=events(af),bEvents=events(bf),before=bitmap(map(bf[0]));
 a.dispose();assert(aEvents.every(x=>x.texture===1&&x.material===1));assert(bEvents.every(x=>x.texture===0&&x.material===0));assert.deepEqual(bitmap(map(bf[0])),before);
 b.dispose();assert(bEvents.every(x=>x.texture===1&&x.material===1));
 const reopen=make(rollingStock,c),rf=signFaces(reopen),re=events(rf);
 assert(rf.every(o=>af.concat(bf).every(q=>map(o).source!==map(q).source)));reopen.dispose();assert(re.every(x=>x.texture===1&&x.material===1));
 console.log('Native packed fictional stock: '+eligible+' owners, '+negatives+' negatives, '+loading+' extra load; '+oldCanvases+'→'+newCanvases+' canvases; exact random/UUID, model/texture, all same-state doors, release and reopen.');
}
test('actual official packed catalogue with vendored r185 source, full matrices, UUID/seed, independent disposal and loading state', {skip:!slots||!native},()=>fullPacked(legacyT));
test('actual official packed catalogue with game r187 source, full matrices, UUID/seed, independent disposal and loading state', {skip:!modernT||!native},()=>fullPacked(modernT));
