import assert from 'node:assert/strict';
import {suitePlan} from '../src/buildings/building-plan.js';
import {furnishSuite} from '../src/buildings/room-furniture.js';
import {roomClear} from '../src/roads/road-clearance.js';

const noop=()=>{},k={box:noop,ball:noop,cyl:noop,leaves:noop,rod:noop,face:noop};
export let trials=0,actions=0,rooms=0;
export const failures=[],uses=new Set();
export function checkRoom(entry,suite){
 const plan=suitePlan(entry,suite),solids=[],spots=[];
 const {W,D,zones,walls}=plan;
 const block=(x,z,w,h)=>{
  assert.ok([x,z,w,h].every(Number.isFinite)&&w>0&&h>0);
  solids.push([x,z,w/2,h/2]);
 };
 for(const wall of walls)block(...wall);
 furnishSuite({entry,k,v:{board:noop},block,person:(x,z)=>block(x,z,.32,.32),
  spot:(x,z,t,fn,r=1.52)=>spots.push([x,z,t,r]),dispatch:{state:{cityLife:{goods:7}}}},plan,suite);
 const open=(x,z)=>Math.abs(x)<W-.39&&Math.abs(z)<D-.39&&roomClear(solids,x,z);
 const step=.15,start=D-1.37,queue=[[0,start]],seen=new Set();
 assert.ok(open(0,start));
 for(let i=0;i<queue.length;i++){
  const [x,z]=queue[i];
  for(const [u,v] of [[x-step,z],[x+step,z],[x,z-step],[x,z+step]]){
   const cell=Math.round(u/step)*512+Math.round((v-start)/step);
   if(seen.has(cell))continue;
   seen.add(cell);
   if(open(u,v))queue.push([u,v]);
  }
 }
 function fail(what){failures.push([suite.name,suite.mirror,suite.extra,what]);}
 for(const a of zones){
  uses.add(a.type);
  if(!queue.some(([x,z])=>Math.abs(x-a.x)<a.width/2-.41&&Math.abs(z-a.z)<a.depth/2-.41))fail(a.name);
 }
 for(const [u,v,text,r] of spots){
  if(!queue.some(([x,z])=>Math.hypot(x-u,z-v)<r-.05&&!walls.some(([a,b,w,h])=>w>h
   ?(z-b)*(v-b)<0&&Math.abs(x+(u-x)*(b-z)/(v-z)-a)<w/2
   :(x-a)*(u-a)<0&&Math.abs(z+(v-z)*(a-x)/(u-x)-b)<h/2)))fail(text);
 }
 trials++;actions+=spots.length;rooms+=zones.length;
}
