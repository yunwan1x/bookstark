// Node-only checks for deterministic choice, constraints and district weighting.
import assert from 'node:assert/strict';
import {cycles,cycleShift,rideProfile,residentRide,baySpec} from '../src/vehicles/mobility-kit.js';
import {seedOf} from '../src/core/city-simulation.js';
import {connectionBays} from '../src/traffic/connection-bays.js';
import {lowSpeed,nearbyRides,fitRide,rideDemand,shopCounts} from '../src/vehicles/rider-districts.js';
import {cycleBays} from '../src/vehicles/cycle-bays.js';
const frames=cycles.filter(s=>s.civil);
assert.equal(frames.length,200);
assert.equal(new Set(frames.map(s=>s.shape)).size,40);
assert.equal(new Set(frames.map(s=>s.brand)).size,10);
for(const s of frames){
 assert.equal(cycles[s.id],s);
 assert.ok(s.private&&s.radius>s.tyre&&s.radius+s.base<.96&&s.barY>s.radius*2);
 assert.equal(s.electric,s.tile<18);
 assert.ok(s.title.startsWith(s.brand)&&!s.trike&&!s.child);
 if(s.athletic)assert.ok(!s.basket&&!['trunk','child','rack'].includes(s.fit));
 if(s.fit==='child')assert.equal(s.frame,'family');
 const colours=frames.filter(r=>r.shape===s.shape);
 assert.equal(new Set(colours.map(c=>c.paint)).size,5);
 assert.ok(colours.every(c=>c.fit===s.fit&&c.frame===s.frame&&c.brand===s.brand));
}
const seen=new Set();
function sample(zone,shift){
 const stats={electric:0,child:0,groceries:0,athletic:0};
 for(let i=0;i<2000;i++){
  const key='194/test/'+i,seed=seedOf(key);
  const a=rideProfile(key,zone,shift);
  assert.deepEqual(a,rideProfile(key,zone,shift));
  assert.equal(cycles[a.style].electric,a.type>=2);
  const s=residentRide(seed,zone,shift);
  assert.ok(s.civil);
  seen.add(s.id);
  stats.electric+=Number(s.electric);stats.athletic+=Number(s.athletic);
  stats.child+=Number(s.fit==='child');stats.groceries+=Number(s.fit==='groceries');
 }
 return stats;
}
const school=sample('school','school'),park=sample('park','day'),home=sample('home','day'),work=sample('business','day');
assert.equal(seen.size,200);
assert.ok(school.child>work.child*3&&park.athletic>work.athletic*2&&home.groceries>work.groceries*2);
assert.ok(home.electric>park.electric&&work.electric>park.electric);
assert.equal(cycleShift(690),'lunch');assert.equal(cycleShift(1140),'dinner');
let shared=0,personal=0,child=0,changes=0,original=0,originalShared=0;
cycleBays.concat(connectionBays).forEach(([x,z,yaw,count,key,kind,zone],id)=>{
 const bay=seed=>baySpec(id,count,key,kind,zone,seed);
 const a=bay(194),b=bay(299);
 assert.deepEqual(a,bay(194));
 assert.ok(a.types.some(i=>cycles[i].civil)&&a.pitch>=.74);
 assert.ok(Math.abs(a.pitch*a.types.length-count*.89)<1e-6);
 if(!key){
  assert.equal(a.rent,count);originalShared+=count;original+=a.types.length-count;
  if(a.types.length-count===2)assert.notEqual(cycles[a.types.at(-1)].electric,cycles[a.types.at(-2)].electric);
  for(let j=0;j<count;j++)assert.equal(a.types[j],j<Math.ceil(count*(.49+.09*(id%3)))?id%2:2+id%2);
 }
 for(const [i,n] of a.types.entries()){
  const r=cycles[n];
  if(i<a.rent){assert.ok(!r.private);assert.equal(n,b.types[i]);shared++;}
  else if(r.child){assert.equal(n,b.types[i]);child++;}
  else{assert.ok(r.civil);personal++;changes+=Number(n!==b.types[i]);}
 }
});
assert.ok(changes>personal*.85);
assert.deepEqual({shared,personal,child,original,originalShared},{shared:4390,personal:1258,child:209,original:258,originalShared:1675});
const road={id:'res',type:'residential',width:5,tags:{}};
assert.ok(lowSpeed(road));
for(const tags of [{oneway:'-1'},{bridge:'yes'},{tunnel:'yes'},{bicycle:'no'},{access:'private'},{maxspeed:'50'}]){
 assert.ok(!lowSpeed({...road,tags}));
}
for(const type of ['motorway','trunk','secondary','primary','motorway_link','tertiary'])assert.ok(!lowSpeed({...road,type}));
const segment={road,x:0,z:0,dx:0,dz:1,len:80};
const layout={around:()=>[segment],distance:()=>0},sections={cycleRoutes:()=>[]};
const campus={rideStreets:()=>[[[30,-30],[30,10]]]};
const routes=nearbyRides(layout,campus,sections,0,30);
assert.deepEqual(routes.map(p=>p.kind),['road','yard']);
assert.deepEqual(nearbyRides(layout,campus,sections,0,31).map(p=>p.id),routes.map(p=>p.id));
assert.equal(fitRide(routes[0],layout,()=>false),undefined);
const trimmed=fitRide(routes[0],layout,(x,z)=>z<47||z>57);
assert.ok(trimmed[1]+trimmed[3]+trimmed[4]<47&&trimmed[3]>14);
assert.equal(fitRide(routes[1],layout,()=>true),undefined);
const count=shopCounts([{x:-50,z:-50},{x:55,z:-10},{x:125,z:77}]);
assert.equal(count(1,2),3);assert.equal(count(-250,1),0);
const sum=(people,n,shift)=>Array.from({length:100},(_,i)=>rideDemand({people},n,shift,i/100,24)).reduce((a,b)=>a+b);
assert.ok(sum(10,2,'morning')>sum(10,2,'day')&&sum(10,2,'day')>sum(10,2,'night'));
assert.ok(sum(35,2,'day')>sum(5,2,'day')&&sum(15,10,'day')>sum(15,0,'day'));
assert.equal(rideDemand({people:45},16,'morning',0,7),1);
console.log({models:seen.size,school,park,home,work,shared,personal,child,changes,original,originalShared});
