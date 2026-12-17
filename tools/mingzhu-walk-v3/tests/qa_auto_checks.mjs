import assert from 'node:assert/strict';
import {autoTravel} from '../src/vehicles/auto-travel.js';
import {streetNavigation} from '../src/roads/street-navigation.js';

const street=['road','a','测试路','residential',0,[[0,0],[0,50],[0,100]]];
const alley=['road','b','步行街','footway',0,[[0,50],[52,50]]];
const route=(mode,rows=[street,alley])=>streetNavigation(rows,{a:{oneway:'yes'}},new Set(),mode);
const a={x:0,z:5},b={x:0,z:94};
assert.equal(route('car').route(b,a),null);
assert.ok(route('foot').route(b,a));
assert.ok(route('foot').route(a,{x:50,z:50}).some(p=>p.way==='b'));
assert.equal(route('bike').segments.some(s=>s.way==='b'),false);
assert.ok(route('car').onRoad(2,34,3));assert.ok(!route('car').onRoad(5,34,3));
for(const mode of ['car','bike','foot']){
 let result=false,seen=false,info='';
 const p={...a,bodyYaw:0,speed:0};
 function clear(a,b,limit=Infinity){
  const d=Math.hypot(a.x-b.x,a.z-b.z);if(!d)return true;
  for(let i=1;i<=Math.ceil(4*Math.min(d,limit));i++){
   const f=Math.min(i/4/d,1);
   if(Math.hypot(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f-50)<3)return false;
  }return true;
 }
 const planner=autoTravel({network:()=>route(mode),clear,hud:t=>{if(t==='正在绕行')seen=true;},notify:(s)=>{info=s},arrive:()=>{result=true}});
 assert.equal(planner.start(p,{text:'测试街',coords:[0,94]},mode),true);
 for(let step=0;planner.active&&step<2000;step++){
  const move=planner.tick(p,.05);
  if(!move){p.speed=0;continue;}
  p.speed=move.speed;p.bodyYaw=move.heading;p.x+=Math.sin(p.bodyYaw)*p.speed*.05;p.z+=Math.cos(p.bodyYaw)*p.speed*.05;
  assert.ok(Math.hypot(p.x,p.z-50)>2.7);
 }
 assert.ok(result&&seen&&Math.hypot(p.x,p.z-94)<1.5,JSON.stringify([p,info]));
 assert.equal(planner.start(p,{text:'远处',coords:[3000,10000]},mode),false);
 console.log(mode,'arrived after detour; disconnected destination rejected');
}
