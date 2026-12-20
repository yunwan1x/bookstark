// Offline geometry/state gate. Run: node qa-auto/paihe-loading.mjs
// Optionally pass a ground survey with Kevery5m rows [distance,x,z,K].
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {railwaySites,corridor} from '../src/transit/regional-rail.js';
import {linePose} from '../src/landmarks/hub-kit.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {runConsist} from '../src/transit/rolling-stock.js';
import {railShift} from '../src/landmarks/south/south-rail.js';
import {paiheRailKey,paiheRailProfile,paiheFrame} from '../src/transit/paihe-rail-level.js';
import {paiheLoadingPlan,paiheLoadingYard,paiheCarrierBody,paiheCarrier} from '../src/transit/paihe-auto-loading.js';

const resource=(filename)=>JSON.parse(readFileSync(new URL('../infill/'+filename,import.meta.url)));
const regional=resource('regional.json'),transport=resource('transport.json');
const original=regional.stations.find(m=>m.key===paiheRailKey),source=transport.rail[Math.abs(original.path[0])-1];
const [a,b]=source[3].slice().reverse(),L=Math.hypot(a[0]-b[0],a[1]-b[1]),nx=(b[0]-a[0])/L,nz=(b[1]-a[1])/L;
const local=(x,z)=>(x-a[0])*nx+(z-a[1])*nz;
const knots=process.argv[2]?JSON.parse(readFileSync(process.argv[2])).Kevery5m.map(([d,,,y])=>[d,y]):
 [[0,.468],[39.9,1],[114.9,0],[339.9,-6],[789.9,0],[L,-5.171]];
function ground(x,z){
 const d=local(x,z);let i=1;
 while(i<knots.length-1&&knots[i][0]<d)i++;
 const [r,R]=knots[i-1],[s,S]=knots[i];return R+(S-R)*(d-r)/(s-r);
}
const originalData=JSON.stringify(transport);
const profile=paiheRailProfile(original,transport.rail,ground,linePose);
assert.equal(profile,paiheRailProfile(original,transport.rail,ground,linePose),'rail and cars use one frozen grade chart');
const sites=railwaySites(regional,transport.rail,ground),site=sites.find(q=>q.key===paiheRailKey);
const other=sites.find(q=>q.key==='railHub8503068163');
assert.equal(paiheRailProfile(other,transport.rail,ground,linePose),null);
assert.equal(paiheLoadingPlan(other,ground),null);
assert.equal(other.track.path.carAt,undefined,'any other station keeps old geometry and sampling');
assert.equal(originalData,JSON.stringify(transport),'loaded city map untouched');
const old=corridor(original,transport.rail);
assert.equal(site.track.start,old.start);assert.equal(site.track.limit,old.limit);assert.equal(profile.path.length,old.path.length);
const rear=paiheFrame.zero-paiheFrame.length/2-(paiheFrame.count-1)*paiheFrame.spacing;
let approaching=0;
for(let t=0;t<108;t+=.15){
 const q=site.track.shift(t);
 if(q.t<23)approaching++;
 if(q.visible){
  assert.ok(q.offset>=0&&site.track.start+q.offset+rear>0,'arrival backs into the existing positive spur; no wheel leaves its end');
  assert.ok(site.track.start+q.offset<profile.firstLen,'entire service stays on the profiled straight');
 }
}
assert.ok(approaching>100);
assert.ok(Array.from({length:108},(_,t)=>other.track.shift(t)).some(q=>q.offset<0),'ordinary sites keep their original approach phase');
assert.equal(profile.points[0],source[3][0],'outside the first berth straight the original geometry is reused');

const p=paiheLoadingPlan(site,ground);
assert.ok(p,'game tail door exists on the docked rail');
assert.ok(Math.abs(p.nose-22.71)<.15,'sill aligned to original parked tail');
assert.ok(p.grade>.1&&p.grade<.23,'nominal loading bridge rise');
assert.ok(!p.blocked(-16.48,23,false),'verified west standing point remains outside the work zone');
assert.ok(!p.blocked(-41,0,false),'public freight door remains clear');
assert.ok(!p.blocked(3.6,22,false),'existing platform on right remains clear');
assert.ok(p.blocked(-7.4,2,false)&&p.blocked(-13,-17,true),'isolated active apron and queue');
for(let v=0;v<p.foot;v+=.05)assert.ok(p.rampHeight(v)-profile.railheadAt(v)>.061,'thin mobile wedge clears both running rails');

