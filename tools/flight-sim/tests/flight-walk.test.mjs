import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Vector3} from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {leaveInFlight,returnToFlight,cabinFlightStep,cabinReadout} from '../src/sim/flight-walk.js'
import {flightTrack} from '../src/sim/recorder.js'
import {projection} from '../src/sim/regions.js'
import {suspension,takeoffSpeeds} from '../src/sim/runway.js'
import {worldView} from '../src/sim/world-view.js'
import {placeAt} from '../src/sim/walk.js'

const moving={ahead:1,across:0,look:0,run:0}
const world={surface:()=>0,obstacles:[]}
const close=(x,y,delta=1e-6)=>assert.ok(Math.abs(x-y)<delta,x+' differs from '+y)
for(const model of ['b748','a380']){
  test(model+' manual handover preserves the panel, flight record and fuel consumption',()=>{
    const a=createFlight('cruise',{model})
    const initial=a.h, fuel=a.mass, oldPower=a.throttle
    Object.assign(a.ap,{altitude:24000,heading:240,speed:254,fd:true,vertical:'VS',vs:-600})
    const original={...a.ap}
    const {walk:w}=leaveInFlight(a)
    assert.equal(w.control,'relief')
    assert.ok(w.first&&w.onboard&&a.ap.cmd&&a.ap.at)
    assert.match(cabinReadout(a,w),/^副驾驶代飞/)
    for(let i=0;i<30/stepSize;i++)assert.equal(cabinFlightStep(a,w,moving,world),'')
    close(a.time,30)
    assert.ok(a.distance>5900&&a.mass<fuel&&w.travel>2)
    close(a.h,initial,3)
    close(a.throttle,oldPower,.05)
    const {points}=flightTrack(a)
    assert.equal(points.at(-1)[0],3600)
    assert.ok(points.length>=30)
    returnToFlight(a,w)
    assert.deepEqual(a.ap,original)
    assert.ok(a.system.idle.every(n=>n===1)&&!a.system.parking)
    assert.equal(a.pitchTarget,a.pitch)
    assert.equal(w.savedPanel,null)
  })

  test(model+' automatic approach is identical with or without a walk and returns on touchdown',()=>{
    const a=createFlight('final',{model,auto:true})
    const twin=createFlight('final',{model,auto:true})
    const panel=a.ap, {walk:w}=leaveInFlight(a)
    assert.equal(w.control,'coupled')
    let reason=''
    for(let i=0;!reason&&i<80/stepSize;i++){
      reason=cabinFlightStep(a,w,{...moving,look:1},world)
      step(twin,{},world.surface,world.obstacles)
    }
    assert.match(reason,/接地/)
    returnToFlight(a,w)
    assert.equal(a.ap,panel)
    assert.deepEqual(a,twin)
  })

  test(model+' world camera pin tracks the same rigid aircraft transform as the renderer',()=>{
    const a=createFlight('cruise',{model})
    const {walk:w}=leaveInFlight(a)
    Object.assign(a,{pitch:.18,bank:-.39,yaw:-2.08,x:2192320,s:-1284773})
    for(const place of ['upper','cabin','landing']){
      placeAt(a,w,place)
      const {person}=worldView(a,w,{proj:projection(a.region),surface:()=>0}).state
      const p=new Vector3(w.x,w.height+1.65-5.5,w.z)
      p.applyEuler(new Euler(a.pitch,-a.yaw,-a.bank,'YXZ'))
      close(p.x+a.x,person.x)
      close(a.s-p.z,person.s)
      close(p.y+suspension(a).height,person.y)
    }
  })
}

test('managed long-haul climb stays coupled and continues navigation while walking',()=>{
  const a=createFlight('circuit',{route:true})
  assert.equal(command(a,'journey'),'')
  for(let i=0;i<600/stepSize&&a.h<310;i++)step(a)
  assert.ok(a.journey.auto&&a.h>=310)
  const before=a.route.remaining,panel=a.ap
  const {walk:w}=leaveInFlight(a)
  assert.equal(w.control,'journey')
  for(let i=0;i<10/stepSize;i++)assert.equal(cabinFlightStep(a,w,moving,world),'')
  returnToFlight(a,w)
  assert.ok(a.journey.auto&&a.ap.cmd&&a.h>350&&a.route.remaining<before)
  assert.equal(a.ap,panel)
})

test('a failed handover cannot change selected values or revive a failed actuator',()=>{
  for(const patch of [{grounded:true},{ended:'结束'},{h:5},{air:{stall:true}}]){
    const a=Object.assign(createFlight('cruise'),patch)
    const saved={...a.ap}
    assert.ok(leaveInFlight(a).error)
    assert.deepEqual(a.ap,saved)
  }
  const a=createFlight('cruise')
  a.ap.at=true
  const {walk:w}=leaveInFlight(a)
  a.system.hydPump=false
  assert.match(cabinFlightStep(a,w,moving,world),/接管/)
  returnToFlight(a,w)
  assert.equal(a.ap.at,false)
  assert.equal(a.ap.cmd,false)
  assert.equal(a.system.hydPump,false)
})

test('takeoff relief retains thrust and does not revive an expired HOLD after accelerating',()=>{
  const a=createFlight()
  command(a,'at')
  command(a,'ga')
  for(let i=0;i<6000&&a.h<55;i++)step(a,{pull:+(a.air.ias>=takeoffSpeeds(a).vr&&a.pitchTarget<.174)})
  assert.ok(a.h>=55&&!a.ap.cmd&&a.ap.at)
  command(a,'gear')
  const {walk:w}=leaveInFlight(a)
  assert.ok(w.departure&&a.ap.cmd)
  assert.equal(a.ap.thrust,'HOLD')
  for(let i=0;i<5/stepSize;i++)assert.equal(cabinFlightStep(a,w,moving,world),'')
  assert.ok(a.h>80&&a.throttle>.96)
  for(let i=0;i<80/stepSize&&a.ap.vertical==='TO';i++)assert.equal(cabinFlightStep(a,w,moving,world),'')
  assert.equal(a.ap.vertical,'ALT')
  returnToFlight(a,w)
  assert.ok(!a.ap.cmd&&a.ap.at)
  assert.notEqual(a.ap.thrust,'HOLD')
  assert.equal(a.ap.vertical,'ALT')
})

test('flight warnings are visible at handover and interrupt the walk when they develop',()=>{
  const a=createFlight('cruise')
  a.warning='超速'
  assert.match(leaveInFlight(a).error,/超速/)
  a.warning=''
  const {walk:w}=leaveInFlight(a)
  a.bank=1.1
  assert.match(cabinFlightStep(a,w,moving,world),/坡度过大/)
  returnToFlight(a,w)
  assert.ok(!a.ap.cmd)
})
