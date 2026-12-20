// Local source/geometry regression. Browser sightlines and native timings are a separate gate.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {hefeiNorthHsrPair} from '../src/transit/hefei-north-hsr-pair.js';
import {linePose} from '../src/landmarks/hub-kit.js';
import {railwaySites} from '../src/transit/regional-rail.js';
import {rollingStock,runConsist} from '../src/transit/rolling-stock.js';
import {installTransit} from '../src/world/infill-transport.js';

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const map=read('../infill/transport.json'), regional=read('../infill/regional.json');
const district=read('../base/assets/district.json');
const out=map.rail.find(r=>r[0]==='666209500'), back=map.rail.find(r=>r[0]==='444747951');
const sha=row=>createHash('sha256').update(JSON.stringify(row)).digest('hex');
assert.equal(sha(out),'cef261d9116e876733f2b1c81e8b848385b35e8a372b345fad8017be95265eff','revalidate if outward survey changes');
assert.equal(sha(back),'a5bcd4e92022d7b6f16bc9d2ae09edaeb115b5fa06d37dfa90aa7fcb53791080','revalidate if return survey changes');
assert.deepEqual(map.train[3],['合福高速线',out[3]]);
const original=linePose(out[3]), pair=hefeiNorthHsrPair(map,linePose), alt=pair.path;
assert.equal(pair.stockId,'合福高速线·对向');
assert.equal(pair.period,(original.length+145)/66);
assert.ok(Math.abs(pair.headAt(45.75)-1180)<1e-8);
assert.equal(hefeiNorthHsrPair({...map,rail:map.rail.filter(r=>r!==back)},linePose),null);
for(const points of [back[3],back[3].slice().reverse()]){
 assert.equal(hefeiNorthHsrPair({...map,train:[...map.train,['另一个名字',points]]},linePose),null,'no duplicate opposing track');
}
assert.equal(hefeiNorthHsrPair({...map,train:[map.train.at(-1),...map.train.slice(0,-1)]},linePose),null,'changed base phase requires another survey');
const baseZ=district.railBridges.filter(q=>['1080975203','444746133','901587933','1080975204'].includes(q.id)).flatMap(r=>r.points.map(p=>p[1]));
assert.ok(baseZ.length>0&&Math.min(...baseZ)-Math.max(...out[3].map(p=>p[1]))>12000,'native eight-car pair is a different part of the map');
for(const t of [-1,0,3.9,45.75,70,10000]){
 const d=pair.headAt(t);
 assert.ok(d>=0&&d<alt.length+145);
 assert.ok(Math.abs(d-pair.headAt(t+400*pair.period))<1e-7,'the encounters cannot drift with uptime');
}
const oldAt=t=>(t*66+(0.25+3*0.137)*original.length)%(original.length+145);
const last=44.75, next=46.75;
assert.ok(pair.headAt(next)-pair.headAt(last)>131,'companion advances along real points, not visibility frames');
assert.ok(pair.headAt(last)>117.5&&pair.headAt(next)<alt.length);
assert.ok(oldAt(6.0)>3340&&oldAt(6.0)<3600&&pair.headAt(6.0)>1300);
assert.ok(oldAt(45.75)<3340&&pair.headAt(45.75)>1060);
assert.ok(Math.hypot(alt.at(1180).x-original.at(3450).x,alt.at(1180).z-original.at(3450).z)<70);

