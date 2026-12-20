// Physical integration, stock and regional regressions. Live visibility and timing
// are checked separately on the same built package from the public walking route.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {hefeiXinLixinService,prepareLixinStock} from '../src/transit/hefei-xin-lixin-service.js';
import {hefeiNorthHsrPair} from '../src/transit/hefei-north-hsr-pair.js';
import {linePose} from '../src/landmarks/hub-kit.js';
import {railwaySites} from '../src/transit/regional-rail.js';
import {railClass,rollingStock,runConsist,trainKinds} from '../src/transit/rolling-stock.js';
import {installTransit} from '../src/world/infill-transport.js';

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const map=read('../infill/transport.json'),regional=read('../infill/regional.json'),outer=read('../infill/outer.json');
const district=read('../base/assets/district.json'),ground=()=>.18; // measured local plateau
const id='1254891815',row=map.rail.find(r=>r[0]===id),slot=hefeiXinLixinService(map,linePose);
const eq=(a,b,m=1e-9)=>assert.ok(Math.abs(a-b)<m,[a,b].join(' ≠ '));
assert.equal(row[1],'合新高速线');
assert.equal(regional.trackTypes[map.rail.indexOf(row)],'e');
assert.equal(slot.stockId,id);assert.equal(slot.cars,6);
eq(slot.path.length,2966.5062648421526);
assert.equal(slot.period,136);assert.equal(slot.section.length,4);
const noRow=rail=>({...map,rail:map.rail.map(r=>r===row?rail:r)});
for(const invalid of [
 {...map,rail:map.rail.filter(r=>r!==row)},noRow([id,row[1],1,row[3]]),
 noRow([id,row[1],0,row[3].slice().reverse()]),
 noRow([id,row[1],0,row[3].map(([x,z,y],i)=>[x+(i===17?.1:0),z,y])])
])assert.equal(hefeiXinLixinService(invalid,linePose),null,'do not relocate to another segment');
const nearbyRail=map.rail.find(r=>r[0]==='99907694');
const near=slot.path.point(1860);
for(const p of [row[3],nearbyRail[3],[[near[0],near[1]-30,0],[near[0],near[1]+30,0]]]){
 for(const points of [p,p.slice().reverse()])
  assert.equal(hefeiXinLixinService({...map,train:[...map.train,['新冲突',points]]},linePose),null,'whole block, including a true crossing without shared points');
}

const distances=[1608,1608,1608,1848,2088,2088,2088,1848,1608,1608];
const stops=[0,4,8,38,68,72,76,106,136,144];
for(const [j,t] of stops.entries()){
 eq(slot.stateAt(t).d,distances[j]);eq(slot.stateAt(t+136*15).d,distances[j]);
}
assert.deepEqual([0,4,68,72,76,135.999].map(t=>slot.stateAt(t).reverse),[true,false,false,true,true,true]);
function velocity(t,h=.001){return (slot.stateAt(t+h).d-slot.stateAt(t-h).d)/(2*h);}
let top=0,acc=0;
for(let t=0;t<136;t+=.01){
 const d=slot.stateAt(t).d;
 assert.ok(d>=1608&&d<=2088);top=Math.max(top,Math.abs(velocity(t)));
 acc=Math.max(acc,Math.abs((velocity(t+.002)-velocity(t-.002))/.004));
 if(t>=8.01&&t<=67.99)assert.ok(velocity(t)>0);
 if(t>=76.01&&t<=135.99)assert.ok(velocity(t)<0);
}
for(const t of [0,4,8,68,72,76,136])eq(velocity(t),0,1e-5);
for(const t of [0,8,68,76,136])eq((velocity(t+.003)-velocity(t-.003))/.006,0,.001);
eq(top,15,1e-5);assert.ok(acc>.76&&acc<.78);
assert.equal(slot.nearby(0,0,720),false);
assert.equal(slot.nearby(4837.808,-14317.902,100),true);

