import test from 'node:test'
import assert from 'node:assert/strict'
import {tugLights,serviceCrossings,nearestTug,roadPose,serviceLap,serviceRoad,stepRoad} from '../src/sim/service-road.js'
import {createFlight,step} from '../src/sim/flight.js'
import {walkState,walkStep,worldPoint} from '../src/sim/walk.js'

for(const side of [-1,1])test('mirrored service loop stays inside both edge markings '+side,()=>{
  let last=roadPose(side,0)
  for(let i=1;i<=15000;i++){
    const p=roadPose(side,i*serviceLap/15000)
    assert.ok(Math.abs(p.x*side-553)+Math.abs(p.dx)*2.8+Math.abs(p.ds)*1.3<6)
    assert.ok(Math.hypot(last.x-p.x,last.s-p.s)<.101)
    last=p
  }
  assert.ok(Math.abs(last.s-106)<1e-6)
})
test('stop, hold and restart with matching walking and aircraft bounds',()=>{
  const obs=[],bar=[],r=serviceRoad(1,obs,bar),v=r.cars[0]
  stepRoad(bar,{},5)
  assert.ok(v.wait>0&&v.brake&&Math.abs(v.s-251)<1e-5)
  stepRoad(obs,{},7)
  assert.ok(v.speed>0&&v.s>251)
  assert.equal(bar[0][1],obs[0].z)
  assert.equal(bar[0][0],obs[0].x)
})
test('pedestrian queues traffic, vehicles keep separation until release',()=>{
  const obs=[],r=serviceRoad(1,obs,[]),v=r.cars[0]
  stepRoad(obs,{},70,{x:v.x,z:-244})
  assert.ok(v.s<=240.16&&v.speed<.01)
  const next=r.cars.at(-1)
  assert.ok(next.speed<.01&&v.s-next.s>=7.19)
  stepRoad(obs,{},3)
  assert.ok(next.speed>0&&v.speed>0)
})
test('wet service speed and aircraft exclusion',()=>{
  const ob=[],r=serviceRoad(-1,ob,[]),v=r.cars[0]
  stepRoad(ob,{wet:true},1)
  assert.equal(v.speed,4)
  stepRoad(ob,{grounded:true,x:v.x,s:296},20)
  assert.ok(v.speed<.01&&v.s<244)
})
test('flight and walk use a shared clock, halted on completion',()=>{
  const ob=[],bar=[],r=serviceRoad(-1,ob,bar),a=createFlight('takeoff')
  step(a,{},undefined,ob)
  assert.equal(r.clock,1/120)
  const w=walkState(a,'service')
  walkStep(w,a,{},1/120,bar)
  assert.equal(r.clock,2/120)
  assert.ok(Math.abs(worldPoint(a,w.x,w.z).z+243)<.001)
  a.ended='stop'
  step(a,{},undefined,ob)
  assert.equal(r.clock,2/120)
})

for(const side of [-1,1])test('wet bend yields beyond tangent and resumes '+side,()=>{
  const obs=[],r=serviceRoad(side,obs,[]),v=r.cars[2]
  const walker={x:side*553,z:-845.65}
  for(let i=0;i<900;i++){
    stepRoad(obs,{wet:true},1/30,walker)
    assert.ok(Math.abs(walker.x-v.x)>v.bounds[2]+.31||Math.abs(walker.z+v.s)>v.bounds[3]+.31)
  }
  assert.ok(v.speed===0&&v.brake)
  stepRoad(obs,{wet:true},8)
  assert.ok(v.ds<0&&v.speed>0)
})

test('sound follows vehicle speed, approach, listener heading and range',()=>{
  const bar=[],r=serviceRoad(1,[],bar),v=r.cars[0]
  const ear={x:v.x-4,z:-v.s-6}
  const incoming=nearestTug(bar,ear,0)
  assert.ok(incoming.pan>0&&incoming.pitch>142)
  assert.ok(nearestTug(bar,ear,Math.PI).pan<0)
  assert.equal(nearestTug(bar,{x:0,z:0},0),null)
  stepRoad(bar,{},5)
  const parked=nearestTug(bar,ear,0)
  assert.equal(parked.speed,0)
  assert.equal(parked.pitch,72)
  assert.ok(incoming.gain>parked.gain)
})

for(const side of [-1,1]){
  test('pedestrian approaching lane slows vehicle before entering '+side,()=>{
    const obs=[],r=serviceRoad(side,obs,[]),v=r.cars[0]
    for(let i=0;i<20;i++)stepRoad(obs,{},.02,{x:v.x+5-i*.057,z:-242})
    assert.ok(v.speed<5)
  })
  test('aircraft approaching laterally protects wing clearance '+side,()=>{
    const obs=[],r=serviceRoad(side,obs,[]),v=r.cars[0]
    stepRoad(obs,{grounded:true,x:v.x+61,s:v.s+44,vx:-8},2)
    assert.equal(v.speed,0)
    stepRoad(obs,{},.3)
    assert.equal(v.speed,0)
    stepRoad(obs,{},1)
    assert.ok(v.speed>0)
  })
  test('turn lamps reflect mirrored roads and emergency flash phase '+side,()=>{
    const r=serviceRoad(side,[],[]),v=r.cars[2]
    v.distance=734
    assert.deepEqual(tugLights(r,v),{left:side<0,right:side>0})
    v.blocked=3
    assert.deepEqual(tugLights(r,v),{left:true,right:true})
    r.clock=.6
    assert.deepEqual(tugLights(r,v),{left:false,right:false})
  })
  test('both lanes yield at marked crossing after scheduled dwell '+side,()=>{
    const obs=[],r=serviceRoad(side,obs,[]),v=r.cars[0]
    stepRoad(obs,{},14,{x:side*558,z:-serviceCrossings[0]})
    assert.ok(Math.abs(v.s-251)<.02&&v.speed===0&&v.blocked>2)
    stepRoad(obs,{},2)
    assert.ok(v.speed>0)
  })
}
