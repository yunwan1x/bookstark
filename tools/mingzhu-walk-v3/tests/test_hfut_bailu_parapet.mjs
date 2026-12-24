import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const start=source.indexOf('var xae=`324985481`'),end=source.indexOf('var Lc=',start);
const entry=source.slice(start,end);
const helper=/\n    \/\/ HFUT 2025-09-16 gallery:[\s\S]*?\n    }\n    /;
assert.ok(helper.test(entry));
const original=entry.replace(helper,'').replace('bailuStonePanel(t,a);','');
const qStart=source.indexOf('function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)'),qEnd=source.indexOf('function kbt()',qStart);
const collisionStart=source.indexOf('var yKe=class'),collisionEnd=source.indexOf(',NH={',collisionStart);
const actualCollider=source.slice(collisionStart,collisionEnd)+';';
const core=source.slice(qStart,qEnd);
assert.ok(start>=0&&end>start&&collisionStart>=0&&collisionEnd>collisionStart&&qStart>=0&&qEnd>qStart);
assert.match(source,/r===`324985481`\)\{Tae\(p,U,q,O7,K,Pl,G7\);continue\}/);
assert.match(source,/r===`324985481`\)for\(let t of e\)t\.rise=wae\(t,e\[0\],e\.at\(-1\)\)/);
const raw=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url),'utf8')).features.find(x=>x[0]==='road'&&x[1]==='324985481');
assert.deepEqual(raw[5],[[-2292.5,1159.7],[-2344.1,1188.4]]);

