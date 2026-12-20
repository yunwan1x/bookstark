import test from 'node:test'
import assert from 'node:assert/strict'
import {parkingBudget} from '../src/rendering/parking-budget.js'
import {driverCars,defaultEye,restoreDriver,driverPreferences} from '../src/controls/drivers.js'

const cockpit={view:0,expand:-1,look:0,headPitch:0,camera:true}
const car={v:1,gear:'D'}
test('normal inspection and all non-driving passes bypass the moving budget',()=>{
  const b=parkingBudget()
  for(const cfg of [{view:1},{view:2},{expand:2},{expand:4},{measure:true},{sensorCapture:true},
    {quiz:true},{glance:[]},{showroom:true},{cockpitMedia:true},{parkingQuality:0}]){
    assert.equal(b.plan(car,{...cockpit,...cfg},100,true),null)
  }
  assert.equal(b.plan(car,cockpit,200,false),null)
  assert.equal(b.plan({...car,v:0},cockpit,200,true),null)
  assert.equal(b.plan(car,cockpit,201,true).compact,true)
})

test('first display, gear change, re-entry and inspection refresh the correct glass',()=>{
  const b=parkingBudget()
  const all=[0,1,2,3,4]
  let t=0
  const frame=(indices=all,c=cockpit,s=car)=>indices.filter(b.plan(s,c,t+=30,true).feed)
  assert.deepEqual(frame(),all)
  assert.deepEqual(frame(),[3,4])
  assert.deepEqual(frame(),[0,1,2])
  assert.deepEqual(frame([0,1,3,4]),[3,4])
  assert.deepEqual(frame(),[0,1,2])
  assert.deepEqual(frame(all,{...cockpit,look:.8}),all)
  assert.deepEqual(frame(all,cockpit,{...car,gear:'R'}),all)
  b.reset()
  assert.deepEqual(frame(),all)
  t+=500
  assert.deepEqual(frame(),all)
})

test('slow frames lower the pixel budget and recovery requires sustained headroom',()=>{
  const b=parkingBudget()
  let t=0
  function drive(n,interval){
    let plan
    for(let i=0;i<n;i++)plan=b.plan(car,cockpit,t+=interval,true)
    return plan.width
  }
  const initial=drive(1,30)
  assert.equal(drive(1,160),initial)
  assert.equal(drive(23,45),initial)
  const low=drive(1,45)
  assert.ok(low<initial)
  assert.equal(drive(95,16),low)
  assert.equal(drive(1,16),initial)
})

test('quality target persists across vehicle changes and rejects invalid saves',()=>{
  for(const parkingQuality of [0,1,2,3]){
    const prefs=driverPreferences(driverCars[0],{...defaultEye(),parkingQuality},{})
    assert.equal(restoreDriver({...prefs,vehicleId:driverCars[1].id}).settings.parkingQuality,parkingQuality)
  }
  for(const parkingQuality of [undefined,'0',4,null])assert.equal(restoreDriver({parkingQuality}).settings.parkingQuality,undefined)
})

test('monitor panes stay on the same pose and lamp changes bypass the schedule',()=>{
  const b=parkingBudget()
  const frame=(t,s=car)=>b.plan(s,cockpit,t,true)
  frame(0).feed(3,8)
  frame(30).feed(3,8)
  const both=frame(60)
  assert.equal(both.feed(3,24),true)
  assert.equal(both.feed(4,24),true)
  const brake=frame(90,{...car,braking:true})
  assert.ok(brake.instruments&&brake.hood&&brake.floor&&brake.shadow&&brake.glass)
  assert.ok([0,1,2,3,4].every(i=>brake.feed(i,24)))
})
test('a slow device keeps a minimum driving resolution and never suppresses a feed for two consecutive frames',()=>{
  for(const camera of [true,false]){
    const b=parkingBudget(),last=Array(5).fill(true)
    for(let i=0;i<180;i++){
      const plan=b.plan(car,{...cockpit,camera},40*i,true)
      assert.ok(plan.width>=672)
      for(let j=0;j<5;j++){
        const update=plan.feed(j,24)
        assert.ok(last[j]||update)
        last[j]=update
      }
    }
  }
})
