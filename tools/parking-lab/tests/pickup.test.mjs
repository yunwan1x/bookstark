import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {pickupLayout,parkedInBay,tripState} from '../src/driver/trip.js'
import {createState,shiftGear,step} from '../src/physics/motor.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {walkSpace,localPoint}=await import('../src/walk/space.js')
const {walkMotion}=await import('../src/walk/motion.js')
const {pickupTask,parkingDistances}=await import('../src/walk/pickup.js')
const {floorShift}=await import('../src/walk/foyer.js')
hooks.deregister()

test('the key, brake, gear and parking sequence cannot skip steps or lose the bag on a retry',()=>{
  const t=tripState()
  assert(t.canShift('D'))
  t.start();t.bag(true)
  for(const action of ['board','buckle','ready','press','start','release']){
    assert(!t.canShift('R'))
    assert(!t.step('drive'))
    assert(t.step(action))
  }
  assert(t.canShift('D'))
  assert(!t.canShift('N'))
  t.shift('D');t.shift('P')
  assert.equal(t.phase,'road')
  t.shift('R');t.markMoving();t.shift('P')
  assert.equal(t.phase,'handbrake')
  assert(!t.canShift('N'))
  t.shift('D');assert.equal(t.phase,'road')
  t.shift('P')
  for(const action of ['apply','off','unbuckle','check','leave'])assert(t.step(action))
  assert.equal(t.phase,'outside')
  t.reposition()
  assert.equal(t.phase,'belt')
  assert(t.stowed&&!t.moved)
  t.reset()
  assert(!t.stowed&&!t.phase)
})

test('distances start at each body edge and ignore objects beyond its span, even on a rotated car',()=>{
  const origin={x:7,z:5,yaw:1.25}
  const car={w:2,l:4}
  const box=(x,z,w,l,a=0)=>({...localPoint(origin,x,z),yaw:origin.yaw+a,w,l})
  const obstacles=[box(-2,0,.5,.25),box(2,2.4,.5,1.2),box(0,-3,.1,.2),
    box(0,3.5,1,1,Math.PI/4),box(-1.16,-2.21,.1,.1)]
  const expected=[.75,.75,.9,1.5-Math.SQRT1_2]
  for(const [i,m] of parkingDistances(origin,car,obstacles).entries()){
    assert(Math.abs(m.gap-expected[i])<1e-6)
    assert(Math.abs(Math.hypot(m.from[0]-m.to[0],m.from[1]-m.to[1])-m.gap)<1e-6)
  }
  assert(parkingDistances(origin,car,[]).every(m=>m.gap===Infinity))
})

function walk(car,layout,anchor,pickup){
  const space=walkSpace({car,layout,state:{pose:anchor}})
  const q=walkMotion(space,space.exit(),car)
  const task=q.task=pickupTask(q,car,layout,{pickup,stowed:!pickup})
  const stages=[],events=new Set()
  function frame(input={}){
    q.advance(.04,input);task.tick()
    const pose=task.pose(q.actor())
    if(task.flash)events.add('flash')
    if(task.lid>.999)events.add('open')
    if(task.measure)events.add('distance')
    if(pose.carry)events.add('bag')
    if(task.remote>.95)events.add('key')
    if(task.lift>.49&&task.lift<.55)events.add('passing')
    if(task.lift>.6&&task.lift<.8)events.add('upstairs')
  }
  function until(stage){
    for(let i=0;i<1800;i++){
      if(q.phase==='done')return
      if(q.phase==='walk'&&!q.trail&&!task.animation){
        if(stage===task.stage)return
        stages.push(task.stage)
        task.act()
        assert(!q.notice,q.notice)
      }
      frame()
    }
    assert.fail('stuck at '+task.stage+' / '+q.phase)
  }
  return {q,task,until,frame,stages,events}
}

for(const car of driverCars)test(car.id+' can complete the B2 trip using real collision, walking and driving steps',()=>{
  const standard=makeLayout(1,car),layout=pickupLayout(car)
  assert.deepEqual(makeLayout(1,car),standard)
  assert.equal(layout.target.id,'026')
  assert.equal(layout.pickup.source.id,'008')
  assert(!parkedInBay(layout.start,car,layout.target))
  assert(!parkedInBay({...layout.target,yaw:.7},car,layout.target))
  const start=walk(car,layout,layout.start,true)
  start.until()
  assert.deepEqual(start.stages,['unlock','open','load','shut','board'])
  assert.deepEqual(start.task.result,{stowed:true})
  assert(!start.task.lid&&!start.task.locked)
  for(const event of ['flash','bag','key','open'])assert(start.events.has(event),event)
  const retry=walk(car,layout,layout.start,false)
  retry.until()
  assert.deepEqual(retry.task.result,{adjust:true})
  assert(retry.task.stowed&&!retry.task.lid)
  const s=createState(layout,car)
  s.gear='P'
  shiftGear(s,'D',false,true)
  const pedals={realistic:true,creep:true,physicalContact:true,gas:1,brake:0}
  const duration={su7:754,golf:777,sealdmi:768}[car.id]
  for(let i=0;i<duration;i++)step(s,layout,car,pedals,1/120)
  pedals.gas=0;pedals.brake=1
  for(let i=0;i<360&&s.v;i++)step(s,layout,car,pedals,1/120)
  shiftGear(s,'P',false,true)
  assert.equal(s.gear,'P')
  assert(!s.hit&&s.v===0&&parkedInBay(s.pose,car,layout.target))
  const last=walk(car,layout,s.pose,false)
  last.until('arrive')
  assert.deepEqual(last.stages,['check','open','take','shut','lock','lift'])
  assert(!last.task.lid&&!last.task.stowed&&last.task.locked&&last.task.inBay)
  for(const event of ['flash','bag','key','open','distance','passing','upstairs'])assert(last.events.has(event),event)
  const {x,z}=layout.pickup.lift
  const {person,space}=last.q
  assert(Math.abs(person.z-z-floorShift-2.73)<1e-6)
  assert(space.open(person.x,person.z))
  assert(!space.open(x,z+floorShift+12))
  const at=person.z
  for(let i=0;i<35;i++)last.frame({forward:1})
  assert(person.z-at>1)
  last.until()
  assert.equal(last.q.phase,'done')
  assert.deepEqual(last.task.result,{complete:true})
})

test('interrupting a trip walk stops the route and the next request still reaches the trunk',()=>{
  const car=driverCars[0],layout=pickupLayout(car)
  const {q,task,until,frame}=walk(car,layout,layout.start,true)
  until('open')
  task.act();frame()
  assert(q.trail)
  frame({right:1})
  assert(!q.trail&&!task.animation)
  until('load')
  assert.equal(task.lid,1)
  assert.equal(task.stage,'load')
})

test('interrupting the walk to the trunk keeps the option to reposition a parked car',()=>{
  for(const car of driverCars){
    const layout=pickupLayout(car)
    const {q,task,until,frame}=walk(car,layout,layout.target,false)
    until('open')
    assert.equal(task.prompt()[3],'回车调整')
    task.act();frame()
    assert(q.trail)
    frame({forward:1})
    assert(!q.trail&&!task.animation)
    assert.equal(task.prompt()[3],'回车调整')
    task.act(true)
    assert(q.trail)
    assert.equal(task.prompt()[2],'停止引导')
    until()
    assert.deepEqual(task.result,{adjust:true})
    assert(task.stowed&&!task.lid&&!task.locked)
  }
})
