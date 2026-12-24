import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const start=source.indexOf('var tdt={roofs:'),end=source.indexOf('var cdt=',start);
const entry=source.slice(start,end);
const added=/\n    \/\/ The 2019-07-19 campus gallery, work 41[\s\S]*?\n    }\n    /;
assert.ok(added.test(entry));
const old=entry.replace(added,'');
const qStart=source.indexOf('function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)'),qEnd=source.indexOf('function kbt()',qStart);
assert.ok(qStart>=0&&qEnd>qStart);
const qSource=source.slice(qStart,qEnd);
assert.match(source,/O7=new xi\(1,1,1\)/);
assert.match(source,/sdt\(U,X,q,Z,G,Pl,K\)/);
const normalize=v=>JSON.parse(JSON.stringify(v));
function canvas(){
 const o={width:0,height:0,words:[]};
 o.getContext=()=>({fillText(text,x,y){o.words.push([text,x,y,this.font,this.fillStyle]);}});
 return o;
}
function build(text,K){
 const root=new T.Group(),O7=new T.BoxGeometry(1,1,1),oufengCArch=new T.BufferGeometry(),M7=new Map(),j7=new T.Object3D();
 const result={root,rows:[],pavement:[],slots:[],walls:[],barriers:[],levels:[],trees:[],buckets:[]};
 const {sdt,q,idt,adt}=vm.runInNewContext(text+'\n'+qSource+'\n({sdt,q,idt,adt})',{
  yn:T.Group,yi:T.CanvasTexture,Ke:T.SRGBColorSpace,I:T.Mesh,ma:T.PlaneGeometry,Dr:T.MeshBasicMaterial,
  document:{createElement:canvas},R:(...v)=>result.slots.push(v),O7,oufengCArch,M7,j7,K,P:T.Color
 });
 function box(...v){
  q(...v); // actual production box batch, not parallel implementation
  const [x,y,z,w,h,d,color,yaw=0,g=O7,rx=0]=v;
  const detail=(g===O7||g===oufengCArch)&&y>5.5&&Math.min(w,h,d)<.28&&Math.max(w,h,d)<7.5;
  const size=detail?144:360,key=[Math.floor(x/size),Math.floor(z/size),g.uuid,+detail].join(':');
  const bucket=M7.get(key);assert.ok(bucket);
  const [matrix,paint]=bucket.items.at(-1);
  result.rows.push({args:normalize(v),matrix:matrix.toArray(),color:paint.getHex(),detail,batch:[bucket.gx,bucket.gz],stock:bucket.g===O7});
 }
 result.trees=sdt(root,(...v)=>result.pavement.push(v),box,result.walls,result.barriers,(...v)=>result.levels.push(v),K);
 result.poses=normalize([idt,adt]);
 result.buckets=[...M7.values()].map(v=>({x:v.gx,z:v.gz,shape:v.g===O7,detail:v.detail,count:v.items.length}));
 return result;
}
const K=(x,z)=>.005*(x-1430.18)+.003*(z-92);
const a=build(old,K),b=build(entry,K);
const nearX=1430.18,farX=1430.4,lo=84.55,hi=100.1,rise=3.73,grade=Math.atan2(rise,hi-lo);
const tone=0xd9a43b;
const panels=b.rows.filter(r=>r.color===tone);
const equal=(x,y)=>assert.deepEqual(normalize(x),normalize(y));
const matrix=r=>new T.Matrix4().fromArray(r.matrix);
const near=(x,y,t=1e-7)=>assert.ok(Math.abs(x-y)<t,`${x} vs ${y}`);

