// Node-only contract for the fictional Luogang T2 automatic walkways.
import test from 'node:test';
import assert from 'node:assert/strict';
import {walkway,walkwayAt,carryOnWalkway,xy,levels,fingers,insideHall} from '../src/airport/terminal-plan.js';
import {fitWalkway} from '../src/airport/terminal-fitout.js';
import {venueWalker} from '../src/landmarks/venues/venue-walk.js';

const {start,end,width,speed}=walkway,mid=(start+end)/2,Y=levels[1];
const sides=[-1,1],near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
const at=(a,d,u,y=Y)=>{const [x,z]=xy(a,d,u);return {x,y,z,yaw:a};};
const along=(a,p)=>p.x*Math.sin(a)+p.z*Math.cos(a);
const lateral=(a,p)=>p.x*Math.cos(a)-p.z*Math.sin(a);
const free=(x,z,y)=>insideHall(x,z,1.07)&&walkwayAt(x,z,y)!==null?y:null;
function layout(a){
 const parts=[];
 const kit={box:(...v)=>kit.finishBox('body',...v),finishBox:(material,x,y,z,w,h,len,color,yaw)=>
  parts.push({material,x,y,z,w,h,len,color,yaw})};
 return {lane:fitWalkway(kit,a,'glass','belt'),parts};
}
test('5 piers: 10 belts, opposing fixed travel even after turning, both ends release',()=>{
 assert.equal(fingers.length,5);
 for(const {a} of fingers)for(const side of sides){
  const p=at(a,mid,side*width/2);
  for(let j=1;j<=20;j++){
   p.yaw+=Math.PI/5;
   carryOnWalkway(p,.05,free);
   near(along(a,p),mid-side*speed*j*.05);near(lateral(a,p),side*width/2);
  }
  const edge=at(a,(side<0?end:start)+side*.02,side*width/2);
  carryOnWalkway(edge,.05,free);
  assert.equal(walkwayAt(edge.x,edge.z,Y),undefined);
  const old={...edge};carryOnWalkway(edge,.05,free);assert.deepEqual(edge,old);
 }
});
test('the real venue walker enters and leaves all ten lanes on foot',()=>{
 const keys=new Set(['KeyW']);
 for(const {a} of fingers)for(const side of sides){
  const d=side<0?start-1:end+1,yaw=a+(side<0?0:Math.PI);
  const walker=venueWalker({},[...xy(a,d,side*width/2),yaw,Y],free);
  for(let i=0;i<250;i++){
   walker.step(keys,.05);carryOnWalkway(walker.p,.05,free);
   near(lateral(a,walker.p),side*width/2);
  }
  assert(side<0?along(a,walker.p)>end:along(a,walker.p)<start);
  assert.equal(walkwayAt(walker.p.x,walker.p.z,Y),undefined);
 }
});
test('rail caps and sides block crossing; approaches, step-free paths and other floors stay free',()=>{
 for(const {a} of fingers){
  for(const d of [start+.01,mid,end-.01])for(const u of [-width,0,width]){
   const {x,z}=at(a,d,u);assert.equal(free(x,z,Y),null);
   for(const y of [levels[0],levels[2]])assert.equal(walkwayAt(x,z,y),undefined);
  }
  for(const d of [start-.01,end+.01])for(const u of [-width,-1,0,1,width]){
   const {x,z}=at(a,d,u);assert.equal(walkwayAt(x,z,Y),undefined);
  }
  for(const side of sides){
   for(let d=start-1;d<=end+1;d+=.5){
    const p=at(a,d,side*(width+1));
    assert.equal(free(p.x,p.z,Y),Y);assert.equal(walkwayAt(p.x,p.z,Y),undefined);
   }
   for(const strafe of ['KeyA','KeyD']){
    const walker=venueWalker({},[...xy(a,mid,side*width/2),a,Y],free);
    const keys=new Set([strafe,'ShiftLeft']);
    for(let i=0;i<10;i++){walker.step(keys,.05);carryOnWalkway(walker.p,.05,free);}
    const u=lateral(a,walker.p)*side;
    assert(u>0&&u<width,'sprint crossed a rail');
   }
  }
 }
});
test('walking and transport compose; seated players, blocked destinations and ordinary floor do not drift',()=>{
 for(const {a} of fingers){
  const walker=venueWalker({},[...xy(a,mid,-1),a,Y],free);
  walker.step(new Set(['KeyW']),.05);const before=along(a,walker.p);
  assert(before>mid);carryOnWalkway(walker.p,.05,free);near(along(a,walker.p),before+.05*speed);
  for(const p of [{...walker.p,seated:true},at(a,mid,1,0),at(a,mid,1,levels[2]),at(a,mid,4)]){
   const old={...p};carryOnWalkway(p,.05,free);assert.deepEqual(p,old);
  }
  const old={...walker.p};carryOnWalkway(walker.p,.05,()=>null);assert.deepEqual(walker.p,old);
 }
});
test('geometry, indicators and passenger flow agree with collisions and belt directions',()=>{
 for(const {a} of fingers){
  const {lane,parts}=layout(a);
  assert.equal(parts.filter(p=>p.material==='belt').length,2);
  assert.equal(parts.filter(p=>p.material==='glass').length,3);
  assert.equal(parts.filter(p=>p.color==='#148750').length,2);
  assert.equal(parts.filter(p=>p.color==='#c23a32').length,2);
  for(const p of parts){
   if(p.material==='belt'||p.material==='glass'){
    near(along(a,p),mid);near(p.len,end-start);near(p.yaw,a);
    if(p.material==='glass')assert.equal(free(p.x,p.z,Y),null);
    else near(Math.abs(lateral(a,p)),width/2);
   }
   if(['#148750','#c23a32'].includes(p.color)){
    const atEntrance=(along(a,p)-mid)*lateral(a,p)>0;
    assert.equal(p.color==='#148750',atEntrance);
   }
  }
  assert.equal(lane.count,6);
  for(let i=0;i<lane.count;i++){
   const p=lane.pose(2,i),q=lane.pose(2.05,i);
   const dir=walkwayAt(p.x,p.z,p.y);assert(dir);
   near((q.x-p.x)*dir.x+(q.z-p.z)*dir.z,(speed+p.s)*.05);
   near(Math.abs(lateral(a,p)),width/2);
  }
 }
});
