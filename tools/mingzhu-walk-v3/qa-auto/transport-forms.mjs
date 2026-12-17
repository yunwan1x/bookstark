import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railProfile,boatProfile,waterService,noses} from '../src/world/transport-profiles.js';
import {southTrack,railRidePhase} from '../src/landmarks/south/south-rail.js';
import {profileAt} from '../src/vehicles/vehicle-shell.js';

const data=JSON.parse(readFileSync(new URL('../infill/regional.json',import.meta.url)));
// A 5–6 m gap between two through tracks cannot take a passenger island.
// Check both ends as well as the centre, and reject a discontinuous join.
const surveyed=JSON.parse(readFileSync(new URL('../src/assets/hefei-south-map.json',import.meta.url)));
const south=southTrack(surveyed,()=>0);
assert.ok(south.limit>840&&south.limit<860);
for(let d=-156;d<=156;d+=12){
 const {x,z}=south.at(d);
 const sides=Object.values(surveyed.rail).flatMap(path=>path.slice(1).flatMap(([b,v],i)=>{
  const [a,u]=path[i],f=(x-a)/(b-a);
  return f>=0&&f<1?[u+f*(v-u)-z]:[];
 }));
 assert.ok(sides.some(n=>Math.abs(n)<.01));
 assert.ok(Math.min(...sides.filter(n=>n>.1))>14);
}
for(let d=1;d<=south.limit;d++){
 const a=south.at(d-1),b=south.at(d);
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.99&&Math.abs(a.yaw-b.yaw)<.032);
}
assert.equal(railRidePhase(82,south.limit).run,south.limit);
assert.equal(railRidePhase(117,south.limit).run,0);
for(const station of data.stations.filter(s=>s.major)){
 assert.equal(station.portals.length,8);
 for(const [z,wires] of station.portals){
  assert.ok(wires.length>=2&&wires.every((x,j)=>!j||wires[j-1]<=x));
  for(const [,v,,l] of station.platforms)assert.ok(Math.abs(z-v)>l/2+10);
 }
 const active=station.platforms.filter(([x,,w])=>x<0&&Math.abs(x+w/2+1.87)<.15);
 assert.equal(active.length,1,station.name);
}
console.log('South siding, 12A and major station track clearances OK');
const unique=values=>[...new Set(values)].sort();
const stationModels=data.stations.map(s=>{
 const id=s.name.includes('港')?'port/'+s.id:s.id;
 const profile=railProfile(s.kind,id);
 assert.deepEqual(profile,railProfile(s.kind,id));
 if(s.name.includes('港'))assert.equal(profile.wagon,'箱车');
 return profile;
});
const actualNoses=unique(stationModels.filter(p=>p.kind==='emu').map(p=>p.nose.key));
assert.deepEqual(actualNoses,unique(noses.map(p=>p.key)));
for(const {profile} of noses){
 let width=Infinity;
 for(let i=1;i<profile.length;i++){
  const a=profile[i-1],b=profile[i];
  assert.ok(a[0]<b[0]);
  for(let part=0;part<=16;part++){
   const [r,top,bottom]=profileAt(profile,a[0]+part*(b[0]-a[0])/16);
   assert.ok(r>0&&r<=width+1e-6&&top>bottom&&bottom>=.7);
   width=r;
   if(part===16)assert.ok([r,top,bottom].every((x,j)=>Math.abs(x-b[j+1])<1e-6));
  }
 }
 assert.ok(width<.04);
}
const seeds=Array.from({length:128},(_,i)=>'set/'+i);
assert.equal(unique(seeds.map(s=>railProfile('freight',s).wagon)).length,4);
assert.deepEqual(unique(seeds.map(s=>boatProfile('barge',s).cab)),['aft','fore']);
for(const kind of ['barge','bulk','tug','canal','launch','ferry']){
 const samples=seeds.map(id=>boatProfile(kind,id));
 assert.ok(unique(samples.map(p=>p.ink)).length>3);
 assert.equal(unique(samples.map(p=>p.length)).length,1);
 assert.equal(unique(samples.map(p=>p.w)).length,1);
 for(const [index,p] of samples.entries()){
  assert.deepEqual(p,boatProfile(kind,seeds[index]));
  assert.ok(p.length>p.w*2&&p.w>3);
 }
}
const fleets=unique(data.docks.map(s=>waterService({...s,ship:!!s.freight})));
assert.deepEqual(fleets,['canal','ferry','launch']);
console.log('Verified',stationModels.length,'sites with',actualNoses,'and',data.docks.length,'docks with',fleets);
