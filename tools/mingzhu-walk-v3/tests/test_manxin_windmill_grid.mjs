import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {cityFinish} from '../src/rendering/city-surfaces.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const extract=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j)};
const block=s=>extract(s,'let w=new xi(1,1,1),T=new Map','w.dispose()}var E0=');
const old='let w=new xi(1,1,1),T=new Map;function E(e,t,n,r,i,a){let o=w.clone().scale(n,r,.126).rotateZ(a).translate(e-58,t-C,0),s=T.get(i)??[];s.push(o),T.set(i,s)}for(let e=0;e<4;e++){let t=.49+e*Math.PI/2,n=Math.cos(t),r=Math.sin(t);E(58+n*2.72,C+r*2.72,5.1,.13,10392961,t);for(let e of[-1,1])E(58+n*3.15-e*r*.34,C+r*3.15+e*n*.34,3.4,.075,8354154,t);for(let e=0;e<8;e++){let i=1.55+e*.46;E(58+n*i,C+r*i,.78,.066,9734517,t+Math.PI/2)}}for(let[e,t]of T){g(58,C,-4.800000000000001,1,1,1,e,Ss(t));for(let e of t)e.dispose()}';
const A=source.replace(block(source),old),B=source;
const owner=s=>extract(s,'var Prt=4.57','var E0=');
const merge=s=>extract(s,'function Ss(e,t=!1)','function ws(');
const q=s=>extract(s,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713');
const stockMaterial=s=>extract(s,'function B(e,t,n=!1,r=!1)','function zs(');
const sourceFootprints=JSON.parse(readFileSync(new URL('../base/assets/footprints.json',import.meta.url),'utf8'));
const mapped=sourceFootprints.find(x=>x.id==='0edad9f6-ede5-4196-b738-32da904c33a6');
assert(mapped?.points?.length>3);
const colors=[10392961,8354154,9734517],sha=v=>createHash('sha256').update(v).digest('hex');
const plain=v=>JSON.parse(JSON.stringify(v));
let canvas;try{canvas=createRequire(import.meta.url)('@napi-rs/canvas').createCanvas}catch{}
const geometry=g=>({uuid:g.uuid,groups:g.groups,drawRange:[g.drawRange.start,g.drawRange.count],
  attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,{n:a.count,itemSize:a.itemSize,type:a.array.constructor.name,
    normalized:a.normalized,sha:sha(a.array)}])),index:g.index&&{n:g.index.count,type:g.index.array.constructor.name,sha:sha(g.index.array)}});
