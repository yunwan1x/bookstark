import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {configurationSpeed,maximumIAS,supportSpeed} from '../src/sim/speed-limits.js'
import {stepPanel} from '../src/sim/panel.js'
import {guidance,annunciations} from '../src/sim/guidance.js'

for(const model of ['b748','a380']){
  test(model+' moving gear and actual flap angle limit speed with warning hysteresis',()=>{
    const a=createFlight('final',{model}),d=a.system.instruments
    const limit=maximumIAS(a)
    a.air.ias=limit+1
    stepPanel(a,.01)
    assert.equal(d.speedWarning,'FLAP SPD')
    a.air.ias-=3
    stepPanel(a,.01)
    assert.ok(d.speedWarning)
    a.air.ias-=2
    stepPanel(a,.01)
    assert.equal(d.speedWarning,'')
    a.flaps=0
    const down=maximumIAS(a)
    a.gearTarget=0
    assert.ok(maximumIAS(a)<down)
    assert.equal(configurationSpeed(a).source,'GEAR TRANS')
    a.air.ias=down
    stepPanel(a,.01)
    assert.equal(d.speedWarning,'GEAR TRANS SPD')
    a.system.bus=false
    stepPanel(a,.01)
    assert.equal(d.speedWarning,'')
    a.gear=0
    assert.equal(maximumIAS(a),360)
    a.h=13000
    assert.ok(maximumIAS(a)<300)
  })
  test(model+' bank, weight, spoiler and flap state move low speed tape',()=>{
    const a=createFlight('final',{model}),level=supportSpeed(a)
    for(const changes of [{bank:Math.PI/4},{mass:a.mass*1.2},{flaps:0},{system:{spoiler:.4}}])
      assert.ok(supportSpeed({...a,...changes})>level*1.08)
  })
  test(model+' autothrottle protects speed target without changing the selection',()=>{
    const a=createFlight('final',{model}),p=a.ap
    Object.assign(p,{at:true,speed:300})
    guidance(a,{},.01)
    assert.equal(p.limitedSpeed,maximumIAS(a)-4)
    assert.equal(p.speed,300)
    assert.equal(annunciations(a).active[0],'SPD LIM')
    p.speed=95
    guidance(a,{},.01)
    assert.ok(p.limitedSpeed>supportSpeed(a))
    p.speed=150
    guidance(a,{},.01)
    assert.equal(p.limitedSpeed,0)
    p.speed=300
    guidance(a,{throttle:.2},.01)
    assert.equal(p.at,false)
    assert.equal(p.limitedSpeed,0)
  })
}

test('managed speed at the flap limit can accelerate during retraction and recovers if the flap command reverses',()=>{
  const a=createFlight('final'),p=a.ap
  Object.assign(a,{flaps:16,flapTarget:10,gear:0,gearTarget:0})
  Object.assign(p,{at:true,speed:225})
  a.air.ias=222
  guidance(a,{},.01)
  assert.equal(p.limitedSpeed,0)
  a.flapTarget=20
  guidance(a,{},.01)
  assert.equal(p.limitedSpeed,221)
  a.flapTarget=10
  a.air.ias=226
  stepPanel(a,.01)
  guidance(a,{},.01)
  assert.equal(p.limitedSpeed,221)
})
