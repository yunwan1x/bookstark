// Actual production fixed-panel loops, stock Three r185 and optionally native Canvas.
// No staged renderer FPS/VRAM claim; allocator fixture exercises actual cache code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,transitPanel,printBoard,rodBetween} from '../src/landmarks/landmark-kit.js';
import {panel,cloud,steel,charcoal} from '../src/landmarks/hub-kit.js';
import {interiorFinish,interiorLight} from '../src/buildings/interior-finishes.js';
import {southHall} from '../src/transit/rail-landmarks.js';
import {doors,front,curbs,levels} from '../src/airport/terminal-plan.js';
import {timetable} from '../src/landmarks/hub-interior.js';
import {venueScene} from '../src/landmarks/venues/venue-walk.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const wd=fileURLToPath(new URL('../',import.meta.url)),rev=process.env.MZ_PANEL_BASE;
const rail='src/transit/rail-landmarks.js',shell='src/airport/terminal-shell.js',fit='src/airport/terminal-fitout.js',kit='src/landmarks/landmark-kit.js',hub='src/landmarks/hub-kit.js';
const pairs=[
 [rail,"k.staticTransitPanel(u,9.146,z+b*.576,1.066,1.621,{title:x===7?'A':'B',sub:'候车区',bg:'#1c313c',accent:'#eac14a'},b<0?pi:0,true,128)","k.face(u,9.146,z+b*.576,1.066,1.621,panel(x===7?'A':'B','候车区','#1c313c','#eac14a'),b<0?pi:0,true,128)"],
 [shell,"k.staticTransitPanel(x,levels[1]+4.41,front+.58,11.5,1.07,{title:'⇅  乘电梯至 1F 地面交通',bg:charcoal},0,true,448)","k.face(x,levels[1]+4.41,front+.58,11.5,1.07,panel('⇅  乘电梯至 1F 地面交通','',charcoal),0,true,448)"],
 [fit,"k.staticTransitPanel(x+u,y+1.53,-105.58,1.07,.91,{title:'自助值机',sub:'CHECK IN',bg:tint},pi,true,208)","k.face(x+u,y+1.53,-105.58,1.07,.91,panel('自助值机','CHECK IN',tint),pi,true,208)"]
];
const originalPanel=`function panel(title,sub='',bg=charcoal,accent='#ffc758'){
 return (g,w,h)=>{
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  g.fillStyle=accent;g.fillRect(0,0,w*.015,h);
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f6fcff';g.font='bold '+Math.floor(Math.min(h*(sub?.48:.67),w/(title.length+.5)))+'px sans-serif';
  g.fillText(title,w*.51,h*(sub?.365:.51),w*.925);
  if(sub){g.fillStyle=accent;g.font='bold '+Math.floor(Math.min(h*.21,w/Math.max(4,sub.length*.63)))+'px sans-serif';g.fillText(sub,w*.51,h*.784,w*.89);}
 };
}
`;
const oldPanel=new Function('charcoal',originalPanel+'return panel;')(charcoal);
const old=f=>rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'}):pairs.some(p=>p[0]===f)?read(f).replace(pairs.find(p=>p[0]===f)[1],pairs.find(p=>p[0]===f)[2]):read(f);
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const legacyKit=rev?new Function('printBoard','rodBetween',cut(old(kit),'export function landmarkKit(','export function printBoard(').replace('export function','function')+'return landmarkKit;')(printBoard,rodBetween):landmarkKit;
const native=process.env.MZ_PANEL_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_PANEL_NATIVE_CANVAS):null;
const made=[];let failed=false;
globalThis.document={createElement(n){assert.equal(n,'canvas');if(failed){failed=false;throw Error('controlled canvas unavailable');}
 if(native){const c=native.createCanvas(1,1);made.push(c);return c;}
 const events=[];let c;const g=new Proxy({},{get:(_,p)=>p==='canvas'?c:(...args)=>events.push([p,...args]),set:(_,p,v)=>(events.push(['set',p,v]),true)});
 c={width:0,height:0,events,getContext:()=>g};made.push(c);return c;
}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
const hash=b=>createHash('sha256').update(b).digest('hex');
const bitmap=t=>{const c=t.image;return [c.width,c.height,native?hash(Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data)):hash(JSON.stringify(c.events))]};
const mats={panel:new T.PlaneGeometry(),unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial()};
const solidFor=()=>.15;
function make(factory=landmarkKit,ground=solidFor,TN=T){const root=new TN.Group(),solid=[],k=factory(TN,mats,root,ground,(...a)=>solid.push(a));return {root,solid,k};}
const pi=Math.PI,porcelain='#f0f1ee',cool='#bfccd4',ink='#314555';
const colors=['#127061','#103554','#86442d','#66462c'],Y=levels[1],Z=levels[2],blue='#103554';
const gates=Array.from({length:18},(_,j)=>({flight:'F'+j,destination:'DEST'+j,gate:'B'+j}));
const plan={state:(s,t)=>({stage:t?'登机':'候机'})};
const oldSouth=new Function('interiorLight','interiorFinish','cloud','steel','panel','pi','porcelain','cool','ink',cut(old(rail),'export function southHall(','// Public forecourt').replace('export function','function')+'return southHall;')(interiorLight,interiorFinish,cloud,steel,oldPanel,pi,porcelain,cool,ink);
function shells(s,k,draw){return new Function('k','panel','curbs','doors','levels','front','charcoal','glass','steel',s)(k,draw,curbs,doors,levels,front,charcoal,hubGlass,steel);}
const hubGlass=new T.MeshStandardMaterial({color:'#a9c8d1'});
const shellChunk=s=>cut(s,' for(const {y,exit} of curbs)','\n}');
const fitChunk=s=>cut(s,' for(let j=0;j<3;j++){\n  const x=(j-1)*70',' function desk(');
function fits(s,k,draw,blocks,panels){new Function('k','panel','timetable','gates','plan','Y','Z','colors','blue','steel','marble','cloud','pi','panels','block',s)(k,draw,timetable,gates,plan,Y,Z,colors,blue,steel,interiorFinish(T,'polishedLobbyStone'),cloud,pi,panels,(...a)=>blocks.push(a));}
const sampler=['wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace'];
function row(p){const m=p.material,t=m.map;return {kind:p.type,pos:p.position.toArray(),rot:p.rotation.toArray(),scale:p.scale.toArray(),visible:p.visible,shadow:[p.castShadow,p.receiveShadow],mat:[m.type,m.color.toArray(),m.side,m.toneMapped,m.roughness,m.transparent,m.depthWrite],texture:t&&t.isCanvasTexture?[bitmap(t),sampler.map(k=>t[k]??null),t.repeat.toArray(),t.offset.toArray()]:null,instance:p.isInstancedMesh?[p.count,hash(Buffer.from(p.instanceMatrix.array.buffer)),p.instanceColor&&hash(Buffer.from(p.instanceColor.array.buffer))]:null};}
function produce(now){const f=now?landmarkKit:legacyKit,d=now?panel:oldPanel;
 const a=make(f),b=make(f),c=make(f),blocks=[],panels=[];
 (now?southHall:oldSouth)(T,a.k,8.2);
 shells(shellChunk(now?read(shell):old(shell)),b.k,d);
 fits(fitChunk(now?read(fit):old(fit)),c.k,d,blocks,panels);
 const signs=[a.root.children.filter(p=>p.geometry===mats.panel),b.root.children.filter(p=>p.geometry===mats.panel&&Math.abs(p.position.y-(levels[1]+4.41+solidFor()))<.001),c.root.children.filter(p=>p.geometry===mats.panel&&p.scale.x===1.07)];
 assert.deepEqual(signs.map(v=>v.length),[32,5,12]);
 const others=c.root.children.filter(p=>p.geometry===mats.panel&&p.scale.x===16.9);assert.equal(others.length,6);
 for(const owner of [a,b,c])owner.k.finish();
 return {owners:[a,b,c],signs,all:signs.flat(),others,panels,blocks};
}
const tex=p=>p.material.map;
let suite;
function pair(){return {A:produce(false),B:produce(true)};}
test('49 actual fixed signs in three production paths retain every rendered field and same six recipes; old door and timetable signs distinct',()=>{
 suite=pair();const {A,B}=suite;
 assert.equal(new Set(A.all.map(p=>tex(p).source)).size,49);assert.equal(new Set(B.all.map(p=>tex(p).source)).size,6);
 assert.equal(new Set(A.all.map(p=>tex(p).image)).size,49);assert.equal(new Set(B.all.map(p=>tex(p).image)).size,6);
 assert([...A.all,...B.all].every(p=>made.includes(tex(p).image)));console.log('actual bitmap objects A/B',49,6);
 assert.equal(new Set(B.all.map(tex)).size,49);assert.equal(new Set(B.all.map(p=>p.material)).size,49);assert.equal(new Set(B.all).size,49);
 assert.deepEqual(B.signs.map(v=>new Set(v.map(p=>tex(p).source)).size),[2,1,3]);
 assert.deepEqual(B.owners.map(v=>v.root.children.map(row)),A.owners.map(v=>v.root.children.map(row)));
 assert.deepEqual(B.blocks,A.blocks);assert.deepEqual(B.owners.map(v=>v.solid),A.owners.map(v=>v.solid));
 assert(B.all.every(p=>tex(p).version===1&&tex(p).source.version===1));
 assert.deepEqual(B.signs.map(v=>[...new Set(v.map(p=>JSON.stringify(bitmap(tex(p)))))].map(JSON.parse)),A.signs.map(v=>[...new Set(v.map(p=>JSON.stringify(bitmap(tex(p)))))].map(JSON.parse)));
 console.log(native?'native RGBA SHA':'ordered paint SHA',B.signs.map(v=>[...new Set(v.map(p=>JSON.stringify(bitmap(tex(p)))))].map(JSON.parse)));
});
test('actual dynamic flight boards repaint independently with live state; old panel callback unchanged and old static printBoard separate',()=>{
 const {A,B}=suite??pair();const before=B.all.map(p=>[tex(p).version,bitmap(tex(p))]);
 for(const s of [A,B])s.panels[0](1);
 assert.equal(tex(B.others[0]).version,2);assert(B.others.slice(1).every(p=>tex(p).version===1));
 assert.deepEqual(B.others.map(row),A.others.map(row));assert.deepEqual(B.all.map(p=>[tex(p).version,bitmap(tex(p))]),before);
 const {root,k}=make();const cfg={title:'自助值机',sub:'CHECK IN',bg:'#127061'};
 k.staticTransitPanel(0,1,0,1.07,.91,cfg,0,true,208);const re=k.face(1,1,0,1.07,.91,panel(cfg.title,cfg.sub,cfg.bg),0,true,208);
 k.staticBoard(2,1,0,1.07,.91,{title:cfg.title,tag:cfg.sub,color:cfg.bg},0,true,208);
 assert.equal(panel,transitPanel);assert.equal(new Set(root.children.map(p=>tex(p).source)).size,3);
 const fixed=bitmap(tex(root.children[0]));re(panel('动态改写','NEXT','#203040'));assert.deepEqual(bitmap(tex(root.children[0])),fixed);assert.equal(tex(root.children[0]).version,1);
});
function cache(){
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
  use(t){const p=R.get(t);if(t.version>0&&p.__version!==t.version){const c=bindings.z(p,t),d=t.source,u=R.get(d);if(d.version!==u.__version||c===true){uploads++;u.__version=d.version;}p.__version=t.version;}return p.__webglTexture;},
  state:()=>({creates,deletes,uploads,live:live.size,textures:stats.memory.textures}),
  refs(t){const p=R.get(t);return sources.get(t.source)?.[p.__cacheKey]?.usedTimes??0;}
 };
}
test('real Three r185 allocation key and reference counter: 49 old / 6 shared, independent disposal, sampler change, full close and normal reopen',()=>{
 const {A,B}=suite??pair(),a=cache(),b=cache(),at=A.all.map(tex),bt=B.all.map(tex);
 at.forEach(a.use);bt.forEach(b.use);
 assert.deepEqual(a.state(),{creates:49,deletes:0,uploads:49,live:49,textures:49});
 assert.deepEqual(b.state(),{creates:6,deletes:0,uploads:6,live:6,textures:6});
 console.log('controlled allocation A/B',a.state(),b.state());
 const first=bt[0],peer=bt.find(t=>t!==first&&t.source===first.source);assert.equal(b.refs(first),16);
 first.dispose();assert.equal(b.refs(peer),15);assert.equal(b.state().deletes,0);
 const incompatible=new T.CanvasTexture(peer.image);incompatible.source=peer.source;incompatible.colorSpace=peer.colorSpace;incompatible.anisotropy=peer.anisotropy;incompatible.magFilter=T.NearestFilter;
 b.use(incompatible);assert.equal(b.state().creates,7);incompatible.dispose();
 at.forEach(t=>t.dispose());bt.slice(1).forEach(t=>t.dispose());assert.equal(a.state().live,0);assert.equal(b.state().live,0);
 // The completed kit ended its lookup lifetime. Rebuilding a normal owner
 // creates new sources; closing it releases all new renderer allocations.
 const next=produce(true);assert.equal(new Set(next.all.map(p=>tex(p).source)).size,6);assert(next.all.every(p=>!bt.some(t=>t.source===tex(p).source)));
 next.all.forEach(p=>b.use(tex(p)));assert.equal(b.state().creates,13);assert.equal(b.state().uploads,13);next.all.forEach(p=>tex(p).dispose());
 assert.equal(b.state().live,0);assert.equal(b.state().deletes,13);assert.equal(a.state().deletes,49);console.log('controlled disposal/reopen A/B',a.state(),b.state());
});
test('no bad cache, independent owner and finish/reentry, guard for dynamic artwork and independent lit/unlit texture states',()=>{
 let {root,k}=make();const cfg={title:'test',sub:'fixed'};
 failed=true;assert.throws(()=>k.staticTransitPanel(0,1,0,1,.5,cfg),/controlled canvas unavailable/);
 assert.equal(root.children.length,0);k.staticTransitPanel(0,1,0,1,.5,cfg,0,true,128);k.staticTransitPanel(1,1,0,1,.5,cfg,0,false,128);
 assert.equal(tex(root.children[0]).source,tex(root.children[1]).source);assert.notEqual(root.children[0].material,root.children[1].material);
 let source=tex(root.children[0]).source;const before=source.version;k.finish();k.staticTransitPanel(2,1,0,1,.5,cfg,0,true,128);assert.notEqual(tex(root.children[2]).source,source);assert.equal(source.version,before);
 assert.throws(()=>k.staticTransitPanel(0,1,0,1,.5,{title:()=>{} }),/custom panel artwork/);
 assert.throws(()=>k.staticTransitPanel(0,1,0,1,.5,{...cfg,art:()=>{} }),/custom panel artwork/);
 const other=make();other.k.staticTransitPanel(0,1,0,1,.5,cfg,0,true,128);assert.notEqual(tex(other.root.children[0]).source,tex(root.children[2]).source);
 let failMaterial=true;class Flaky extends T.MeshBasicMaterial{constructor(...a){if(failMaterial){failMaterial=false;throw Error('controlled material unavailable');}super(...a);}}
 const retry=make(landmarkKit,solidFor,{...T,MeshBasicMaterial:Flaky});const count=made.length;assert.throws(()=>retry.k.staticTransitPanel(0,1,0,1,.5,cfg,0,true,128),/controlled material unavailable/);
 assert.equal(retry.root.children.length,0);retry.k.staticTransitPanel(1,1,0,1,.5,cfg,0,true,128);retry.k.staticTransitPanel(2,1,0,1,.5,cfg,0,true,128);
 assert.equal(made.length-count,2);assert.equal(tex(retry.root.children[0]).source,tex(retry.root.children[1]).source);
});
test('original Math.random/Three UUID and material/geometry/mesh allocation order retained across full selected loops',()=>{
 // Warm all real shared finish maps before measuring identical construction.
 const counted=now=>{const original=Math.random;let n=0,s=731;
 Math.random=()=>{n++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 try{const p=produce(now);return {n,uuids:p.owners.map(v=>v.root.children.map(x=>[x.uuid,x.material.uuid,x.material.map?.uuid??null])),next:Math.random()};}finally{Math.random=original;}};
 assert.deepEqual(counted(true),counted(false));
});
test('only three old static call expressions migrate; dynamic transport panel recipe and all nonvisual host logic remain identical',()=>{
 if(!rev)return;
 for(const [f,after,before] of pairs)assert.equal(read(f).replace(after,before),old(f),f);
 assert.equal(cut(old(hub),'export function panel(','// A view-dependent').replace('export ','').trim(),originalPanel.trim());
 assert.equal(cut(read(kit),'export function transitPanel(','export function printBoard(').replace('export function transitPanel(','function panel(').replace("bg='#283e50'",'bg=charcoal').trim(),originalPanel.trim());
 assert.equal(cut(read(kit),'  function staticBoard(','  // Fixed hub signs'),cut(old(kit),'  function staticBoard(','  function bench('));
});

// Unlike the bare landmarkKit, a real venue owns/disposes every sign's
// independent material and map. Exercise the actual proxy and real routines.
test('actual venueScene tracks all 49 fixed maps/materials, dynamic owners and finishes; dispose one live visit, reopen, and close both',()=>{
 function visit(){
  const railV=venueScene(T,mats,{},'#123456'),airV=venueScene(T,mats,{},'#345678');
  const k=railV.kit(),shellK=airV.kit(),fitK=airV.kit(),panels=[],blocks=[];
  southHall(T,k,4.72);shells(shellChunk(read(shell)),shellK,panel);fits(fitChunk(read(fit)),fitK,panel,blocks,panels);
  const all=[...railV.root.children.filter(p=>p.geometry===mats.panel),...airV.root.children.filter(p=>p.geometry===mats.panel&&(p.scale.x===1.07||p.scale.x===11.5&&Math.abs(p.position.y-(levels[1]+4.41))<.001))];
  assert.equal(all.length,49);assert.equal(new Set(all.map(p=>tex(p).source)).size,6);
  const c=cache(),events=all.map(p=>{const counts={texture:0,material:0};p.material.addEventListener('dispose',()=>counts.material++);tex(p).addEventListener('dispose',()=>counts.texture++);c.use(tex(p));return counts;});
  const dynamic=airV.root.children.filter(p=>p.geometry===mats.panel&&p.scale.x===16.9);assert.equal(dynamic.length,6);
  const dynamicEvents=dynamic.map(p=>{const counts={texture:0,material:0};p.material.addEventListener('dispose',()=>counts.material++);tex(p).addEventListener('dispose',()=>counts.texture++);return counts;});
  railV.finish();airV.finish();assert.equal(c.state().live,6);
  return {railV,airV,all,events,dynamicEvents,c,panels};
 }
 const a=visit(),b=visit();assert(a.all.every(p=>b.all.every(q=>tex(p).source!==tex(q).source)));
 a.railV.dispose();assert.equal(a.c.state().live,4);assert.equal(b.c.state().live,6);
 a.airV.dispose();assert.equal(a.c.state().live,0);assert(a.events.every(e=>e.texture===1&&e.material===1));assert(a.dynamicEvents.every(e=>e.texture===1&&e.material===1));
 assert(b.events.every(e=>e.texture===0&&e.material===0));assert(b.dynamicEvents.every(e=>e.texture===0&&e.material===0));
 b.panels[0](1);b.railV.dispose();b.airV.dispose();assert.equal(b.c.state().live,0);assert(b.events.every(e=>e.texture===1&&e.material===1));assert(b.dynamicEvents.every(e=>e.texture===1&&e.material===1));
 const c=visit();assert(c.all.every(p=>a.all.every(q=>tex(p).source!==tex(q).source)));c.railV.dispose();c.airV.dispose();assert.equal(c.c.state().live,0);assert(c.events.every(e=>e.texture===1&&e.material===1));
 console.log('actual venue lifecycle fixed signs: each 49 textures/materials disposed once; both concurrent visits and reopen renderer live 0');
});
