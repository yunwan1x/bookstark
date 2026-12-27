import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {command,setThrottle} from '../src/sim/systems.js'
import {knots} from '../src/sim/aero.js'
import {rad} from '../src/sim/regions.js'

function run(a,seconds,input={}){
  for(let i=0;i<Math.round(seconds/stepSize)&&!a.ended;i++)step(a,input)
}

test('starter rotation has no free thrust and a dry engine coasts down independently',()=>{
  const a=createFlight('start')
  command(a,'startup')
  run(a,12)
  assert.ok(a.system.fanIdle[3]>0&&a.system.fanIdle[3]<1)
  assert.equal(a.air.thrust,0)
  const b=createFlight()
  command(b,'linked')
  command(b,'parking')
  setThrottle(b,1,2)
  run(b,4)
  assert.ok(b.spool[2]>.87&&b.spool[2]<.88)
  assert.deepEqual(b.spool.slice(0,2),[0,0])
  b.system.tank[2]=.00001
  step(b)
  assert.equal(b.system.tank[2],0)
  assert.ok(b.air.engines[2]>230000)
  run(b,10)
  assert.ok(b.air.engines[2]<2&&b.system.idle[2]===0)
  assert.ok(b.air.engines[1]>5900)
})

test('emptying a tank disconnects incompatible automation in the same tick',()=>{
  const a=createFlight('bay')
  command(a,'cmd');command(a,'at')
  a.system.tank[1]=.0001
  step(a)
  assert.ok(!a.ap.cmd&&!a.ap.at&&a.system.bus)
  command(a,'battery')
  a.system.tank.fill(.0001)
  step(a)
  assert.ok(!a.system.bus&&a.system.tank.every(n=>n===0))
})

test('clean low-speed stall and recovery in bay and cruise scenarios',()=>{
  for(const id of ['bay','cruise']){
    const a=createFlight(id)
    command(a,'idle')
    while(!a.air.stall&&a.time<90&&!a.ended)step(a,{pull:a.pitch<18*rad?.35:0})
    assert.ok(a.air.stall&&a.air.alpha>15.5*rad&&a.air.alpha<15.6*rad)
    assert.ok(a.air.ias>135&&a.air.ias<140)
    const start=a.time
    run(a,.8,{power:1})
    while(a.air.stall&&a.time-start<4&&!a.ended)step(a,{pull:-.85,power:1})
    assert.ok(!a.air.stall&&a.time-start<3)
    run(a,6,{power:1,pull:-.7})
    assert.ok(!a.ended&&a.air.alpha<6*rad&&a.air.ias>135)
  }
})

test('a sustained cruise dive crosses the Mach bound without reaching the IAS bound',()=>{
  const a=createFlight('cruise')
  run(a,30,{pull:-1})
  assert.equal(a.ended,'超出模拟速度范围')
  assert.ok(a.air.mach>=.98&&a.air.ias<430)
})

test('opposite ten-knot crosswinds trim symmetrically and a powerless rudder cannot yaw the aircraft',()=>{
  for(const id of ['final','inbound'])for(const sign of [-1,1]){
    const a=createFlight(id,{crosswind:sign*10/knots,direct:true})
    assert.ok(Math.abs(a.yaw/rad+sign*3.78683)<.001)
    run(a,6)
    assert.ok(Math.abs(a.air.beta)<1e-8&&Math.abs(a.x)<.001)
    const b=structuredClone(a)
    command(a,'hydPump')
    run(a,6)
    const neutral=structuredClone(a)
    run(a,2,{rudder:sign})
    run(neutral,2)
    assert.equal(a.system.rudder,neutral.system.rudder)
    assert.equal(a.yaw,neutral.yaw)
    run(b,6)
    const heading=b.yaw
    run(b,2,{rudder:sign})
    assert.ok((b.yaw-heading)*sign>3*rad)
  }
})

function contact({pitch=3,bank=0,yaw=0,vh=-4,challenge=false}={}){
  const a=createFlight('final',{challenge})
  Object.assign(a,{h:.001,x:0,s:400,pitch:pitch*rad,pitchTarget:pitch*rad,bank:bank*rad,yaw:yaw*rad,vh})
  step(a)
  return a
}

