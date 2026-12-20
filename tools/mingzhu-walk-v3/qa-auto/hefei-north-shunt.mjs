// Source-only checks. Visual/public-access acceptance is done independently in Chromium.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {railwaySites,corridor} from '../src/transit/regional-rail.js';
import {northRailKey,northCraneCycle,northLoadingYard,northYardBlocked,northYardBounds,northWagonCargo} from '../src/transit/hefei-north-freight.js';
import {northShuntWay,northShuntWindow,northShuntPlan,northShuntTrain,northDeparture} from '../src/transit/hefei-north-shunt.js';

const data=n=>JSON.parse(readFileSync(new URL('../infill/'+n+'.json',import.meta.url)));
const map=data('transport'),regional=data('regional'),ground=()=>.18;
// Ground was measured flat at this existing siding and the station, not lifted to fit the train.
const saved=JSON.stringify(map),all=railwaySites(regional,map.rail,ground);
const north=all.find(s=>s.key===northRailKey),original=regional.stations.find(s=>s.key===northRailKey),plan=north.northShunt;
assert.ok(plan,'only the surveyed siding');
assert.equal(all.filter(o=>o.northShunt).length,1);
const originalCourse=corridor(original,map.rail);
assert.equal(north.track.start,originalCourse.start);assert.equal(north.track.limit,originalCourse.limit);
assert.deepEqual(north.track.path.point(410),originalCourse.path.point(410),'old driveable line and phase remain unchanged');
assert.equal(north.stockId,original.id,'old playable freight stock remains unchanged');
assert.equal(JSON.stringify(map),saved,'no track edit or extra road required');
assert.ok(!map.train.some(([name,pts])=>name===northShuntWay),'no duplicate old actor on new way');
const [a,b]=plan.activeBounds,[lo,hi]=northShuntWindow;
assert.ok(a>=lo&&b<=hi);

function gap(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t);
}
const trackpoints=[a,(a+b)/2,b].map(s=>plan.shape.point(s));
const minU=Math.min(...trackpoints.map(p=>p[0]))-50,maxU=Math.max(...trackpoints.map(p=>p[0]))+50;
const minV=Math.min(...trackpoints.map(p=>p[1]))-50,maxV=Math.max(...trackpoints.map(p=>p[1]))+50;
const segments=[];
for(const [id,name,layer,pts] of map.rail){
 if(id===northShuntWay)continue;
 for(let i=1;i<pts.length;i++){
  const A=pts[i-1],B=pts[i];
  if(Math.max(A[0],B[0])>=minU&&Math.min(A[0],B[0])<=maxU&&Math.max(A[1],B[1])>=minV&&Math.min(A[1],B[1])<=maxV)segments.push([A,B,id]);
 }
}
let clearance=Infinity,nearId='';
for(let x=a;x<=b;x+=.40){
 const p=plan.shape.point(x);
 for(const [A,B,id] of segments){const q=gap(p,A,B);if(q<clearance){clearance=q;nearId=id;}}
}
assert.ok(clearance>4.5,'new vehicle stays separate from the original simulated and neighbouring track envelopes');
const witness=[[-71,122],[-67,94],[-65,66],[-64,37],[-64,31.5],[-40,31.5],[-12,31.5]];
let personClear=Infinity;
for(let k=1;k<witness.length;k++){
 const [u,v]=witness[k-1],[x,z]=witness[k],n=Math.ceil(Math.hypot(x-u,z-v)*4);
 for(let j=0;j<=n;j++){
  const p=[u+(x-u)*j/n,v+(z-v)*j/n];
  assert.ok(!northYardBlocked(...p,false),'factory apron does not take the existing walking route');
  const W=north.at(...p),source=map.rail.find(r=>r[0]===northShuntWay)[3];
  for(let i=1;i<source.length;i++)personClear=Math.min(personClear,gap(W,source[i-1],source[i]));
 }
}
assert.ok(personClear>9,'public route does not cross the new siding');
assert.equal(northShuntPlan({...original,key:'railWest'},map.rail,ground),null);
assert.ok(northYardBlocked(-45,49,false)&&northYardBlocked(-45,49,true));
assert.equal(northWagonCargo[1].length,2);assert.equal(northWagonCargo[2].length,1);