const g=new Proxy({},{get(o,k){return o[k]??(()=>{});}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>g})};
globalThis.Image=class {decode(){return new Promise(()=>{});}};
const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,12,8),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()};
const ctx={T,materials},world=new T.Group(),model=rollingStock(ctx,world,'emu',id,6),shared=rollingStock(ctx,world,'emu',id,6);
const scene=model.root,clone=shared.root;
assert.equal(scene.userData.variant,'银红');assert.equal(scene.children.length,6);
const instanced=m=>{const out=[];m.traverse(o=>{if(o.isInstancedMesh)out.push(o);});return out;};
const legacy=instanced(clone).map(m=>Array.from(m.instanceMatrix.array)),old=instanced(scene).map(m=>Array.from(m.instanceMatrix.array));
const nose=car=>car.getObjectByName('银红 · 流线头罩');
const ends=[nose(scene.children[0]),nose(scene.children.at(-1))],original=ends.map(m=>m.geometry);
assert.notEqual(original[0],original[1]);assert.deepEqual(original[0].attributes.position.array,original[1].attributes.position.array);
assert.notDeepEqual(original[0].attributes.color.array,original[1].attributes.color.array);
const lamps=prepareLixinStock(ctx,model);assert.equal(typeof lamps,'function');
let changed=0;
for(const [i,m] of instanced(scene).entries()){
 const now=m.instanceMatrix.array,was=old[i];
 for(let j=0;j<m.count;j++)if(Array.from(now.slice(j*16,(j+1)*16)).some((v,k)=>v!==was[k+j*16]))changed++;
}
assert.equal(changed,10,'only two shoes and eight arm rods are calibrated');
assert.deepEqual(instanced(clone).map(m=>Array.from(m.instanceMatrix.array)),legacy,'same stock asset on another service remains exact');
lamps(true);assert.deepEqual(ends.map(m=>m.geometry.uuid),original.map(g=>g.uuid).reverse());
lamps(false);assert.deepEqual(ends.map(m=>m.geometry.uuid),original.map(g=>g.uuid));
clone.updateMatrixWorld(true);scene.updateMatrixWorld(true);
const extent=car=>{
 const a=new T.Box3().setFromObject(car),c=a.getCenter(new T.Vector3()).sub(car.position),size=a.getSize(new T.Vector3()).multiplyScalar(.5);
 eq(c.x,0,1e-7);return {cz:c.z,w:size.x+.12,l:size.z+.13,lo:a.min.y,hi:a.max.y};
};
const measured=scene.children.map(extent),before=clone.children.map(extent);
let meshCount=0;scene.traverse(o=>{if(o.isMesh)meshCount++;});assert.equal(meshCount,118);
for(const car of [1,4]){
 eq(before[car].hi,5.917,1e-5);eq(measured[car].hi,5.6,1e-5);
 eq(measured[car].hi+.22,5.82,1e-5);
 assert.ok(5.825-(measured[car].hi+.22)>.0049,'wire/hanger and pantograph do not interpenetrate');
}
for(const [i,a] of measured.entries()){
 eq(a.lo+ground()+.22,.39,1e-5); // wheels meet the rail top
 assert.equal(a.cz,before[i].cz);assert.equal(a.l,before[i].l);assert.equal(a.w,before[i].w);
 if(i!==1&&i!==4)assert.equal(a.hi,before[i].hi);
}

const terminal=slot.section, bore=q=>{
 const x=q.map(p=>p[0]),z=q.map(p=>p[1]);return [Math.min(...x),Math.max(...x),Math.min(...z),Math.max(...z)];
};
const bounds=bore(terminal);
const inBox=(a,b,m)=>Math.max(a[0],b[0])>=bounds[0]-m&&Math.min(a[0],b[0])<=bounds[1]+m&&
 Math.max(a[1],b[1])>=bounds[2]-m&&Math.min(a[1],b[1])<=bounds[3]+m;
