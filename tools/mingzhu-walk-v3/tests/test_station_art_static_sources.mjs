// Actual fictional decorative wall art only; never normal gameplay, survey,
// real facility/route or WebGL performance evidence. Full Native tests opt in.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import * as legacyT from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {stationArt} from '../src/metro/metro-art.js';
import {metroInfillStops} from '../src/metro/drive-metro.js';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';
const sha=b=>createHash('sha256').update(b).digest('hex'),view=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const bytes64=a=>sha(view(Float64Array.from(a)));
const url=new URL('../src/metro/metro-art.js',import.meta.url),source=readFileSync(url,'utf8');
const start=source.indexOf('// The original wall artwork painters are synchronous'),end=source.indexOf('// The concourse geometry stays in place while the service and station change.');
assert(start>=0&&end>start);
const helper=source.slice(start,end),makeFixed=new Function(helper+'return fixedArtFaces;')();
const a="const k=landmarkKit(T,m,group,()=>0),profile=stationProfile(line,name);";
const b="const k=landmarkKit(T,m,group,()=>0),profile=stationProfile(line,name),paintArt=fixedArtFaces(k,group);";
const c="k.face(x,-5.48,side*7.36,8,2.05,print,side>0?Math.PI:0,true,896);";
const d=c.replace('k.face(','paintArt(');
assert.equal(source.split(b).length,2);assert.equal(source.split(d).length,2);
const inverse=source.replace(helper,'').replace(b,a).replace(d,c),ref=process.env.MZ_STATION_ART_BASE;
const oldSource=ref?execFileSync('git',['show',ref+':tools/mingzhu-walk-v3/src/metro/metro-art.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}):inverse;
assert.equal(inverse,oldSource);
const original=(await import('data:text/javascript;base64,'+Buffer.from(oldSource.replace(/from ('|")(\.\.?\/[^'"]+)\1/g,(_,q,x)=>'from '+q+new URL(x,url).href+q)).toString('base64'))).stationArt;
const native=process.env.MZ_STATION_ART_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_STATION_ART_NATIVE_CANVAS):null;
let canvases=0,readbacks=0;
globalThis.document={createElement(name){assert.equal(name,'canvas');canvases++;
 if(native){const canvas=native.createCanvas(1,1),get=canvas.getContext.bind(canvas);let wrap;
  canvas.getContext=(...args)=>{const g=get(...args);if(g&&!wrap){const read=g.getImageData.bind(g);g.getImageData=(...a)=>{readbacks++;return read(...a);};wrap=g;}return g;};return canvas;}
 const canvas={width:0,height:0,events:[]},g=new Proxy({},{get:(_,p)=>p==='canvas'?canvas:(...a)=>canvas.events.push([p,...a]),set:(_,p,v)=>(canvas.events.push(['set',p,v]),true)});canvas.getContext=()=>g;return canvas;
}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};globalThis.matchMedia=()=>({matches:false});if(native)globalThis.Path2D=native.Path2D;
const sampling=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY','unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
const sampler=t=>[sampling.map(x=>t[x]),t.repeat.toArray(),t.offset.toArray(),t.center.toArray(),t.matrix.toArray(),t.version,t.source.version,t.source.dataReady];
const bitmap=t=>{const c=t.image;return [c.width,c.height,native?sha(c.getContext('2d').getImageData(0,0,c.width,c.height).data):sha(JSON.stringify(c.events))];};
const map=o=>o.material.map,paint=(g,w,h)=>{g.fillStyle='#297c73';g.fillRect(0,0,w,h);g.fillStyle='#d2c7af';g.fillRect(2,2,9,7);};
const alt=(g,w,h)=>{g.fillStyle='#877761';g.fillRect(0,0,w,h);};
const twin=(g,w,h)=>paint(g,w,h); // equal pixels, deliberately different callback identity
const call=(fn,draw=paint,w=8,h=2.05,lit=true,res=896)=>fn(0,0,0,w,h,draw,0,lit,res);
function setup(T,decorate=k=>k){
 const root=new T.Group(),kit=landmarkKit(T,{panel:new T.PlaneGeometry(1,1)},root,()=>0);
 let faceCalls=0,shareCalls=0;
 const counted={...kit,face(...args){faceCalls++;return kit.face(...args);},staticFaceFromSource(...args){shareCalls++;return kit.staticFaceFromSource(...args);}};
 return {root,kit,k:decorate(counted),calls:()=>[faceCalls,shareCalls]};
}
function direct(T){
 const a=setup(T),f=makeFixed(a.k,a.root),c=canvases,r=readbacks;
 call(f);call(f);call(f,alt);call(f,paint,8,3);call(f,paint,8,2.05,false);call(f,twin);
 assert.deepEqual(a.calls(),[5,1]);assert.equal(canvases-c,5);assert.equal(readbacks-r,0);
 const [x,y,z,h,l,t]=a.root.children.map(map);
 assert.equal(x.source,y.source);assert.deepEqual(sampler(x),sampler(y));assert.deepEqual(bitmap(x),bitmap(y));
 assert.equal(new Set([x,y,z,h,l,t]).size,6);assert.equal(new Set(a.root.children.map(o=>o.material)).size,6);
 assert.equal(new Set([x.source,y.source,z.source,h.source,l.source,t.source]).size,5);assert.deepEqual(bitmap(x),bitmap(t));assert.notEqual(x.source,t.source);
 const other=setup(T);call(makeFixed(other.k,other.root));assert.notEqual(map(other.root.children[0]).source,x.source);
 const repaint=a.kit.face(0,0,0,8,2.05,paint,0,true,896);
 assert.equal(typeof repaint,'function');const ordinary=map(a.root.children.at(-1));assert.notEqual(ordinary.source,x.source);repaint(alt);assert.equal(ordinary.version,2);assert.equal(x.source.version,1);
 const e=disposeEvents(a.root.children);x.dispose();a.root.children[0].material.dispose();assert.deepEqual(e[0],{texture:1,material:1});assert.deepEqual(e[1],{texture:0,material:0});assert.deepEqual(bitmap(x),bitmap(y));
 a.kit.finish();call(f);assert.notEqual(map(a.root.children.at(-1)).source,x.source); // no modern provenance after finish; in r185 the caller ends at finish, see below
 for(const o of a.root.children.slice(1)){map(o).dispose();o.material.dispose();}
 assert(e.every(x=>x.texture===1&&x.material===1));
 for(const o of other.root.children){map(o).dispose();o.material.dispose();}
}
function directLegacy(T){
 // A legacy raw source remains accepted by the original kit even after finish;
 // a new art owner must start with a new helper, rather than alter that contract.
 const a=setup(T),f=makeFixed(a.k,a.root),c=canvases,r=readbacks;
 call(f);call(f);call(f,alt);call(f,paint,8,3);call(f,paint,8,2.05,false);call(f,twin);
 assert.deepEqual(a.calls(),[5,1]);assert.equal(canvases-c,5);assert.equal(readbacks-r,0);
 const maps=a.root.children.map(o=>o.material.map);assert.equal(maps[0].source,maps[1].source);
 assert.equal(new Set(maps).size,6);assert.equal(new Set(maps.map(t=>t.source)).size,5);
 assert.equal(new Set(a.root.children.map(o=>o.material)).size,6);assert.deepEqual(bitmap(maps[0]),bitmap(maps[5]));assert.notEqual(maps[0].source,maps[5].source);
 assert.deepEqual(bitmap(maps[0]),bitmap(maps[1]));assert.deepEqual(sampler(maps[0]),sampler(maps[1]));
 const repaint=a.kit.face(0,0,0,8,2.05,paint,0,true,896);const ordinary=map(a.root.children.at(-1));assert.equal(typeof repaint,'function');repaint(alt);assert.notEqual(ordinary.source,maps[0].source);assert.equal(ordinary.version,2);assert.equal(maps[0].source.version,1);
 a.kit.finish();
 const other=setup(T);call(makeFixed(other.k,other.root));assert.notEqual(map(other.root.children[0]).source,maps[0].source);
 const events=disposeEvents(a.root.children);maps[0].dispose();a.root.children[0].material.dispose();assert.deepEqual(events[1],{texture:0,material:0});assert.deepEqual(bitmap(maps[0]),bitmap(maps[1]));
 for(const o of a.root.children.slice(1)){map(o).dispose();o.material.dispose();}
 assert(events.every(x=>x.texture===1&&x.material===1));map(other.root.children[0]).dispose();other.root.children[0].material.dispose();
}
function fallback(T){
 const mutations=[
  m=>{m.needsUpdate=true;},m=>{m.source.dataReady=false;},m=>{m.image.width++;},
  m=>{m.wrapS=m.wrapS===1000?1001:1000;},m=>{m.repeat.x=2;},m=>{m.onUpdate=()=>{};},
  m=>{m.mipmaps.push({});},m=>{m.source=new T.CanvasTexture(m.image).source;},
  m=>{m.source.needsUpdate=true;},m=>{m.offset.x=.25;},m=>{m.matrix.elements[1]=.125;},
 ];
 for(const mutate of mutations){
  const s=setup(T),f=makeFixed(s.k,s.root);call(f);const first=map(s.root.children[0]);mutate(first);const n=canvases;call(f);call(f);
  assert.deepEqual(s.calls(),[3,0]);assert.equal(canvases-n,2);assert.equal(new Set(s.root.children.map(o=>map(o).source)).size,3);
 }
 let denied=0;const s=setup(T,k=>({...k,staticFaceFromSource(...args){denied++;return false;}})),f=makeFixed(s.k,s.root);
 call(f);const before=canvases;call(f);assert.equal(denied,1);assert.equal(canvases-before,1);assert.equal(s.root.children.length,2);assert.notEqual(map(s.root.children[0]).source,map(s.root.children[1]).source);
 let partial=0;const t=setup(T,k=>({...k,staticFaceFromSource(...args){const ok=k.staticFaceFromSource(...args);assert(ok);partial++;throw new Error('controlled partial placement');}})),g=makeFixed(t.k,t.root);
 call(g);const n=canvases;assert.throws(()=>call(g),/controlled partial placement/);assert.equal(partial,1);assert.equal(canvases,n);assert.equal(t.root.children.length,2);assert.deepEqual(t.calls(),[1,1]);
 let fail=true;const u=setup(T,k=>({...k,face(...args){if(fail){fail=false;throw new Error('controlled initial paint');}return k.face(...args);}})),h=makeFixed(u.k,u.root);
 assert.throws(()=>call(h),/controlled initial paint/);assert.equal(u.root.children.length,0);call(h);call(h);assert.deepEqual(u.calls(),[1,1]);assert.equal(map(u.root.children[0]).source,map(u.root.children[1]).source);
}
function disposeEvents(faces){return faces.map(o=>{const e={texture:0,material:0};map(o).addEventListener('dispose',()=>e.texture++);o.material.addEventListener('dispose',()=>e.material++);return e;});}
test('exact inverse of only the host helper and fixed artwork call restores entire true original source',()=>assert.equal(inverse,oldSource));
test('actual r185 existing legacy API, separate independent textures/materials, callback/size/lit, ordinary repaint and owner release',()=>directLegacy(legacyT));
test('actual r185 freshness/sampler mismatch, explicit false, source invalidation, partial placement and initial failure are safe, no duplicate',()=>fallback(legacyT));
let modernT;
const pkg=process.env.MZ_STATION_ART_PACKAGE;
if(pkg){
 const read=n=>execFileSync('unzip',['-p',pkg,n],{maxBuffer:20*1024*1024});
 const game=read('game.js').toString(),i=game.indexOf('const __mzTHREE = {'),prefix=game.slice(12174,634361),ns=game.slice(i,game.indexOf('\n};',i)+3);
 assert.equal(sha(prefix),'3ebf18414ad4967ebd39c52051edaf9fd3a945d0275b5358d09754fa0cde75d2');
 if(process.env.MZ_STATION_ART_PACKAGE_SHA)assert.equal(sha(readFileSync(pkg)),process.env.MZ_STATION_ART_PACKAGE_SHA);
 modernT=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('Native only');});
}
test('actual r187 same-kit proven source, finish rejects old provenance, distinct callback/lit/size/owner and ordinary repaint', {skip:!modernT},()=>direct(modernT));
test('actual r187 freshness, sampler and failure handling exactly one placement or unchanged error', {skip:!modernT},()=>fallback(modernT));

const generic=metroInfillStops(7).find(s=>s.name&&!['明珠广场','图书馆','繁华大道'].includes(s.name));assert(generic);
const cases=[[7,generic.name,4,1],[7,'明珠广场',4,1],[3,'繁华大道',4,1],[3,'图书馆',3,2],[4,'图书馆',3,2],[7,'繁华大道',4,1],[7,generic.name,4,1]];
const faces=group=>group.children.filter(o=>o.isMesh&&!o.isInstancedMesh);
const geometryHashes=new WeakMap();
function snapshot(group){
 group.updateMatrixWorld(true);const rows=[],ownMaps=new Set(faces(group).map(map));
 group.traverse(o=>{
  const row=[o.type,o.name,o.uuid,o.visible,o.castShadow,o.receiveShadow,bytes64(o.matrix.elements),bytes64(o.matrixWorld.elements)];
  if(o.isMesh){
   const geo=o.geometry,m=o.material;
   if(!geometryHashes.has(geo)){
    const attrs=Object.entries(geo.attributes).map(([n,a])=>[n,a.itemSize,a.count,a.normalized,sha(view(a.array))]);geometryHashes.set(geo,sha(JSON.stringify([geo.type,geo.groups,geo.drawRange.start,geo.drawRange.count,attrs,geo.index?sha(view(geo.index.array)):null])));
   }
   row.push(geometryHashes.get(geo),m.uuid,m.type,m.color?.toArray(),m.emissive?.toArray(),m.emissiveIntensity,m.opacity,m.transparent,m.toneMapped,m.side,m.roughness,m.metalness,m.depthWrite,m.depthTest,m.alphaTest,m.blending,m.visible,m.map?[m.map.uuid,sampler(m.map),ownMaps.has(m.map)?bitmap(m.map):[m.map.image?.width??null,m.map.image?.height??null]]:null,o.count??1,o.instanceMatrix?sha(view(o.instanceMatrix.array)):null,o.instanceColor?sha(view(o.instanceColor.array)):null);
  }
  rows.push(row);
 });return [group.userData.profile,rows];
}
function counted(f){
 const old=Math.random;let n=0,s=817;const c=canvases,r=readbacks;
 Math.random=()=>{n++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 try{f();const used=n,next=Math.random();return {used,next,canvases:canvases-c,readbacks:readbacks-r};}finally{Math.random=old;}
}
function release(group){
 const faceEvents=disposeEvents(faces(group)),inst=group.children.filter(x=>x.isInstancedMesh),instEvents=inst.map(o=>{const v={dispose:0};o.addEventListener('dispose',()=>v.dispose++);return v;});
 return ()=>{assert(faceEvents.every(x=>x.material===1&&x.texture===1));assert(instEvents.every(x=>x.dispose===1));assert.equal(group.parent,null);};
}
function full(T){
 const mats=streetMaterials(T,contactTexture(T));
 const warmA=original(T,mats,new T.Group()),warmB=stationArt(T,mats,new T.Group());
 for(const [l,n]of cases){warmA(l,n);warmB(l,n);}
 const ah=new T.Group(),bh=new T.Group(),A=original(T,mats,ah),B=stationArt(T,mats,bh);
 let priorA,priorB,checkA,checkB,firstSources,sumA=0,sumB=0;
 for(const [ordinal,[line,name,expected,qual]]of cases.entries()){
  const ar=counted(()=>A(line,name)),br=counted(()=>B(line,name));
  assert.deepEqual([ar.used,ar.next,ar.readbacks],[br.used,br.next,br.readbacks]);assert.equal(ar.readbacks,0);
  assert.equal(ar.canvases-br.canvases,expected-qual);
  const ap=ah.children[0],bp=bh.children[0],af=faces(ap),bf=faces(bp);assert(af.length===expected&&bf.length===expected);
  assert.equal(new Set(af.map(o=>map(o).source)).size,expected);assert.equal(new Set(bf.map(o=>map(o).source)).size,qual);
  assert.equal(new Set(af.map(map)).size,expected);assert.equal(new Set(bf.map(map)).size,expected);
  assert.equal(new Set(bf.map(o=>o.material)).size,expected);
  assert.deepEqual(af.map(o=>bitmap(map(o))),bf.map(o=>bitmap(map(o))));
  assert.deepEqual(af.map(o=>sampler(map(o))),bf.map(o=>sampler(map(o))));
  assert(af.every(o=>bf.every(q=>map(o).source!==map(q).source)));
  assert.equal(new Set(af.map(o=>bitmap(map(o))[2])).size,qual);
  assert.deepEqual(snapshot(ap),snapshot(bp),'exact original group hierarchy, seeded UUIDs and all static matrices/materials/geometry');
  if(ordinal===0)firstSources=bf.map(o=>map(o).source);
  if(ordinal===6)assert(bf.every(o=>!firstSources.includes(map(o).source)));
  if(checkA){checkA();checkB();assert.notEqual(priorA,ap);assert.notEqual(priorB,bp);}
  checkA=release(ap);checkB=release(bp);priorA=ap;priorB=bp;
  for(const invalid of [name,'']){
   const n=canvases,q=readbacks,an=counted(()=>A(line,invalid)),bn=counted(()=>B(line,invalid));assert.deepEqual(an,bn);assert.equal(an.used,0);assert.equal(canvases,n);assert.equal(readbacks,q);assert.equal(ah.children[0],ap);assert.equal(bh.children[0],bp);
  }
  sumA+=expected;sumB+=qual;
 }
 const [line,name]=cases[1];A(line,name);B(line,name);checkA();checkB();
 assert.deepEqual([sumA,sumB],[26,9]); // sequential visits, never simultaneous residency
 const otherHall=new T.Group(),other=stationArt(T,mats,otherHall);other(line,name);
 const left=faces(bh.children[0]),right=faces(otherHall.children[0]);assert(left.every(o=>right.every(q=>map(o).source!==map(q).source)));
 const before=right.map(o=>bitmap(map(o))),ev=release(bh.children[0]);B(...cases[0].slice(0,2));ev();assert.deepEqual(right.map(o=>bitmap(map(o))),before);
 const ev2=release(otherHall.children[0]);other(...cases[0].slice(0,2));ev2();
 console.log('Actual Native fictional wall-art owner cases 7, sequential Canvas qualification '+sumA+'→'+sumB+'; exact original RNG/UUID/geometry/matrices/pixels, same/empty id, real disposal and independent reopen.');
}
test('actual Native r185 seven real fictional artwork owners, exact seed/UUID/full state, raw pixels and owner transitions', {skip:!native},()=>full(legacyT));
test('actual game r187 seven real fictional artwork owners, exact seed/UUID/full state, raw pixels and owner transitions', {skip:!native||!modernT},()=>full(modernT));
