import assert from 'node:assert/strict';
import {test} from 'node:test';
import {d1Corner,pickLotusLanding} from '../src/landmarks.js';
import {WALKS,walkCheckpoint} from '../src/district.js';

const arm={paint:1,width:10,inbound:5,roadName:'繁华大道',at:(u,v)=>[379+u,273+v]};
const site={x:379,z:273,fixture:'lotusMetroSignals',arms:[arm]};
test('D1 guide is north-up: street above park, D1 northwest of the crossing',()=>{
 const panels=[],labels=new Map(),roads=[],dots=[];
 d1Corner({box(){},cyl(){},planter(){},rod(){},solid(){},face(...p){panels.push(p);}});
 assert.equal(panels.length,2,'reuse the existing guide and line header');
 const panel=panels.find(p=>p[3]===1.61&&p[4]===2.25);
 panel[5]({save(){},restore(){},scale(){},beginPath(){},arc(x,y,r){dots.push({x,y,r});},fill(){},
  fillRect(x,y,w,h){if((w>400&&h<50)||(w<50&&h>300))roads.push({x,y,w,h});},
  fillText(text,x,y){labels.set(text,{x,y});}
 },512,720);
 assert(labels.has('↑ 北')&&labels.has('您在这里')&&labels.has('街区方位 · 游戏示意'));
 const order=['欧风街','明珠广场','音乐喷泉','瑞士酒店','繁华大道'];
 for(let i=1;i<order.length;i++)assert(labels.get(order[i-1]).y<labels.get(order[i]).y,order[i]);
 const d1=dots.find(p=>p.r===14);
 assert(d1.x+d1.r<roads.find(r=>r.h>r.w).x&&d1.y+d1.r<roads.find(r=>r.w>r.h).y);
});
test('D1 sign sits just outside the glass and does not narrow the tactile strip',()=>{
 const panels=[],solids=[];
 d1Corner({box(){},cyl(){},planter(){},rod(){},solid(...p){solids.push(p);},face(...p){panels.push(p);}});
 // Same existing game frame as the D1 canopy in metro-kit.js, not real-world dimensions.
 const c=Math.cos(.32),s=Math.sin(.32),span=Math.hypot(7,13.92);
 const offset=(u,v)=>((316.2+u*c+v*s-310.32)*7+(249.3-u*s+v*c-251.92)*13.92)/span;
 for(const [u,,v,,,,yaw] of panels){
  assert(Math.abs(.32+yaw-Math.atan2(7,13.92))<.001);
  assert(offset(u,v)>2.12&&offset(u,v)<2.17);
 }
 const [u,v,hw,hd,,yaw]=solids[0];
 assert(offset(u,v)+hd<2.17,'no new wall across the approach');
 assert(v+Math.sin(yaw)*hw+hd<2.79-.17,'keep clear of the first tactile tile');
});
test('lotus landing is selected on an existing painted crossing and faces it',()=>{
 const loc=pickLotusLanding([site],()=>true,()=>0);
 assert.equal(loc?.road,'繁华大道');
 assert(Math.abs(loc.x-379)>5);
 assert(Math.cos(loc.yaw)<.01);
 assert(Math.sin(loc.yaw)>0,'close D1 side should face east toward crossing');
 assert.equal(pickLotusLanding([{...site,arms:[{...arm,paint:0}]}],()=>true,()=>0),null);
});
test('no waypoint is placed if all sidewalk probes are unsafe',()=>{
 assert.equal(pickLotusLanding([site],()=>false,()=>0),null);
 assert.equal(pickLotusLanding([site],()=>true,(x,z)=>z*.70),null);
 assert.equal(pickLotusLanding([{...site,fixture:'other',x:600,z:900}],()=>true,()=>0),null);
});
test('corridor checkpoints are separate from the previous study and season routes',()=>{
 const route=WALKS.find(r=>r.id==='mingzhu-lotus-runyuan');
 assert.deepEqual(route.stops.map(s=>s[0]),['mingzhuD1Guide','lotusWalkCrossing','runyuanGate']);
 assert(!walkCheckpoint(route,1,{}, {x:0,z:0}));
 assert(walkCheckpoint(route,1,{lotusWalkCrossing:[17,20]}, {x:17,z:20}));
});

test('the original D1 crossing endpoints can supply a landing if it is not in the generated table',()=>{
 const surveyed=[{ends:[[349,248],[352.3,299.4]]}];
 const loc=pickLotusLanding([],()=>true,()=>0,surveyed);
 assert(loc && loc.z<248);
 assert(loc.road.includes('莲花路'));
 assert.equal(pickLotusLanding([],()=>false,()=>0,surveyed),null);
});
