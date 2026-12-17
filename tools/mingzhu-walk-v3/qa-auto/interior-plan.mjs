import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildingCapacity,corridorPlan,suitePlan,suiteInfo} from '../src/buildings/building-plan.js';
import {furnishSuite} from '../src/buildings/room-furniture.js';
const rows=JSON.parse(fs.readFileSync('release/assets/blocks.json')),keys=new Set(),tested=new Set();
let homes=0,all=0,units=0,max=0,problems=[];
const nothing=()=>{},k={face:nothing,box:nothing,ball:nothing,leaves:nothing,cyl:nothing,rod:nothing};
function audit(entry,info,key){
 const p=suitePlan(entry,info),obstacles=[...p.walls],spots=[],{W,D}=p;
 const block=(...a)=>obstacles.push(a);
 furnishSuite({k,v:{board:nothing},entry,block,person:(x,z)=>block(x,z,.32,.32),spot:(x,z,text,f,r=1.52)=>spots.push([x,z,r,text]),dispatch:{state:{cityLife:{goods:7}}}},p,info);
 const open=(x,z)=>Math.abs(x)<W-.39&&Math.abs(z)<D-.39&&!obstacles.some(([a,b,w,h])=>Math.abs(x-a)<w/2+.21&&Math.abs(z-b)<h/2+.21);
 const step=.17,queue=[[0,D-1.37]],seen=new Set();
 for(let idx=0;idx<queue.length;idx++){
  const [x,z]=queue[idx];
  for(const [X,Z] of [[x+step,z],[x-step,z],[x,z+step],[x,z-step]]){
   const id=Math.round(X/step)*200+Math.round(Z/step);
   if(!seen.has(id)&&open(X,Z)){seen.add(id);queue.push([X,Z]);}
  }
 }
 for(const a of p.zones){
  if(!queue.some(([x,z])=>Math.abs(x-a.x)<a.width/2-.35&&Math.abs(z-a.z)<a.depth/2-.36))
    problems.push([key,'unreachable',a.name]);
 }
 for(const [a,b,r,text] of spots)if(!queue.some(([x,z])=>Math.hypot(x-a,z-b)<r-.1))problems.push([key,'action',text]);
}
for(const [seed,x,z,,kind,levels,size] of rows){
 assert.ok(!keys.has(seed));keys.add(seed);
 const entry={seed,x,z,kind,levels,size},cap=buildingCapacity(entry);
 let total=0;max=Math.max(max,levels);
 if(cap.units>1)units++;
 for(let unit=1;unit<=cap.units;unit++)for(let f=1;f<=levels;f++){
  const hall=corridorPlan(entry,unit,f);
  const ids=new Set();
  for(const d of hall.doors){
   assert.equal(d.id,seed+'/'+unit+'/'+(f*100+d.index));
   assert.ok(!ids.has(d.id));ids.add(d.id);total++;
   const key=[kind,size,d.variant,d.mirror].join('-');
   if(!tested.has(key)){
    assert.deepEqual(suiteInfo(entry,unit,f,d.index),suiteInfo({...entry},unit,f,d.index));
    tested.add(key);audit(entry,d,key);
   }
  }
  assert.equal(ids.size,cap.perFloor);
 }
 assert.equal(total,cap.total);all+=total;if(!kind)homes+=total;
}
console.log({buildings:keys.size,max,all,homes,units,layouts:tested.size,problems:problems.length});
if(problems.length)console.log(problems.slice(0,12));
assert.equal(problems.length,0);
// The existing Runyuan lobbies have two doors, including one handcrafted home.
const estate=JSON.parse(fs.readFileSync('release/assets/site-map.json')).data.find(s=>s.source==='way/846186629');
const doors=new Set();
for(const {number,floors} of estate.blocks){
 const entry={seed:0x100000000+number,kind:0,size:2,x:634.9,z:-62.5};
 for(let floor=1;floor<=floors;floor++)for(const index of [1,2]){
  const info=suiteInfo(entry,1,floor,index);
  assert.ok(!doors.has(info.id));doors.add(info.id);
  assert.equal(info.number,floor*100+index);
  if(number===3&&info.number===201)continue;
  assert.match(info.name,/^[一两三]室一厅$/);
  assert.ok(tested.has([0,2,info.variant,info.mirror].join('-')));
 }
}
console.log({runyuan:estate.blocks.length,doors:doors.size,total:all+doors.size});
