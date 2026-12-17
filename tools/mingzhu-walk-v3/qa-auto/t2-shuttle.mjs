import test from 'node:test';
import assert from 'node:assert/strict';
import {metroPassenger} from '../src/metro/metro-ride.js';
import {metroReference,metroOperatingStations,metroInfillStops,metroInfillSurface} from '../src/metro/drive-metro.js';
import {venueWalker} from '../src/landmarks/venues/venue-walk.js';
import {lifts} from '../src/airport/terminal-fitout.js';
import {createTerminalTransfer} from '../src/airport/terminal-transfer.js';
import {startShuttle as start,shuttleStep as step,shuttleView as view,shuttleStops as route,createTerminalShuttle,shuttleLanding} from '../src/airport/terminal-shuttle.js';

test('T2 local shuttle: opening, closing, rolling and missed trips in both directions',()=>{
 function go(s,n){while(n-->0)s=step(Object.freeze(s),.25);return s;}
 const act=(s,op)=>step(Object.freeze(s),op,true);
 for(const side of [0,1]){
  let s=start(side);
  const other=1-side;
  for(const bad of [0,-1,10,Infinity,NaN])assert.equal(step(s,bad),s);
  assert.equal(act(s,'exit').at,side);assert(act(s,'exit').done);
  assert.equal(act(s,'board'),s);assert.equal(act(go(s,6),'board').at,side);
  s=go(s,8);
  assert.equal(step(s,'board'),s);
  const open=s;
  s=act(s,'board');assert.equal(s.at,-1);assert.equal(act(s,'alight'),s);
  s=go(s,2);assert.equal(act(s,'alight').at,side);assert.equal(act(s,'exit'),s);
  s=act(s,'sit');assert(s.seat);
  let bell=0,notes=[];
  const trip=metroPassenger(a=>notes.push(a),()=>bell++);
  for(let i=0;i<180;i++){
   const v=view(s),q=go(s,1),w=view(q);
   assert.equal(v.phase,i<22?'open':i<26?'closing':i<170?'moving':i<174?'wait':i<178?'opening':'open');
   assert(v.door>=0&&v.door<=1);
   assert(v.position>=0&&v.position<=1);
   if(v.moving){assert.equal(v.door,0);assert((w.position-v.position)*v.direction>0);}
   else assert.equal(v.position,v.station);
   assert.equal(act(s,'exit'),s);assert.equal(act(s,'alight'),s);
   if(v.phase!=='open'){const standing={...s,seat:false};assert.equal(act(standing,'alight'),standing);}
   trip.update({...v,route,line:'T2'});
   if(i===0)assert(trip.reserve(other));
   s=q;
  }
  assert.deepEqual(notes,['到达 '+route[other].name]);assert.equal(bell,1);
  assert.equal(trip.status.requestedStop,null);trip.reset();
  s=act(s,'stand');assert(!s.seat);s=go(s,2);
  assert.equal(step(s,'alight',false),s);
  s=act(s,'alight');assert.equal(s.at,other);assert.equal(act(s,'board'),s);
  s=go(s,2);assert.equal(step(s,'exit',false),s);
  const end=act(s,'exit');assert(end.done&&end.at===other);assert.equal(step(end,.1),end);
  s=act(s,'board');assert.equal(s.at,-1);
  s=act(go(s,180),'alight');assert.equal(s.at,side);
  assert(act(go(s,2),'exit').done);
  const missed=go(open,180);assert.equal(act(missed,'board'),missed);
  assert.equal(act(go(missed,180),'board').at,-1);
 }
});
test('Real metro network is unchanged by the local shuttle',()=>{
 for(const bad of [2,-1,null,'0'])assert.throws(()=>start(bad),RangeError);
 const stations=metroOperatingStations();
 assert.deepEqual([Object.keys(metroReference).length,stations.size,Object.values(metroReference).flat().length,[...stations.values()].filter(a=>a.length>1).length],[9,204,225,20]);
 assert.deepEqual(stations.get('骆岗'),['1']);
 for(const line of [metroReference[1],metroInfillStops(1).map(s=>s.name)]){
  const i=line.indexOf('骆岗');assert.deepEqual(line.slice(i-1,i+2),['高王','骆岗','南站南广场']);
 }
 assert(route.every(s=>!stations.has(s.name)));
});
test('T2 shuttle: arrive back at the same B2 lift without changing floors on board',()=>{
 const ride=createTerminalShuttle(),transfer=createTerminalTransfer(null,lifts,{ride});
 const w=venueWalker({},[11,-81.21,Math.PI,-13],transfer.free),p=w.p;
 const calls=[],bell=()=>{},notice=x=>calls.push(x);
 const press=()=>assert.ok(transfer.use(w,()=>assert.fail('wrong lift'),notice,bell));
 const idle=new Set(),forward=new Set(['KeyW']);
 const frame=(keys=idle,dt=.05)=>ride.update(w,keys,dt,notice,bell);
 function go(x,z){
  const length=Math.hypot(x-p.x,z-p.z),n=Math.ceil(length/.17);
  p.yaw=Math.atan2(x-p.x,z-p.z);
  for(let i=0;i<n;i++)frame(forward,length/n/3.55);
  assert.ok(Math.hypot(x-p.x,z-p.z)<1e-5);
 }
 function until(ok){
  for(let n=0;n<1900;n++){
   const a=ride.status;
   if(ok(a))return;
   frame(forward);
   if(a.aboard)assert.equal(p.z,ride.status.z-(ride.status.seat?2.4:0));
   assert.equal(p.y,-13);
  }
  assert.fail('no arrival');
 }
 go(11,-105);go(18.9,-105);
 assert.match(ride.hint(p),/候车/);press();assert.ok(!ride.aboard);
 for(const side of [0,1]){
  if(side===0)for(let i=0;i<80;i++)frame();
  until(q=>q.board);
  press();assert.ok(ride.aboard);
  press();assert.ok(ride.aboard);
  until(q=>q.phase==='closing');press();assert.ok(ride.aboard);
  until(q=>q.moving);press();assert.ok(ride.status.seat);
  until(q=>q.progress>.5);press();assert.ok(!ride.status.seat);
  until(q=>q.phase==='opening');press();assert.ok(ride.aboard);
  until(q=>q.alight);press();
  assert.equal(ride.status.at,side);
  assert.equal(p.z,side===0?-1149:-105);
  if(side===0){
   go(13,-1149);press();assert.ok(!ride.aboard);
   go(18.9,-1149);
  }
 }
 assert.deepEqual(calls.filter(t=>t.startsWith('到达')),['到达  折返月台','到达  T2 B2']);
 go(11,-105);go(11,-81.21);press();assert.equal(p.y,-7);
});

