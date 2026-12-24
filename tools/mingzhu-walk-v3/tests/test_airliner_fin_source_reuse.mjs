// Actual existing aircraft plans and complete Three airliner model factory.
// Native Canvas if supplied; portable fallback records deterministic paint operations.
// Actual r185 WebGLTextures cache/refcount code with controlled GL, not hardware FPS.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {airliner,airlines} from '../src/airport/airport-aircraft.js';
import {airportPlan} from '../src/airport/airport-plan.js';
import {transportGlass} from '../src/landmarks/hub-kit.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const sourceFile='src/airport/airport-aircraft.js',rev=process.env.MZ_FIN_BASE;
const reverse=s=>s.replace('function canvasTexture(T,width,height,draw,source){\n  const canvas=source?.data??document.createElement(\'canvas\');\n  if(!source){canvas.width=width;canvas.height=height;draw(canvas.getContext(\'2d\'),width,height);}',"function canvasTexture(T,width,height,draw){\n  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;\n  draw(canvas.getContext('2d'),width,height);")
 .replace('  // Preserve the texture\'s own UUID, sampler and disposal, without marking a\n  // previously completed, immutable Source dirty.\n  if(source)tex.source=source;\n','')
 .replace('function finPaint(T,airline,source){','function finPaint(T,airline){')
 .replace("    g.strokeStyle='#29394a40';g.beginPath();g.moveTo(w*.21,0);g.lineTo(w*.236,h);g.stroke();\n  },source);", "    g.strokeStyle='#29394a40';g.beginPath();g.moveTo(w*.21,0);g.lineTo(w*.236,h);g.stroke();\n  });")
 .replace(/\/\/ Only the four existing cross-registration tail designs[\s\S]*?(?=const library=new WeakMap\(\);)/,'')
 .replace('paint:new Map(),finSources:new Map(),','paint:new Map(),')
 .replace("    const finKey=typeof airline.id==='string'&&typeof airline.fin==='string'&&(airline.motif==null||typeof airline.motif==='string')?\n      JSON.stringify([airline.id,airline.motif??null,airline.fin]):null;\n    const reusable=fixedFinKeys.has(finKey),source=reusable?shared.finSources.get(finKey):undefined;\n",'')
 .replace('finPaint(T,airline,source)),','finPaint(T,airline)),')
 .replace('    if(reusable&&!source)shared.finSources.set(finKey,paint.fin.map.source);\n','');
const oldSource=rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+sourceFile],{cwd:wd,encoding:'utf8'}):reverse(read(sourceFile));
const old=new Function('transportGlass','landmarkKit',oldSource.replace(/^import .*;\n/gm,'').replace(/^export /gm,'')+'return {airliner,airlines};')(transportGlass,landmarkKit);
const native=process.env.MZ_FIN_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_FIN_NATIVE_CANVAS):null;
const made=[];let failAfter=-1;
globalThis.document={createElement(tag){assert.equal(tag,'canvas');if(failAfter===0){failAfter=-1;throw Error('controlled canvas unavailable');}if(failAfter>0)failAfter--;
 if(native){const c=native.createCanvas(1,1);made.push(c);return c;}
 const ops=[],target={};let c;const ctx=new Proxy(target,{get(o,p){if(p==='canvas')return c;if(p in o)return o[p];if(p==='createLinearGradient'||p==='createRadialGradient')return (...a)=>{const grad={stops:[]};ops.push([p,...a,grad]);grad.addColorStop=(...v)=>grad.stops.push(v);return grad;};return (...a)=>ops.push([p,...a]);},set(o,p,v){o[p]=v;ops.push(['set',p,v]);return true;}});
 c={width:0,height:0,ops,getContext:()=>ctx};made.push(c);return c;
}};
const hash=a=>createHash('sha256').update(a).digest('hex');
const arrayHash=a=>a&&hash(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const bitMemo=new WeakMap(),geoMemo=new WeakMap();
const bitmap=t=>{const c=t.image;if(!bitMemo.has(c))bitMemo.set(c,[c.width,c.height,native?hash(Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data)):hash(JSON.stringify(c.ops))]);return bitMemo.get(c);};
const geo=g=>{if(!geoMemo.has(g))geoMemo.set(g,[Object.entries(g.attributes).map(([k,v])=>[k,arrayHash(v.array)]),arrayHash(g.index?.array)]);return geoMemo.get(g);};
const sampler=['wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace'];
function snapshot(root){const out=[];root.traverse(p=>{const m=p.material,t=m?.map;out.push([p.name,p.type,p.position.toArray(),p.rotation.toArray(),p.scale.toArray(),p.visible,p.castShadow,p.receiveShadow,
 m&&[m.type,m.color.toArray(),m.roughness,m.metalness,m.side,m.toneMapped,m.customProgramCacheKey(),t&&[bitmap(t),sampler.map(k=>t[k]??null),t.repeat.toArray(),t.offset.toArray()]],p.geometry&&geo(p.geometry),p.isInstancedMesh?[p.count,arrayHash(p.instanceMatrix.array),arrayHash(p.instanceColor?.array)]:null]);});return out;}
