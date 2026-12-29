import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize,clock} from '../src/sim/flight.js'
import {createSeatMotion,mainContact,noseContact,planarMotion,seatHeight} from '../src/sim/seat-motion.js'
import {launchFlight,restoreSettings} from '../src/ui/preferences.js'

const dt=stepSize
function land(a){
  step(a,a.touch?{brake:true}:{power:a.h<15.5?-1:0,pull:+(a.h<15.5&&a.pitchTarget<.0785)})
}

test('a larger arrest produces more travel with a bounded, decaying rebound',()=>{
  const gentle=createSeatMotion(),heavy=createSeatMotion()
  for(let i=0;i<9;i++){
    mainContact(gentle,dt,i?0:1)
    mainContact(heavy,dt,i?0:4)
  }
  assert.ok(heavy.heave<gentle.heave&&gentle.heave<0&&heavy.heave>=-.057)
  let rebound=false
  for(let i=0;i<360;i++){
    mainContact(heavy,dt,0)
    if(heavy.heave>0)rebound=true
  }
  assert.ok(rebound&&Math.abs(heavy.heave)<.00001)
})
for(const model of ['a380','b748'])test(model+' main impact, nose response and held brake occur separately',()=>{
  const a=createFlight('final',{model}),m=a.seatMotion
  for(let i=0;i<7200&&!a.touch;i++)land(a)
  assert.ok(m.mainPulse>0&&m.heave<0&&!m.nosePulse)
  for(let i=0;i<1200&&!a.ground.nose;i++)land(a)
  assert.ok(m.nosePulse>0&&m.mainPulse<.001&&m.nod<0)
  assert.ok(seatHeight(m,-30)<seatHeight(m,0)&&seatHeight(m,20)>seatHeight(m,0))
  assert.ok(m.forward>.025&&m.forward<.059)
  const pulse=m.nosePulse
  noseContact(a,dt,true)
  assert.ok(m.nosePulse<pulse)
})

test('braking and cornering are in aircraft axes and reverse when acceleration reverses',()=>{
  const a=createFlight('takeoff'),m=a.seatMotion
  a.yaw=Math.PI/2
  for(let i=0;i<120;i++)planarMotion(a,dt,2*dt,3*dt,true)
  assert.ok(m.forward>0&&m.right<0)
  for(let i=0;i<120;i++)planarMotion(a,dt,-2*dt,-3*dt,true)
  assert.ok(m.forward<0&&m.right>0)
  a.ground.rewind=true
  for(let i=0;i<360;i++)planarMotion(a,dt,90,90,true)
  assert.ok(Math.abs(m.forward)+Math.abs(m.right)<.00001)
})

test('seated response is identical at equal simulation times across clock rates',()=>{
  const run=(fps,rate)=>{
    const a=createFlight('final'),advance=clock()
    for(let i=0;i<52*fps/rate;i++)advance(1/fps,()=>land(a),rate)
    return a.seatMotion
  }
  assert.deepEqual(run(30,1),run(60,4))
})

test('old settings and unknown options fall back to normal, explicit choices survive launch',()=>{
  for(const motion of [undefined,'off','gentle','invalid']){
    const config=restoreSettings({motion},false)
    assert.equal(launchFlight(config).a.motion,['off','gentle'].includes(motion)?motion:'normal')
  }
})