test('Qinghai Rd: two distinct, reversible entrances, without repeated F or a phantom train',()=>{
 const [,name,street,portal]=metroInfillSurface().find(row=>row[0]==='luogangMetro');
 assert.deepEqual([name,street],['骆岗','青海路']);
 const {door,near,pose:[x,z,a]}=shuttleLanding(portal);
 assert.equal(door.curb,0);
 assert(Math.abs(Math.hypot(x-portal[0],z-portal[1])-22)<.001);
 assert(Math.sin(door.exitYaw)>.999);
 assert(!near(...portal.slice(0,2),0));assert(!near(x,z,0));
 assert(near(x-1.6,z,0));assert(!near(x-1.6,z,14.18));assert(!near(x-1.6,z,-13));
 let calls=0;
 const ride=createTerminalShuttle(true,()=>++calls>1),transfer=createTerminalTransfer(null,lifts,{ride});
 const w=venueWalker({},ride.arrival,transfer.free),p=w.p,ok=()=>{};
 const use=()=>transfer.use(w,()=>assert.fail('wrong lift'),ok,ok);
 assert.equal(p.y,-13);assert.equal(p.z,-1149);assert.equal(p.yaw,Math.PI/2);
 assert(ride.remote&&!ride.aboard);assert(!transfer.here(p));assert(use());assert.equal(calls,0);
 for(let i=0;i<12;i++)ride.update(w,new Set(['KeyS']),.05,ok,ok);
 assert.match(transfer.here(p)[0],/青海路/);
 assert(use());assert.equal(calls,1);assert(use());assert(use());assert.equal(calls,2);
});
