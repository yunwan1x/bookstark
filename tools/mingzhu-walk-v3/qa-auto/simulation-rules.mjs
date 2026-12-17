// Stand-alone rule tests. No renderer or external API is used here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lod,citySimulation,randomStream} from '../src/core/city-simulation.js';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {roamingTraffic} from '../src/traffic/roaming-traffic.js';
import {routine,behaviorAt,transitStop,boardingAt} from '../src/characters/behavior-mods.js';
import {walkRoute,followLeg,parkingOptions} from '../src/transit/trip-legs.js';
import {followSpeed} from '../src/traffic/traffic-flow.js';
const land=JSON.parse(readFileSync(new URL('../infill/blocks.json',import.meta.url)));
land.context=JSON.parse(readFileSync(new URL('../infill/street-context.json',import.meta.url)));
const row=(id,pts)=>['road',id,id,'secondary',0,pts];
const roadways=[row('start',[[-50,0],[0,0]]),row('direct',[[0,0],[100,0]]),
 row('bypass',[[0,0],[0,30],[100,30],[100,0]]),row('end',[[100,0],[150,0]])];
const tags={direct:{maxheight:'2.2',maxspeed:'40'}};
const nav=streetNavigation(roadways,tags),model=citySimulation(land,nav,tags,()=>7.5);
const day={days:0,minute:360,match:true,time:0,stage:0};
model.addHub('rail',0,0,600);model.advance(day,false,false);
assert.equal(model.totals.landTiles,land.tiles.length);
assert.ok(model.protectedAt(614.5,-71.64));
assert.ok(model.protectedAt(-90000,1));assert.ok([...model.cells.values()].every(c=>c.context));
assert.equal(model.zoneTotals.size,land.palette.length);
for(const [k,v] of land.tiles){
 const c=model.cells.get(k);assert.equal(model.at(c.x,c.z).zone,land.palette[v]);
 assert.ok(c.cars>=0&&c.people>=0&&c.load>0);
}
const sloped=streetNavigation(roadways,tags);
const gradients=citySimulation(land,sloped,tags,()=>7.5,(x,z)=>x*.09);
const uphill=sloped.segments[1];
assert.ok(gradients.cost(uphill,uphill.a)>gradients.cost(uphill,uphill.b));
const first=model.at(5,5).load;
model.advance(day,true,true);assert.ok(model.at(5,5).load>first);
assert.equal(model.wet,1);
model.advance({...day,stage:3},false,false);assert.ok(model.at(5,5).load<first);
nav.setTraffic(model);
const a={x:-39,z:0,way:'start',vehicle:{width:1.9,height:1.65}},b={x:139,z:0,way:'end'};
const route=(a,b,net=nav)=>net.route(a,b).map(p=>p.way);
const index=start=>{
 const it=nav.carIndex(start);let itState;
 do itState=it.next();while(!itState.done);
 return itState.value;
};
assert.ok(route(a,b).includes('direct'));
assert.ok(route({...a,vehicle:{width:2,height:2.3}},b).includes('bypass'));
assert.equal(nav.route({...a,vehicle:{width:7.48,height:2}},b),null);
model.observe([21,45,63].map(x=>({x,z:0,heading:Math.PI/2,speed:1})));
assert.ok(route(a,b).includes('bypass'));
assert.deepEqual(route(a,b),route(a,b,index(a)));
assert.ok(route(b,a).includes('direct'));
assert.doesNotThrow(()=>JSON.stringify(nav.route(a,b)));
model.advance({...day,time:11},false,false);model.observe([]);
assert.ok(route(a,b).includes('direct'));
assert.deepEqual([0,100,100.01,500,500.1,2000,2000.1].map(d=>lod(d)),[0,0,1,1,2,2,3]);
assert.equal(lod(0,true),3);
const oneWay=[row('loop',[[0,0],[0,70],[0,140],[0,210],[0,280],[0,350],[95,350],[95,0],[0,0]])];
function attempt(tags,traffic,clear=()=>true){
 const nav=streetNavigation(oneWay,{loop:tags});
 citySimulation(land,nav,{loop:tags},()=>7.5);
 const roam=roamingTraffic(nav,{width:()=>7.5,inside:()=>true,bridges:new Set(),random:randomStream(1)});
 const road=roam.create({x:0,z:1,heading:0});
 const old={...road.at(92),speed:9,y:0};
 const lead={...old,z:old.z+17,speed:3},rear={...old,x:old.x+old.altX,z:old.z-9,speed:15};
 assert.ok(followSpeed(old,lead,1)<followSpeed(old,lead,0));
 const side=road.pass(92,old,traffic?[lead,rear]:[lead],clear);
 if(side){
  assert.equal(road.changing(95),side);
  let prev=old;
  for(let i=1;i<=40;i++){
   const pt=road.at(92+i);
   assert.ok(Math.abs(pt.x-prev.x)<.29);prev=pt;
  }
  assert.ok(Math.abs(prev.x-old.x)>2.85);assert.equal(road.changing(132),0);
 }
 return !!side;
}
const lanes={oneway:'yes',lanes:'2'};
assert.ok(attempt(lanes,false));assert.ok(!attempt(lanes,true));assert.ok(!attempt(lanes,false,()=>false));
assert.ok(!attempt({...lanes,lanes:'1'},false));assert.ok(!attempt({...lanes,oneway:'no'},false));
for(const kind of ['locker','bench','kiosk','advert','site','fitness']){
 const script=routine(kind),seen=new Set();
 for(let i=0;i<300;i++){
  const p=behaviorAt(script,i/10,158,true);
  assert.deepEqual(p,behaviorAt(script,i/10,158,true));seen.add(p.key);
  assert.ok(p.along>=-3.8&&p.along<=0);
  if(p.parcel)assert.ok(!p.umbrella);
  assert.ok(!behaviorAt(script,i/10,158,false).umbrella);
 }
 assert.equal(seen.size,script.length);
}
const {dwell}=transitStop(1.6,7);
assert.ok(dwell>transitStop(.4,7).dwell);assert.equal(boardingAt(dwell,dwell).doors,0);
const clear=(x,z)=>Math.abs(x-3)>.66||Math.abs(z)>1.4;
const path=walkRoute(0,0,6,0,clear);let x=0,z=0;
assert.ok(path.length>1);
while(path.length){[x,z]=followLeg(path,x,z,.06);assert.ok(clear(x,z));}
assert.equal(x,6);assert.equal(z,0);
const parking=parkingOptions([[0,0,0,4]],[],nav,b=>b.x>0);
const bays=parking.options({coords:[0,0],text:'街口',key:'test'});
assert.equal(bays.length,2);assert.ok(bays.every(p=>p.bay.x>0));
console.log('PASS',land.tiles.length,'tiles, demand, directional queues, clearance, route index, lane changes, rain, stages, actions, stops, parking and indoor walking.');

