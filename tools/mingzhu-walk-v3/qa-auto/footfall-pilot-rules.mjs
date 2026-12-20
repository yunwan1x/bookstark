import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {footfallRoutes,footfallPose,pilotFootfall} from '../src/traffic/footfall-pilot.js';

const places={metro:[316.8,253.2,-2.99],metroA:[445.68,253,2.04],
  zhengdaSouthPaving:[24,-290],zhengdaGateOneApron:[84,-323]};
const flat=()=>0, clear=()=>true;
const raw=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url)));
const layout=roadLayout(raw.features,raw.roadDetails,(type,tags)=>+tags.width||+tags.lanes*3.25||
 ({motorway:11,trunk:10.5,primary:9,secondary:8,tertiary:7,residential:5.5}[type]??4.5));
const mapClear=(x,z)=>layout.free(x,z,.12);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
test('no invented mall/metro entrances; blacklists cut the full footprint and do not bridge a road',()=>{
 const empty=footfallRoutes({},clear,flat);
 assert.ok(empty.length>0&&empty.every(r=>!r.id.startsWith('mall-')&&!r.id.startsWith('metro')));
 assert.deepEqual(footfallRoutes(places,()=>false,flat),[]);
 const cut=footfallRoutes(places,(x,z)=>x<265||x>272,flat);
 for(const r of cut)for(let s=0;s<r.perimeter;s+=.15){
   const {x}=footfallPose(r,0,s/r.speed);
   assert.ok(x<=265||x>=272,r.id+' crossed vetoed area');
 }
});
test('surface map and time sweep: no bodies in lanes/buildings and no blocked station thresholds',()=>{
 const routes=footfallRoutes(places,mapClear,flat);
 assert.ok(routes.length>=17);
 const kinds=new Set(routes.map(r=>r.group));
 assert.ok(['地铁口','繁华大道','欧风街','正大广场'].every(k=>kinds.has(k)));
 for(const r of routes)for(let s=0;s<r.perimeter;s+=.21){
   const p=footfallPose(r,0,s/r.speed);
   assert.ok(mapClear(p.x,p.z),r.id+' off sidewalk');
   for(const key of ['metro','metroA','zhengdaGateOneApron']){
     const [x,z]=places[key];assert.ok(Math.hypot(p.x-x,p.z-z)>1.40);
   }
 }
});
test('two-sided flow is continuous through reversals, stays spaced, and returns to same absolute-time position',()=>{
 for(const r of footfallRoutes(places,clear,flat)){
   const dur=r.perimeter/r.speed;
   for(let j=0;j<220;j++){
     const t=dur*j/219,people=Array.from({length:r.count},(_,i)=>footfallPose(r,i,t));
     for(let i=0;i<people.length;i++){
       const p=people[i],q=footfallPose(r,i,t+.02);
       assert.ok(dist(q,p)<=r.speed*.020001);
       const dyaw=Math.atan2(Math.sin(q.yaw-p.yaw),Math.cos(q.yaw-p.yaw));
       assert.ok(Math.abs(dyaw)<.05,r.id+' visible pivot discontinuity');
       assert.ok(dist(p,footfallPose(r,i,t+dur))<1e-9);
       for(let k=0;k<i;k++)assert.ok(dist(p,people[k])>1,r.id+' overlapping residents');
     }
   }
 }
});
test('pooled actors, limits, cold street/indoor/map states and street position after a return',()=>{
 class Group{
   constructor(){this.children=[];this.visible=true;this.userData={};this.position={set:(x,y,z)=>this.p={x,y,z}};}
   add(g){this.children.push(g);}
 }
 let count=0,faces=0;
 const sim=pilotFootfall({T:{Group},camera:{},streetActor(){count++;const a=new Group();a.userData.face=()=>faces++;return a;}},
   new Group(),places,mapClear,flat);
 function check(x,z,t,hidden=false,smooth=false){
   const first=faces;sim.update(x,z,t,hidden,smooth);
   const visible=sim.root.children.filter(a=>a.visible);
   assert.equal(sim.stats.visible,visible.length);
   assert.ok(visible.length<=(smooth?10:16));
   assert.equal(faces-first,visible.length);
   assert.equal(sim.root.visible,!!visible.length);
   assert.equal(new Set(visible.map(a=>a.userData.footfallId)).size,visible.length);
   return new Map(visible.map(a=>[a.userData.footfallId,a.p]));
 }
 assert.equal(check(9000,9000,0).size,0);assert.equal(count,0);
 const a=check(294,245,23);assert.ok(a.size>=6);
 assert.equal(check(294,245,23,true).size,0);
 const b=check(294,245,23);for(const [id,p] of a)assert.deepEqual(b.get(id),p);
 for(let k=0;k<50;k++)for(const r of sim.routes)check(r.x,r.z,k*2.1,false,k%2===0);
 assert.ok(count<=16,'pooled rigs must not grow on every walk');
});
