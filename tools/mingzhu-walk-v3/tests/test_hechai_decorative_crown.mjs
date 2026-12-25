import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {cityFinish} from '../src/rendering/city-surfaces.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const extract=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j)};
const path=s=>extract(s,'let x=new Gi;x.moveTo(-8.02,4.66)','let[S,C]=bK(0,v-.066)');
const old='let x=new Gi;x.moveTo(-8.02,4.66),x.lineTo(8.02,4.66),x.lineTo(8.02,6.12),x.lineTo(.72,6.89),x.lineTo(.72,6.58),x.lineTo(-.73,6.58),x.lineTo(-.73,6.86),x.lineTo(-8.02,6.09),x.closePath();';
const revised='let x=new Gi;x.moveTo(-8.02,4.66),x.lineTo(8.02,4.66),x.lineTo(8.02,6.12),x.quadraticCurveTo(4.01,6.89,0,6.89),x.quadraticCurveTo(-4.01,6.89,-8.02,6.09),x.closePath();';
const B=source,A=B.replace(path(B),old);
assert.equal(path(B),revised);
const sha=x=>createHash('sha256').update(x).digest('hex'),plain=x=>JSON.parse(JSON.stringify(x));
const raw=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url),'utf8'));
const rows=raw.features.filter(f=>f[1]==='1500646361');assert.equal(rows.length,1);
let canvas;try{canvas=createRequire(import.meta.url)('@napi-rs/canvas').createCanvas}catch{}
const geometry=g=>({uuid:g.uuid,attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,{count:a.count,itemSize:a.itemSize,sha:sha(a.array)}])),
 index:g.index&&{count:g.index.count,sha:sha(g.index.array)},groups:g.groups,draw:[g.drawRange.start,g.drawRange.count]});
