import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {walkState,walkStep,interact,interiorRoute,routeDistance,walkGuidance,placeAt,cabinWalkState} from '../src/sim/walk.js'

function verify(a,w,goal,end){
  const start=routeDistance(w)
  assert.ok(start>0)
  assert.ok(walkGuidance(w).startsWith(goal),walkGuidance(w))
  let previous=start,travel=0
  for(let i=0;w.auto&&i<12000;i++){
    const {x,z,height}=w
    walkStep(w,a,{},1/120)
    travel+=Math.hypot(x-w.x,z-w.z,height-w.height)
    const remaining=routeDistance(w)??0
    assert.ok(remaining<=previous+.001&&remaining>=0)
    previous=remaining
  }
  assert.equal(w.auto,null)
  assert.equal(w.zone,end)
  assert.ok(Math.abs(start-travel)<.03,goal+' '+start+' vs '+travel)
  return start
}

for(const model of ['b748','a380']){
  test(model+' gate, stairs, flight deck and return use actual distances',()=>{
    const a=createFlight('circuit',{model}),w=walkState(a,'gate')
    interact(w,a)
    verify(a,w,'主舱','cabin')
    const preview=walkGuidance(w)
    assert.equal(w.auto,null)
    interact(w,a)
    assert.equal(walkGuidance(w),preview)
    assert.ok(verify(a,w,'驾驶舱','upper')>40)
    interiorRoute(w,false)
    verify(a,w,'候机厅','gate')
    placeAt(a,w,'stairs')
    interact(w,a)
    verify(a,w,'主舱','cabin')
    interiorRoute(w,false)
    verify(a,w,'机坪','apron')
  })
  test(model+' exit stair descent and ascent count only the sloped section',()=>{
    const a=createFlight('circuitJP',{model}),w=walkState(a,'gate')
    w.toExit=true
    interact(w,a)
    verify(a,w,'出口梯','apron')
    interact(w,a)
    verify(a,w,'候机厅','gate')
  })
  test(model+' onboard route stays in the aircraft and relinquishes guidance on takeover',()=>{
    const a=createFlight('cruise',{model}),w=cabinWalkState(a)
    interiorRoute(w,false)
    verify(a,w,'主舱','cabin')
    interact(w,a)
    walkStep(w,a,{look:1},1/120)
    assert.equal(routeDistance(w),null)
    interact(w,a)
    verify(a,w,'驾驶舱','upper')
    assert.equal(walkGuidance(w),'驾驶位')
  })
}
