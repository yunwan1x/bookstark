import test from 'node:test';
import assert from 'node:assert/strict';
import {crossingEnvelope,crossingClearance} from '../src/traffic/traffic-flow.js';
const box={west:217.6,east:239.4,north:241.3,south:245.8,floor:0};
const p=(z,more={})=>({x:224,z,y:.095,heading:0,speed:0,halfWidth:.97,halfLength:2.18,...more});
test('D1 zebra: a leader just beyond the paint cannot trap the whole next car on it',()=>{
 const a=p(238.9),b=p(239.3),lead=p(250.4);
 assert.equal(crossingEnvelope(box,a),false);
 assert.equal(crossingEnvelope(box,b),true);
 assert.equal(crossingEnvelope(box,lead),false);
 assert.ok(crossingClearance(box,a,b,[lead]));
 assert.ok(crossingClearance(box,a,b,[{position:lead}]));
 assert.ok(crossingClearance(box,a,b,[{pose:lead,active:true}]));
 assert.ok(!crossingClearance(box,a,b,[{position:lead,taken:true},{pose:lead,active:false},{position:a},null]));
 assert.ok(!crossingClearance(box,a,b,[p(255.6)]));
 assert.ok(!crossingClearance(box,a,b,[]));
 assert.ok(!crossingClearance(box,b,p(240),[lead]),'allow occupants to travel out when collisions/green permit');
 assert.ok(!crossingClearance(box,a,p(239),[lead]),'allow approaching the stop edge');
});
test('raised, adjacent and opposite moving lanes are not used as stopped leaders',()=>{
 const a=p(238.9),b=p(239.3);
 for(const lead of [p(250.4,{x:227.5}),p(250.4,{y:6}),p(250.4,{heading:Math.PI,speed:4}),p(217)])
   assert.ok(!crossingClearance(box,a,b,[lead]));
 assert.ok(!crossingEnvelope(box,p(243,{y:6})));
 assert.ok(crossingEnvelope(box,p(243,{y:0})));
 // The legacy boxes are common to both travel directions and not road tags.
 const reverse=(z,more)=>p(z,{heading:Math.PI,...more});
 assert.ok(crossingClearance(box,reverse(248.3),reverse(247.7),[reverse(236.5)]));
 assert.ok(!crossingClearance(box,reverse(248.3),reverse(247.7),[reverse(232)]));
});
test('a turning body near a corner uses its true projection rather than an axis-aligned vehicle box',()=>{
 const b={west:0,east:10,north:0,south:2};
 const a={x:-1.7,z:-1.7,heading:3*Math.PI/4,halfLength:2,halfWidth:.5};
 assert.ok(!crossingEnvelope(b,a),'unoccupied diagonal corner of the AABB');
 assert.ok(crossingEnvelope(b,{...a,x:-.35,z:1}));
 assert.ok(!crossingEnvelope(b,{...a,x:-4,z:-2.8}));
});
test('whole semi must fit after the stripes, and leader trailer also takes room',()=>{
 const semi=(z)=>p(z,{halfLength:2.8,trailer:p(z-6.5,{halfWidth:1.15,halfLength:3.7})});
 const old=semi(238.3),next=semi(238.8),lead=p(257.2);
 assert.ok(crossingClearance(box,old,next,[lead]));
 assert.ok(!crossingClearance(box,old,next,[p(269)]));
 const leadingTruck={...p(260),trailer:p(252,{halfLength:3.30,halfWidth:1.14})};
 assert.ok(crossingClearance(box,p(238.9),p(239.3),[leadingTruck]));
 assert.ok(crossingEnvelope(box,semi(254)), 'cab outside but rear has not yet cleared');
});
test('bidirectional queue discharges and never stops first vehicle on paint to preserve headway',()=>{
 const leader=p(250.4),follower=p(233.4);
 let entered=false,cleared=false,held=0;
 for(let i=0;i<150;i++){
  if(i>40){leader.speed=3;leader.z+=.15;}
  const next={...follower,z:follower.z+.22};
  if(crossingClearance(box,follower,next,[leader])){held++;assert.ok(!crossingEnvelope(box,follower));continue;}
  // The live driver also keeps its ordinary physical following gap.
  if(leader.z-next.z>=5.7)Object.assign(follower,next);
  entered||=crossingEnvelope(box,follower);
  if(entered&&!crossingEnvelope(box,follower)){cleared=true;break;}
 }
 assert.ok(entered&&cleared&&held>10);
});
