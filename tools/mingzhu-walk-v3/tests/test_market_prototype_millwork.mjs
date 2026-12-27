// Menu-only fictional market: reuse the exact old stock boards, not a new model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {marketPrototypeLayout} from '../src/commerce/market-simulation.js';
const source=readFileSync(new URL('../src/commerce/market-simulation.js',import.meta.url),'utf8');
const start=source.indexOf('function finishMarketShelfMillwork('),end=source.indexOf('export function createMarketPrototype(',start);
assert(start>=0&&end>start);
const cut=source.slice(start,end),raw=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength),copy=a=>Buffer.from(raw(a));
const sphere=o=>[...o.boundingSphere.center.toArray(),o.boundingSphere.radius];
const row=(o,i)=>[...o.instanceMatrix.array.slice(i*16,i*16+16),...o.instanceColor.array.slice(i*3,i*3+3)];
const bits=o=>[o.count,copy(o.instanceMatrix.array),copy(o.instanceColor.array),sphere(o)];
const steel=new T.MeshStandardMaterial({roughness:.45,metalness:.38}),powder=new T.MeshStandardMaterial({roughness:.54,metalness:.03}),
 wood=new T.MeshStandardMaterial({roughness:.57,metalness:.01}),unit=new T.BoxGeometry(1,1,1);
let requests=0;
const helper=new Function('interiorFinish',cut+'return finishMarketShelfMillwork')((t,kind)=>{assert.equal(t,T);assert.equal(kind,'mallMillwork');requests++;return wood;});
function setup(){
 const root=new T.Group(),k=landmarkKit(T,{unit,shape:new T.MeshStandardMaterial()},root,()=>0),panels=[];
 for(const [m,n] of [[steel,15],[powder,72]])for(let i=0;i<n;i++)k.finishBox(m,20+i,1,2,1,.2,1,'#8e9d8d');
 const p=(m,...a)=>{k.finishBox(m,...a);panels.push([m,a]);};
 for(const r of marketPrototypeLayout().racks.filter(r=>r.kind>=2)){
  for(const y of r.levels)p(steel,r.x,y,r.z,r.w-.062,.066,r.d-.11,'#adb1ad');
  p(powder,r.x,r.h*.60,r.z,.044,r.h*.75,r.d-.19,'#a5a8a1');
  for(const end of [-1,1])p(powder,r.x,.47,r.z+end*(r.d-.06)*.5,.66,.51,.045,r.tone);
 }
 k.finish();const [a,b]=root.children;assert.equal(a.count,22);assert.equal(b.count,78);
 return {root,panels,a,b};
}
test('real stock kit and target rack literals: 13 exact matrices in one cache material; old capacity/tail/sphere/flags and non-target rows retained',()=>{
 const q=setup(),before=[bits(q.a),bits(q.b)],matrices=[...Array.from({length:7},(_,i)=>row(q.a,15+i).slice(0,16)),...Array.from({length:6},(_,i)=>row(q.b,72+i).slice(0,16))];
 helper(T,q.root,unit,steel,powder,q.panels);
 assert.equal(q.root.children.length,3);const n=q.root.children[2];
 assert.deepEqual([q.a.count,q.b.count,n.count],[15,72,13]);
 for(const [i,o]of [q.a,q.b].entries()){assert.equal(o.instanceMatrix.count,before[i][0]);assert.deepEqual(copy(o.instanceMatrix.array),before[i][1]);assert.deepEqual(copy(o.instanceColor.array),before[i][2]);assert.deepEqual(sphere(o),before[i][3]);}
 assert.equal(n.geometry,unit);assert.equal(n.material,wood);assert(!n.castShadow&&n.receiveShadow&&n.frustumCulled);
 assert.deepEqual(Array.from({length:13},(_,i)=>row(n,i).slice(0,16)),matrices);
 const color=Array.from(new Float32Array(new T.Color('#f1e4d2').toArray()));assert(Array.from({length:13},(_,i)=>row(n,i).slice(16)).every(c=>c.every((x,j)=>Object.is(x,color[j]))));
 assert.equal(n.geometry.index.count,36);assert.equal(n.instanceMatrix.array.byteLength+n.instanceColor.array.byteLength,988);
 assert.equal(100*12,(15+72+13)*12);
 const peer=setup();helper(T,peer.root,unit,steel,powder,peer.panels);const pn=peer.root.children[2];
 assert.notEqual(n,pn);assert.notEqual(n.instanceMatrix.array,pn.instanceMatrix.array);assert.notEqual(n.instanceColor.array,pn.instanceColor.array);
 assert.equal(pn.material,n.material);assert.equal(pn.geometry,n.geometry);
 let d=0,m=0,g=0;n.addEventListener('dispose',()=>d++);wood.addEventListener('dispose',()=>m++);unit.addEventListener('dispose',()=>g++);n.dispose();
 assert.deepEqual([d,m,g],[1,0,0]);assert.equal(pn.count,13);
});
test('stable compaction of interleaved old rows and byte-identical original capacity tail',()=>{
 const q=setup();
 for(const [o,first,n]of [[q.a,15,7],[q.b,72,6]]){
  // Move old stock rows between targets, retaining the actual row bytes.
  for(let i=0;i<n;i++)for(const [attr,s]of [[o.instanceMatrix,16],[o.instanceColor,3]]){
   const a=attr.array,v=a.slice((first+i)*s,(first+i+1)*s),u=a.slice(i*2*s,(i*2+1)*s);
   a.set(v,i*2*s);a.set(u,(first+i)*s);
  }
 }
 const olds=[q.a,q.b],old=olds.map(bits),keep=olds.map((o,j)=>Array.from({length:o.count},(_,i)=>i).filter(i=>i>=(j?12:14)||i%2===1).map(i=>row(o,i)));
 helper(T,q.root,unit,steel,powder,q.panels);
 for(let j=0;j<2;j++){const o=olds[j];assert.deepEqual(Array.from({length:o.count},(_,i)=>row(o,i)),keep[j]);for(const [k,s]of [[1,16],[2,3]])assert.deepEqual(copy((k===1?o.instanceMatrix:o.instanceColor).array).subarray(o.count*s*4),old[j][k].subarray(o.count*s*4));assert.deepEqual(sphere(o),old[j][3]);}
});
test('fail closed before any old mutation for wrong counts, matrix, color, ambiguity, flags or unqualified finish',()=>{
 const faults=[
  q=>q.a.count--,q=>q.a.instanceMatrix.array[15*16]=.123,q=>q.a.instanceColor.array[15*3]=.123,
  q=>{q.a.instanceMatrix.array.copyWithin(0,15*16,16*16);q.a.instanceColor.array.copyWithin(0,15*3,16*3);},
  q=>q.panels.pop(),q=>q.b.receiveShadow=false,q=>q.a.renderOrder=2,q=>{wood.alphaTest=.1;}
 ];
 for(const fault of faults){const q=setup();fault(q);const before=[bits(q.a),bits(q.b)],c=q.root.children.slice(),req=requests;
  try{helper(T,q.root,unit,steel,powder,q.panels);assert.deepEqual(q.root.children,c);assert.deepEqual([bits(q.a),bits(q.b)],before);assert(requests===req||requests===req+1);}finally{wood.alphaTest=0;}
 }
});

