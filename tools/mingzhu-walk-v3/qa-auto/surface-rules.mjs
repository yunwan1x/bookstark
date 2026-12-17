// Deterministic lane geometry. Exercise both the route preview and the movement
// gate: a route cannot pass just by ignoring the collider during its search.
import assert from 'node:assert/strict';
import {chassis,driveTerrain,surfaces} from '../src/roads/drive-surface.js';
import {autoTravel,recoveryStage} from '../src/vehicles/auto-travel.js';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {gardenBarriers} from '../src/roads/road-clearance.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {yieldCycle,followSpeed} from '../src/traffic/traffic-flow.js';
const road=['road','street','test','secondary',0,[[0,0],[0,42],[0,70],[0,120]]];
const yard=['road','yard-8','小区','service',0,[[14,5],[14,24]]];
const terrain=driveTerrain(roadLayout([road],{},()=>5),{surface:x=>x===6?'cycle':x===9?'walk':null},[],[yard],{at:x=>x>24?6:0});
assert.deepEqual([0,3,6,9,14,18,26].map(x=>terrain(x,8).cost),[1,5,5,10,2,20,20]);
{
 const net=streetNavigation([
  ['road','main','大路','residential',0,[[0,0],[0,100]]],
  ['road','yard-8','院路','service',0,[[0,0],[6,100]]]
 ]);
 net.setTraffic({cost:s=>s.way==='yard-8'?2:1});
 const travel=autoTravel({network:()=>net,dropoff:seed=>seed===8?'yard-8':undefined});
 const origin={x:0,z:0},item={seed:8,building:true,coords:[10,100]};
 const job=net.carIndex(origin);
 let indexed;do{indexed=job.next();}while(!indexed.done);
 for(const index of [undefined,indexed.value]){
  assert.equal(travel.preview(origin,item,'car',index).points.at(-1).way,'yard-8');
  assert.equal(travel.preview(origin,{...item,seed:4},'car',index).points.at(-1).way,'main');
 }
}
assert.equal(terrain(26,8),surfaces.soil);assert.equal(terrain(26,8,5),surfaces.road);
assert.deepEqual([0,2.99,3,5.99,6,9.99,10,15].map(t=>recoveryStage(t).limit),[0,0,2,2,5,5,40,40]);
const testGrip=(s,rain=0)=>{
 const car=chassis();
 let speed=25;
 for(let i=0;i<16;i++){
  speed=car.advance(s,0,i,speed,.85,rain,.05).velocity;
  car.travel(speed*.05,.05);
 }
 const result=[speed,Math.abs(car.slip),car.bob];
 for(let i=0;i<45;i++){car.advance(s,0,16,0,0,rain,.05);car.travel(0,.05);}
 assert.ok(Math.abs(car.slip)<.001&&Math.abs(car.bob)<.001);
 return result;
};
const asphalt=testGrip(surfaces.road),grass=testGrip(surfaces.grass),wet=testGrip(surfaces.grass,1),hedge=testGrip(surfaces.verge);
assert.equal(asphalt[0],25);assert.ok(asphalt[0]>grass[0]&&grass[0]>wet[0]&&grass[0]>hedge[0]);
assert.ok(hedge[2]!==0&&asphalt[1]===0&&wet[1]>grass[1]&&grass[1]>0);
// One second of coasting through a wet verge. Frame rate and direction
// must not change the total impulse when crossing the lip.
function coast(fps,speed){
 const car=chassis();
 car.advance(surfaces.road,0,0,speed,0,.7,1/fps);
 for(let i=0;i<fps;i++)speed=car.advance(surfaces.verge,0,i/fps,speed,0,.7,1/fps).velocity;
 return speed;
}
const expected=20*.75*Math.exp(-surfaces.verge.drag*(1+.7*(1-surfaces.verge.grip*(1-.7*(1-surfaces.verge.grip)*.48))*.74));
for(const hz of [20,30,60,120]){
 assert.ok(Math.abs(coast(hz,20)-expected)<1e-8);
 assert.ok(Math.abs(coast(hz,-20)+expected)<1e-8);
}
const dims={halfWidth:1.01,halfLength:2.20},body=(x,z,heading=0)=>({x,z,heading,...dims});
function put(grid,x,z,width,length,kind='concrete'){grid.add({x,z,width,length,kind,heading:0});}
for(const kind of ['rail','concrete','trunk','verge','median']){
 const g=gardenBarriers();put(g,0,0,.6,4,kind);
 assert.equal(g.blocks(body(0,0),0),true);
 assert.equal(g.blocks(body(0,0),0,null,true),!['median','verge'].includes(kind));
 assert.equal(g.blocks(body(0,0),6),false);
}
function run({name,terrain='road',occupied=Infinity,red=false,after=0}){
 const net=streetNavigation([road],{}),fixed=gardenBarriers(),obstacle=gardenBarriers();
 for(let z=-20;z<=150;z+=10)for(const side of [-1,1]){
  put(fixed,side*7,z,.3,10);
  if(['verge','rail'].includes(terrain))put(fixed,side*2.45,z,.9,10,terrain);
 }
 put(obstacle,0,38,2.1,4.6);
 let time=0,arrived=false,wait,leave,firstCross,lastCross,max=0;
 const p={x:0,z:5,bodyYaw:0,speed:0},seen=new Set();
 const surface=(x,z,h)=>fixed.planted(body(x,z,h),0)?surfaces.verge:Math.abs(x)<1.15?surfaces.road:surfaces[terrain]??surfaces.grass;
 const clear=(a,b,reach=Infinity,allow=false)=>{
  const d=Math.hypot(b.x-a.x,b.z-a.z),length=Math.min(reach,d);
  const heading=b.motion?b.heading:Math.atan2(b.x-a.x,b.z-a.z);
  let prev=body(a.x,a.z,a.heading??a.bodyYaw??heading);
  for(let i=1;i<=Math.ceil(length/.5);i++){
   const f=Math.min(length,i*.5)/d;
   const q=body(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f,heading);
   if(fixed.blocks(q,0,prev,allow)||time<occupied&&obstacle.blocks(q,0,prev))return false;
   prev=q;
  }
  return true;
 };
 const planner=autoTravel({network:()=>net,clear,surface,speedLimit:()=>red&&time<18?0:Infinity,
  hud:s=>{if(s)seen.add(s);if(s==='等待通行')wait??=time;},notify:()=>{},arrive:()=>arrived=true});
 assert.ok(planner.start(p,{text:name,coords:[0,109]},'car'));
 for(let frame=0;planner.active&&frame<1700;frame++){
  time=frame*.05;
  const m=planner.tick(p,.05);
  if(!m){p.speed=0;continue;}
  const {heading,speed}=m;
  const q={x:p.x+Math.sin(heading)*speed*.05,z:p.z+Math.cos(heading)*speed*.05,bodyYaw:heading,speed,heading,motion:true};
  if(red&&time<18)assert.equal(speed,0);
  if(!clear(p,q,Infinity,planner.crossingBeds)){p.speed=0;continue;}
  if(surface(p.x,p.z,p.bodyYaw)===surfaces.verge)assert.ok(Math.abs(speed)<=surfaces.verge.auto+.001);
  Object.assign(p,q);max=Math.max(max,Math.abs(p.x));
  if(Math.abs(p.x)>.3)leave??=time;
  if(planner.crossingBeds){firstCross??=time;lastCross=time;}
  if(p.z>94)assert.equal(planner.crossingBeds,false);
 }
 console.log(name,{arrived,time,wait,leave,firstCross,lastCross,max});
 if(terrain==='rail'){
  assert.ok(planner.active&&!arrived&&p.z<38);
  planner.stop();assert.ok(!planner.crossingBeds);return;
 }
 assert.ok(arrived&&Math.abs(p.z-109)<1.5,name+' '+[...seen].join('/')+' '+JSON.stringify(p));
 if(!Number.isFinite(occupied))assert.ok(leave-wait>=after-.05&&max>1.9);
 if(terrain==='verge'&&occupied===Infinity)assert.ok(firstCross-wait>=9.95&&lastCross<time);
 if(red)assert.ok(wait>=18&&seen.has('路口等候放行'));
 if(occupied===4)assert.ok(max===0);
}
run({name:'brief',occupied:4});
run({name:'asphalt',after:3});
run({name:'shoulder',terrain:'cycle',after:6});
run({name:'red then grass',terrain:'grass',after:10,red:true});
run({name:'shrubs',terrain:'verge',after:10});
run({name:'hard divider',terrain:'rail'});