function material(m){
 const c=m.map?.image,pixels=c?.getContext?.('2d').getImageData(0,0,c.width,c.height).data;
 return {uuid:m.uuid,type:m.type,color:m.color?.toArray(),side:m.side,roughness:m.roughness,alphaTest:m.alphaTest,depthWrite:m.depthWrite,
  transparent:m.transparent,opacity:m.opacity,defines:m.defines,map:m.map&&{uuid:m.map.uuid,space:m.map.colorSpace,width:c.width,height:c.height,sha:sha(pixels)}};
}
function run(text,seed,ground,renderName){
 const native=Math.random;let count=0,random=seed;
 Math.random=()=>{count++;random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296};
 try{
  const O7=new T.BoxGeometry(1,1,1),j7=new T.Object3D(),M7=new Map(),U=new T.Group(),W=new Map();
  const polygons=[],nameArgs=[],register=[],lower=new Map(),upper=new Map();
  const ctx={Math,O7,j7,M7,K:ground,U,W,S7:1645,C7:-2308,P:T.Color,ri:T.InstancedMesh,Oa:T.MeshLambertMaterial,L:T.MeshStandardMaterial,
   Gi:T.Shape,ga:T.ShapeGeometry,I:T.Mesh,ma:T.PlaneGeometry,yi:T.CanvasTexture,Ke:T.SRGBColorSpace,Dr:T.MeshBasicMaterial,
   cityFinish,oufengCArch:{},Dbt:{},Wd:{},__mzTHREE:T,
   document:{createElement(n){assert.equal(n,'canvas');return canvas(1,1)}}};
  const api=vm.runInNewContext([extract(text,'var aK=1/Math.hypot(1,.1)','cK=[').replace(/,$/,';'),
   extract(text,'var GZe=`1500646361`','var DK='),extract(text,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713'),
   extract(text,'function Rs(','function aae('),extract(text,'function B(e,t,n=!1,r=!1)','function zs('),
   extract(text,'function W7(','function Mbt('),'({eQe,q,kbt,W7})'].join('\n'),ctx);
  const name=(...a)=>{nameArgs.push(plain(a));if(renderName)api.W7(...a)};
  api.eQe(rows[0][5],(...a)=>polygons.push(plain(a)),api.q,ground,name,register,upper,lower,U);
  assert([...M7.values()].every(x=>x.g!==ctx.Dbt&&x.g!==ctx.Wd&&!x.g.userData.bridgeSurface));
  const crown=U.children[0],logo=U.children.at(-1);assert(crown.isMesh&&logo.isMesh&&crown!==logo);
  api.kbt();U.updateMatrixWorld(true);
  const state=U.children.map(m=>({uuid:m.uuid,matrix:m.matrixWorld.toArray(),material:material(m.material),
   geometry:geometry(m.geometry),castShadow:m.castShadow,receiveShadow:m.receiveShadow,count:m.count,
   instanceMatrix:m.instanceMatrix&&sha(m.instanceMatrix.array),instanceColor:m.instanceColor&&sha(m.instanceColor.array),anchor:W.has(m)?Array.from(W.get(m)):null}));
  return {crown:crown.geometry,state,polygons,nameArgs,register:plain(register),lower:plain([...lower]),upper:plain([...upper]),rng:{count,next:Math.random(),nextUUID:new T.BoxGeometry().uuid}};
 }finally{Math.random=native}
}
function compare(seed,ground,renderName){
 const a=run(A,seed,ground,renderName),b=run(B,seed,ground,renderName);
 for(const k of ['polygons','nameArgs','register','lower','upper','rng'])assert.deepEqual(b[k],a[k],k);
 assert.equal(b.nameArgs.length,1);assert.equal(b.nameArgs[0][0],'合柴1972');
 assert.equal(a.state.length,b.state.length);
 assert.deepEqual(b.state.slice(1),a.state.slice(1));
 assert.deepEqual({...b.state[0],geometry:{uuid:b.state[0].geometry.uuid,groups:b.state[0].geometry.groups,draw:b.state[0].geometry.draw}},
   {...a.state[0],geometry:{uuid:a.state[0].geometry.uuid,groups:a.state[0].geometry.groups,draw:a.state[0].geometry.draw}});
 const ag=a.crown,bg=b.crown,p=bg.attributes.position;
 assert.equal(ag.attributes.position.count,8);assert.equal(ag.index.count,18);
 const outline=[];for(let i=0;i<p.count;i++)outline.push([p.getX(i),p.getY(i),p.getZ(i)]);
 assert.equal(p.count,27);assert.equal(bg.index.count,75);
 const near=(x,y)=>Math.abs(x-y)<1e-5;
 for(const [x,y] of [[-8.02,4.66],[8.02,4.66],[8.02,6.12],[-8.02,6.09],[0,6.89]])
  assert(outline.some(([u,v])=>near(x,u)&&near(y,v)),'original edge or fixed peak missing');
 for(const [x,y,z] of outline){
  assert(Math.abs(x)<=8.02001&&y>=4.65999&&y<=6.89001&&z===0);
  if(y>4.66001){
   const expected=6.89-(x>=0?.77:.80)*(x/8.02)**2;
   assert(near(y,expected),'actual curve vertex must be on the fixed join');
  }
 }
 for(let k=0;k<bg.index.count;k+=3){
  const [x,y]=outline[bg.index.getX(k)], [u,v]=outline[bg.index.getX(k+1)], [s,t]=outline[bg.index.getX(k+2)];
  assert(Math.abs((u-x)*(t-y)-(s-x)*(v-y))>1e-8,'no degenerate crown triangles');
 }
 const bytes=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)+g.index.array.byteLength;
 console.log('actual decorative crown',JSON.stringify({seed,realNameCanvas:renderName,originalMeshes:a.state.length,
  vertices:[ag.attributes.position.count,p.count],triangles:[ag.index.count/3,bg.index.count/3],bytesDelta:bytes(bg)-bytes(ag),unchangedRandomCalls:a.rng.count,
  polygonCalls:a.polygons.length,nameCalls:a.nameArgs.length}));
}
test('only the existing eQe decorative Shape path and no other original geometry or use code changes',()=>{
 assert(B.includes('eQe(l,X,q,K,W7,Z,J7,Y7,U)'));
 assert.equal(extract(A,'function eQe(','var DK='),extract(B,'function eQe(','var DK=').replace(revised,old));
});
for(const [seed,grade] of [[18763,()=>0],[41226,(x,z)=>x*.003+z*.002]]){
 test('real old and new eQe crown, adjacent state, original registration and RNG '+seed,()=>compare(seed,grade,false));
 test('real eQe and W7 Native original name raster preserved '+seed,{skip:!canvas},()=>compare(seed,grade,true));
}