// Exercise the actual installMarketSimulation frame/close implementation with
// controlled DOM and renderer doubles, but genuine Three Texture/Source
// version transitions. The browser/GPU test separately proves real uploads.
const begin=source.indexOf('function marketPendingFinishes('),install=source.slice(begin).replace('export function installMarketSimulation','function installMarketSimulation');
assert(begin>start&&install.startsWith('function marketPendingFinishes('));
class Element extends EventTarget{
 constructor(tag){super();this.tagName=tag;this.children=[];this.open=false;this.textContent='';this.disabled=false;this.classList={add(){},remove(){}};}
 append(n){this.children.push(n)}after(n){this.children.push(n)}setAttribute(){}
 contains(t){return t===this||this.children.some(n=>n.contains(t))}focus(){}
 hasPointerCapture(){return false}releasePointerCapture(){}
 showModal(){this.open=true}close(){this.open=false}
}
const readiness=()=>{
 const t=new T.Texture();const state={decoded:false,reads:0};t.needsUpdate=true;
 Object.defineProperty(t.userData,'decoded',{get(){state.reads++;return state.decoded},set(v){state.decoded=v}});
 return {t,state,complete(){t.userData.decoded=true;t.needsUpdate=true}};
};
function localWindow(textures,fn){
 const oldDoc=globalThis.document,oldWin=globalThis.window,body=new Element('body'),anchor=new Element('anchor');
 const document=new EventTarget();document.body=body;document.hidden=false;document.createElement=tag=>new Element(tag);
 globalThis.document=document;globalThis.window=new EventTarget();
 const counters={before:0,after:0,notify:[],draw:0,step:0,dispose:0,aim:0},renderer={size:[1040,720],lost:false,getSize(v){v.set(...this.size)},getRenderTarget(){return null},getContext(){return {isContextLost:()=>this.lost}}};
 const rooms=[];
 function createMarketPrototype(){
  const root=new T.Group(),geo=new T.BoxGeometry(1,1,1);
  for(const {maps,finish,visible=true} of textures){
   const m=new T.MeshStandardMaterial({map:maps[0].t,roughnessMap:maps[1]?.t??null,bumpMap:maps[1]?.t??null});
   if(finish)m.userData.finish=finish;
   const o=new T.Mesh(geo,m);o.visible=visible;root.add(o);
  }
  const room={root,render(r,w,dt){assert.equal(r,renderer);assert.equal(w,renderer.size[0]/renderer.size[1]);counters.draw++},
   step(keys,dt){assert(keys.size);counters.step++},aim(){counters.aim++},prompt(){return ''},use(){return {ok:false}},dispose(){counters.dispose++}};
  rooms.push(room);return room;
 }
 try{
  const make=new Function('marketPrototypeLabel','createMarketPrototype',install+'\nreturn installMarketSimulation')('室内模拟布局 · 非真实平面',createMarketPrototype);
  const api=make({T,renderer,materials:()=>({}),anchor,before(){counters.before++;return true},after(){counters.after++},notify(x){counters.notify.push(x)},cameraLook:(x,y)=>[x,y]});
  const enter=anchor.children[0];assert(enter&&typeof enter.onclick==='function');
  const dialog=body.children[0],open=()=>{enter.onclick();assert(api.open)},close=()=>{api.key({type:'keydown',code:'Escape',key:'Escape',repeat:false,preventDefault(){}});assert(!api.open)};
  const frames=(n=1)=>{for(let i=0;i<n;i++)api.frame(.016)};
  const key=(type,code)=>api.key({type,code,key:code==='KeyW'?'w':'',preventDefault(){}});
  const hidden=v=>{document.hidden=v;document.dispatchEvent(new Event('visibilitychange'))};
  fn({api,counters,renderer,rooms,open,close,frames,key,hidden,dialog});
 }finally{globalThis.document=oldDoc;globalThis.window=oldWin}
}
test('async finish texture readiness: existing idle and movement frames coalesce real Texture version transitions; warm reopen and no remaining reads',()=>{
 const color=readiness(),relief=readiness(),oldColor=readiness(),oldRelief=readiness(),hiddenTex=readiness(),unrelated=readiness();
 localWindow([{maps:[color,relief],finish:'mallMillwork'},{maps:[oldColor,oldRelief],finish:'steel'},{maps:[oldColor,oldRelief],finish:'otherExisting'},
  {maps:[hiddenTex],finish:'paintedWall',visible:false},{maps:[unrelated]}],({api,counters,open,close,frames,key,renderer})=>{
  open();frames();assert.equal(counters.draw,1);frames(8);assert.equal(counters.draw,1);
  // A flag alone or non-finish/hidden changes do not qualify as a real update.
  color.t.userData.decoded=true;hiddenTex.complete();unrelated.complete();frames();assert.equal(counters.draw,1);
  color.t.needsUpdate=true;relief.complete();frames();assert.equal(counters.draw,2);frames(8);assert.equal(counters.draw,2);
  // Two old maps and their repeated material references resolve in one tick.
  const before=oldColor.state.reads;oldColor.complete();oldRelief.complete();frames();assert.equal(counters.draw,3);assert.equal(oldColor.state.reads,before+1);
  const reads=[color,relief,oldColor,oldRelief,hiddenTex,unrelated].map(x=>x.state.reads);frames(20);assert.equal(counters.draw,3);assert.deepEqual([color,relief,oldColor,oldRelief,hiddenTex,unrelated].map(x=>x.state.reads),reads);
  key('keydown','KeyW');frames();assert.equal(counters.draw,4);assert.equal(counters.step,1);key('keyup','KeyW');frames();assert.equal(counters.draw,4);
  renderer.size=[800,600];frames();assert.equal(counters.draw,5);close();assert.equal(counters.dispose,1);assert.equal(counters.after,1);
  open();frames();assert.equal(counters.draw,6);frames(10);assert.equal(counters.draw,6);close();assert.equal(counters.after,2);assert.equal(counters.notify.length,0);
 });
});
test('decode-before-first, close-before-decode, failures and foreground preserving old dirty policy without polling after close',()=>{
 const first=readiness(),late=readiness(),failed=readiness();
 localWindow([{maps:[first,late],finish:'mallMillwork'},{maps:[failed],finish:'steel'}],({counters,renderer,open,close,frames,hidden})=>{
  open();first.complete();frames();assert.equal(counters.draw,1);frames(30);assert.equal(counters.draw,1); // failed/not-ready texture leaves fallback, without repeated renders.
  hidden(true);late.complete();frames(5);assert.equal(counters.draw,1);hidden(false);frames();assert.equal(counters.draw,2);frames(5);assert.equal(counters.draw,2);
  close();const before=failed.state.reads;failed.complete();frames(30);assert.equal(counters.draw,2);assert.equal(failed.state.reads,before);
  open();frames();assert.equal(counters.draw,3);frames(10);assert.equal(counters.draw,3);
  renderer.lost=true;hidden(false);frames();assert.equal(counters.after,2);assert.equal(counters.dispose,2);assert.equal(counters.notify.length,1);renderer.lost=false;
  open();frames();assert.equal(counters.draw,4);close();assert.equal(counters.after,3);
 });
});
