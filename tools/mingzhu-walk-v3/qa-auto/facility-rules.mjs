import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {outerDoor} from '../src/world/outer-city.js';
import {installDistricts,heldPlot} from '../src/world/district-mods.js';
import {suiteInfo,buildingCapacity,prepareFacilities,floorProgram} from '../src/buildings/building-plan.js';
import {checkRoom,trials,rooms,actions,uses,failures} from './furnished-room.mjs';
const asset=file=>readFileSync('release/assets/'+file);
const packed=JSON.parse(asset('district.json'));
const {districts,outer}=expandMap(packed,asset(packed.pathFile)).infill;
installDistricts(districts);
const palette=districts.palette;
globalThis.fetch=async()=>new Response(asset('hefei-air.bin'));
const air=await outerFootprints();
const blocks=JSON.parse(asset('blocks.json'));
const outerRows=air.map((house,i)=>outerDoor(i,house,outer,palette)).filter(Boolean);
const orig=[...blocks,...outerRows],list=orig.slice(),lots=districts.facilities;
const models=prepareFacilities(list,lots),reverse=prepareFacilities(orig.slice().reverse(),lots);
const stats={},programs=new Map(),index=new Map(),lotIds=new Set();
let exempt=0,capacity=0,venues=0;
for(let n=0;n<list.length;n++){
 const [seed,x,z,,kind,levels,size,width,name,road,spec,,,area]=list[n];
 const f=models.get(seed),r=Math.max(2,width/2);
 assert.deepEqual(f,reverse.get(seed));
 if(spec)venues++;
 if(!f){
  assert.equal(list[n],orig[n]);
  if(spec&&['school','mall','hospital','hotel'].includes(spec))exempt++;
  continue;
 }
 assert.ok(area>0&&width>0&&kind!==0&&!heldPlot(x-r,z-r,x+r,z+r));
 assert.deepEqual(list[n].slice(0,4),orig[n].slice(0,4));
 assert.deepEqual(list[n].slice(5,8),orig[n].slice(5,8));
 assert.deepEqual(list[n].slice(12),orig[n].slice(12));
 if(f.lot)lotIds.add(f.lot.id);
 const data=stats[f.type]??={core:0,outer:0,lots:0,special:0};
 data[n<blocks.length?'core':'outer']++;data.lots+=+!!f.lot;data.special+=+!!spec;
 const d={seed,x,z,kind,levels,size,width,spec,name,road,zone:palette[area-1],facility:f,commercial:spec==='mall'};
 const cap=buildingCapacity(d);capacity+=cap.total;
 for(let floor=1;floor<=levels;floor++){
  const {id,label}=floorProgram(d,floor);
  const key=f.type+'/'+id+'/'+size;
  if(index.has(key))continue;
  index.set(key,seed);
  for(let j=1;j<=cap.perFloor;j++){
   const info=suiteInfo(d,1,floor,j);
   assert.ok(info.name&&info.program.label===label);
   const code=info.program.pair.join('/');
   if(!programs.has(code))programs.set(code,[d,info]);
  }
 }
}
console.log({entries:orig.length,models:models.size,exempt,capacity,venues,stats,groups:lotIds.size,programs:programs.size});
assert.equal(lotIds.size,lots.length);
assert.equal(Object.keys(stats).length,6);
for(const [d,i] of programs.values())for(const size of [0,3])for(const mirror of [-1,1])
 checkRoom({...d,size},{...i,mirror});
console.log({trials,rooms,actions,parts:[...uses].sort(),failures:failures.length},failures.slice(0,24));
assert.equal(failures.length,0);

// Run both directions of every generated bridge. Render plans are evaluated
// with the normal layout code so scene-only errors also fail this check.
const {skyBridge}=await import('../src/buildings/facility-annex.js');
const {facilityFront}=await import('../release/venue-style.js');
const points=new Map(list.map(r=>[r[0],r]));
const links=new Set();
let ends=0,facades=0;
globalThis.Image=class {};
const noop=()=>{},v={T:{MeshStandardMaterial:class{}},board:noop};
const solid=(x,y,z,w,h,d,color)=>{
 assert.ok([x,y,z,w,h,d].every(Number.isFinite)&&w>0&&h>0&&d>0&&color);
};
const k={box:solid,finishBox:(_, ...args)=>solid(...args),leaves:noop};
for(const [seed,f] of models){
 const row=points.get(seed),width=row[7],kind=row[4];
 const span=Math.min(width,5+seed%6),door=Math.min(width-.08,kind===4?4:3.1);
 facilityFront({seed,facility:f,levels:row[5],height:row[12]},solid,span,door);
 facades++;
 if(!f.bridge)continue;
 const b=f.bridge,target=models.get(b.seed),peer=points.get(b.seed);
 assert.equal(f.type,'hospital');
 assert.equal(target.type,'hospital');
 assert.equal(f.lot.id,target.lot.id);
 assert.equal(target.bridge.seed,seed);
 assert.ok(seed!==b.seed&&row[5]>=2&&peer[5]>=2);
 assert.equal(b.distance,Math.hypot(row[1]-peer[1],row[2]-peer[2]));
 assert.ok(b.distance>=9&&b.distance<91);
 const steps=[],entry={facility:f,crossBridge:()=>b.seed};
 const plan=skyBridge({entry,v,k,spot:(x,z,t,fn)=>steps.push([x,z,t,fn()])},()=>seed);
 assert.deepEqual(steps,[[0,.76-plan.D,'进入'+b.label,b.seed],[0,plan.D-.76,'返回原楼',seed]]);
 assert.equal(plan.D*2,b.distance);
 links.add(Math.min(seed,b.seed));ends++;
}
assert.equal(ends,links.size*2);
assert.equal(links.size,66);
console.log({facades,bridges:links.size,ends});