// Both near-term waypoints are blocked. The first door is unavailable too.
const {autoTravel}=await import('../src/vehicles/auto-travel.js');
let arrived=false;
const canStep=(a,b,reach=Infinity)=>{
 const len=Math.hypot(b.x-a.x,b.z-a.z);
 for(let d=.01;d<=Math.min(len,reach)+.12;d+=.12){
  const f=Math.min(1,d/(len||1)),x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
  if((Math.abs(x)<2&&z>1.3&&z<14)||(Math.abs(x)<1&&z>24))return false;
 }
 return true;
};
const walk=autoTravel({network:()=>({}),clear:canStep,hud:()=>{},notify:()=>{},arrive:()=>arrived=true});
const start={x:0,z:0,bodyYaw:0,speed:0};
assert.ok(walk.start(start,{text:'座驾',coords:[0,27],doors:[{x:0,z:27},{x:4,z:27}]},'foot'));
for(let i=0;i<700&&walk.active;i++){
 const move=walk.tick(start,.05);
 if(!move)continue;
 const old={...start};
 start.x+=Math.sin(move.heading)*move.speed*.05;start.z+=Math.cos(move.heading)*move.speed*.05;
 start.speed=move.speed;start.bodyYaw=move.heading;assert.ok(canStep(old,start));
}
assert.ok(arrived&&Math.hypot(start.x-4,start.z-27)<.6);
console.log('PASS pickup path around queue to alternate door.');