function material(m){
 const map=m.map,c=map?.image;
 const pixels=c?.getContext?.('2d').getImageData(0,0,c.width,c.height).data;
 return {uuid:m.uuid,type:m.type,color:m.color?.toArray(),side:m.side,transparent:m.transparent,opacity:m.opacity,
   roughness:m.roughness,metalness:m.metalness,depthWrite:m.depthWrite,depthTest:m.depthTest,alphaTest:m.alphaTest,
   defines:m.defines,map:map&&{uuid:map.uuid,space:map.colorSpace,size:[c.width,c.height],pixels:sha(pixels)}};
}
function run(text,seed,ground,full){
 const save=Math.random;let calls=0,state=seed;
 Math.random=()=>{calls++;state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
 try{
  const O7=new T.BoxGeometry(1,1,1),j7=new T.Object3D(),M7=new Map(),U=new T.Group(),W=new Map(),A7=new T.CircleGeometry(.5,16);
  const poly=[],outlines=[],solids=[],storefronts=[],retail=[];
  const context={Math,O7,j7,M7,K:ground,U,W,S7:200,C7:-46,
    P:T.Color,ri:T.InstancedMesh,Oa:T.MeshLambertMaterial,L:T.MeshStandardMaterial,Ea:T.MeshPhysicalMaterial,
    Dr:T.MeshBasicMaterial,_r:T.BufferGeometry,or:T.BufferAttribute,Gi:T.Shape,da:T.ExtrudeGeometry,
    ma:T.PlaneGeometry,xi:T.BoxGeometry,Ci:T.CylinderGeometry,Si:T.CircleGeometry,I:T.Mesh,
    yi:T.CanvasTexture,Ke:T.SRGBColorSpace,cityFinish,oufengCArch:{},Dbt:{},Wd:{},__mzTHREE:T,
    document:{createElement(type){assert.equal(type,'canvas');return canvas(1,1)}},
    __mzRetail:{register(...a){retail.push(plain(a))}}};
  let code=owner(text);
  if(!full){ // The same original roof/tower tail, no untested Canvas or shop mock.
   const i=code.indexOf('t(e,12.9,Rrt'),j=code.indexOf('let S=new Ci(.5,.5,1,24)');
   assert(i>0&&j>i);
   const pair=extract(code,'g(9.566,14.92,-8.72','t(Hrt,');
   assert(pair.endsWith(','));code=code.slice(0,i)+pair.slice(0,-1)+';'+code.slice(j);
  }
  const api=vm.runInNewContext([merge(text),q(text),extract(text,'function Rs(','function aae('),stockMaterial(text),
    extract(text,'function W7(','function Mbt('),code,'({q,kbt,Krt,W7})'].join('\n'),context);
  api.Krt(mapped.points,(...a)=>poly.push(plain(a)),api.q,api.W7,outlines,solids,ground,A7,
    (...a)=>storefronts.push(plain(a)),U);
  const pending=[...M7.values()];
  assert(pending.every(x=>x.g!==context.Dbt&&x.g!==context.Wd&&!x.g.userData.bridgeSurface));
  const target=colors.map(c=>{const rows=pending.filter(x=>x.items.length===1&&x.items[0][1].getHex()===c);assert.equal(rows.length,1);return rows[0].g});
  api.kbt();assert.equal(M7.size,0);
  U.updateMatrixWorld(true);
  const rows=U.children.map(m=>({uuid:m.uuid,matrix:m.matrixWorld.toArray(),castShadow:m.castShadow,receiveShadow:m.receiveShadow,
    count:m.count,instanceMatrix:m.instanceMatrix&&sha(m.instanceMatrix.array),
    instanceColor:m.instanceColor&&sha(m.instanceColor.array),anchor:plain(W.get(m)??null),data:plain(m.userData),
    material:material(m.material),geometry:geometry(m.geometry),target:target.indexOf(m.geometry)}));
  const rng={calls,next:Math.random(),nextUUID:new T.BoxGeometry(1,1,1).uuid};
  return {rows,target,poly,outlines:plain(outlines),solids:plain(solids),storefronts,retail,rng};
 }finally{Math.random=save}
}
function prefix(a,b){assert.equal(a.constructor.name,b.constructor.name);assert.deepEqual(b.slice(0,a.length),a)}
function compare(seed,grade,full){
 const a=run(A,seed,grade,full),b=run(B,seed,grade,full);
 for(const key of ['poly','outlines','solids','storefronts','retail','rng'])assert.deepEqual(b[key],a[key],key);
 assert.equal(b.rows.length,a.rows.length);
 assert.deepEqual(b.rows.map(v=>v.target<0?v:{...v,geometry:{uuid:v.geometry.uuid,groups:v.geometry.groups,drawRange:v.geometry.drawRange}}),
   a.rows.map(v=>v.target<0?v:{...v,geometry:{uuid:v.geometry.uuid,groups:v.geometry.groups,drawRange:v.geometry.drawRange}}));
 let bytes=0,tris=0;
 for(let id=0;id<3;id++){
  const og=a.target[id],ng=b.target[id],oldBoxes=[4,8,32][id],newBoxes=[4,16,60][id];
  assert.equal(og.attributes.position.count,oldBoxes*24);assert.equal(ng.attributes.position.count,newBoxes*24);
  assert.equal(og.index.count,oldBoxes*36);assert.equal(ng.index.count,newBoxes*36);
  assert.deepEqual(Object.keys(ng.attributes),['position','normal','uv']);
  for(const key of Object.keys(og.attributes)){
   const x=og.attributes[key],y=ng.attributes[key];prefix(x.array,y.array);
   assert.equal(y.count,newBoxes*24);assert.equal(y.itemSize,x.itemSize);assert.equal(y.normalized,x.normalized);
   bytes+=y.array.byteLength-x.array.byteLength;
  }
  prefix(og.index.array,ng.index.array);bytes+=ng.index.array.byteLength-og.index.array.byteLength;
  tris+=(ng.index.count-og.index.count)/3;
  let added=0;
  for(let blade=0;blade<4;blade++){
   const t=.49+blade*Math.PI/2,n=Math.cos(t),r=Math.sin(t);
   const copies=id===0?[]:id===1?[-1,1].map((side,j)=>[blade*2+j,side*r*.17,-side*n*.17]):
      Array.from({length:7},(_,j)=>[blade*8+j,n*.23,r*.23]);
   for(const [from,dx,dy] of copies){
    const to=oldBoxes+added++;
    for(const [key,x] of Object.entries(og.attributes)){
     const y=ng.attributes[key],n=x.itemSize*24,part=x.array.slice(from*n,(from+1)*n);
     if(key==='position')for(let i=0;i<part.length;i+=3){part[i]+=dx;part[i+1]+=dy}
     assert.deepEqual(y.array.slice(to*n,(to+1)*n),part,key+' exact same stock part shifted in frame');
    }
    const ind=og.index.array.slice(from*36,(from+1)*36).map(x=>x+(to-from)*24);
    assert.deepEqual(ng.index.array.slice(to*36,(to+1)*36),ind);
   }
  }
  assert.equal(added,newBoxes-oldBoxes);assert(Math.max(...ng.index.array)<ng.attributes.position.count);
 }
 assert.equal(bytes,30240);assert.equal(tris,432);
 console.log('actual Krt windmill grid',JSON.stringify({seed,full,meshes:a.rows.length,oldBoxes:44,newBoxes:80,triangleDelta:tris,attributeBytesDelta:bytes,randomCalls:a.rng.calls,rawPolygonCalls:a.poly.length,solids:a.solids.length,originalNameCanvases:a.rows.filter(v=>v.material.map).length}));
}
test('only D03 original local blade block is replaced; real original caller and footprint remain',()=>{
 assert.notEqual(block(B),old);assert(B.includes('Krt(e,X,q,W7,Z,G,K,A7,n,U)'));
 assert.equal(owner(B).replace(block(B),old),owner(A));assert.equal(mapped.points.length,9);
});
for(const [seed,grade] of [[18763,()=>0],[41226,(x,z)=>x*.013+z*.009]]){
 test('real Krt roof/tower stock geometry and other parts equal; appended open grid seed '+seed,()=>compare(seed,grade,false));
 test('real full Krt and Brt with actual Native Canvas, registrations and non-target state seed '+seed,{skip:!canvas},()=>compare(seed,grade,true));
}