// A standing queue covers the original destination. A second entrance
// belongs to the same station. A booked bay may never complete here.
function blockedDestination(kind){
 const net=streetNavigation([road],{});
 const stop={key:'A',text:kind,coords:[0,109]},other={key:'B',text:'other',coords:[0,72]};
 if(kind==='garage'||kind==='bay')Object.assign(stop,{exact:true,leg:true});
 if(kind==='garage')stop.garage={yaw:0,at:(x,z)=>[x,116+z]};
 const edge=kind==='garage'?107:96;
 const p={x:0,z:64,bodyYaw:0,speed:0},messages=new Set();
 let end=null;
 const clear=(a,b,reach=Infinity)=>{
  const d=Math.hypot(b.x-a.x,b.z-a.z),f=Math.min(1,reach/(d||1));
  return a.z+(b.z-a.z)*f<edge&&Math.abs(a.x+(b.x-a.x)*f)<3.5;
 };
 const planner=autoTravel({network:()=>net,clear,surface:()=>surfaces.road,hud:m=>messages.add(m),notify:()=>{},
   entrances:()=>kind==='station'?[stop,other]:[],arrive:(item,away)=>end={key:item.key,away}});
 assert.ok(planner.start(p,stop,'car'));
 for(let i=0;i<1600&&planner.active;i++){
  const m=planner.tick(p,.05);
  if(!m){p.speed=0;continue;}
  const q={x:p.x+Math.sin(m.heading)*m.speed*.05,z:p.z+Math.cos(m.heading)*m.speed*.05};
  assert.ok(clear(p,q));Object.assign(p,q,{bodyYaw:m.heading,speed:m.speed});
 }
 console.log('queue at '+kind,end,p.z);
 if(kind==='bay')assert.ok(!end&&planner.active);
 if(kind==='garage')assert.ok(end&&p.z>=105&&p.z<107&&Math.abs(p.x)<2.65);
 if(kind==='station')assert.ok(end?.key==='B'&&end.away<=2);
 if(kind==='nearby')assert.ok(end?.key==='A'&&end.away>10&&end.away<=24&&messages.has('驶向附近停车点'));
}
for(const kind of ['garage','station','nearby','bay'])blockedDestination(kind);

