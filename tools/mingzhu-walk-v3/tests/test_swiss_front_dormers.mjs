import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {cityFinish} from '../src/rendering/city-surfaces.js';

const text=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const cut=(s,a,b)=>{const p=s.indexOf(a),q=s.indexOf(b,p+a.length);assert(p>=0&&q>p,a);return s.slice(p,q)};
const old='if(e%3!=1)_(n,33.440000000000005,-.79,1.82,2.55,2.58,C,f),_(n,33.040000000000006,.435,.63,.66,.17,5860213);else{';
const revised='if(e%3!=1){_(n,33.440000000000005,-.79,1.82,2.55,2.58,C,f),_(n,33.040000000000006,.435,.63,.66,.17,5860213);if(t===1)_(n,33.95,.515,.75,1.12,.04,5860213,f)}else{';
assert.equal(text.split(revised).length,2);
const oldText=text.replace(revised,old);
const district=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url),'utf8'));
const rows=district.features.filter(e=>e[0]==='building'&&e[1]==='479459762');
assert.equal(rows.length,1);
let canvas;try{canvas=createRequire(import.meta.url)('@napi-rs/canvas').createCanvas}catch{}
const sha=x=>createHash('sha256').update(x).digest('hex');
const arr=a=>Array.from(a);
function state(obj){
 const g=obj.geometry,m=obj.material,im=obj.instanceMatrix,ic=obj.instanceColor;
 return {uuid:obj.uuid,world:obj.matrixWorld.toArray(),count:obj.count,shadow:[obj.castShadow,obj.receiveShadow],detail:obj.userData.facadeDetail??null,
  geom:{uuid:g.uuid,attributes:Object.entries(g.attributes).map(([k,v])=>[k,v.count,v.itemSize,sha(v.array)]),index:g.index&&sha(g.index.array)},
  mat:{uuid:m.uuid,type:m.type,color:m.color?.toArray(),map:m.map&&[m.map.uuid,m.map.source.uuid,sha(m.map.image.getContext('2d').getImageData(0,0,m.map.image.width,m.map.image.height).data)],side:m.side,roughness:m.roughness,transparent:m.transparent},
  im:im&&arr(im.array),ic:ic&&arr(ic.array)};
}
const target=a=>a[3]===.75&&a[4]===1.12&&a[5]===.04&&a[6]===5860213;
function run(src,seed,K){
 const rnd=Math.random;
 let r=seed,draws=0;Math.random=()=>{draws++;r=(Math.imul(r,1664525)+1013904223)>>>0;return r/2**32};
 try{
  const O7=new T.BoxGeometry(),A7=new T.CircleGeometry(.5,16),U=new T.Group(),M7=new Map(),j7=new T.Object3D(),W=new Map();
  const context={T,Math,K,O7,A7,U,M7,j7,W,P:T.Color,I:T.Mesh,L:T.MeshStandardMaterial,Dr:T.MeshBasicMaterial,Oa:T.MeshLambertMaterial,ri:T.InstancedMesh,
   Gi:T.Shape,ga:T.ShapeGeometry,da:T.ExtrudeGeometry,wi:T.ConeGeometry,M:T.Vector2,_r:T.BufferGeometry,F:T.Float32BufferAttribute,ma:T.PlaneGeometry,xi:T.BoxGeometry,yi:T.CanvasTexture,Ke:T.SRGBColorSpace,
   cityFinish,z:cityFinish,oufengCArch:{},Dbt:{},Wd:{},S7:0,C7:0,__mzTHREE:T,document:{createElement(n){assert.equal(n,'canvas');return canvas(1,1)}}};
  const js=['var '+cut(src,'FL=([e,t])=>[15+e*260/380','function YL('),cut(src,'function YL(','var wVe='),cut(src,'function B(e,t,n=!1,r=!1)','function zs('),cut(src,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713'),cut(src,'function Rs(','function aae('),cut(src,'function W7(','function Mbt('),'return {CVe,q,kbt,W7}'].join('\n');
  const api=new Function(...Object.keys(context),js)(...Object.values(context));
  const calls=[],poly=[],register=[],collision=[],signs=[],geos=new Map();
  const normalized=g=>{if(!g||g===O7)return 'stock-box';if(!geos.has(g))geos.set(g,geos.size);return geos.get(g)};
  assert(api.CVe(rows[0][1],rows[0][5],U,(...a)=>poly.push(a),(...a)=>{calls.push([...a.slice(0,8),normalized(a[8]),...a.slice(9)]);api.q(...a)},(...a)=>{signs.push(a);return api.W7(...a)},register,K,collision,A7,W));
  const f=Object.entries([...geos]).find(([,v])=>v[1]===calls.find(a=>a[3]===1.82&&a[4]===2.55&&a[5]===2.58)[8])[1][0];
  const batches=[...M7.values()].map(g=>({geometry:g.g.uuid,stock:g.g===f,detail:g.detail,count:g.items.length,tri:(g.g.index?.count??g.g.attributes.position.count)/3}));
  api.kbt();U.updateMatrixWorld(true);
  const meshes=U.children.map(state),stock=meshes.findIndex(x=>x.geom.uuid===f.uuid),frows=calls.filter(a=>a[8]===calls.find(a=>a[3]===1.82&&a[4]===2.55&&a[5]===2.58)[8]);
  const result={calls,poly,register,collision,signs,batches,stock,frows,meshes,draws,next:Math.random(),base:K(137.6,218)};
  for(const o of U.children){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}
  return result;
 }finally{Math.random=rnd}
}
test('single front-facing branch, retains the stock white frame, lower rectangle and old skylight branch',()=>{
 assert.equal(text.replace(revised,old),oldText);
 assert(text.includes('k(LL,1),k(RL,-1)'));
 assert(revised.includes('if(t===1)'));
});
for(const [seed,K] of [[41226,()=>0],[18763,(x,z)=>x*.003+z*.002]])test('full mapped CVe real stock q and unchanged rear + original structure: '+seed,{skip:!canvas},()=>{
 const a=run(oldText,seed,K),b=run(text,seed,K);
 assert.equal(a.calls.length,2023);assert.equal(b.calls.length,2046);
 assert.deepEqual(b.calls.filter(x=>!target(x)),a.calls);
 const inserted=b.calls.filter(target);assert.equal(inserted.length,23);
 const dormers=a.calls.filter(x=>x[3]===1.82&&x[4]===2.55&&x[5]===2.58&&x[6]===15262162);
 assert.equal(dormers.length,45);
 for(let j=0;j<23;j++){
  const x=dormers[j],y=inserted[j],yaw=x[7],dx=y[0]-x[0],dz=y[2]-x[2];
  assert.equal(y[8],x[8]);assert.equal(y[7],yaw);
  assert(Math.abs(dx*Math.sin(yaw)+dz*Math.cos(yaw)-1.305)<1e-8);
  assert(Math.abs(y[1]+K(y[0],y[2])-a.base-33.95)<1e-8);
 }
 for(const k of ['poly','register','collision','signs','draws','next','base'])assert.deepEqual(a[k],b[k],k);
 assert.equal(a.stock,b.stock);assert.equal(a.frows.length,47);assert.equal(b.frows.length,70);
 const stock=a.stock,x=a.meshes[stock],y=b.meshes[stock];
 assert.equal(x.count,47);assert.equal(y.count,70);assert.equal(x.mat.type,'MeshLambertMaterial');
 assert.equal(a.batches.find(v=>v.stock).tri,8);
 const keep=b.frows.map((v,i)=>target(v)?-1:i).filter(i=>i>=0);
 assert.deepEqual(keep.flatMap(i=>y.im.slice(i*16,i*16+16)),x.im);
 assert.deepEqual(keep.flatMap(i=>y.ic.slice(i*3,i*3+3)),x.ic);
 const colors=new T.Color(5860213).toArray().map(Math.fround);
 for(let i=0;i<b.frows.length;i++)if(target(b.frows[i]))assert.deepEqual(y.ic.slice(i*3,i*3+3),colors);
 assert.deepEqual(y,{...x,count:y.count,im:y.im,ic:y.ic});
 assert.deepEqual(b.meshes.filter((_,i)=>i!==stock),a.meshes.filter((_,i)=>i!==stock));
 assert.deepEqual(b.batches,a.batches.map(v=>v.stock?{...v,count:70}:v));
});
