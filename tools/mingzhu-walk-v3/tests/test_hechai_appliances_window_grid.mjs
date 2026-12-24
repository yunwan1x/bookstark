import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const src=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const start=src.indexOf('var IK=-Math.atan2(.1,1)'),end=src.indexOf('var VK=',start);
const owner=src.slice(start,end);
const newSection=/for\(let e=-55;e<-37;e\+=2\.5\)\{\n      f\(2\.35,e,1\.96,\.2,3\.45,2\.33,5008752\),f\(2\.19,e-1\.12,1\.92,\.075,3\.5,\.058,10856347\);\n      \/\/ The museum[\s\S]*?\n    }/;
assert.ok(newSection.test(owner));
const old=owner.replace(newSection,'for(let e=-55;e<-37;e+=2.5)f(2.35,e,1.96,.2,3.45,2.33,5008752),f(2.19,e-1.12,1.92,.075,3.5,.058,10856347);');
const qBegin=src.indexOf('function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)'),qEnd=src.indexOf('function kbt()',qBegin);
const qSource=src.slice(qBegin,qEnd);
assert.ok(start>=0&&end>start&&qBegin>=0&&qEnd>qBegin);
const district=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url),'utf8'));
const features=['623042132','623042133'].map(id=>district.features.find(x=>x[0]==='building'&&x[1]===id));
assert.ok(features.every(f=>f?.[5]?.length>10));
const plain=x=>JSON.parse(JSON.stringify(x));
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);
const iron=0x30393a;
function build(text,feature,ground){
 const K=ground,O7=new T.BoxGeometry(1,1,1),oufengCArch=new T.BufferGeometry(),M7=new Map(),j7=new T.Object3D();
 const ctx={Math,Gi:T.Shape,ga:T.ShapeGeometry,da:T.ExtrudeGeometry,P:T.Color,O7,oufengCArch,M7,j7,K};
 const {gQe,q,zK,BK,pQe}=vm.runInNewContext(text+'\n'+qSource+'\n({gQe,q,zK,BK,pQe})',ctx);
 const rows=[],pavement=[],signs=[],collision=[],shapes=new WeakMap();
 const shape=(g)=>{
  if(!shapes.has(g)){
   const hash=createHash('sha256');
   for(const [name,attr] of Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b))){hash.update(name);hash.update(Buffer.from(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength))}
   const idx=g.index?.array;if(idx)hash.update(Buffer.from(idx.buffer,idx.byteOffset,idx.byteLength));
   shapes.set(g,g.type+':'+hash.digest('hex'));
  }
  return shapes.get(g);
 };
 const box=(...v)=>{
  q(...v);const [x,y,z,w,h,d,color,yaw=0,g=O7,rx=0]=v;
  const detail=(g===O7||g===oufengCArch)&&y>5.5&&Math.min(w,h,d)<.28&&Math.max(w,h,d)<7.5;
  const size=detail?144:360,key=[Math.floor(x/size),Math.floor(z/size),g.uuid,+detail].join(':');
  const bucket=M7.get(key);assert.ok(bucket);const [m,c]=bucket.items.at(-1);
  rows.push({args:plain([x,y,z,w,h,d,color,yaw,shape(g),rx]),stock:g===O7,matrix:m.toArray(),color:c.toArray()});
 };
 gQe(feature[1],feature[5],(...v)=>pavement.push(plain(v)),box,(...v)=>signs.push(plain(v)),collision,ground);
 const d=ground(...zK(feature[1]==='623042132'?39:-58,27));
 return {rows,pavement,signs,collision:plain(collision),poses:plain(pQe),datum:d,BK,groups:M7.size};
}
const grounds=[()=>0,(x,z)=>.013*(x-1650)+.008*(z+2240)];
for(const [g,ground] of grounds.entries()){
 const A=build(old,features[0],ground),B=build(owner,features[0],ground),added=B.rows.filter(r=>r.args[6]===iron);
 test(`actual source and Three geometry / terrain ${g}: only forty slim profiles in eight original east hall bays, all old entries/roof/glass/canopy/collision unchanged`,()=>{
  assert.equal(added.length,40);assert.equal(A.rows.filter(r=>r.args[6]===5008752).length,8);assert.ok(A.rows.every(r=>r.args[6]!==iron));
  assert.deepEqual(B.rows.filter(r=>r.args[6]!==iron),A.rows,'byte-equivalent old geometry, matrices, material values');
  for(const key of ['pavement','signs','collision','poses'])assert.deepEqual(B[key],A[key]);
  assert.equal(B.collision.length,4,'original canopy pillars only');
  assert.ok(B.signs.some(r=>r[0]==='合肥家电故事馆'));
  // The independent west museum is not a host of this local adjustment.
  const C=build(old,features[1],ground),D=build(owner,features[1],ground);
  for(const key of ['rows','pavement','signs','collision','poses'])assert.deepEqual(D[key],C[key]);
  assert.equal(B.groups,A.groups,'original stock box material batch is reused');
 });
 test(`real q matrices / terrain ${g}: every inner profile fits the existing glass/front-frame envelope and stays behind the untouched name plane`,()=>{
  const glass=A.rows.filter(r=>r.args[6]===5008752);const centers=glass.map(r=>B.BK([r.args[0],r.args[2]])[1]);
  const oldName=A.signs.find(r=>r[0]==='合肥家电故事馆'),nameLocal=B.BK([oldName[1],oldName[3]]);
  near(nameLocal[0],2.12);
  for(const p of added){
   assert.ok(p.stock);
   const a=p.args,[x,z]=B.BK([a[0],a[2]]);
   const center=centers.reduce((v,w)=>Math.abs(w-z)<Math.abs(v-z)?w:v,centers[0]);
   assert.ok(Math.abs(z-center)<.4);
   const m=new T.Matrix4().fromArray(p.matrix);let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;
   for(const u of[-.5,.5])for(const v of[-.5,.5])for(const w of[-.5,.5]){
    const pos=new T.Vector3(u,v,w).applyMatrix4(m),[localX,localZ]=B.BK([pos.x,pos.z]),localY=pos.y-B.datum;
    minX=Math.min(minX,localX);maxX=Math.max(maxX,localX);minY=Math.min(minY,localY);maxY=Math.max(maxY,localY);minZ=Math.min(minZ,localZ);maxZ=Math.max(maxZ,localZ);
   }
   assert.ok(minX>2.1525&&minX>nameLocal[0]+.06,'behind the deep old edge and front of its glass');
   near(maxX,2.25);
   assert.ok(minY>.235&&maxY<3.685&&minZ>center-1.165&&maxZ<center+1.165);
   near(x,a[4]>1?2.2195:2.227);
   assert.ok(a[3]<.075&&Math.min(a[4],a[5])<=.052,'thinner than original edge profiles');
  }
  for(const center of centers){
   const members=added.filter(r=>Math.abs(B.BK([r.args[0],r.args[2]])[1]-center)<.4);
   assert.equal(members.length,5);assert.equal(members.filter(r=>r.args[4]>1).length,2);assert.equal(members.filter(r=>r.args[4]<1).length,3);
  }
  const walk=readFileSync(new URL('../src/landmarks/hechai-walk.js',import.meta.url),'utf8'),venues=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
  assert.match(walk,/hechaiAppliances:\[1649\.1,-2207\.8,1\.466\]/);
  assert.match(walk,/freestandingName\(k,group,Q,\.69,R,yaw,'合肥家电故事馆'\)/);
  assert.match(venues,/\['hechaiAppliances','合肥家电故事馆'/);
 });
}
