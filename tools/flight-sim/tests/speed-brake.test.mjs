import assert from 'node:assert/strict'
import test from 'node:test'
import {command} from '../src/sim/systems.js'
import {createFlight,step} from '../src/sim/flight.js'
import {moveSpoiler} from '../src/sim/speed-brake.js'
import {guidance} from '../src/sim/guidance.js'
for(const model of ['b748','a380']){
  test(model+' flight brake trades lift for drag and recovers gradually',()=>{
    const a=createFlight('cruise',{model}),f=a.air
    for(const n of [1,2,0]){
      command(a,'speedBrake')
      assert.equal(a.system.flightBrake,n)
      for(let i=0;i<120;i++)step(a)
      assert.ok(Math.abs(a.system.spoiler-n*(model==='a380'?.16:.18))<1e-6)
      if(n===2)assert.ok(a.air.drag>1.7*f.drag&&a.air.lift<f.lift)
    }
    assert.ok(a.system.spoilerArm)
  })
  test(model+' hydraulic hold and retraction with detent cancellation',()=>{
    const a=createFlight('cruise',{model})
    command(a,'speedBrake',2)
    moveSpoiler(a,false,1)
    const raised=a.system.spoiler
    a.system.hyd=0
    moveSpoiler(a,false,1)
    assert.equal(a.system.spoiler,raised)
    assert.equal(a.system.flightBrake,0)
    a.system.hyd=1
    moveSpoiler(a,false,.1)
    assert.ok(a.system.spoiler<raised&&a.system.spoiler>0)
    for(const changes of [{throttle:1},{h:40},{grounded:true},{flapTarget:20},{air:{alpha:.25}}]){
      const b=Object.assign(createFlight('cruise',{model}),changes)
      command(b,'speedBrake',2)
      assert.equal(b.system.flightBrake,0)
    }
  })
  test(model+' autopilot feedforward compensates actual deflection',()=>{
    const a=createFlight('cruise',{model})
    Object.assign(a.ap,{cmd:true,at:true,speed:296})
    const b=structuredClone(a)
    b.system.spoiler=.16
    for(const plane of [a,b])guidance(plane,{},.2)
    assert.ok(b.ap.cmdPitch>a.ap.cmdPitch)
    assert.ok(b.throttle>a.throttle)
  })
}
