import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {availableCoach,byFrontDoor,coachSpec,doorLock,returnCoach,takeCoach,toggleDoor} from '../src/scenes/free/bus-duty.js'
import {createState,shiftGear,step} from '../src/physics/motor.js'
import {angles,curvature} from '../src/physics/physics.js'
import {mirrorShell} from '../src/physics/footprint.js'
import {freeProfile} from '../src/physics/free-drive.js'

function start(seed=24){
  const car=driverCars[0],storage={getItem:()=>JSON.stringify({seed}),setItem(k,s){this.last=JSON.parse(s)}}
  const layout=freeLayout(car,false,[],storage)
  const personal=createState(layout,car),q=layout.session
  layout.advance(personal,0)
  const state=takeCoach(layout,personal)
  assert.equal(typeof state,'object')
  layout.advance(state,0)
  function run(n,gas=0,brake=0,steering=0){
    for(let i=0;i<n;i++){
      step(state,layout,coachSpec,{gas,brake,steering,creep:true,returnMode:2,physicalContact:true},1/30)
      layout.advance(state,1/30)
    }
  }
  return {car,storage,personal,layout,q,state,run,d:q.bus}
}

test('coach wheelbase, mirrors, lock, traction and inner tyre agree with the model',()=>{
  const c=coachSpec
  assert.ok(Math.abs(c.l/2-c.rear-3.42)<1e-6)
  assert.ok(Math.abs(c.wb-c.l/2+c.rear-3.255)<1e-6)
  const {left,right}=angles(c,c.lock)
  assert.ok(left<right&&right<Math.PI*.3)
  const radius=1/curvature(c,c.lock)
  assert.ok(radius>7&&radius<9)
  for(const side of [-1,1]){
    const mirror=mirrorShell(c,side)
    assert.ok(mirror.z< -5&&mirror.x*side>1.35&&mirror.y>2)
  }
  const drive=freeProfile({},c)
  assert.ok(drive.road.power<16&&drive.road.drive<1.6&&drive.steer>300)
})

test('carrier, saved vehicle and personal car keep independent poses and colliders',()=>{
  const {q,state,car,layout,storage,d,personal}=start()
  assert.ok(q.bus.atStop)
  assert.equal(q.car,coachSpec)
  assert.ok(!q.traffic.city.some(v=>v.id===d.model.id))
  assert.ok(layout.contacts(personal.pose,[]).includes(q.parkedBody))
  assert.ok(!layout.obstacles.includes(d.model.body))
  layout.persist()
  assert.equal(storage.last.pose.x,personal.pose.x)
  assert.equal(storage.last.pose.z,personal.pose.z)
  assert.equal(returnCoach(q),personal)
  layout.advance(personal,0)
  assert.equal(q.car,car)
  assert.ok(layout.contacts(state.pose,[]).includes(q.parkedBody))
  assert.equal(takeCoach(layout,personal),state)
})

test('boarding door is on the right, requires a stop and accepts a walking handover',()=>{
  const {q,d,personal,layout}=start()
  const p=d.model
  returnCoach(q);layout.advance(personal,0)
  const at=(l,f)=>({x:p.x+Math.cos(p.yaw)*l+Math.sin(p.yaw)*f,
    z:p.z+Math.sin(p.yaw)*l-Math.cos(p.yaw)*f,y:p.y})
  const right=at(2.5,4.555)
  assert.equal(availableCoach(q,right),p)
  assert.ok(!byFrontDoor(p,at(-2.5,4.555)))
  assert.ok(!byFrontDoor(p,at(2.5,-.865)))
  assert.ok(!byFrontDoor({...p,v:1},right))
  assert.equal(takeCoach(layout,personal,p),d.state)
})

test('pneumatic doors interlock throughout travel and during a boarding cycle',()=>{
  const {q,state,d,run}=start()
  toggleDoor(d,'front');run(18)
  assert.ok(d.front>.4&&d.front<1&&!d.middle&&doorLock(d))
  assert.equal(typeof returnCoach(q),'string')
  toggleDoor(d,'middle');run(34)
  assert.ok(d.model.hold>0&&d.air<830)
  assert.match(toggleDoor(d,'middle'),/上下客/)
  run(157)
  assert.ok(d.served)
  toggleDoor(d,'middle');toggleDoor(d,'front')
  state.gear='D'
  run(12,1)
  assert.ok(doorLock(d));assert.equal(state.v,0)
  run(36,1)
  assert.ok(!doorLock(d)&&state.v>0)
  assert.match(toggleDoor(d,'middle'),/停稳/)
  assert.equal(typeof returnCoach(q),'string')
})

test('bus leaves the bay, consumes energy, brakes and reverses on its own axle track',()=>{
  const {state,d,run}=start(33)
  assert.equal(shiftGear(state,'D',false,true),undefined)
  const z=state.pose.z
  run(152,1)
  assert.ok(!state.hit&&state.v>4&&state.v<9&&state.pose.z<z-10)
  assert.ok(d.charge<.86&&d.kw>0&&d.model.travel>10)
  assert.match(shiftGear(state,'R',false,true),/停稳/)
  run(110,0,1)
  assert.equal(state.v,0)
  assert.equal(shiftGear(state,'R',false,true),undefined)
  const stop=state.pose.z
  run(52,1,0,-.26)
  assert.ok(state.pose.z>stop&&state.v<0&&state.v>=-8/3.6)
  assert.ok(state.pose.yaw>0&&d.model.steerCurve<0)
})