function project(p,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
 const q=l?Math.min(1,Math.max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(l*l))):0;
 return [Math.hypot(p[0]-a[0]-dx*q,p[1]-a[1]-dz*q),l*q];
}
function projectPath(p,route){
 let best=Infinity,s=0,at=0;
 for(let i=1;i<route.length;i++){
  const [g,d]=project(p,route[i-1],route[i]);if(g<best){best=g;s=at+d;}
  at+=Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]);
 }
 return [best,s];
}
const segmentDistance=(a,b,c,d)=>{
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
 return Math.min(project(a,c,d)[0],project(b,c,d)[0],project(c,a,b)[0],project(d,a,b)[0]);
};
function distanceTo(route){
 let best=Infinity;
 for(let i=1;i<route.length;i++){
  if(!inBox(route[i-1],route[i],360))continue;
  for(let j=1;j<terminal.length;j++)best=Math.min(best,segmentDistance(route[i-1],route[i],terminal[j-1],terminal[j]));
 }
 return best;
}
// Do not equate the nearest sidings with an occupied route, or count an
// upper line as the floor. Check road and active-stock paths separately.
const active=[...map.train.map(([,p])=>p),map.rail.find(r=>r[0]==='444747951')[3]];
const liveGap=Math.min(...active.map(distanceTo));assert.ok(liveGap>190,liveGap);
for(const station of railwaySites(regional,map.rail,ground)){
 const {path,start,limit}=station.track;
 const a=Math.max(0,start-650),b=Math.min(path.length,start+Math.max(542,limit)+20),line=[];
 for(let d=a;d<b;d+=2)line.push(path.point(d));line.push(path.point(b));
 assert.ok(distanceTo(line)>18,station.name);
}
const deckGap=Math.min(...map.decks.map((r)=>distanceTo(r[5])-r[3]/2));
const roadGap=Math.min(...outer.roads.map((r)=>distanceTo(r[5])));
const nativeGap=Math.min(...district.railBridges.map((r)=>distanceTo(r.points)));
assert.ok(deckGap>12&&roadGap>70&&nativeGap>100,[deckGap,roadGap,nativeGap].join('/'));
assert.ok(Math.min(...map.piers.map(p=>projectPath(p,terminal)[0]))>16);

// True local body bounds, padded by .12m each side/.13m each end, against
// adjacent rail beds and real catenary post footprints over both full motions.
// Rail decks use the same lateral positions/thicknesses as installTransit.
const fixed=[],masts=[];
for(const [j,[key,,,pts]] of map.rail.entries()){
 const type=regional.trackTypes[j],step=type==='e'?49:58;
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i];if(!inBox(a,b,12))continue;
  const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
  if(l<.1)continue;
  const s=dx/l,c=dz/l;
  if(key!==id)fixed.push([key,(a[0]+b[0])/2,(a[1]+b[1])/2,s,c,1.825,l/2+.09]);
  if(type==='m')continue;
  const xAxis=Math.abs(dx)>Math.abs(dz),coord=a[xAxis?0:1],delta=xAxis?dx:dz;
  for(let j=delta>0?Math.ceil(coord/step):Math.floor(coord/step);;j+=Math.sign(delta)){
   const f=(j*step-coord)/delta;if(f>=1)break;
   const x=a[0]+f*dx+c*2.21,z=a[1]+f*dz-s*2.21;
   if(inBox([x,z],[x,z],7))masts.push([key,x,z,s,c,.105,.11]);
  }
 }
}
function sat(x,z,s,c,w,l,[,X,Z,S,C,W,L]){
 const a=x-X,b=z-Z,d=Math.abs(s*S+c*C),k=Math.abs(s*C-c*S);
 return Math.max(Math.abs(a*c-b*s)-w-d*W-k*L,Math.abs(a*s+b*c)-l-d*L-k*W,
  Math.abs(a*C-b*S)-W-d*w-k*l,Math.abs(a*S+b*C)-L-d*l-k*w);
}
let bed=Infinity,pole=Infinity,lo=Infinity,hi=-Infinity,axles=0;
for(let i=0;i<=2400;i++){
 const d=1608+i*.2;
 for(const [j,{cz,w,l}] of measured.entries()){
  const q=slot.path.at(d-j*model.spacing,8),s=Math.sin(q.heading),c=Math.cos(q.heading);
  const x=q.x+s*cz,z=q.z+c*cz;
  for(const u of [-w,w])for(const v of [-l,l]){
   const [,v0]=projectPath([x+c*u+s*v,z-s*u+c*v],row[3]);lo=Math.min(lo,v0);hi=Math.max(hi,v0);
  }
  for(const v of [-15.39,-13.81,-2.69,-1.11])axles=Math.max(axles,projectPath([q.x+s*v,q.z+c*v],row[3])[0]);
  for(const part of fixed)bed=Math.min(bed,sat(x,z,s,c,w,l,part));
  for(const part of masts)pole=Math.min(pole,sat(x,z,s,c,w,l,part));
 }
}
assert.ok(lo>1460&&hi<2100,[lo,hi].join('/'));
assert.ok(axles<.08,axles);assert.ok(bed>.44&&pole>.03,[bed,pole].join('/'));
const identities=scene.children.map(o=>o.uuid);
for(const t of [-.001,0,4,8,38,68,72,76,106,135.999,136,144,174,204,212,242,272]){
 runConsist(model,slot.path,slot.stateAt(t).d,ground);
 assert.deepEqual(scene.children.map(o=>o.uuid),identities);
 assert.ok(scene.children.every(o=>o.visible),'return/reset does not remove the tail or swap objects');
 for(let i=1;i<scene.children.length;i++){
  const a=scene.children[i-1],b=scene.children[i];assert.ok(a.position.distanceTo(b.position)>23.48);
 }
 const q=slot.path.at(slot.stateAt(t).d,8),car=scene.children[0];
 eq(car.position.x,q.x);eq(car.position.z,q.z);eq(car.rotation.y,q.heading);
}

