import test from 'node:test'
import assert from 'node:assert/strict'
import {launchFlight,flightLogger,restoreHistory} from '../src/ui/preferences.js'
import {step,stepSize,secureAircraft,parkedResult,continueTaxi} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {walkState,walkStep,interact,walkAction,interiorRoute,canLeave,doorZ,aisle,footX,worldPoint} from '../src/sim/walk.js'
import {endCabinService,cabinStep,emergencyOn} from '../src/sim/cabin.js'
import {surfaceFrame,drawSurface} from '../src/ui/surface-map.js'
import {nosePosition,noseArmFor,apronX,stands,sideOf} from '../src/sim/taxiways.js'
import {recordStep,flightTrack,readTrack,phases} from '../src/sim/recorder.js'

const models=['b748','a380'],fields=['circuit','circuitJP']
function launch(model,id,weather='day',stand=0){
  return launchFlight({model,id,weather,stand,wind:8,crosswind:id==='circuit'?-5:5,lesson:'auto'}).a
}
function walk(a,w,seconds=90,axes){
  for(let i=0;i<seconds/stepSize&&(axes||w.auto);i++){
    walkStep(w,a,axes||{},stepSize)
    cabinStep(a,stepSize)
  }
  if(!axes)assert.equal(w.auto,null)
}
function board(a,w){
  for(let i=0;i<4;i++){
    if(interact(w,a)){
      endCabinService(a)
      if(parkedResult(a))continueTaxi(a)
      return
    }
    walk(a,w)
  }
  assert.fail(walkAction(w))
}
test('from apron to flight deck in all three lighting conditions at either stand',()=>{
  for(const model of models)for(const id of fields)for(const weather of ['day','sunset','night'])for(const stand of [0,1]){
    const a=launch(model,id,weather,stand)
    assert.equal(a.wet,weather==='night')
    assert.ok(secureAircraft(a))
    const w=walkState(a,'stairs')
    const world=worldPoint(a,w.x,w.z)
    assert.ok(Math.abs(world.x-sideOf(a.region)*(apronX-doorZ))<1e-6)
    assert.equal(a.s,stands[stand].s)
    board(a,w)
    assert.equal(w.zone,'upper')
    assert.equal(a.time,0)
    assert.ok(!a.system.cabin.external&&!emergencyOn(a))
  }
})

test('local walk and reboarding leave the flight in a cold, restartable state',()=>{
  for(const model of models){
    const a=launch(model,'takeoff','sunset')
    assert.ok(canLeave(a)&&secureAircraft(a))
    const w=walkState(a,model==='a380'?'flightdeck':'door')
    if(model==='a380')interiorRoute(w,false)
    else w.auto={target:footX-.92,up:false}
    walk(a,w)
    assert.equal(w.zone,'apron')
    board(a,w)
    assert.equal(w.zone,model==='a380'?'upper':'cabin')
    assert.ok(a.system.parking&&!a.system.idle.some(Boolean))
    assert.equal(command(a,'startup'),'')
    assert.ok(a.ground.sequence&&!canLeave(a))
    for(let i=0;i<90/stepSize&&a.ground.sequence;i++)step(a)
    assert.ok(a.system.idle.every(n=>n===1)&&a.system.bus&&a.system.parking)
    assert.equal(a.s,295)
  }
})

function chart(a){
  const labels=[]
  const c=new Proxy({},{get:(o,k)=>o[k]??(()=>{})})
  drawSurface(c,a,value=>labels.push(value))
  return labels.at(-1)
}
test('runway distance is measured from the forward wheel in the actual direction',()=>{
  for(const model of models)for(const id of fields){
    const a=launch(model,id,'night')
    Object.assign(a,{s:984,x:0,yaw:Math.PI,vs:-38})
    a.ground.taxi=false
    assert.equal(chart(a),Math.round(984-noseArmFor(a))+' M')
    a.yaw=0
    assert.equal(chart(a),Math.round(a.region.length-984-noseArmFor(a))+' M')
    a.yaw=Math.PI/2
    assert.equal(chart(a),'TAXI')
  }
})

function advanceUntil(a,seconds,condition){
  for(let i=0;i<seconds/stepSize&&!a.ended&&!condition();i++){
    step(a)
    recordStep(a)
  }
  assert.ok(condition(),[a.id,a.model,a.time,a.ended,a.journey?.phase])
}
test('real tug stop and restart keep the same nose reference and log continuity',()=>{
  for(const [i,model] of models.entries()){
    const a=launch(model,fields[i],i?'night':'sunset',i)
    recordStep(a)
    secureAircraft(a);board(a,walkState(a,'stairs'))
    command(a,'startup')
    advanceUntil(a,60,()=>!a.ground.sequence)
    assert.equal(command(a,'push'),'')
    advanceUntil(a,110,()=>a.ground.tug.travel>140)
    assert.equal(chart(a),'TOW')
    command(a,'push')
    advanceUntil(a,7,()=>a.ground.tug.speed===0)
    const stopped=nosePosition(a)
    for(let j=0;j<240;j++)step(a)
    assert.deepEqual(nosePosition(a),stopped)
    const {point,y}=surfaceFrame(a)
    assert.ok(point(...stopped)[0]===0&&point(...stopped)[1]===y)
    assert.ok(!canLeave(a))
    command(a,'push')
    advanceUntil(a,80,()=>a.ground.pushed)
    assert.equal(chart(a),'TAXI')
    assert.deepEqual([...new Set(flightTrack(a).points.map(p=>phases[p[6]]))],['机位','推出','滑行'])
  }
})

