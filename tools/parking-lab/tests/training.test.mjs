import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newAttempt,evaluateTrial,observeTrial,resultText,randomStart,hintFor,unwind} from '../src/training/training.js'
import {curvature,assess,angles} from '../src/physics/physics.js'
import {createCalibration,steeringPoints} from '../src/cockpit/steering.js'
import {createState,step,demoFrames,forecast} from '../src/physics/motor.js'
import {fleet} from '../src/vehicles/fleet.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
const layoutOf=(i,c)=>({...makeLayout(i,c),includeMirrors:true})
const simulated=(s,l,c,gear,n,input,trial={})=>{
 s.gear=gear
 for(let i=0;i<n;i++){
   const before=s.pose
   step(s,l,c,{creep:true,...input},1/60)
   observeTrial(trial,s,i/60,s.pose!==before)
 }
}
for(const car of fleet){
 test(car.name+' · visible rounded parallel parking instruction without contact',()=>{
   const layout=layoutOf(2,car)
   const text=hintFor(2,layout,car)
   const angle=Number(text.match(/偏转 ([0-9.]+)°/)[1])
   const route=layout.route.map(seg=>({wheel:seg.wheel,ds:-angle*Math.PI/180/Math.abs(curvature(car,seg.wheel))}))
   const frames=demoFrames({...layout,route},car)
   const last=frames.at(-1)
   assert.ok(!frames.some(f=>f.hit||f.gap<=0))
   assert.ok(assess(last.pose,car,layout.target).inside)
   assert.ok(Math.abs(assess(last.pose,car,layout.target).angle)<.001)
   assert.ok(frames.some(f=>f.v===0&&f.wheel===-car.lock))
   for(const i of [0,3,4])assert.match(hintFor(i,layoutOf(i,car),car),/停稳.*回正/)
 })
 test(car.name+' · course setup and continuous unwinding agree with actual steering rates',()=>{
   const l=layoutOf(0,car),s=createState(l,car)
   s.v=-2.5/3.6;s.hold=false;s.wheel=car.lock
   const predicted=unwind(car,s.wheel,s.v),yaw=s.pose.yaw
   step(s,l,car,{target:0,creep:true},predicted.seconds)
   assert.ok(Math.abs((s.pose.yaw-yaw)*180/Math.PI-predicted.yaw)<.00001)
   assert.ok(Math.abs(predicted.yaw)>5)
 })
 test(car.name+' · touch history survives movement, gear changes, repeated contacts',()=>{
   const l=layoutOf(1,car),s=createState(l,car),t=newAttempt('独立练习')
   simulated(s,l,car,'R',300,{gas:true},t)
   assert.ok(t.first?.name)
   const record=t.first
   simulated(s,l,car,'D',30,{gas:true},t)
   simulated(s,l,car,'D',30,{brake:true},t)
   simulated(s,l,car,'P',1,{},t)
   const result=evaluateTrial(t,s,car,l.target)
   assert.ok(result.parked)
   assert.equal(result.independent,false)
   assert.equal(t.first,record)
   assert.match(resultText(t,s,car,l.target),/本次有接触.*\n.*纵偏 [2-6]\d cm/)
   assert.ok(result.edges.front>result.edges.back)
   const fresh=newAttempt('独立练习')
   assert.equal(evaluateTrial(fresh,s,car,l.target).independent,false)
   fresh.moved=true
   assert.equal(evaluateTrial(fresh,s,car,l.target).independent,true)
   fresh.assisted=true
   assert.equal(evaluateTrial(fresh,s,car,l.target).independent,false)
 })
 test(car.name+' · varied starts have complete feasible routes and do not admit fixed 3.95s trick across all runs',()=>{
   let seed=331,passes=0
   const rng=()=>((seed=seed*16807%2147483647)/2147483647)
   for(const i of [0,1,2,3,4]){
     const l=layoutOf(i,car)
     for(let n=0;n<2;n++){
       const x=randomStart(l,car,i,rng)
       assert.ok(x)
       assert.ok(Math.abs(x.start.yaw-l.start.yaw)>.001)
       const frames=demoFrames(x,car)
       assert.ok(!frames.some(f=>f.hit||f.gap===0))
       assert.ok(assess(frames.at(-1).pose,car,l.target).inside)
       if(i===1){
         const s=createState(x,car)
         const t=newAttempt('独立练习')
         simulated(s,x,car,'R',237,{gas:true},t)
         simulated(s,x,car,'R',60,{brake:true},t)
         simulated(s,x,car,'P',1,{},t)
         passes+=Number(evaluateTrial(t,s,car,l.target).independent)
       }
     }
   }
   assert.ok(passes<2)
 })
 test(car.name+' · left/right measured curvature mappings obey wheel angles and independent route radii',()=>{
   const values=steeringPoints(car).map(a=>Math.abs(1/curvature(car,a)))
   const candidate=createCalibration(car,{left:values.map(r=>r*1.01),right:values})
   const [a,b]=steeringPoints(car)
   const mean=curvature(candidate,(a+b)/2)
   assert.ok(Math.abs(mean-(1/values[0]+1/values[1])/2)<1e-10)
   assert.ok(angles(candidate,-b).left<angles(candidate,-b).right)
   assert.ok(Math.abs(curvature(candidate,-a)+1/(values[0]*1.01))<1e-10)
   for(const i of [2,3]){
     const l=layoutOf(i,candidate),frames=demoFrames(l,candidate)
     const err=assess(frames.at(-1).pose,candidate,l.target)
     assert.ok(err.inside&&Math.abs(err.angle)<.001&&Math.abs(err.lateral)<.001)
   }
   assert.throws(()=>createCalibration(car,{left:values,right:values.map(()=>9)}))
   assert.throws(()=>createCalibration(car,{left:[NaN],right:[]}))
 })
}

import {referenceTracks,mirrorShell} from '../src/physics/footprint.js'
test('wheel tracks and mirror tips follow heading, front and rear track widths and gear',()=>{
 for(const c of fleet){
  const l=layoutOf(0,c),s=createState(l,c)
  for(const g of ['P','N','R','D']){
   s.gear=g;s.wheel=180
   const poses=forecast(s,l,c),tracks=referenceTracks(poses,c)
   assert.equal(tracks.length,6)
   if(g==='P'||g==='N'){assert.ok(tracks.every(line=>!line.length));continue}
   assert.ok(tracks[0].length>1)
   const j=poses.length-1
   const d=(a,b)=>Math.hypot(a[j].x-b[j].x,a[j].z-b[j].z)
   assert.ok(Math.abs(d(tracks[0],tracks[2])-c.track)<1e-9)
   assert.ok(Math.abs(d(tracks[1],tracks[3])-c.rearTrack)<1e-9)
   const box=mirrorShell(c,1)
   assert.ok(Math.abs(d(tracks[5],poses)-Math.hypot(box.x+box.w/2,box.z))<1e-9)
  }
 }
})
