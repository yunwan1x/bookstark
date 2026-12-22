import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {campusRun,trackPoint} from '../src/landmarks/campus-track.js';
import {trackCentre} from '../src/landmarks/parks/qingyuan-terrain.js';

const [cx,cz]=trackCentre,straight=84.39,half=straight*.5,radius=36.8,y=1.7;
const athleteRadius=radius+2*1.22,lap=straight*2+2*Math.PI*athleteRadius;
const wrap=(s,len)=>((s%len)+len)%len;
const along=(s,t)=>wrap(s-t+lap*.5,lap)-lap*.5;
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
const runnerAt=group=>{
 const u=group.position.x-cx,v=group.position.z-cz;
 if(v< -half)return [straight+Math.atan2(-v-half,u)*athleteRadius,Math.hypot(u,v+half)];
 if(v>half)return [2*straight+Math.PI*athleteRadius+Math.atan2(v-half,-u)*athleteRadius,Math.hypot(u,v-half)];
 return [u>0?half-v:straight+Math.PI*athleteRadius+half+v,Math.abs(u)];
};
const playerAt=(s=0,r=radius)=>{const [x,z]=trackPoint(s,r);return {x,z,outside:true,driving:false,cycling:false,overview:false};};
const start=playerAt();

function game(initialTime){
 const saved=new Map(),hud={hidden:true,textContent:''},events=[],sounds=[];
 const root=new T.Group(),runners=Array.from({length:4},()=>{
   const group=new T.Group();root.add(group);
   return {group,stride:1,pose(value){this.lastPose=value;}};
 });
 const ids=runners.map(a=>a.group.uuid);
 globalThis.document={getElementById:id=>{assert.equal(id,'campus-timing');return hud;}};
 globalThis.localStorage={getItem:key=>saved.get(key)??null,setItem:(key,v)=>saved.set(key,v)};
 const race=campusRun({T},{root,y,start:trackPoint(0),runners},(...a)=>events.push(a),{
   playMissionStart:()=>sounds.push('start'),playMissionComplete:()=>sounds.push('complete'),
 });
 assert.equal(root.children.length,5);
 const marker=root.children.at(-1);
 const [first]=runners;
 let time=initialTime;
 const step=(wall=.05,p=start,dt=Math.min(.05,wall))=>{
   time+=wall;race.update(p,time,dt);
   assert.equal(root.children.length,5);
   assert.deepEqual(runners.map(a=>a.group.uuid),ids);
   if(first.group.visible){
     const [s,r]=runnerAt(first.group);
     near(r,athleteRadius);near(first.group.position.y,y+.076);
     assert.ok(Number.isFinite(s));
     for(const [i,person] of runners.entries())if(i){
       const [x,z,yaw]=trackPoint(time*(2.18+i*.21)+i*91+47,radius+(i+2)*1.22);
       assert.deepEqual(person.group.position.toArray(),[x,y+.076,z]);
       assert.equal(person.group.rotation.y,yaw);
     }
   }
   return runnerAt(first.group)[0];
 };
 step(0);
 return {race,hud,events,sounds,saved,root,first,marker,step,get time(){return time;},s:()=>runnerAt(first.group)[0]};
}

test('F at the observed far phase begins and cancels the original timer without moving the athlete',()=>{
 const g=game(118.936);
 near(g.s(),wrap(118.936*2.18+47,lap));
 assert.equal(g.race.prompt(start),'开始 400 米计时');
 assert.equal(g.race.use({...start,driving:true}),false);
 assert.equal(g.race.use(playerAt(15)),false);
 assert.equal(g.race.use(start),true);
 const before=g.s();
 const after=g.step(.350);
 near(along(after,before),2.18*.350);
 assert.equal(g.hud.textContent,'400 米计时 · 3');
 assert.equal(g.race.prompt(start),'取消计时');
 assert.equal(g.marker.visible,false);
 // Remain a normal jogger even after passing start long after the timer began.
 for(let i=0;i<1200;i++){const prev=g.s();near(along(g.step(),prev),2.18*.05);}
 assert.equal(g.race.active.phase,'running');
 assert.equal(g.marker.visible,true);
 assert.match(g.hud.textContent,/0 \/ 400 m/);
 const priorCancel=g.s();assert.equal(g.race.use(start),true);near(g.s(),priorCancel);
 assert.deepEqual(g.events.at(-1),['已取消 400 米计时']);
 assert.equal(g.hud.hidden,true);assert.equal(g.marker.visible,false);assert.equal(g.race.active,null);
 assert.equal(g.race.use(start),true);near(g.s(),priorCancel);
 near(along(g.step(.021),priorCancel),2.18*.021);
 assert.deepEqual(g.sounds,['start','start']);assert.equal(g.saved.size,0);
});