function landing(a){
  recordStep(a)
  advanceUntil(a,150,()=>parkedResult(a))
  assert.equal(a.ended,'着陆完成')
}
test('after landing and leaving the aircraft the return to taxi preserves one track',t=>{
  for(const [i,model] of models.entries()){
    const a=launch(model,i?'inbound':'final',i?'night':'day')
    const logs=[],log=flightLogger(logs,()=>{})
    landing(a)
    log(a)
    const {s,x,time}=a
    assert.ok(canLeave(a)&&secureAircraft(a))
    const w=walkState(a,model==='a380'?'flightdeck':'door')
    if(model==='a380')interiorRoute(w,false)
    else w.auto={target:footX-.92,up:false}
    walk(a,w)
    board(a,w)
    assert.equal(a.time,time)
    assert.ok(!a.ended&&a.landing&&a.ground.afterLanding)
    assert.ok(a.system.parking&&!a.system.cabin.external)
    assert.equal(command(a,'startup'),'')
    advanceUntil(a,65,()=>!a.ground.sequence)
    assert.ok(Math.hypot(a.s-s,a.x-x)<.01)
    assert.equal(command(a,'taxi'),'')
    advanceUntil(a,120,()=>Math.abs(a.x)>38)
    assert.equal(command(a,'stand'),'返回机位 P2')
    assert.equal(chart(a),'P2')
    log(a)
    const history=restoreHistory(logs)
    assert.equal(history.length,1)
    assert.equal(history[0].track.model,model)
    const pts=history[0].track.points
    assert.equal(phases[pts.at(-1)[6]],'滑回')
    assert.ok(pts.some(p=>p[6]===8&&p[7]<0))
    t.diagnostic([model,a.region.airport,a.landing.rate,a.s,a.x].join(' '))
  }
})

test('shutdown at a stand outside the circuit is distinct from taxi and restart',()=>{
  for(const model of models)for(const id of ['inbound','final']){
    const a=launch(model,id,'night',1)
    Object.assign(a,{grounded:true,x:sideOf(a.region)*apronX,s:stands[1].s,yaw:sideOf(a.region)*Math.PI/2,
      vx:0,vs:0,vh:0,h:0,throttle:0,time:300,ended:'着陆完成',touch:{time:166,rate:-2}})
    continueTaxi(a)
    recordStep(a)
    assert.equal(command(a,'shutdown'),'')
    step(a);recordStep(a)
    const last=()=>phases[flightTrack(a).points.at(-1)[6]]
    assert.equal(last(),'关车')
    assert.ok(canLeave(a))
    command(a,'startup')
    step(a);recordStep(a)
    assert.equal(last(),'机位')
    assert.ok(!canLeave(a))
  }
})

test('aborted departure at the gate allows reboarding without claiming a landing',()=>{
  for(const model of models)for(const id of fields){
    const a=launch(model,id,'night')
    a.journey.phase='takeoff'
    a.ground.rejected=true
    a.ended='中断起飞已停稳'
    continueTaxi(a)
    assert.ok(a.ground.afterLanding&&!a.landing)
    assert.equal(command(a,'shutdown'),'')
    assert.ok(secureAircraft(a))
    const w=walkState(a,'flightdeck')
    interiorRoute(w,false)
    walk(a,w)
    assert.equal(w.zone,'apron')
    assert.equal(w.leaving,false)
    assert.notEqual(a.journey.phase,'done')
    board(a,w)
    assert.equal(w.zone,'upper')
  }
})

test('A380 Haneda circuit links boarding, apron, ND, shutdown, completion and replay',t=>{
  const a=launch('a380','circuitJP','sunset',1)
  const logs=[],log=flightLogger(logs,()=>{})
  recordStep(a)
  assert.ok(secureAircraft(a))
  board(a,walkState(a,'stairs'))
  assert.equal(command(a,'journey'),'')
  advanceUntil(a,700,()=>a.journey.phase==='cruise')
  assert.equal(command(a,'stand'),'返回机位 P1')
  advanceUntil(a,900,()=>a.ground.afterLanding&&a.ground.guide)
  assert.equal(chart(a),'P1')
  advanceUntil(a,600,()=>a.journey.phase==='off')
  const [x,s]=nosePosition(a)
  const deviation=Math.hypot(x-apronX-noseArmFor(a),s-stands[0].s)
  assert.ok(deviation<1)
  log(a)
  assert.ok(canLeave(a)&&secureAircraft(a))
  const w=walkState(a,'flightdeck')
  interiorRoute(w,false);walk(a,w)
  assert.equal(a.journey.phase,'done')
  log(a)
  assert.equal(logs.length,1)
  assert.equal(logs[0].result,'航程完成')
  const {points,model}=readTrack(restoreHistory(logs)[0].track)
  assert.equal(model,'a380')
  const events=[...new Set(points.map(p=>p[6]))]
  for(const phase of [0,1,2,3,4,7,8,9,12])assert.ok(events.includes(phase),events)
  assert.ok(events.indexOf(4)<events.indexOf(5),'liftoff recorded as level flight')
  assert.equal(points.at(-1)[6],12)
  t.diagnostic(JSON.stringify({time:a.time,rate:a.landing.rate,deviation,points:points.length,events}))
})