function materialSet(T){return {panel:new T.PlaneGeometry(),unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09})};}
const plan=airportPlan(JSON.parse(read('src/assets/luogang-map.json')).runway);
const entries=[...airlines.map(a=>({key:a.gate,airline:a,parked:true})),...plan.slots.map(s=>({key:s.gate,airline:s.airline,parked:false}))];
assert.equal(entries.length,21);assert.equal(new Set(entries.map(e=>e.airline.reg??e.airline.id)).size,21);
const fin=p=>p.children.find(o=>o.name.endsWith('垂尾涂装'));
const body=p=>p.children.find(o=>o.name==='有机身窗、舱门和涂装的客机');
const tex=p=>p.material.map;
const finCount=start=>made.slice(start).filter(c=>c.width===256&&c.height===256).length;
const bodyCount=start=>made.slice(start).filter(c=>c.width===1536&&c.height===512).length;
function produce(factory,rows=entries,extra={}){
 const T={...THREE,...extra},mats=materialSet(T),roots=[],start=made.length;
 for(const e of rows){const root=new T.Group();factory(T,mats,root,e.airline,e.parked);roots.push(root);}
 return {T,mats,roots,rows,finCount:finCount(start),bodyCount:bodyCount(start),tails:roots.map(fin),bodies:roots.map(body)};
}
function counted(factory){const original=Math.random;let n=0,s=2135;Math.random=()=>{n++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};try{const p=produce(factory);return {p,n,next:Math.random(),ids:p.roots.map(root=>{const a=[];root.traverse(o=>a.push([o.uuid,o.material?.uuid??null,o.material?.map?.uuid??null,o.geometry?.uuid??null]));return a;})};}finally{Math.random=original;}}
let suite;
test('all actual 21 old aircraft paint keys from legacy apron and T2 original map retain exact full model/registered body/fin material, UV, RGBA; 21 tail bitmaps become 13',()=>{
 const a=counted(old.airliner),b=counted(airliner);const A=a.p,B=b.p;suite={A,B};
 assert.deepEqual([A.finCount,B.finCount,A.bodyCount,B.bodyCount],[21,13,21,21]);
 for(const group of [A,B]){assert.equal(new Set(group.tails.map(p=>p.material)).size,21);assert.equal(new Set(group.tails.map(tex)).size,21);assert.equal(new Set(group.bodies.map(p=>tex(p).source)).size,21);assert.equal(new Set(group.bodies.map(p=>p.material)).size,21);}
 assert.equal(new Set(A.tails.map(p=>tex(p).source)).size,21);assert.equal(new Set(B.tails.map(p=>tex(p).source)).size,13);
 assert.deepEqual(A.roots.map(snapshot),B.roots.map(snapshot));assert.deepEqual([a.n,a.next,a.ids],[b.n,b.next,b.ids]);
 assert(B.tails.every(p=>tex(p).source.version===1&&tex(p).version===1));
 const groups=new Map();for(let i=0;i<entries.length;i++){const a=entries[i].airline,k=JSON.stringify([a.id,a.motif??null,a.fin]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);}
 assert.equal(groups.size,13);for(const ids of groups.values())assert(ids.every(i=>tex(B.tails[i]).source===tex(B.tails[ids[0]]).source));
 assert.deepEqual([...groups.values()].map(g=>g.length).sort((a,b)=>b-a),[4,3,3,2,1,1,1,1,1,1,1,1,1]);
 const meshes=p=>p.roots.reduce((n,r)=>{r.traverse(o=>{if(o.isMesh)n++});return n;},0);console.log('actual original airplane roots',A.roots.length,B.roots.length,'meshes',meshes(A),meshes(B),'native UUID RNG calls',a.n,b.n,'tail bitmaps / body bitmaps',A.finCount,B.finCount,A.bodyCount,B.bodyCount);
 console.log(native?'actual native RGBA SHA groups':'portable paint SHA groups',[...groups.entries()].map(([key,ids])=>({key,owners:ids.map(i=>entries[i].key+'/'+(entries[i].airline.reg??entries[i].airline.id)),pixels:bitmap(tex(B.tails[ids[0]]))})));
});
test('original same registration reuse across exterior/interior/boarding owners, opposite creation order and sampled parked/gear visibility; other namespaces isolated',()=>{
 const {A,B}=suite;for(const [f,group] of [[old.airliner,A],[airliner,B]]){
 const start=made.length,other=new group.T.Group();f(group.T,group.mats,other,entries[3].airline,true);
 assert.equal(tex(fin(other)),tex(group.tails[3]));assert.equal(tex(body(other)),tex(group.bodies[3]));assert.equal(geo(fin(other).geometry),geo(group.tails[3].geometry));assert.equal(finCount(start),0);assert.equal(bodyCount(start),0);
 other.visible=false;other.userData.gear.visible=false;assert(group.roots[3].visible&&group.roots[3].userData.gear.visible);
 }
 const rows=[entries.find(e=>e.key==='B08'),entries[0],entries.find(e=>e.key==='B12')];
 const x=produce(airliner,rows),y=produce(airliner,[...rows].reverse());assert.equal(x.finCount,1);assert.equal(y.finCount,1);
 assert.equal(tex(x.tails[0]).source,tex(x.tails[2]).source);assert.equal(tex(y.tails[0]).source,tex(y.tails[2]).source);
 assert.notEqual(tex(x.tails[0]).source,tex(y.tails[0]).source);assert.deepEqual(bitmap(tex(x.tails[0])),bitmap(tex(y.tails[0])));
});
test('unknown fin color/motif stays independent, each genuine registration still owns unique full body; failed paint does not publish partial source',()=>{
 const a={...entries[0].airline,reg:'TEST-BASE'},b={...a,reg:'TEST-MOD',fin:'#000011'},c={...a,reg:'TEST-MOTIF',motif:'arc'},d={...a,reg:'TEST-PEER'};
 const rows=[a,b,c,d].map(airline=>({airline,parked:false}));const x=produce(airliner,rows),y=produce(old.airliner,rows);
 assert.equal(x.finCount,3);assert.equal(y.finCount,4);assert.equal(new Set(x.bodies.map(p=>tex(p).source)).size,4);assert.deepEqual(x.roots.map(snapshot),y.roots.map(snapshot));
 assert.equal(tex(x.tails[0]).source,tex(x.tails[3]).source);assert.notEqual(tex(x.tails[0]).source,tex(x.tails[1]).source);assert.notEqual(tex(x.tails[0]).source,tex(x.tails[2]).source);
 let failMaterial=true;class Material extends THREE.MeshStandardMaterial{constructor(options){if(failMaterial&&options?.map?.image?.width===256){failMaterial=false;throw Error('controlled fin material unavailable');}super(options);}}
 const T={...THREE,MeshStandardMaterial:Material},mats=materialSet(T),start=made.length;
 assert.throws(()=>airliner(T,mats,new T.Group(),a,false),/controlled fin material unavailable/);
 const p=new T.Group(),q=new T.Group();airliner(T,mats,p,a,false);airliner(T,mats,q,d,false);
 assert.equal(finCount(start),2);assert.equal(tex(fin(p)).source,tex(fin(q)).source);
 const TT={...THREE},mm=materialSet(TT),warm=new TT.Group();airliner(TT,mm,warm,entries.find(e=>e.airline.id==='JD').airline,false);
 const began=made.length;failAfter=1;assert.throws(()=>airliner(TT,mm,new TT.Group(),a,false),/controlled canvas unavailable/);
 const pp=new TT.Group(),qq=new TT.Group();airliner(TT,mm,pp,a,false);airliner(TT,mm,qq,d,false);assert.equal(finCount(began),1);assert.equal(tex(fin(pp)).source,tex(fin(qq)).source);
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
test('actual Three r185 refcounts and sampler guard for 21 / 13 tail sources, last reference and cache-preserving reopen; all body maps remain distinct',()=>{
 const {A,B}=suite,a=cache(),b=cache(),at=A.tails.map(tex),bt=B.tails.map(tex);
 at.forEach(a.use);bt.forEach(b.use);assert.deepEqual(a.state(),{creates:21,deletes:0,uploads:21,live:21,textures:21});assert.deepEqual(b.state(),{creates:13,deletes:0,uploads:13,live:13,textures:13});
 const x=bt[0],peer=bt.find(t=>t!==x&&t.source===x.source);assert.equal(b.refs(x),4);const handle=b.use(peer);x.dispose();assert.equal(b.refs(peer),3);assert.equal(b.use(peer),handle);assert.equal(b.state().deletes,0);
 const bad=new THREE.CanvasTexture(peer.image);bad.source=peer.source;bad.colorSpace=peer.colorSpace;bad.anisotropy=peer.anisotropy;bad.magFilter=THREE.NearestFilter;assert.notEqual(b.use(bad),handle);assert.equal(b.state().creates,14);bad.dispose();
 at.forEach(t=>t.dispose());bt.slice(1).forEach(t=>t.dispose());assert.equal(a.state().live,0);assert.equal(b.state().live,0);
 // These are library-owned materials, not the temporary venue's disposal list.
 // An original paint key still refers to its old cached texture and a renderer
 // reacquires storage when it is used again, with no new bitmap.
 const start=made.length,root=new B.T.Group();airliner(B.T,B.mats,root,entries[0].airline,true);assert.equal(tex(fin(root)),x);assert.equal(finCount(start),0);assert.notEqual(b.use(x),handle);assert.equal(b.state().creates,15);x.dispose();assert.equal(b.state().live,0);assert.equal(b.state().deletes,15);assert.equal(a.state().deletes,21);
 const ba=cache(),bb=cache();A.bodies.map(tex).forEach(ba.use);B.bodies.map(tex).forEach(bb.use);assert.equal(ba.state().creates,21);assert.equal(bb.state().creates,21);A.bodies.map(tex).forEach(t=>t.dispose());B.bodies.map(tex).forEach(t=>t.dispose());assert.equal(ba.state().live,0);assert.equal(bb.state().live,0);
 console.log('controlled actual allocator tail A/B + sampler/reopen',a.state(),b.state(),'unshared body',ba.state(),bb.state());
});
test('production source reverses byte-exact to old aircraft factory; original plan, loading/visibility, cabin, vehicle and behavior owners unchanged',()=>{
 assert.equal(reverse(read(sourceFile)),oldSource);
 if(rev)for(const path of ['src/airport/airport-fleet.js','src/airport/airport-plan.js','src/airport/airfield.js','src/airport/airport-cabin.js','src/airport/terminal-two.js','src/landmarks/luogang/luogang-airport.js','src/landmarks/venues/venue-walk.js','src/landmarks/hub-kit.js','src/assets/luogang-map.json'])assert.equal(read(path),execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+path],{cwd:wd,encoding:'utf8'}),path);
});