// Actual object transform compared to the same profiled rail mesh's head.
const actual=new T.Group(),train={root:actual,spacing:paiheFrame.spacing};
for(let j=0;j<paiheFrame.count;j++)actual.add(new T.Group());
const bogie=paiheFrame.length/2-paiheFrame.bogieInset,point=new T.Vector3();
let err=0,axles=0;
for(let d=26;d<690;d+=.40){
 runConsist(train,profile.path,d,ground);
 actual.updateMatrixWorld(true);
 for(const car of actual.children){
  if(!car.visible)continue;
  for(const sign of [-1,1])for(const a of [-1.06,1.06]){
   car.localToWorld(point.set(.72,paiheFrame.wheelBottom,paiheFrame.zero+sign*bogie+a));
   const s=local(point.x,point.z);if(s<.005)continue;
   assert.ok(Math.abs(point.y-profile.railheadAt(s))<.030,'wheel stays within 3 cm on smooth railway grade');
   err=Math.max(err,Math.abs(point.y-profile.railheadAt(s)));axles++;
  }
 }
}
assert.ok(axles>30000);

const at=t=>p.state(railShift(t)),gate=at(40),lo=p.clearZone[0];
assert.equal(gate.gate,1);assert.equal(gate.bridge,1);assert.ok(gate.car.y>p.base&&gate.car.y<p.tip);
for(let t=0;t<108;t+=.025){
 const q=at(t);
 if(!q.stopped)assert.deepEqual([q.gate,q.moved,q.bridge],[0,0,0],'moving or absent stock never has exposed doors or bridge');
 if(q.moved>0&&q.moved<1)assert.equal(q.bridge,0,'slide never occurs within outward door reach');
 if(q.bridge>0)assert.deepEqual([q.moved,q.gate],[1,1],'only centred ramp approaches fully open door');
 if(q.gate>0&&t>46.9)assert.ok(q.lead&&q.lower,'loaded sedans stay in the train until closed');
 if(t>28.85&&t<44.25)assert.ok(q.lead&&q.bridge===1&&q.car.u>lo,'visible motion stays inside service apron');
}
const placed=at(44.26),mid=at(38);
assert.equal(placed.car.u,0);assert.ok(placed.car.v-2.15>p.nose+.5,'rear bumper fully clears end door');
assert.ok(mid.car.pitch>0&&mid.car.pitch<.25,'cars slope forward with tyre axles at different heights');
assert.ok(paiheCarrier.upper-paiheCarrier.lower>1.70&&paiheCarrier.eave-paiheCarrier.upper>1.60);
assert.ok(paiheCarrier.clearWidth-1.894>.65,'load clear of both jambs');
assert.ok(paiheCarrier.length<paiheFrame.spacing,'adjacent shells do not overlap');

// Real Three.js meshes (stub only the 2D sign canvas; no browser context).
const no=()=>{},ctx=new Proxy({},{get(o,k){return o[k]??no;}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
const materials={unit:new T.BoxGeometry(),shape:new T.MeshStandardMaterial(),panel:new T.PlaneGeometry()};
const outdoors=new T.Group(),car=new T.Group(),k=landmarkKit(T,materials,car,()=>0);
const bind=paiheCarrierBody(T,k,car,materials,true);k.finish();
assert.equal(car.children.length,1,'closed shell and animated doors share one body draw');
const handle=bind(),batch=car.children[0],indices=[batch.count-2,batch.count-1],m=new T.Matrix4();
const endMatrices=()=>indices.map(i=>{batch.getMatrixAt(i,m);return m.elements.map(x=>x||0);});
const closed=endMatrices();handle(1);
assert.notDeepEqual(endMatrices(),closed,'end leaves open');handle(0);assert.deepEqual(endMatrices(),closed,'closing restores exact static shape');
assert.deepEqual(batch.instanceMatrix.updateRanges,[{start:indices[0]*16,count:32}]);
const yard=paiheLoadingYard({T,materials},outdoors,site,ground);
const here={x:site.x,z:site.z},count=()=>{let n=0;outdoors.traverseVisible(o=>{n+=+!!o.isMesh});return n;};
assert.equal(yard.update(railShift(38),here,true),1);
assert.ok(count()<=8&&count()>=3,'local scene mesh budget');
const draws=count(),depart=railShift(66);
assert.equal(yard.update(depart,here,true),0);
assert.equal(yard.root.userData.loading.car,null,'not reset into the queue mid departure');
yard.update(railShift(38),{x:site.x+127,z:site.z},true);assert.equal(count(),0);
yard.update(railShift(38),{...here,flight:true},true);assert.equal(count(),0);
yard.dispose();
console.log(`PASS Paihe private track and loading gate: ${axles} wheel/track pairs, max ${(err*100).toFixed(2)} cm drift; ${draws} local meshes, zero distant loading meshes; other freight stock and route schedule unchanged.`);