const start=northDeparture(0).distance,seen=new Set();let couplerGap=0;
for(let t=0;t<72;t+=.025){
 const state=plan.state(t);seen.add(state.direction);
 assert.ok(state.distance+plan.half<=hi&&state.distance-plan.offsets.at(-1)-plan.half>=lo);
 for(let i=1;i<state.cars.length;i++){
  const tail=state.cars[i-1],head=state.cars[i],d=8.83;
  const g=Math.hypot(tail.x-d*Math.sin(tail.heading)-head.x-d*Math.sin(head.heading),
    tail.z-d*Math.cos(tail.heading)-head.z-d*Math.cos(head.heading));
  couplerGap=Math.max(couplerGap,g);
 }
 for(const offset of plan.offsets)for(const d of plan.axle)for(const sign of [-1,1]){
  const at=plan.tyre(state.distance-offset+d,sign),middle=plan.shape.at(state.distance-offset+d,1);
  assert.ok(Math.abs(at.y-.39)<1e-8);
  assert.ok(Math.abs(Math.hypot(at.x-middle.x,at.z-middle.z)-.72)<1e-8);
 }
}
assert.ok(couplerGap<.36,'draft gear remains visibly connected through this siding curve');
assert.deepEqual([...seen],[1,-1]);assert.equal(northDeparture(36).distance,northDeparture(34).distance);
assert.equal(northDeparture(72).distance,start);
const phases=new Set();
for(let t=0;t<88;t+=.015){
 const q=northCraneCycle(t),[U,V,X,Z]=northYardBounds;phases.add(q.phase);
 assert.ok(q.u-1.219>U&&q.u+1.219<X&&q.v-3.029>V&&q.v+3.029<Z,'cargo stays entirely in protected yard');
 if(q.phase==='横移')assert.equal(q.height,4.16,'lift over trailer before slewing');
}
assert.equal(phases.size,5);
assert.deepEqual(northCraneCycle(44),{...northCraneCycle(43.9),phase:'扣锁核对'},'no visible teleport at staging-cycle boundary');

const g=new Proxy({},{get(q,key){return q[key]??(()=>{});}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>g})};
const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()};
const world=new T.Group(),ctx={T,materials},parent=pivot(world,0,0,0),yard=northLoadingYard(ctx,parent,north,ground),extra=northShuntTrain(ctx,parent,north);
function pivot(parent,x,y,z){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
const meshes=group=>{let n=0;group.traverseVisible(o=>{n+=+!!o.isMesh});return n;};
const view={x:north.x,z:north.z};yard.update(18,view);extra.update(8,view);
const yardDraw=meshes(yard.root),trainDraw=meshes(extra.root);
assert.equal(yardDraw,5);assert.equal(trainDraw,4);
const oldPosition=extra.root.children[0].position.clone();extra.update(25,view);
assert.ok(extra.root.children[0].position.distanceTo(oldPosition)>45,'second consist translates along real alignment');
assert.equal(extra.root.userData.running.way,northShuntWay);
const far={x:north.x+270,z:north.z};yard.update(20,far);extra.update(25,far);assert.equal(meshes(world),0);
const flight={...view,flight:true};yard.update(20,flight);extra.update(25,flight);assert.equal(meshes(world),0);
console.log(`PASS Hefei North: 1 additional moving consist with 3 cars, two waypoints frozen; minimum ${clearance.toFixed(2)}m track gap vs ${nearId}, ${personClear.toFixed(2)}m walking clearance; ${yardDraw}/${trainDraw} near mesh batches and none out of range. Original playable consist/path unchanged.`);
