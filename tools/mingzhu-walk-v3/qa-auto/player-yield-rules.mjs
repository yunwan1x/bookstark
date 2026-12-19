import assert from 'node:assert/strict';
import {contactSystem} from '../src/traffic/drive-impact.js';

const view={driving:true,x:0,y:0,z:0,heading:0,halfWidth:1,halfLength:2.2,speed:6};
const car={x:0,y:0,z:8,heading:Math.PI,halfWidth:.95,halfLength:2.2,speed:3};
function run(player,pose,clear=()=>true){
  const contact=contactSystem(),actor={pose};
  for(let i=0;i<60;i++){
    contact.frame(1/30,player,clear);
    const before=actor.pose;
    contact.reset('pose');
    assert.equal(actor.pose,pose);
    contact.vehicle(actor,'pose');
    assert.ok(Math.hypot(actor.pose.x-before.x,actor.pose.z-before.z)<.08);
  }
  const result=actor.pose;
  for(let i=0;i<120;i++){
    contact.frame(1/30,{...player,z:54},clear);
    contact.reset('pose');
    contact.vehicle(actor,'pose');
  }
  assert.equal(actor.pose,pose);
  return result;
}
assert.ok(run(view,car).x>2);
assert.ok(run(view,car,q=>q.x<=0).x< -2);
assert.equal(run(view,car,()=>false),car);
assert.equal(run(view,{...car,y:5}).x,0);
assert.equal(run({...view,driving:false},car),car);
assert.ok(run({...view,speed:0},{...car,z:4.6,speed:0}).x>2);
assert.ok(run({...view,reversing:true},{...car,z:-8}).x>2);
assert.ok(run({...view,heading:Math.PI/2},{...car,x:9,z:0,heading:-Math.PI/2}).z< -2);
const people=contactSystem();
let q;
for(let n=0;n<80;n++){
  people.frame(.025,view,()=>true);
  people.walkers.length=0;
  q=people.pedestrian('crossing',-.1,0,6);
}
assert.ok(q.x< -1.5);
assert.equal(people.walkers[0].p,q);
console.log('PASS head-on traffic, blocked sides, standstill, reverse, rotation, split levels, pedestrians and return');
