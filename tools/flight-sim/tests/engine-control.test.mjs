import assert from 'node:assert/strict'
import test from 'node:test'
import {createFlight,step} from '../src/sim/flight.js'
import {command,setThrottle,setTarget} from '../src/sim/systems.js'
import {annunciations} from '../src/sim/guidance.js'
import {feet} from '../src/sim/aero.js'
import {takeoffSpeeds} from '../src/sim/runway.js'

test('unlinking takes the levers back from A/T without dropping independent CMD',()=>{
  for(const managed of [false,true]){
    const a=managed?createFlight('final',{auto:true}):createFlight('bay')
    if(!managed){command(a,'cmd');command(a,'at')}
    step(a)
    command(a,'linked')
    step(a)
    assert.ok(!a.system.linked&&!a.ap.at&&a.ap.fd)
    assert.equal(a.ap.cmd,!managed)
    const levers=[...a.system.levers]
    setThrottle(a,.1,2)
    levers[2]=.1
    step(a)
    assert.deepEqual(a.system.levers,levers)
  }
})

test('engine cutoff and fuel starvation both release automation and stop fuel burn',()=>{
  for(const cut of [false,true]){
    const a=createFlight('bay')
    command(a,'cmd');command(a,'at')
    const fuel=a.system.tank[2]
    if(!cut)command(a,'feed',2)
    step(a,cut?{cut:2}:{})
    assert.ok(!a.ap.cmd&&!a.ap.at&&a.ap.fd)
    for(let i=0;i<1200;i++)step(a)
    assert.equal(a.system.tank[2],fuel)
    assert.equal(a.system.fanIdle[2],0)
    assert.ok(a.air.engines[2]<1&&a.air.engines[1]>40000)
    assert.match(command(a,'at'),/发动机/)
  }
})

test('HDG and DIR during the initial climb preserve takeoff guidance until vertical selection or capture',()=>{
  const a=createFlight()
  command(a,'at')
  command(a,'ga')
  assert.equal(annunciations(a).active[0],'THR REF')
  for(let i=0;i<5000&&a.h<16;i++)step(a,{pull:+(a.air.ias>=takeoffSpeeds(a).vr&&a.pitchTarget<.174)})
  assert.equal(command(a,'cmd'),'')
  command(a,'gear')
  setTarget(a,'heading',79)
  for(const mode of ['hdg','direct']){
    const b=structuredClone(a),roll=mode==='hdg'?'HDG':'DIR'
    command(b,mode)
    assert.deepEqual(annunciations(b).active,['HOLD',roll,'TO/GA'])
    for(let i=0;i<3600&&b.h*feet<1000;i++)step(b)
    assert.ok(!b.ended&&b.h*feet>=1000&&b.vh>0)
    for(const action of ['alt','vs']){
      const c=structuredClone(b)
      command(c,action)
      assert.deepEqual(annunciations(c).active,['SPD',roll,action.toUpperCase()])
    }
    const c=structuredClone(b)
    step(c,{pull:1})
    assert.ok(!c.ap.cmd&&!c.ap.at)
    for(let i=0;i<1800&&b.ap.vertical==='TO';i++)step(b)
    assert.deepEqual(annunciations(b).active,['SPD',roll,'ALT'])
  }
})
