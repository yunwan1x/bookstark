// Exercise actual regional station platformKit with the real tracked/packed
// station rows, not a reimplementation of platform placement. The optional
// package and baseline arguments lock an acceptance run to its official A.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,transitPanel} from '../src/landmarks/landmark-kit.js';
import {panel,cloud,steel,charcoal} from '../src/landmarks/hub-kit.js';
import {canopy} from '../src/transit/rail-yard.js';
import {interiorFinish} from '../src/buildings/interior-finishes.js';
import {railwaySites} from '../src/transit/regional-rail.js';
import {regionalSystem} from '../src/transit/regional-system.js';
import {expandMap} from '../src/world/map-paths.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const dir=fileURLToPath(new URL('../',import.meta.url));
const path='src/transit/regional-rail.js',source=read(path);
const beforeArt=" const art=panel(name,number+'   站台    PLATFORM',name==='合肥西站'?'#126554':color);";
const afterArt=" const art={title:name,sub:number+'   站台    PLATFORM',bg:name==='合肥西站'?'#126554':color};";
const beforeFace="  for(const d of [-1,1])k.face(x,y+3.42,Z+d*.081,4.56,.95,art,d<0?pi:0,true,448);";
const afterFace=beforeFace.replace('k.face(', 'k.staticTransitPanel(');
const old=source.replace(afterArt,beforeArt).replace(afterFace,beforeFace);
const hash=b=>createHash('sha256').update(b).digest('hex'),jsonhash=v=>hash(JSON.stringify(v));
const cut=s=>{const i=s.indexOf('function platformKit('),j=s.indexOf('\nfunction overhead(',i);assert(i>=0&&j>i);return s.slice(i,j);};
const platform=s=>new Function('canopy','interiorFinish','panel','ochre','cloud','steel','charcoal','pi',cut(s)+';return platformKit;')(canopy,interiorFinish,panel,'#dfae45',cloud,steel,charcoal,Math.PI);
const A=platform(old),B=platform(source);
let data=JSON.parse(read('infill/regional.json')),transport=JSON.parse(read('infill/transport.json'));
const packed=process.env.MZ_REGIONAL_A_ZIP;
if(packed){
 const member=n=>execFileSync('unzip',['-p',packed,n],{maxBuffer:24*1024*1024});
 const bytes=member('assets/district.json'),doc=JSON.parse(bytes);
 const decoded=expandMap(doc,member('assets/district-paths.bin'));
 assert.deepEqual(decoded.infill.regional.stations,data.stations);
 data=decoded.infill.regional;transport=decoded.infill.transport;
 console.log('actual packed district SHA',hash(bytes));
}
const ground=()=>0;
const sites=railwaySites(data,transport.rail,ground);
assert.equal(sites.length,11);
const mat={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()};
const mk=()=>{const root=new T.Group(),solid=[];return {root,solid,k:landmarkKit(T,mat,root,ground,(...a)=>solid.push(a))};};
const native=process.env.MZ_PANEL_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_PANEL_NATIVE_CANVAS):null;
let made=0,fail=false;
globalThis.document={createElement(n){assert.equal(n,'canvas');if(fail){fail=false;throw Error('controlled canvas unavailable');}made++;
 if(native)return native.createCanvas(1,1);
 let canvas;const events=[];
 const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h});
 const g=new Proxy({},{get:(_,p)=>{
  if(p==='canvas')return canvas;
  if(p==='createImageData')return image;
  if(p==='getImageData')return (x,y,w,h)=>image(w,h);
  if(p==='createLinearGradient'||p==='createRadialGradient')return (...a)=>{
   const grad={stops:[]};events.push([p,...a,grad]);grad.addColorStop=(...v)=>grad.stops.push(v);return grad;
  };
  return (...a)=>events.push([p,...a]);
 },set:(_,p,v)=>(events.push(['set',p,v]),true)});
 return canvas={width:0,height:0,events,getContext:()=>g};
}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
const tex=p=>p.material.map;
const bitmap=t=>{
 const c=t.image;assert(c.width&&c.height);
 const b=native?Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data):JSON.stringify(c.events);
 return [c.width,c.height,hash(b)];
};
const sign=p=>p.isMesh&&!p.isInstancedMesh&&p.geometry===mat.panel&&p.scale.x===4.56&&p.scale.y===.95;
const sampler=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace','rotation','matrixAutoUpdate','compareFunction'];
function row(p){
 const m=p.material,t=m.map;
 return {type:p.type,position:p.position.toArray(),rotation:p.rotation.toArray(),scale:p.scale.toArray(),visible:p.visible,shadow:[p.castShadow,p.receiveShadow],material:[m.type,m.color.toArray(),m.side,m.toneMapped,m.roughness,m.transparent,m.depthWrite],geometry:[p.geometry.type,p.geometry.attributes.position.count,p.geometry.index?.count??0],texture:sign(p)?[bitmap(t),sampler.map(k=>t[k]??null),t.repeat.toArray(),t.offset.toArray(),t.center.toArray(),t.matrix.toArray(),t.version,t.source.version]:null,instance:p.isInstancedMesh?[p.count,hash(Buffer.from(p.instanceMatrix.array.buffer)),p.instanceColor&&hash(Buffer.from(p.instanceColor.array.buffer))]:null,uuid:[p.uuid,m.uuid,t?.uuid??null]};
}
const covered=s=>s.kind!=='freight';
function args(s,i){const [u,d,w,l]=s.platforms[i];return [u,s.track.path.at(s.d).y+1.58,d,Math.min(13,w),l,s.name,Math.abs(u+w/2+1.87)<.5?'1A':String(i+1),s.color,covered(s)];}
function produce(build){
 const before=made,owners=[];
 for(const s of sites){
  const v=mk(),groups=[];
  for(let i=0;i<s.platforms.length;i++){
   const first=v.root.children.length;build(T,v.k,...args(s,i));
   const group=v.root.children.slice(first);assert.equal(group.length,covered(s)?4:0);assert(group.every(sign));groups.push(group);
  }
  v.k.finish();owners.push({...v,groups});
 }
 const all=owners.flatMap(v=>v.groups.flat());
 return {owners,all,canvas:made-before,rows:owners.map(v=>({solid:v.solid,children:v.root.children.map(row)}))};
}
function seeded(build){
 const random=Math.random;let n=0,s=731;
 Math.random=()=>{n++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 try{return {...produce(build),next:Math.random(),calls:n};}finally{Math.random=random;}
}

test('only the two fixed platform expressions change; original production hosts and original panel painter retained',()=>{
 assert.equal(source.split(afterArt).length,2);assert.equal(source.split(afterFace).length,2);
 assert.equal(panel,transitPanel);
 const base=process.env.MZ_REGIONAL_BASE;
 if(base)assert.equal(old,execFileSync('git',['show',base+':tools/mingzhu-walk-v3/'+path],{cwd:dir,encoding:'utf8'}));
 assert.match(source,/const k=landmarkKit\(T,materials,root,\(\)=>0\),sign=s.sign/);
 assert.match(source,/for\(const \[i,\[u,d,w,l\]\]of s.platforms.entries\(\)\)\{\s*platformKit\(T,k,u,base\+1.58,d,Math.min\(13,w\),l,s.name,Math.abs\(u\+w\/2\+1.87\)<.5\?'1A':String\(i\+1\),s.color,s.kind!=='freight'\)/);
 if(base)for(const f of ['src/transit/regional-system.js','src/landmarks/landmark-kit.js','src/landmarks/hub-kit.js','src/transit/rail-yard.js'])assert.equal(read(f),execFileSync('git',['show',base+':tools/mingzhu-walk-v3/'+f],{cwd:dir,encoding:'utf8'}));
});
test('all 26 actual platforms preserve 84 isolated mesh/material/Texture UUIDs, sampler/UV, canvas pixels, geometry order, matrices and colours; 84 to 21 eligible static sources',()=>{
 // Warm only the actual shared finish materials on the genuine old path.
 for(const s of sites)for(let i=0;i<s.platforms.length;i++){const v=mk();A(T,v.k,...args(s,i));}
 const a=seeded(A),b=seeded(B);
 assert.equal(sites.reduce((n,s)=>n+s.platforms.length,0),26);
 assert.equal(sites.filter(covered).length,6);assert.equal(a.all.length,84);assert.equal(b.all.length,84);
 assert.equal(a.canvas,84);assert.equal(b.canvas,21);
 assert.deepEqual(a.rows,b.rows);assert.equal(a.calls,b.calls);assert.equal(a.next,b.next);
 for(const [p,q] of [[a,84],[b,21]]){
  assert.equal(new Set(p.all.map(tex)).size,84);assert.equal(new Set(p.all.map(v=>v.material)).size,84);assert.equal(new Set(p.all).size,84);
  assert.equal(new Set(p.all.map(v=>tex(v).source)).size,q);
  assert.equal(new Set(p.all.map(v=>tex(v).image)).size,q);
  for(const v of p.all){const t=tex(v);assert.equal(t.image.width,448);assert.equal(t.image.height,128);assert.equal(t.colorSpace,T.SRGBColorSpace);assert.equal(t.anisotropy,4);assert.equal(v.material.toneMapped,false);assert.equal(t.version,1);assert.equal(t.source.version,1);}
 }
 const hashes=[];
 for(const [i,v] of b.owners.entries()){
  const sources=[];
  for(const group of v.groups){if(!group.length)continue;assert.equal(new Set(group.map(p=>tex(p).source)).size,1);
   assert.deepEqual(group.map(p=>p.rotation.y),[Math.PI,0,Math.PI,0]);sources.push(tex(group[0]).source);hashes.push(bitmap(tex(group[0]))[2]);}
  assert.equal(new Set(sources).size,sources.length);
  for(const prev of b.owners.slice(0,i))assert(v.groups.flat().every(p=>prev.groups.flat().every(q=>tex(p).source!==tex(q).source)));
 }
 console.log({actualPlatforms:26,coveredPlatforms:21,owners:11,coveredOwners:6,faces:84,canvasAB:[a.canvas,b.canvas],randomCalls:a.calls,completeFieldsSHA:jsonhash(a.rows),pixelOrPaintHashesSHA:jsonhash(hashes),native:!!native});
});
test('same title different platform numbers and independent owner stay separate, dynamic face and failed first construction do not poison static source',()=>{
 const cfg={title:'同名',sub:'1A   站台    PLATFORM',bg:'#195986'};
 const v=mk();fail=true;assert.throws(()=>v.k.staticTransitPanel(0,0,0,4.56,.95,cfg,0,true,448),/controlled canvas unavailable/);assert.equal(v.root.children.length,0);
 for(const sub of [cfg.sub,'2   站台    PLATFORM',cfg.sub])v.k.staticTransitPanel(0,0,0,4.56,.95,{...cfg,sub},0,true,448);
 const [p,q,r]=v.root.children.map(tex);assert.equal(p.source,r.source);assert.notEqual(p.source,q.source);
 const before=bitmap(p);
 const repaint=v.k.face(0,0,0,4.56,.95,panel(cfg.title,cfg.sub,cfg.bg),0,true,448),dynamic=tex(v.root.children[3]);
 assert.notEqual(dynamic.source,p.source);repaint(panel('不同','NEXT',cfg.bg));assert.deepEqual(bitmap(p),before);
 const next=mk();next.k.staticTransitPanel(0,0,0,4.56,.95,cfg,0,true,448);assert.notEqual(tex(next.root.children[0]).source,p.source);
 v.k.finish();v.k.staticTransitPanel(0,0,0,4.56,.95,cfg,0,true,448);assert.notEqual(tex(v.root.children.at(-1)).source,p.source);
 assert.throws(()=>v.k.staticTransitPanel(0,0,0,4.56,.95,{...cfg,art:()=>{}},0,true,448),/custom panel artwork/);
});
test('actual regionalSystem mount/release/reentry owns all fixed sign textures/materials and leaves a concurrent owner untouched',()=>{
 // Use one existing non-major express station record, not an invented floor
 // plan. The actual regionalSystem calls railwaySites/stationExterior and
 // releases it through its unchanged update/release lifecycle.
 const entry=data.stations.find(s=>s.kind==='express'&&!s.major&&s.platforms.length===1);
 assert(entry);
 function open(){
  const world=new T.Group();
  const sys=regionalSystem({T,materials:mat,dark:{value:0}},world,ground,{...data,stations:[entry],water:[],piers:[],islands:[],docks:[],parks:[]},transport,()=>true);
  const site=sys.sites[0];assert.equal(sys.sites.length,1);
  const visit=()=>{
   sys.update(site.x,site.z,0);
   assert.equal(sys.stats.active,1);assert(site.node);
   const node=site.node,signs=[];node.traverse(v=>{if(sign(v))signs.push(v);});assert.equal(signs.length,4);
   const sources=new Set(signs.map(p=>tex(p).source));assert.equal(sources.size,1);assert.equal(new Set(signs.map(tex)).size,4);assert.equal(new Set(signs.map(p=>p.material)).size,4);
   const events=signs.map(p=>{const e={m:0,t:0};tex(p).addEventListener('dispose',()=>e.t++);p.material.addEventListener('dispose',()=>e.m++);return e;});
   return {node,signs,source:[...sources][0],events};
  };
  const close=()=>{
   sys.update(site.x+site.range+5000,site.z,0);assert.equal(sys.stats.active,0);assert.equal(site.node,null);assert.equal(site.model,null);
  };
  return {sys,site,visit,close};
 }
 const a=open(),b=open(),first=a.visit(),other=b.visit();assert.notEqual(first.source,other.source);
 const oldBytes=bitmap(tex(first.signs[0]));
 a.close();assert.equal(first.node.parent,null);assert(first.events.every(e=>e.t===1&&e.m===1));assert(other.events.every(e=>!e.t&&!e.m));assert.deepEqual(bitmap(tex(other.signs[0])),oldBytes);
 const again=a.visit();assert.notEqual(again.source,first.source);assert.notEqual(again.source,other.source);assert.deepEqual(bitmap(tex(again.signs[0])),oldBytes);
 a.close();b.close();assert(again.events.every(e=>e.t===1&&e.m===1));assert(other.events.every(e=>e.t===1&&e.m===1));assert(first.events.every(e=>e.t===1&&e.m===1));
 console.log('actual regional owner lifecycle: 3 visits, each 4 independent target textures/materials disposed exactly once');
});