// Closing the last block must not send an arriving car around a 4 km loop.
let jam=true,reroutes=0,done=false;
const garage={x:0,z:28};
const shortTrip=autoTravel({
 network:()=>({route:(a,b)=>[a,b],*plan(a,b){reroutes++;yield;return [a,{x:2100,z:0,way:1},b];}}),
 clear:(a,b)=>!jam||b.x>10,hud:()=>{},notify:()=>{},arrive:()=>done=true
});
const carAtGate={x:0,z:0,bodyYaw:0,speed:0};
assert.ok(shortTrip.start(carAtGate,{coords:[0,28],text:'地库',exact:true},'car'));
for(let i=0;i<680;i++)shortTrip.tick(carAtGate,.05);
assert.ok(reroutes>0&&shortTrip.active);
assert.ok(shortTrip.course.points.every(q=>Math.hypot(q.x,q.z)<=28));
jam=false;
for(let i=0;i<260&&shortTrip.active;i++){
 const m=shortTrip.tick(carAtGate,.05);if(!m)continue;
 carAtGate.z+=Math.cos(m.heading)*m.speed*.05;carAtGate.speed=m.speed;
}
assert.ok(done&&Math.abs(carAtGate.z-garage.z)<.5);
console.log('PASS short final approach waits out a queue and resumes.');

// Staggered openings in two medians. The geometrically valid first leg
// remains closed until the moving roadblock clears.
{
 let finished=false,locked=true,scans=0;
 const surface=(a,b,limit=Infinity)=>{
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)||1;
  scans++;
  for(let t=0;t<=Math.min(limit,d)+.05;t+=.05){
   const x=a.x+dx*Math.min(1,t/d),z=a.z+dz*Math.min(1,t/d);
   if((Math.abs(z-6)<.7&&x<4.2)||(Math.abs(z-13)<.7&&x>-3.5))return false;
  }
  return true;
 };
 const clear=(a,b,limit)=>!(locked&&b.z>1.4)&&surface(a,b,limit);
 const walker=autoTravel({network:()=>({}),footSurface:surface,clear,hud:()=>{},notify:()=>{},arrive:()=>finished=true});
 const p={x:0,z:0,bodyYaw:0,speed:0};
 assert.ok(walker.start(p,{text:'隔离带对面',coords:[0,20]},'foot'));
 for(let i=0;i<1100&&walker.active;i++){
  locked=i<95;
  const m=walker.tick(p,.05);if(!m)continue;
  const old={...p};
  p.x+=Math.sin(m.heading)*m.speed*.05;p.z+=Math.cos(m.heading)*m.speed*.05;
  p.speed=m.speed;p.bodyYaw=m.heading;
  assert.ok(clear(old,p)&&(!locked||p.z<1.5));
 }
 assert.ok(scans&&finished&&Math.hypot(p.x,p.z-20)<.65);
 console.log('PASS staggered divider crossings and temporary closure.');
}

{
 const {gardenBarriers}=await import('../src/roads/road-clearance.js');
 const {crossingMargin}=await import('../src/traffic/traffic-flow.js');
 const edge=gardenBarriers();
 edge.add({x:0,z:0,heading:0,width:.5,length:8});
 const p={x:.53,z:0,heading:0,halfLength:.26,halfWidth:.26,walkRadius:.26};
 for(let i=0;i<32;i++)assert.ok(!edge.blocks({...p,heading:i*Math.PI/16},0,p));
 assert.ok(edge.blocks({...p,x:.47},0,p));
 const long={x:119.3,z:-449.4,heading:2.54,halfLength:6.01,halfWidth:1.27,speed:0,y:0};
 const other={x:123.8,z:-448.7,heading:-2.31,halfLength:2.5056,halfWidth:1.0404,speed:0,y:0};
 assert.ok(crossingMargin(long,other,.25)<.1);
 assert.equal(crossingMargin(other,long,.25),.25);
 assert.equal(followSpeed(long,other),Infinity);assert.equal(followSpeed(other,long),0);
 assert.equal(crossingMargin(long,{...other,speed:1},.25),.25);
 console.log('PASS turn alongside a rail and perpendicular bus clearance.');
}