test('first ground contact detects tail strikes even on a rebound',()=>{
  for(const vh of [-2,-4]){
    assert.equal(contact({pitch:11.51,vh}).ended,'机尾擦地')
    assert.equal(contact({pitch:11.49,vh}).ended,'')
  }
  assert.equal(contact({pitch:12.01}).ended,'接地姿态异常')
  assert.equal(contact({pitch:-.59}).ended,'接地姿态异常')
  assert.equal(contact({pitch:-.57}).ended,'')
  for(const side of [-1,1]){
    assert.equal(contact({bank:side*8.01}).ended,'接地姿态异常')
    assert.equal(contact({bank:side*7.99,yaw:side*5}).ended,'')
  }
})

test('hard touchdown keeps the first impact and uses the challenge descent limit',()=>{
  assert.equal(contact({vh:-5.2}).ended,'接地下降率过大')
  assert.equal(contact({challenge:true}).ended,'接地下降率过大')
  const a=contact(),first={...a.touch}
  assert.ok(!a.ended&&!a.grounded&&a.vh>0)
  run(a,3,{throttle:0})
  assert.ok(a.grounded&&a.ground.rebounds===1)
  assert.deepEqual(a.touch,first)
})

function highSpeed(wet){
  const a=createFlight('takeoff',{wet})
  for(const action of ['rto','at','ga'])command(a,action)
  while(a.vs*knots<100&&a.time<30)step(a)
  assert.ok(a.vs*knots>=100)
  return a
}

test('manual braking at 100 kt overrides RTO with both switch and pedals',()=>{
  const a=highSpeed(false)
  for(const button of [false,true]){
    const b=structuredClone(a)
    if(button)command(b,'brake')
    step(b,{brake:!button})
    assert.ok(b.ground.rejected&&b.brake&&!b.system.braking&&!b.system.rto)
    if(button)command(b,'brake')
    step(b)
    assert.ok(!b.brake)
  }
})

test('a jammed spoiler cannot prevent a stationary RTO result after pump failure',()=>{
  for(const wet of [false,true]){
    const a=highSpeed(wet)
    command(a,'idle')
    run(a,1)
    assert.ok(a.system.braking&&a.system.spoiler===1)
    const b=structuredClone(a)
    run(b,90)
    assert.ok(b.ended==='中断起飞已停稳'&&b.system.spoiler<.01)
    command(a,'hydPump')
    run(a,180,{brake:true})
    assert.equal(a.ended,'中断起飞已停稳')
    assert.ok(a.s>b.s&&a.s<a.region.length&&a.system.parking&&a.system.spoiler===1&&!a.system.hyd)
  }
})

test('reverse cancellation cannot drive partially deployed sleeves further open',()=>{
  const a=highSpeed(false)
  command(a,'idle')
  step(a)
  command(a,'reverse')
  run(a,.125)
  assert.ok(Math.abs(a.system.reversePower-.1)<1e-6)
  command(a,'reverse')
  for(let i=0;i<600&&a.system.reversePower>0;i++){
    const position=a.system.reversePower
    assert.match(setThrottle(a,.2,1),/收回/)
    step(a)
    assert.ok(a.system.reversePower<=position)
    assert.ok(a.throttle===0&&a.air.thrust<35000)
  }
  assert.equal(a.system.reversePower,0)
  assert.equal(setThrottle(a,.2,1),'')
})

test('go-around immediately couples all four levers and allows independent takeover before the next tick',()=>{
  for(const id of ['final','inbound']){
    const a=createFlight(id)
    command(a,'linked')
    setThrottle(a,.2,0)
    const spool=[...a.spool]
    assert.match(command(a,'ga'),/已接通/)
    assert.ok(a.system.linked&&a.ap.cmd&&a.ap.at)
    assert.deepEqual(a.system.levers,[1,1,1,1])
    assert.deepEqual(a.spool,spool)
    command(a,'linked')
    setThrottle(a,.5,1)
    step(a)
    assert.ok(!a.ap.cmd&&!a.ap.at&&!a.system.linked)
    assert.deepEqual(a.system.levers,[1,.5,1,1])
  }
})
