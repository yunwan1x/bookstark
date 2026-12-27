import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {command,setThrottle} from '../src/sim/systems.js'

function advance(a,seconds,input={}){
  for(let i=0;i<seconds/stepSize;i++)step(a,input)
  assert.equal(a.ended,'')
}

for(const id of ['circuit','circuitJP']){
  test(id+' tow detects loss of the last generator and resumes on battery after a stop',()=>{
    const a=createFlight(id),s=a.system,g=a.ground
    command(a,'startup')
    advance(a,40)
    command(a,'battery')
    assert.ok(!s.battery&&s.bus)
    s.tank.fill(2)
    assert.equal(command(a,'push'),'')
    advance(a,10)
    assert.ok(g.tug.speed>1)
    advance(a,10)
    assert.ok(!s.bus&&g.tug.paused&&g.tug.speed===0)
    const stopped=[a.x,a.s,a.yaw]
    advance(a,5,{power:1})
    assert.deepEqual([a.x,a.s,a.yaw],stopped)
    assert.match(command(a,'push'),/蓄电池/)
    assert.ok(s.battery&&s.bus)
    advance(a,1)
    assert.deepEqual([a.x,a.s,a.yaw],stopped)
    advance(a,130)
    assert.ok(g.pushed&&!g.tug&&s.parking)
  })
}

test('selecting independent throttles returns all four taxi levers before single-engine input',()=>{
  const a=createFlight('start')
  command(a,'startup')
  advance(a,40)
  assert.equal(command(a,'taxi'),'')
  advance(a,2)
  assert.ok(a.system.levers.every(t=>t>.3))
  command(a,'linked')
  step(a)
  assert.ok(!a.ground.guide&&!a.system.linked)
  setThrottle(a,.12,0)
  step(a)
  assert.deepEqual(a.system.levers,[.12,0,0,0])
})

test('journey taxi yields to either differential brake and stays manual after release',()=>{
  const a=createFlight('circuitJP',{wet:true})
  command(a,'journey')
  for(let i=0;i<180/stepSize&&!a.ground.guide;i++)step(a)
  advance(a,4)
  assert.ok(a.journey.auto&&a.ground.guide&&a.throttle>0)
  for(const [i,key] of ['leftBrake','rightBrake'].entries()){
    const b=structuredClone(a)
    step(b,{[key]:true})
    assert.ok(!b.journey.auto&&!b.ground.guide&&!b.throttle)
    assert.ok(b.ground.brake[i]>0&&!b.ground.brake[1-i])
    advance(b,1)
    assert.ok(!b.ground.guide&&!b.throttle&&!b.brake)
  }
})
