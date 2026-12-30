import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {electrical} from '../src/sim/electrical.js'
import {standbyCapacity,standbySupply,updateStandby} from '../src/sim/standby.js'
import {describeDisplay} from '../src/ui/explain.js'

for(const model of ['b748','a380']){
  test(model+' bus failure, isolated supply, exhaustion and recharge',()=>{
    const a=createFlight('cruise',{model}),s=a.system,b=s.instruments.standby
    assert.equal(standbySupply(a),'BUS')
    s.battery=s.gen=false
    electrical(a)
    assert.equal(standbySupply(a),'BAT')
    for(let i=0;i<120;i++)step(a)
    assert.ok(Math.abs(b.seconds-1799)<1e-6)
    assert.match(describeDisplay(a,'attitude')[2],/备用电池/)
    assert.equal(describeDisplay(a,'pfd')[2],'航电断电')
    b.seconds=.001
    step(a)
    assert.equal(standbySupply(a),'OFF')
    s.battery=true
    electrical(a)
    step(a)
    assert.equal(standbySupply(a),'BUS')
    assert.equal(b.seconds,0)
    s.gen=true
    electrical(a)
    updateStandby(a,4)
    assert.equal(b.seconds,2)
    updateStandby(a,4000)
    assert.equal(b.seconds,standbyCapacity)
  })
  test(model+' cold stand stays dark, landing grace resets on bounce',()=>{
    const a=createFlight('circuit',{model})
    assert.equal(standbySupply(a),'OFF')
    a.grounded=false
    a.system.bus=true
    updateStandby(a,1)
    a.system.bus=false
    a.grounded=true
    updateStandby(a,59)
    assert.equal(standbySupply(a),'BAT')
    a.grounded=false
    updateStandby(a,2)
    a.grounded=true
    updateStandby(a,59)
    assert.equal(standbySupply(a),'BAT')
    updateStandby(a,1)
    assert.equal(standbySupply(a),'OFF')
  })
}