const baseWorld=new T.Group(),nextWorld=new T.Group();
const base=installTransit(ctx,baseWorld,noRow([id,'原轨道同几何对照',0,row[3]]),ground,()=>true,regional);
const next=installTransit(ctx,nextWorld,map,ground,()=>true,regional);
const target='高速动车组 · '+id;
const pack=world=>world.children[0].children.filter(o=>o.userData.variant&&o.name!==target).map(o=>[
 o.name,o.visible,...o.position,...o.rotation,o.children.map(c=>[c.visible,...c.position,...c.rotation])
]);
const stamps=[0,4,8,38,68,72,76,106,136,174,204,212,242,272],site=[4837.808,-14317.902];
assert.equal(next.stats.train,base.stats.train);assert.equal(next.stats.railShuttles,1);
next.update(0,0,0,0,false);base.update(0,0,0,0,false);
assert.equal(nextWorld.getObjectByName(target),undefined,'outside region no new geometry allocated');
let root,ref,lastDist;
for(const t of stamps){
 next.update(...site,0,t,false);base.update(...site,0,t,false);
 const stock=nextWorld.getObjectByName(target);
 assert.ok(stock&&stock.visible&&stock.children.length===6&&stock.children.every(c=>c.visible));
 eq(stock.children[0].position.x,slot.path.at(slot.stateAt(t).d).x);
 assert.deepEqual(pack(nextWorld),pack(baseWorld));
 if(!root){root=stock;ref=root.children[0];}
 assert.equal(stock,root);assert.equal(stock.children[0],ref);
 lastDist=slot.stateAt(t).d;
}
eq(lastDist,1608);
const existing=hefeiNorthHsrPair(map,linePose);assert.ok(existing);
const oldActors=map.train.map(([name,p])=>({train:true,path:linePose(p),kind:railClass(name)}));
oldActors.push(...map.ships.map(p=>({path:linePose(p)})),existing);
let oldMatches=0;
for(const [i,actor] of oldActors.entries()){
 const {path,train,kind}=actor,oldAt=t=>actor.headAt?.(t)??(train?
  (t*trainKinds[kind][2]+path.length*(.25+i*.137))%(path.length+145):
  (t*4.3+path.length*(.25+i*.137))%path.length);
 for(let t=57;t<59;t+=1){
  const d=oldAt(t),[x,z]=path.point(d);
  next.update(x,z,0,t,false);base.update(x,z,0,t,false);
  assert.deepEqual(pack(nextWorld),pack(baseWorld),'unshifted original train, vessel and companion slots');
  assert.ok(pack(baseWorld).some(v=>v[1]));
  oldMatches++;
 }
}
assert.ok(pack(baseWorld).length>=12,'all seven original train slots, four vessels and the north express were compared');
next.update(0,0,0,460,false);assert.equal(root.visible,false);
next.update(...site,0,502,false);assert.equal(root.visible,true);assert.equal(root.children[0],ref);
eq(ref.position.x,slot.path.at(slot.stateAt(502).d).x);
console.log(JSON.stringify({pass:'one bounded six-car service',meshCount,oldMatches,sweepPoses:2401,padded:[lo,hi],
 minimumAdjacentBed:bed,minimumPost:pole,roadGap,deckGap,liveGap,worstAxleOffset:axles,top,acc}));