// Replay the head-on queue measured near the mall. Retain the collision
// margin while moving sideways and stop if a pedestrian enters the gap.
{
 const rider={position:{x:214.4,z:-355.8,heading:-2.26,speed:0,y:0,halfLength:.91,halfWidth:.33}};
 const driver={position:{x:210.1,z:-358,heading:.79,speed:0,y:0,halfLength:2.4624,halfWidth:1.0302}};
 const start={...rider.position},flow=[rider,driver];
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const blocked=()=>{
  const g=gardenBarriers(),p=rider.position;
  g.add({...p,kind:'actor',width:2*p.halfWidth+.5,length:2*p.halfLength+.5});
  // 0.28 second lookahead of the driver's actual turning path.
  return g.blocks({...driver.position,x:211.5,z:-356.6,heading:.93},0);
 };
 assert.ok(blocked());
 assert.equal(followSpeed(rider.position,driver.position),0);
 for(let i=0;i<20;i++)yieldCycle(rider,flow,.05,q=>dist(q,start)<.28);
 assert.deepEqual(rider.position,start);
 const step=clear=>{
  const p=rider.position;yieldCycle(rider,flow,.05,clear);
  assert.ok(dist(rider.position,p)<=.06251);
 };
 step(()=>true);
 const wait={...rider.position};
 step(()=>false);
 assert.deepEqual(rider.position,wait);
 for(let i=0;i<50;i++)step(()=>true);
 assert.ok(!blocked());
 assert.equal(followSpeed(driver.position,rider.position),Infinity);
 assert.equal(followSpeed(rider.position,driver.position),Infinity);
 const shift=dist(start,rider.position);
 assert.ok(shift>.5&&shift<2.9);
 driver.position.z+=27;
 for(let i=0;i<80;i++)step(()=>true);
 assert.ok(!rider.passing&&dist(start,rider.position)<.0001);
 console.log('opposing traffic cleared and rider returned',shift);
}
