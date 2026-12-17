import assert from 'node:assert/strict';
import {roamingTraffic} from '../src/traffic/roaming-traffic.js';
import {streetNavigation} from '../src/roads/street-navigation.js';

// A short arterial with two legal branches. A side spur has no way out.
const data=[
 ['start',[[0,0],[0,50],[0,80]]],
 ['spur',[[0,50],[45,50]]],
 ['west',[[0,80],[-100,80],[-100,-90],[0,-90],[0,0]]],
 ['east',[[0,80],[100,80],[100,-90],[0,-90],[0,0]]],
];
const nav=streetNavigation(data.map(([name,path],i)=>['road',i,name,'secondary',0,path]),
  Object.fromEntries(data.map((_,i)=>[i,{oneway:'yes'}])));
const starts=new Set();
for(let i=1;i<=80;i++){
 let seed=i*58397;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 const factory=roamingTraffic(nav,{width:()=>8,inside:()=>true,bridges:new Set(),random});
 const course=factory.create({x:0,z:4,heading:0});
 assert.ok(course);
 let p=course.at(0);
 assert.equal(p.x,0);assert.equal(p.z,4);
 assert.deepEqual(course.at(4),course.at(4));
 starts.add(course.at(110).name);
 for(let d=1;d<=2500;d++){
   const q=course.at(d);
   assert.ok(Number.isFinite(q.x+q.z+q.heading));
   assert.notEqual(q.name,'spur');
   assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<=1.001);
   assert.ok(Math.cos(q.heading-p.heading)>-.1);
   p=q;
 }
}
assert.deepEqual(starts,new Set(['west','east']));
console.log('80 routes, 200,000 continuous samples, fork diversity, dead end avoidance OK');
