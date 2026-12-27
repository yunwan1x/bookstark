import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,secureAircraft,stepSize} from '../src/sim/flight.js'
import {canLeave,walkState,walkStep,interact,footX,floorHeight,landing,upperRise,walkAction,doorZ} from '../src/sim/walk.js'
import {endCabinService} from '../src/sim/cabin.js'

function walk(a,w,seconds,axes={}){
  for(let i=0;i<Math.round(seconds/stepSize);i++)walkStep(w,a,axes,stepSize)
}

test('only offer stairs when the gear clears the ground service interlock',()=>{
  for(const gear of [.9985,.999,1]){
    const a=createFlight()
    a.gear=gear
    assert.equal(canLeave(a),secureAircraft(a))
  }
})

test('board again after leaving the cabin and disconnect ground service at cockpit entry',()=>{
  const a=createFlight()
  assert.ok(secureAircraft(a))
  const w=walkState(a,'door')
  w.auto={target:footX-.92,up:false}
  walk(a,w,5)
  assert.equal(w.zone,'stairs')
  assert.ok(w.height>0&&w.height<floorHeight)
  assert.ok(!interact(w,a))
  assert.ok(!interact(w,a))
  walk(a,w,18)
  assert.equal(w.zone,'apron')
  assert.ok(!interact(w,a))
  walk(a,w,19)
  assert.equal(w.zone,'cabin')
  assert.ok(a.system.cabin.external&&interact(w,a))
  endCabinService(a)
  assert.equal(a.system.cabin.external,false)
})

test('free stair travel respects rails and the downstairs action stops at the main deck',()=>{
  for(const across of [-1,1]){
    const a=createFlight('circuit'),w=walkState(a,'landing')
    const stride=axes=>{
      const before=w.height
      walkStep(w,a,axes,stepSize)
      assert.ok(Math.abs(w.height-before)<.007)
      assert.ok(Math.abs(w.x)<=.31)
    }
    for(let i=0;i<960;i++)stride({ahead:1})
    assert.equal(w.height,floorHeight+upperRise)
    for(let i=0;i<360;i++)stride({ahead:-1})
    for(let i=0;i<120;i++)stride({across})
    assert.ok(Math.abs(w.x)>.29)
    for(let i=0;i<60;i++)stride({ahead:-1})
    assert.equal(walkAction(w),'下楼')
    interact(w,a)
    for(let i=0;i<6000;i++)stride({})
    assert.equal(w.auto,null)
    assert.equal(w.zone,'cabin')
    assert.ok(Math.abs(w.z-landing)<.002)
  }
})

test('airstair rails and stabilizers stop a running pilot but the entrance stays open',()=>{
  for(const id of ['circuit','circuitJP'])for(const side of [-1,1]){
    const a=createFlight(id)
    for(const [x,half] of [[-9.81,.993],[-12.5,.902]]){
      const w=walkState(a)
      Object.assign(w,{x,z:doorZ+side*3,yaw:0})
      walk(a,w,2,{ahead:side,run:true})
      const gap=Math.abs(w.z-doorZ)-half
      assert.equal(w.zone,'apron')
      assert.ok(gap>=.31&&gap<.31+4.28*stepSize)
    }
    const w=walkState(a,'stairs')
    Object.assign(w,{x:footX+1,z:doorZ+side*1.65})
    assert.equal(walkAction(w),'沿客梯登机')
    interact(w,a)
    walk(a,w,25)
    assert.equal(w.zone,'cabin')
    assert.equal(w.auto,null)
  }
})