const plain=x=>JSON.parse(JSON.stringify(x));
const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,`${a} versus ${b}`);
const meshShape=m=>({loc:m.position.toArray(),rot:m.rotation.toArray(),scale:m.scale.toArray(),flags:[m.castShadow,m.receiveShadow],mat:{color:m.material.color?.toArray(),roughness:m.material.roughness,side:m.material.side,vertexColors:m.material.vertexColors},index:m.geometry.index&&Array.from(m.geometry.index.array),attributes:Object.fromEntries(Object.entries(m.geometry.attributes).map(([k,v])=>[k,Array.from(v.array)]))});
function build(text,ground){
 const root=new T.Group(),O7=new T.BoxGeometry(1,1,1),oufengCArch=new T.BufferGeometry(),M7=new Map(),j7=new T.Object3D();
 const ctx={Math,It:T.MathUtils,P:T.Color,_r:T.BufferGeometry,F:T.Float32BufferAttribute,I:T.Mesh,L:T.MeshStandardMaterial,va:T.TorusGeometry,O7,oufengCArch,M7,j7,K:ground};
 const prod=vm.runInNewContext(text+'\n'+core+'\n'+actualCollider+'\n({Tae,Cae,wae,Pc,Fc,Ec,Dc,Oc,wc,Tc,Sae,q,yKe})',ctx);
 const {Tae,Cae,wae,Fc,Oc,wc,Tc,Sae,q,yKe}=prod;
 // Real repository road endpoints and production Cae/wae. Koe uses 2.5m
 // subdivision for this special bridge (Dl[324985481] has width/rise).
 const path=Cae(raw[5]),pts=[];
 for(let j=0;j<path.length;j++){
  if(j===0){pts.push({x:path[0][0],z:path[0][1],rise:0});continue}
  const a=path[j-1],b=path[j],N=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/2.5));
  for(let i=1;i<=N;i++)pts.push({x:a[0]+(b[0]-a[0])*i/N,z:a[1]+(b[1]-a[1])*i/N,rise:0});
 }
 for(const p of pts)p.rise=wae(p,pts[0],pts.at(-1));
 const rows=[],levels=[],calls=[],collider=new yKe();
 const box=(...v)=>{
  q(...v);const [x,y,z,w,h,d,color,yaw=0,g=O7,rx=0]=v; const detail=(g===O7||g===oufengCArch)&&y>5.5&&Math.min(w,h,d)<.28&&Math.max(w,h,d)<7.5;
  const size=detail?144:360,key=[Math.floor(x/size),Math.floor(z/size),g.uuid,+detail].join(':');
  const bucket=M7.get(key);assert.ok(bucket);const [m,c]=bucket.items.at(-1);
  rows.push({args:plain(v.map((a,i)=>i===8?(a===O7?'stock-box':a.type):a)),matrix:m.toArray(),color:c.toArray()});
 };
 const add=(...args)=>{calls.push(plain(args));collider.add(...args)};
 Tae(pts,root,box,O7,ground,(...v)=>levels.push(plain(v)),{add});
 return {root,rows,levels,calls,collision:plain([...collider.cells]),pts:plain(pts),pose:plain(Sae),wc,Tc,Oc,Fc};
}
const grounds=[()=>0,(x,z)=>.006*(x+2320)-.004*(z-1174)+.0003*(x+2320)**2];
for(const [index,ground] of grounds.entries()){
 const a=build(original,ground),b=build(entry,ground);
 test(`true bridge source / terrain ${index}: unchanged deck, ramps, arches, q rails, lights, lifebuoy, fixed pose and original collision`,()=>{
  assert.deepEqual(b.rows,a.rows,'all old q matrices and colors identical');
  assert.deepEqual(b.levels,a.levels,'all old road/step collision registration including grade exactly unchanged');
  assert.deepEqual(b.calls,a.calls);assert.equal(b.calls.length,44);assert.deepEqual(b.collision,a.collision,'real yKe collision prism vertices and triangle indices exactly unchanged');
  assert.deepEqual(b.pts,a.pts);assert.deepEqual(b.pose,a.pose);assert.equal(b.wc,3.6);assert.equal(b.Tc,2.85);
  assert.equal(b.root.children.length,a.root.children.length,'no new mesh/material/draw objects');
  const [ringOld,stoneOld,deckOld]=a.root.children,[ringNew,stoneNew,deckNew]=b.root.children;
  assert.deepEqual(meshShape(ringNew),meshShape(ringOld),'existing red lifesaving ring preserved');
  assert.deepEqual(meshShape(deckNew),meshShape(deckOld),'all walking surface geometry/color/normals identical');
  const x=meshShape(stoneOld),y=meshShape(stoneNew);
  for(const k of ['loc','rot','scale','flags','mat','index'])assert.deepEqual(y[k],x[k]);
  for(const k of ['position','color','normal'])assert.deepEqual(y.attributes[k].slice(0,x.attributes[k].length),x.attributes[k],'original arch buffer prefix identical');
  assert.equal(y.attributes.position.length-x.attributes.position.length,b.calls.length*36*3);
 });
 test(`true added Three vertices / terrain ${index}: every panel lies inside exact old collision endpoints, .21m width, height and original upper opening`,()=>{
  const old=a.root.children[1].geometry.attributes.position,newer=b.root.children[1].geometry.attributes.position;
  const first=old.count,tail=newer.count-first;
  assert.equal(tail,b.calls.length*36);assert.equal(tail/3,528);
  const col=new T.Color(13618112);
  for(const [num,[from,to,width,height]] of b.calls.entries()){
   assert.equal(width,.21);assert.equal(height,1.05);
   const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz);assert.ok(len>.001);
   const fromY=ground(from.x,from.z)+from.rise,toY=ground(to.x,to.z)+to.rise;
   let min=Infinity,max=-Infinity;
   for(let i=0;i<36;i++){
    const j=first+num*36+i,x=newer.getX(j),y=newer.getY(j),z=newer.getZ(j);
    const t=((x-from.x)*dx+(z-from.z)*dz)/(len*len),normal=((x-from.x)*dz-(z-from.z)*dx)/len;
    assert.ok(t>=-.00015&&t<=1.00015,`original ends: ${t}`);
    assert.ok(Math.abs(normal)<.105-0.02-1e-5,`inside collision width: ${normal}`);
    near(Math.abs(normal),.075,.00025);
    const local=y-T.MathUtils.lerp(fromY,toY,t);min=Math.min(min,local);max=Math.max(max,local);
    assert.ok(local>.299&&local<.571,'below existing upper rail opening');
    const collisionY=y-ground(x,z)-T.MathUtils.lerp(from.rise,to.rise,t);
    assert.ok(collisionY>.29&&collisionY<.59,'geometry inside true old relative collision vertical range');
    const colors=b.root.children[1].geometry.attributes.color;
    near(colors.getX(j),col.r);near(colors.getY(j),col.g);near(colors.getZ(j),col.b);
   }
   near(min,.30,.001);near(max,.57,.001);
  }
  // The panel is an exact subset of the existing collision strip and uses
  // the same two endpoints. The collision support and walkable deck remain
  // identical; no revised walk route or change to the old approach.
  const areas=b.levels.map(row=>row[2]);assert.ok(areas.every(w=>w===3.6));
 });
}
