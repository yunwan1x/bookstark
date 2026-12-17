import assert from 'node:assert/strict';
import {footprint,wallDepth,beyondWall,roomClear,shapeReach,motionSteps,boxDepth,walkingBody,cycleBody,defaultCarBody as car} from '../src/roads/road-clearance.js';
const flat=[[-12,0],[12,0],[12,10],[-12,10],[-12,0]];
const bus={halfWidth:1.19,halfLength:4.35};
for(const b of [car,cycleBody,bus,walkingBody]){
 for(let i=0;i<360;i++){
  const h=i*Math.PI/180;
  const reach=b.walkRadius??Math.abs(Math.cos(h))*b.halfLength+Math.abs(Math.sin(h))*b.halfWidth;
  const body=d=>footprint(0,-reach-d,h,b);
  assert.ok(wallDepth(body(.001),flat)<=0);
  assert.ok(wallDepth(body(-.001),flat)>0);
  assert.ok(!beyondWall(body(-.10),flat,body(-.14)));
  assert.ok(beyondWall(body(-.14),flat,body(-.10)));
  assert.ok(beyondWall(body(-.01),flat,body(.2)));
 }
}
const alley=[[-4,-4],[-1.18,-4],[-1.18,3],[1.18,3],[1.18,-4],[4,-4],[4,6],[-4,6],[-4,-4]];
assert.equal(beyondWall(footprint(0,0,0,car),alley),false);
assert.equal(beyondWall(footprint(0,0,.09,car),alley),true);
assert.ok(beyondWall(footprint(-2,0,0,walkingBody),alley));
const corner=footprint(.5,-1.1,.25,car);
assert.ok(boxDepth(corner,1.1,.82,.08,.08)>0);
assert.ok(wallDepth(corner,[[1,.74],[1.2,.74],[1.2,.9],[1,.9],[1,.74]])>0);
assert.ok(Math.abs(shapeReach({radius:.42,halfHeight:.50})-.92)<1e-7);
assert.ok(shapeReach({halfExtents:{x:1.2,y:1.3,z:4.35}})>4.35);
assert.ok(roomClear([[-.93,0,.5,1],[.93,0,.5,1]],0,0));
assert.ok(!roomClear([[0,0,1,1]],1.2,1.2));
assert.ok(roomClear([[0,0,1,1]],1.23,1.23));
for(const b of [car,bus,cycleBody]){
 const D=200/3.6*.05,angle=.12;
 const steps=motionSteps(D,angle,b);
 assert.ok(steps>=8);
 assert.ok((D+angle*Math.hypot(b.halfWidth,b.halfLength))/steps<=.35);
 assert.ok(motionSteps(0,Math.PI/2,b)>2);
}
console.log('1440 headings, retreat, contained pier, tight bend, room corners and high-speed substeps OK');
