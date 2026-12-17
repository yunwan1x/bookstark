import {autoTravel} from '../src/vehicles/auto-travel.js';
import {streetNavigation} from '../src/roads/street-navigation.js';
import assert from 'node:assert/strict';

const street=(id,...pts)=>['road',id,id,'residential',0,pts];
const primary=street('main',[0,0],[0,42],[0,70],[0,120]);
const side=street('bypass',[0,0],[95,0],[95,120],[0,120]);
const tests=[
 ['temporary', [primary],(x,z,time)=>time<12&&z>31&&z<56],
 ['parallel', [primary,side],(x,z)=>Math.abs(x)<80&&z>31&&z<56],
 ['several', [primary],(x,z)=>[14,28,42,57,70,84,98].some((n,i)=>Math.hypot(x+(i%2?1:-1),z-n)<3.5)],
 ['blocked-pin',[primary],(x,z,t)=>t<38&&z>=106],
 ['occupied-stop',[primary],(x,z)=>Math.hypot(x,z-109)<1.8],
 ['sealed',[primary],(x,z)=>z>31],
];
let fails=0;
for(const mode of ['foot','bike','car'])for(const [name,rows,blocked] of tests){
 if(name==='occupied-stop'&&mode==='foot')continue;
 const net=streetNavigation(rows,{},new Set(),mode==='bike'?'bicycle':mode);
 let time=0,arrived=false,msg='',hit=false,maxX=0;
 const states=new Set(),p={x:0,z:5,bodyYaw:0,speed:0};
 function clear(a,b,limit=Infinity){
  const d=Math.hypot(b.x-a.x,b.z-a.z),len=Math.min(d,limit),n=Math.ceil(len*6);
  for(let j=1;j<=n;j++){
   const f=len*j/(d*n);
   if(blocked(a.x+f*(b.x-a.x),a.z+f*(b.z-a.z),time))return false;
  }
  return true;
 }
 const planner=autoTravel({network:()=>net,clear,hud:s=>{if(s)states.add(s)},notify:s=>msg=s,arrive:()=>arrived=true});
 assert.ok(planner.start(p,{text:name,coords:[0,109]},mode));
 for(;planner.active&&time<(name==='sealed'?28:160);time+=.05){
  const move=planner.tick(p,.05);if(!move){p.speed=0;continue;}
  p.speed=move.speed;p.bodyYaw=move.heading;
  const next={x:p.x+Math.sin(p.bodyYaw)*p.speed*.05,z:p.z+Math.cos(p.bodyYaw)*p.speed*.05};
  if(!clear(p,next)){hit=true;p.speed=0;continue;}
  Object.assign(p,next);maxX=Math.max(maxX,p.x);
 }
 const ok=!hit&&(name==='sealed'?planner.active&&!arrived:arrived&&Math.hypot(p.x,p.z-109)<(name==='occupied-stop'?4.5:1.51)&&(name!=='parallel'||maxX>80));
 console.log(mode,name,ok?'OK':'FAIL',time.toFixed(1),Math.round(p.x),Math.round(p.z),[...states].join('/'),msg,hit?'collision':'');
 if(!ok)fails++;
 planner.stop();assert.equal(planner.active,false);
}
assert.equal(fails,0);
