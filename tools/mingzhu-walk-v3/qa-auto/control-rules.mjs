import assert from 'node:assert/strict';
import {signalClock,signalProgram,intendedTurn,trafficPeriod} from '../src/traffic/signal-plan.js';
import {lightingProfile} from '../src/rendering/street-lighting.js';
import {laneShift} from '../src/roads/street-navigation.js';
import {readFileSync} from 'node:fs';
const data=JSON.parse(readFileSync('release/assets/district.json')).data.infill.controls;
const count={arms:0,divided:0,changes:0,plans:0};
for(const [,parts,arms] of data.signals){
 if(parts>1)count.divided++;
 assert.equal(new Set(arms.map(a=>a[6])).size,2);
 assert.equal(new Set(arms.map(a=>a[7])).size,2);
 for(const [x,z,yaw,w,b,reach,axis,name,paint,mask] of arms){
   assert.ok(Number.isFinite(x+z+yaw+w+b+reach)&&w>=b&&b>0&&reach>b/2&&mask>0&&mask<8);
   assert.ok(name&&paint===3&&[0,1].includes(axis));count.arms++;
 }
}
const coords=new Set();
for(const [x,z,,k,n,value] of data.signs){
 const key=x+','+z;
 assert.ok(!coords.has(key));coords.add(key);
 if(k===0)assert.ok(value&&n!==value);
 if(k===9)assert.ok(value>=20&&value<=100&&value%10===0);
}
assert.ok(count.divided>100&&data.signals.length>1000);
for(const minute of [300,470,900,1030,1430]){
 for(const walk of [8,12,21,26])for(const flags of [0,1,3,7,15]){
   const spec={major:!!flags,share:.57,primary:flags%2,walk,offset:43,
    split:[!!(flags&1),!!(flags&2)],right:[!!(flags&4),!!(flags&8)]};
   const clock=signalClock(spec,()=>minute,()=>[1,2]);
   const {current}=clock.frame(0);count.plans++;
   let old;
   for(let t=0;t<current.total*2;t++){
    const signals=[0,1].map(axis=>['left','straight','right'].map(d=>clock.read(t,axis,d)));
    const go=signals.map(a=>a.some(b=>b.state===2));
    assert.ok(!go[0]||!go[1]);assert.ok(!clock.pedestrian(t).walk||!go.some(Boolean));
    for(const axis of [0,1])for(const [j,s] of signals[axis].entries()){
      const prior=old?.[axis][j];
      if(!prior)continue;
      if(prior.seconds>1){assert.equal(prior.seconds,s.seconds+1);assert.equal(s.state,prior.state);}
      else {assert.notEqual(prior.state,s.state);count.changes++;}
      if(trafficPeriod(minute)!=='night'&&spec.split[axis]&&signals[axis][0].state===2)assert.notEqual(signals[axis][1].state,2);
    }
    old=signals;
   }
 }
}
const spec={major:true,primary:0,share:.5,split:[true,true],right:[false,false],walk:15,offset:0};
assert.ok(signalProgram(spec,'day',[3,0]).bands[0].straight[1]>signalProgram(spec,'day',[0,3]).bands[0].straight[1]);
const rotated={...spec,primary:1,share:.62};
const green=load=>signalProgram(rotated,'day',load).bands.map(({straight:[s,e]})=>e-s);
assert.ok(green([0,0])[1]>green([0,0])[0]);
assert.ok(green([0,3])[1]>green([3,0])[1]);
assert.ok(signalProgram(spec,'night').total<signalProgram(spec,'day').total);
let minute=780;
const clock=signalClock(spec,()=>minute,()=>[0,0]);
let prev;
for(let t=0;t<260;t++){
 if(t===20)minute=1400;
 const state=clock.read(t,1,'left');
 if(prev?.seconds>1)assert.equal(state.seconds,prev.seconds-1);
 prev=state;
}
assert.equal(clock.frame(259).current.period,'night');
const resumed=signalClock(spec,()=>minute,()=>[0,0]);
const saved=JSON.parse(JSON.stringify(clock.snapshot(259.55)));
assert.equal(resumed.restore(7,[81,1,'night',false,'day',3]),false);
assert.equal(resumed.restore(7,saved),true);
for(let i=0;i<90;i++){
  for(const d of ['left','straight','right'])for(const a of [0,1]){
    assert.deepEqual(clock.read(259+i,a,d),resumed.read(7+i,a,d));
  }
  assert.deepEqual(clock.pedestrian(259+i),resumed.pedestrian(7+i));
}
const arm={yaw:0,sn:0,cs:1,x:0,z:10,cx:0,cz:0,lanes:['left','straight','right'],inbound:10,exits:new Map([['straight',1],['left',1],['right',1]])};
for(const [x,d] of [[-3,'left'],[0,'straight'],[3,'right']]){
 assert.equal(intendedTurn(arm,{x,z:16}),d);
 assert.equal(intendedTurn(arm,{x:0,z:16,exitAt:()=>({x:x*9,z:x===0?-15:0})}),d);
}
const s={a:0,b:1,width:10,lanes:3,forwardLanes:3,approaches:{0:arm.lanes}};
assert.ok(laneShift(s,0,.5,false,false,'left')<0);
assert.ok(laneShift(s,0,.5,false,false,'right')>0);
for(const [mode,width,lanes,divided] of [['paired',26,8,0],['alternate',12,4,0],['single',5,2,0],['outer',13,4,1]]){
 const p=lightingProfile({type:'primary',width,tags:{lanes,divided}});
 assert.equal(p.mode,mode);assert.equal(p.dual,lanes>=4);
}
console.log('PASS',count,coords.size,'signs, direction conflict, night transitions, queues, turn lanes and fixtures');