const g=new Proxy({},{get(o,k){return o[k]??(()=>{});}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>g})};
globalThis.Image=class {decode(){return new Promise(()=>{});}};
const world=new T.Group(),materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,12,8),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()};
const ctx={T,materials}, stock=rollingStock(ctx,world,'emu',map.train[3][0]), companion=rollingStock(ctx,world,'emu',pair.stockId);
assert.notEqual(stock.root.userData.variant,companion.root.userData.variant);
assert.equal(stock.root.children.length,6);
assert.equal(companion.root.children.length,6);
const ext=m=>m.root.children.map(o=>{
 o.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(o),c=box.getCenter(new T.Vector3()),e=box.getSize(new T.Vector3()).multiplyScalar(.5);
 assert.ok(Math.abs(c.x)<1e-7);
 return [c.z-o.position.z,c.y,e.x+.12,e.z+.13,e.y+.13]; // measured mesh, plus explicit sides/ends/roof margins
});
const a=ext(stock),b=ext(companion),ground=()=>.18; // constant on these two mapped distant alignments
assert.ok(Math.max(...a.map(([,y,,,h])=>y+h))>6,'pantographs included');
function pose(path,d,[cz,cy,w,l,h]){
 const q=path.at(d,8),s=Math.sin(q.heading),c=Math.cos(q.heading),p=Math.sin(q.pitch),k=Math.cos(q.pitch);
 return [q.x+s*(cz*k+cy*p),q.z+c*(cz*k+cy*p),q.y+.4-cz*p+cy*k,s,c,w,l*Math.abs(k)+h*Math.abs(p),h*Math.abs(k)+l*Math.abs(p)];
}
function gap(a,b){
 const [x,z,y,s,c,w,l,h]=a,[X,Z,Y,S,C,W,L,H]=b,dx=x-X,dz=z-Z;
 if(Math.abs(dx)>48||Math.abs(dz)>48)return Infinity;
 const dot=Math.abs(s*S+c*C),cross=Math.abs(s*C-c*S);
 return Math.max(Math.abs(dx*s+dz*c)-l-dot*L-cross*W,Math.abs(dx*c-dz*s)-w-dot*W-cross*L,
  Math.abs(dx*S+dz*C)-L-dot*l-cross*w,Math.abs(dx*C-dz*S)-W-dot*w-cross*l,Math.abs(y-Y)-h-H);
}
const poses=(p,spacing,d,models)=>models.map((m,i)=>{const q=d-spacing*i;return q>0&&q<p.length?pose(p,q,m):null;});
let closest={m:Infinity},checks=0;
const activity={out:0,back:0};
for(let i=0;i<=Math.ceil(pair.period/.002);i++){
 const t=Math.min(i*.002,pair.period),aa=poses(original,stock.spacing,oldAt(t),a),bb=poses(alt,companion.spacing,pair.headAt(t),b);
 if(aa.every(Boolean))activity.out++;
 if(bb.every(Boolean))activity.back++;
 for(const [j,x] of aa.entries())if(x)for(const [k,y]of bb.entries())if(y){
  const m=gap(x,y);if(m<closest.m)closest={t,m,j,k};checks++;
 }
}
assert.ok(closest.m>.94,JSON.stringify(closest));
assert.ok(activity.out>30000&&activity.back>30000);
for(const t of [4.2,6,7.2,43.5,45.75,47.7,closest.t]){
 for(const [model,path,head,extents] of [[stock,original,oldAt(t),a],[companion,alt,pair.headAt(t),b]]){
  runConsist(model,path,head,ground);
  model.root.updateMatrixWorld(true);
  for(const [i,o]of model.root.children.entries()){
   const d=head-i*model.spacing,visible=d>0&&d<path.length;
   assert.equal(o.visible,visible);
   if(!visible)continue;
   const [cz,cy]=extents[i];
   const c=o.localToWorld(new T.Vector3(0,cy,cz)),[x,z,y]=pose(path,d,extents[i]);
   assert.ok(c.distanceTo(new T.Vector3(x,y,z))<1e-7,'checked prism follows true production stock transform');
  }
 }
}
const north=railwaySites(regional,map.rail,ground).find(s=>s.key==='railHub8503068163');
let min=Infinity;
for(let d=0;d<=alt.length;d+=6){
 const [x,z]=alt.point(d);
 for(let q=north.track.start-650;q<=north.track.start+542;q+=6){
  const [u,v]=north.track.path.point(q);min=Math.min(min,Math.hypot(x-u,z-v));
 }
}
assert.ok(min>62,'new return stays away from both cab and original yard departures');

const integrationWorld=new T.Group();
const transit=installTransit(ctx,integrationWorld,map,ground,()=>true,regional);
assert.equal(transit.stats.train,8);
transit.update(0,0,0,45.75,false);
assert.equal(integrationWorld.getObjectByName('高速动车组 · 合福高速线·对向'),undefined,'no distant model needed');
const mapPose=north.at(-12,31.5);
transit.update(...mapPose,0,45.75,false);
const live=integrationWorld.getObjectByName('高速动车组 · 合福高速线·对向');
assert.ok(live?.visible&&live.children.length===6&&live.children.every(q=>q.visible));
const x=live.children[0].position.clone();
transit.update(...mapPose,0,46.75,false);
assert.ok(live.children[0].position.distanceTo(x)>65);
transit.update(0,0,0,47.75,false);
assert.equal(live.visible,false,'distance culling, independent of clearance or opposing motion');
assert.equal(map.train.length,7,'the seven original index-playing slots were not modified');
console.log(`PASS one Hefei–Fuzhou companion; ${checks} stock envelope pairs; worst separation ${closest.m.toFixed(3)}m at t=${closest.t.toFixed(3)}s, native eight-car area untouched, North swept plan >${min.toFixed(1)}m away; production scene update and correct distance culling.`);
