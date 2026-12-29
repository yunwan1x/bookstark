import test from 'node:test'
import assert from 'node:assert/strict'
import {dimming,cabinCommand,cabinLight,cabinStep,emergencyOn} from '../src/sim/cabin.js'
import {riderLight} from '../src/sim/cabin-riders.js'
import {createFlight} from '../src/sim/flight.js'

test('four dimmers run independently on simulation time and can reverse without a jump',()=>{
  const a=createFlight('cruise')
  const c=a.system.cabin
  cabinCommand(a,'lighting',4)
  cabinCommand(a,'upperLight',1)
  assert.equal(c.levels[1],0)
  assert.equal(cabinLight(a,1),1)
  cabinStep(a,.75)
  assert.deepEqual([0,1,2,3].map(i=>cabinLight(a,i)),[1,.5,1,.5])
  assert.deepEqual([0,1,2,3].map(i=>dimming(c,i)),[false,true,false,true])
  cabinCommand(a,'lighting',7)
  assert.equal(cabinLight(a,1),.5)
  cabinStep(a,.75)
  assert.equal(cabinLight(a,1),1)
  assert.equal(cabinLight(a,3),.185)
  assert.equal(c.output,null)
})

test('a bus trip extinguishes regular lights immediately, backup remains independent',()=>{
  const a=createFlight('cruise')
  cabinCommand(a,'lighting',1)
  cabinStep(a,.25)
  a.system.bus=false
  cabinStep(a,.1)
  assert.ok(emergencyOn(a))
  assert.equal(cabinLight(a,0),0)
  assert.equal(cabinLight(a,3),0)
  a.system.bus=true
  cabinStep(a,.15)
  assert.ok(Math.abs(cabinLight(a,0)-.1)<1e-8)
  assert.equal(a.system.cabin.levels[0],1)
  cabinStep(a,1.5)
  assert.equal(cabinLight(a,0),.185)
})

test('passenger light follows the same smooth boundaries as the windows',()=>{
  const a=createFlight('cruise')
  cabinCommand(a,'lighting',4)
  cabinStep(a,1.5)
  const value=z=>riderLight(a,z,0)
  assert.ok(value(-11)>value(-10)&&value(-10)>value(-9))
  assert.ok(Math.abs(value(-10)-value(4))<1e-9)
  assert.ok(Math.abs(value(4.001)-value(3.999))<.002)
})

test('changing the frame cadence does not change brightness',()=>{
  for(const n of [1,15,60,120]){
    const a=createFlight('cruise')
    cabinCommand(a,'upperLight',0)
    for(let i=0;i<n;i++)cabinStep(a,.75/n)
    assert.ok(Math.abs(cabinLight(a,3)-.5)<1e-9)
    for(let i=0;i<n;i++)cabinStep(a,.75/n)
    assert.equal(cabinLight(a,3),0)
  }
})