test('a nearby runner crosses the lap seam at bounded speed and brakes across a rapid restart',()=>{
 const launchTime=(lap-47-1.3)/2.18,g=game(launchTime-3);
 assert.equal(g.race.use(start),true);
 const jitter=[.009,.028,.016,.045,.021,.037,.049];
 let prior=g.s(),lastV=2.18,lastDt=0,wraps=0,maxV=0;
 const stepCheck=(dt,i)=>{
   const next=g.step(dt),distance=along(next,prior),v=distance/dt;
   assert.ok(distance>=0, String(distance));assert.ok(v>=2.18-1e-6&&v<=4.71+1e-6,String(v));
   if(lastDt)assert.ok(Math.abs(v-lastV)<=1.7*(dt+lastDt)/2+1e-6,`${i}: ${v}/${lastV}`);
   if(next<prior)wraps++;
   lastV=v;lastDt=dt;prior=next;maxV=Math.max(maxV,v);
 };
 for(let i=0;i<260;i++)stepCheck(jitter[i%jitter.length],i);
 assert.equal(g.race.active.phase,'running');
 assert.equal(wraps,1);near(maxV,4.71);near(lastV,4.71);
 assert.ok(g.first.lastPose.walk>.85,'the same actor receives the existing run gait');
 assert.equal(g.race.use(start),true);assert.equal(g.race.use(start),true);near(g.s(),prior);
 stepCheck(.02,'restart');near(lastV,4.71-1.7*.02/2);
 for(let i=0;i<240;i++)stepCheck(jitter[i%jitter.length],i+' after restart');
 near(lastV,2.18);assert.equal(g.race.active.phase,'running');
 const ahead=g.s();assert.ok(Math.abs(along(ahead,0))>4);
 // Taking a non-walking mode resets HUD, not distance; on re-entry the same
 // actor still advances. A skipped update only resumes one simulated step.
 near(along(g.step(.031,{...start,overview:true}),ahead),0); // hidden group is not repositioned for drawing
 assert.equal(g.first.group.visible,false);assert.equal(g.race.active,null);assert.equal(g.hud.hidden,true);
 near(along(g.step(.04),ahead),2.18*(.031+.04));
 const beforePause=g.s();
 near(along(g.step(90),beforePause),2.18*.05);
 const resumed=g.s();
 near(along(g.step(.027),resumed),2.18*.027);
});

test('the real meter, marker, ordinary completion and personal best are still independent of the athlete',()=>{
 const g=game((lap-47-1.3)/2.18-3);
 assert.equal(g.race.use(start),true);
 while(g.race.active.phase==='countdown')g.step();
 assert.equal(g.race.active.elapsed,0);
 g.step();assert.equal(g.marker.visible,true);
 const circuit=2*straight+2*Math.PI*radius;
 const [mx,mz,myaw]=trackPoint(circuit/16,radius+1.22*3.45);
 assert.deepEqual(g.marker.position.toArray(),[mx,y+.079,mz]);assert.equal(g.marker.rotation.y,myaw);
 for(let i=1;i<1500&&g.race.active;i++)g.step(.05,playerAt(i*.30));
 assert.equal(g.race.active,null);assert.equal(g.hud.hidden,true);assert.equal(g.marker.visible,false);
 assert.deepEqual(g.sounds,['start','complete']);
 assert.equal(g.events.at(-1)[0],'400 米 · 新纪录');
 near(g.race.best,66.75,1e-6);
 assert.equal(g.saved.get('mingzhu.qingyuan.400'),String(g.race.best));
 const last=g.s();assert.equal(g.race.use(start),true);
 near(along(g.step(.028),last),(4.71-1.7*.028/2)*.028);
 const finish=g.s();g.step(.03,playerAt(20));assert.equal(g.race.active,null);
 assert.deepEqual(g.events.at(-1),['请站在内侧起跑线']);
 near(along(g.s(),finish),(4.71-1.7*(.028+.03/2))*.03);
});

test('leaving the lane still cancels on the player timer and the runner does not snap back',()=>{
 const g=game((lap-47-1.3)/2.18-3);
 assert.equal(g.race.use(start),true);
 while(g.race.active.phase==='countdown')g.step();
 for(let i=0;i<100;i++)g.step();
 const offTrack=playerAt(30,49);
 let expected=g.s();
 for(let i=0;i<30&&g.race.active;i++){
   near(along(g.step(.05,offTrack),expected),4.71*.05);
   expected=g.s();
 }
 if(g.race.active){near(along(g.step(.05,offTrack),expected),4.71*.05);expected=g.s();}
 assert.equal(g.race.active,null);
 assert.deepEqual(g.events.at(-1),['已离开跑道，返回起跑线可重试']);
 near(along(g.step(.05),expected),(4.71-1.7*.05/2)*.05);
 assert.equal(g.hud.hidden,true);assert.equal(g.marker.visible,false);assert.equal(g.saved.size,0);
});
