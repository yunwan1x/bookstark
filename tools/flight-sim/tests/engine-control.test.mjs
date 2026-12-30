import {fanN1} from '../src/sim/fan.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createFlight,step} from '../src/sim/flight.js'
import {command,setThrottle,setTarget} from '../src/sim/systems.js'
import {annunciations} from '../src/sim/guidance.js'
import {feet,forces} from '../src/sim/aero.js'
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

for(const model of ['b748','a380'])test(model+' fan coasts after cutoff and windmills only in moving air',()=>{
  const a=createFlight('cruise',{model}),s=a.system
  const n=fanN1(a,0)
  step(a,{cut:0})
  assert.ok(Math.abs(fanN1(a,0)-n)<1)
  const first=s.fanAngle[0]
  for(let i=0;i<900;i++)step(a)
  assert.equal(s.fanIdle[0],0)
  assert.ok(fanN1(a,0)>10&&fanN1(a,0)<19)
  assert.notEqual(first,s.fanAngle[0])
  assert.ok(a.air.engines[0]<0)
  const b=createFlight('start',{model})
  for(let i=0;i<300;i++)step(b)
  assert.equal(fanN1(b,0),0)
  assert.equal(b.system.fanAngle[0],0)
})

for(const model of ['b748','a380'])test(model+' unpowered inlet drag scales with axial flow and produces mirrored yaw',()=>{
  const failed=i=>{
    const a=createFlight('cruise',{model}),s=a.system
    s.idle[i]=s.fanIdle[i]=a.spool[i]=0
    a.pitch=0;a.yaw=0;a.vh=a.vx=0;a.vs=100
    const low=forces(a).engines[i]
    a.vs=200
    a.air=forces(a)
    assert.ok(low<0&&Math.abs(a.air.engines[i]/low-4)<1e-6)
    step(a)
    return a.yawRate
  }
  const left=failed(0),right=failed(3)
  assert.ok(left<0&&right>0&&Math.abs(left+right)<1e-9)
})
