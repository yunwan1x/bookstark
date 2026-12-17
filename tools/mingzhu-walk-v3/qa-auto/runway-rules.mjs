import assert from 'node:assert/strict';
import {airportFlight,flightRunway,flightControls,extendedRunway,runwayHalfWidth} from '../src/airport/airport-flight.js';
import {airportPlan} from '../src/airport/airport-plan.js';
import {expandMap} from '../src/world/map-paths.js';
import {readFileSync as read} from 'node:fs';
import {insideHall,core,doors,front} from '../src/airport/terminal-plan.js';
const raw=JSON.parse(read('release/assets/district.json'));
const data=expandMap(raw,read('release/assets/'+raw.pathFile));
const measured=data.luogangMap.runway,runway=flightRunway(extendedRunway(measured));
assert.ok(Math.abs(runway.length-2916.08)<.05);
assert.equal(runwayHalfWidth,30);
console.log('runway',runway.length,runwayHalfWidth*2);
for(const end of [14,32])for(const passenger of [false,true])for(const dt of [1/60,.05,.064]){
 const sim=airportFlight(runway,end,passenger),p=sim.p,keys=new Set(['KeyW']);
 const [from]=runway.locate(p.x,p.z);
 for(let i=0;i<4000&&p.ground;i++){
  if(p.speed>=65)keys.add('ArrowDown');
  sim.step(dt,passenger?{}:flightControls(keys));
 }
 const [position,drift]=runway.locate(p.x,p.z),roll=Math.abs(position-from),remaining=end===14?runway.length-position:position;
 assert.ok(Math.abs(remaining-p.remaining)<.001);
 assert.ok(!p.ground&&remaining>1500&&roll>500&&Math.abs(drift)<.1);
 if(dt===.05)console.log(JSON.stringify({end,passenger,time:p.seconds,speed:p.speed,roll,remaining}));
}
const plan=airportPlan(measured);
for(const s of plan.movements){
 let p=plan.state(s,0),stages=new Set(),max=0;
 for(let j=1;j<=plan.period*20;j++){
  const q=plan.state(s,j/20);stages.add(q.stage);
  max=Math.max(max,Math.hypot(p.x-q.x,p.z-q.z,p.alt-q.alt));p=q;
 }
 assert.ok(max<8.8,s.gate+' gap '+max);
 for(const stage of ['推出','滑出','进入跑道','滑跑','起飞','进近','着陆','滑入','入位','登机中'])assert.ok(stages.has(stage));
}
const layout=p=>p.slots.map(s=>[s.gate,s.airline.code,s.model,s.flight,s.reg,s.destination]);
assert.deepEqual(layout(plan),layout(airportPlan(measured)));
assert.notDeepEqual(layout(plan),layout(airportPlan(measured,'other')));
for(const seed of [plan.seed,'other','test-3']){
 const p=airportPlan(measured,seed);
 assert.equal(new Set(p.slots.map(s=>s.airline.code)).size,13);
 assert.equal(new Set(p.slots.map(s=>s.model)).size,9);
 assert.equal(p.main.length,15);assert.equal(p.slots.filter(s=>!s.cargo).length,17);
 assert.equal(new Set(p.slots.map(s=>s.gate)).size,p.slots.length);
 for(const s of p.main){
  assert.ok(insideHall(...s.gatePoint,1.07),s.gate);
  assert.equal(s.wide,!s.port);
  assert.ok(!insideHall(p.center-s.z,s.x-core,-15));
 }
}
for(const x of doors)assert.ok(insideHall(x,front+4,1.07));
let gap=Infinity;
for(let j=0;j<plan.period*4;j++){
 const poses=plan.slots.map(s=>plan.state(s,j/4));
 const active=poses.filter(p=>Math.abs(p.x)<30&&p.alt<12&&p.z>=-100&&p.z<=plan.axis.length);
 assert.ok(active.length<=1,'runway occupied by two planes at '+j/4);
 for(let i=0;i<poses.length;i++)for(let k=0;k<i;k++){
  const a=poses[i],b=poses[k];
  gap=Math.min(gap,Math.hypot(a.x-b.x,a.z-b.z,a.alt-b.alt));
 }
}
assert.ok(gap>49);
console.log('17 passenger gates, 13 carriers, 9 airframes. Minimum centre spacing',gap,'metres');
