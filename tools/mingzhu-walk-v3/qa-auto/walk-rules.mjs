import assert from 'node:assert/strict';
import {gardenBarriers} from '../src/roads/road-clearance.js';
import {autoTravel} from '../src/vehicles/auto-travel.js';

const walk=(x,z,heading=0)=>({x,z,heading,walkRadius:.26,halfWidth:.26,halfLength:.26});
for(const angle of [0,.53,Math.PI/2])for(const kind of ['verge','median','trunk','rail','concrete']){
 const grid=gardenBarriers(),bed=kind==='verge'||kind==='median',s=Math.sin(angle),c=Math.cos(angle);
 grid.add({kind,x:16,z:-16,heading:angle,width:1,length:4});
 const point=(x,z,yaw=angle)=>walk(16+x*c+z*s,-16-x*s+z*c,yaw);
 assert.ok(grid.blocks(point(0,0),0)); // NPCs and ordinary placement probes
 assert.equal(grid.blocks(point(0,0),0,null,true),!bed);
 assert.equal(grid.planted(point(0,0),0),bed);
 assert.ok(!grid.planted(point(0,0),4)&&!grid.blocks(point(0,0),4));
 for(const yaw of [0,Math.PI/4,Math.PI/2]){
  assert.equal(grid.planted(point(.67,2.17,yaw),0),bed);
  assert.equal(grid.planted(point(.70,2.20,yaw),0),false);
 }
 if(!bed)continue;
 grid.add({kind:'trunk',x:16,z:-16,heading:angle,width:.42,length:.42});
 assert.ok(grid.blocks(point(.38,0),0,point(.52,0),true));
 assert.ok(!grid.blocks(point(.52,0),0,point(.38,0),true));
 assert.ok(!grid.blocks(point(.10,1),0,null,true));
}
console.log('PASS round footprint, rotation, level, hard barriers, escape and trunk within a bed');

for(const test of ['near gap','long hedge','trunk','door','start inside','hard barrier']){
 const grid=gardenBarriers(),hard=test==='hard barrier',short=test==='near gap';
 grid.add({kind:hard?'concrete':'median',x:0,z:0,width:1.4,length:short?2.2:150,heading:Math.PI/2});
 if(['trunk','door'].includes(test))grid.add({kind:'trunk',x:0,z:0,width:.42,length:.42,heading:0});
 const clear=(a,b,limit=Infinity,through=false)=>{
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,extent=Math.min(len,limit),count=Math.ceil(extent/.125);
  let prev=a;
  for(let i=1;i<=count;i++){
   const f=i*extent/(len*count),q=walk(a.x+dx*f,a.z+dz*f);
   if(grid.blocks(q,0,prev,through))return false;
   prev=q;
  }
  return true;
 };
 let arrived=false,crossed=false,slowed=false,side=0;
 const p={x:0,z:test==='start inside'?-.5:-3.8,speed:0,bodyYaw:0};
 const trip=autoTravel({network:()=>({}),clear,footSurface:(a,b)=>clear(a,b,Infinity,true),
  footPace:(x,z)=>grid.planted(walk(x,z),0)?.68:1,hud(){},notify(){},arrive(){arrived=true;}});
 const item={text:test,coords:[0,4],exact:true};
 if(test==='door')item.doors=[{x:0,z:4}];
 assert.ok(trip.start(p,item,'foot'));
 for(let i=0;i<400&&trip.active;i++){
  const m=trip.tick(p,.05);
  if(!m){p.speed=0;continue;}
  const q=walk(p.x+Math.sin(m.heading)*m.speed*.05,p.z+Math.cos(m.heading)*m.speed*.05);
  assert.ok(clear(p,q,Infinity,trip.crossingBeds),test+' crossed a solid or lacked permission');
  if(grid.planted(walk(p.x,p.z),0)){
   assert.ok(m.speed<=3.45*.68+1e-6);
   if(m.speed>0)slowed=true;
  }
  if(grid.planted(q,0))crossed=true;
  side=Math.max(side,Math.abs(q.x));
  Object.assign(p,{x:q.x,z:q.z,bodyYaw:m.heading,speed:m.speed});
 }
 assert.equal(arrived,!hard,test);
 if(hard)assert.ok(trip.active&&p.z<-.96);
 else assert.ok(Math.hypot(p.x,p.z-4)<.25&&!trip.crossingBeds);
 assert.equal(crossed,!short&&!hard,test);
 assert.equal(slowed,crossed,test);
 if(short||['trunk','door'].includes(test))assert.ok(side>.49);
 console.log('PASS',test,'arrived',arrived,'entered bed',crossed,'offset',side.toFixed(2));
}