test('one near flight receives only two thin ochre stock box instances; every old step, landing, guard, sign, building, path and far flight stays exactly registered',()=>{
 assert.equal(panels.length,2);
 assert.equal(b.rows.length,a.rows.length+2);
 assert.ok(!a.rows.some(r=>r.color===tone));
 equal(b.rows.filter(r=>r.color!==tone),a.rows);
 for(const k of ['pavement','slots','walls','barriers','levels','trees','poses'])equal(b[k],a[k]);
 assert.equal(b.poses[0][0],1440.9);assert.equal(b.poses[0][1],108.4);
 assert.deepEqual(b.poses[1],[1372.8,151.3,2.93]);
 assert.equal(b.levels.length,40,'19 original step registrations and landing per flight');
 for(const x of [nearX,farX]){
  const levels=b.levels.filter(v=>v[0].x===x);
  assert.equal(levels.length,20);
  for(let i=0;i<19;i++)near(levels[i][0].rise,rise*(i+1)/19);
  assert.equal(levels[19][0].rise,rise);
 }
 assert.equal(a.buckets.length,b.buckets.length,'same stock tile/material/geometry grouping');
 assert.equal(b.buckets.reduce((sum,r)=>sum+r.count,0),a.buckets.reduce((sum,r)=>sum+r.count,0)+2);
 const shape=m=>({name:m.name,pos:m.position.toArray(),rot:m.rotation.toArray(),words:m.material.map.image.words,vertices:Array.from(m.geometry.attributes.position.array),index:Array.from(m.geometry.index.array)});
 assert.equal(a.root.children[0].children.length,1);
 equal(a.root.children[0].children.map(shape),b.root.children[0].children.map(shape));
 const venues=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
 assert.match(venues,/\['publishingLibraryArcade','新闻出版学院图书馆'/);assert.doesNotMatch(venues,/\['publishingCentre'/);
});

test('real q model matrices keep the two sloped plates inside existing fence footprint, below its top and out of the usable tread clearance',()=>{
 for(const p of panels){
  const [x,,z,w,h,d,c,yaw,g,rx]=p.args,side=Math.sign(x-nearX);
  const guard=b.barriers.find(v=>Math.abs(v[0]-(nearX+side*1.7))<1e-7&&Math.abs(v[1]-(lo+hi)/2)<1e-7);
  assert.ok(guard);assert.ok(p.stock&&!p.detail&&g===null&&yaw===0&&c===tone);
  near(rx,grade);near(w,.12);near(h,.44);
  assert.ok(d>13&&d<Math.hypot(rise,hi-lo));
  const m=matrix(p),corners=[];
  for(const a of [-.5,.5])for(const b of [-.5,.5])for(const c of [-.5,.5])corners.push(new T.Vector3(a,b,c).applyMatrix4(m));
  for(const v of corners){
   assert.ok(Math.abs(v.x-guard[0])<guard[2]-1e-6,'within old side-guard footprint');
   assert.ok(v.z>lo&&v.z<hi,'within old flight, not landing nor approach');
   assert.ok(Math.abs(v.x-nearX)>1.606,'outside original usable inner guard edge');
   const y=v.y-K(v.x,v.z);assert.ok(y>0&&y<4.65,`relative height ${y}`);
  }
  // Sample along the actual upper and lower edges of each sloped plate.
  // They bracket the neighboring step top, rather than float, while the
  // width remains outside the already protected inner stair corridor.
  for(let k=0;k<=24;k++){
   const z=k/24-.5;
   const top=new T.Vector3(0,.5,z).applyMatrix4(m),bottom=new T.Vector3(0,-.5,z).applyMatrix4(m);
   const treads=b.levels.filter(v=>v[0].x===nearX);
   const treadAt=v=>treads.find(step=>v.z>=Math.min(step[0].z,step[1].z)&&v.z<=Math.max(step[0].z,step[1].z));
   const up=treadAt(top),down=treadAt(bottom);assert.ok(up&&down);
   assert.ok(Math.abs(top.y-K(top.x,top.z)-up[0].rise)<.29,'near the step profile');
   assert.ok(bottom.y-K(bottom.x,bottom.z)<down[0].rise,'side web below adjacent tread top');
  }
  // Any upright ray through the old center path must miss the side board.
  const gMesh=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({side:T.DoubleSide}));
  gMesh.matrixAutoUpdate=false;gMesh.matrix.copy(m);gMesh.updateMatrixWorld(true);
  for(const lateral of [-1.5,0,1.5])for(const z of [lo+2,(lo+hi)/2,hi-3])
   assert.equal(new T.Raycaster(new T.Vector3(nearX+lateral,8,z),new T.Vector3(0,-1,0)).intersectObject(gMesh).length,0);
 }
});
