import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {upperDoors} from '../src/sim/a380-cabin.js'
import {aisle,cabinWalkState,canLeave,cockpitDoorZ,doorZ,exits,floorHeight,interact,
  interiorRoute,landing,onboardOpen,placeAt,stairFoot,stairTop,upperDoor,upperRise,
  walkAction,walkerPosition,walkState,walkStep} from '../src/sim/walk.js'

function step(a,w,axes={}){
  const y=w.height
  walkStep(w,a,axes,1/60)
  assert.ok(Math.abs(w.height-y)<.021,'vertical discontinuity '+w.height+' from '+y)
  assert.ok(['upper','internal','cabin'].includes(w.zone))
  assert.ok(onboardOpen(w,w.x,w.z),[w.zone,w.x,w.z])
  assert.equal(w.jetway,false)
}

// Hold ordinary forward/strafe keys, including through both changes of deck.
function reach(a,w,axis,to){
  const sign=Math.sign(to-w[axis])
  const axes=axis==='z'?{ahead:sign}:{across:-sign}
  for(let i=0;i<3000&&sign*(to-w[axis])>0;i++)step(a,w,axes)
  assert.ok(Math.abs(to-w[axis])<.023,[axis,to,w.x,w.z,w.zone])
}
function follow(a,w){
  assert.ok(w.auto)
  for(let i=0;i<5000&&w.auto;i++)step(a,w)
  assert.equal(w.auto,null)
}
function back(a,w){
  assert.equal(walkAction(w),'走到驾驶舱')
  interact(w,a)
  assert.equal(walkAction(w),'停止步行')
  follow(a,w)
  assert.equal(walkAction(w),'返回驾驶位')
  assert.equal(w.zone,'upper')
  assert.ok(Math.abs(w.z-(cockpitDoorZ(w.wide)-1.08))<=.001)
  assert.equal(interact(w,a),true)
}

for(const model of ['b748','a380']){
  const wide=model==='a380',door=cockpitDoorZ(wide)
  test(model+' cockpit passage is bounded, with the ground flight deck shortcut unchanged',()=>{
    const a=createFlight('cruise',{model})
    assert.equal(canLeave(a),false)
    const w=cabinWalkState(a)
    assert.equal(w.onboard,true)
    assert.equal(w.first,true)
    assert.equal(w.zone,'upper')
    assert.equal(w.yaw,Math.PI)
    assert.equal(w.height,floorHeight+upperRise)
    assert.equal(w.z,door-1.08)
    assert.equal(w.x,0)
    assert.equal(interact(w,a),true)
    walkStep(w,a,{ahead:-1},2)
    assert.ok(w.z>=door-1.33&&w.z<door-1.28)
    for(const side of [-1,1]){
      walkStep(w,a,{across:-side},2)
      assert.ok(w.x*side<=.26&&w.x*side>.21)
      reach(a,w,'z',door+.21)
      assert.equal(interact(w,a),true)
      reach(a,w,'z',door-.66)
    }
    const ground=walkState(createFlight('circuit',{model}),'flightdeck')
    assert.equal(ground.z,wide?-28.93:-29.45)
    assert.equal(walkAction(ground),'进入驾驶舱')
    walkStep(ground,a,{ahead:-1},1/3)
    assert.ok(ground.z>door)
  })

  test(model+' manual route from the cockpit through either aisle to first class and back',()=>{
    for(const side of [-1,1]){
      const a=createFlight('cruise',{model}),before=structuredClone(a),w=cabinWalkState(a)
      if(wide){
        reach(a,w,'z',-27.16)
        reach(a,w,'x',side*aisle)
        reach(a,w,'z',-13.27)
        reach(a,w,'x',0)
      }
      reach(a,w,'z',(stairTop+stairFoot)/2)
      assert.equal(w.zone,'internal')
      w.first=false
      reach(a,w,'z',landing)
      assert.equal(w.zone,'cabin')
      assert.equal(w.height,floorHeight)
      reach(a,w,'x',side*aisle)
      reach(a,w,'z',-31.25)
      assert.equal(w.first,false)
      reach(a,w,'z',landing)
      reach(a,w,'x',0)
      w.first=true
      if(wide){
        reach(a,w,'z',-13.27)
        reach(a,w,'x',-side*aisle)
        reach(a,w,'z',-27.16)
        reach(a,w,'x',0)
      }
      reach(a,w,'z',door-1.08)
      assert.equal(interact(w,a),true)
      assert.deepEqual(a,before)
    }
  })

  test(model+' shortcuts and explicit descent stay inside, even when parked after landing',()=>{
    const a=createFlight('circuit',{model,route:true})
    a.journey.phase='off';a.ground.afterLanding=true;a.landing={time:33}
    const before=structuredClone(a),w=cabinWalkState(a)
    interiorRoute(w,false)
    const route=structuredClone(w)
    for(const place of ['apron','stairs','captain','curb','hall','bridge','entrance','gate','rail','exit','toString','__proto__',null]){
      assert.equal(placeAt(a,w,place),false)
      assert.deepEqual(w,route)
    }
    follow(a,w)
    assert.equal(w.zone,'cabin')
    assert.equal(w.z,doorZ)
    w.first=false
    for(const place of ['door','cabin','first','landing','upper','internal','flightdeck']){
      assert.equal(placeAt(a,w,place),true)
      assert.equal(w.first,false)
      assert.ok(onboardOpen(w,w.x,w.z))
      assert.equal(walkerPosition(a,w).angle,0)
      if(place!=='flightdeck')back(a,w)
    }
    assert.deepEqual(a,before)
  })

  test(model+' closed entry and every exit block the walker even during long frames',()=>{
    const a=createFlight('cruise',{model}),w=cabinWalkState(a)
    placeAt(a,w,'door')
    walkStep(w,a,{ahead:1,run:true},8)
    assert.equal(w.zone,'cabin')
    assert.ok(w.x>=-2.55&&w.x< -2.5)
    assert.equal(onboardOpen(w,-3.1,doorZ),false)
    back(a,w)
    for(const side of [-1,1])for(const high of [false,true]){
      for(const z of high?wide?upperDoors:[upperDoor]:exits){
        placeAt(a,w,high?'upper':'cabin')
        w.x=high&&!wide?0:side*aisle
        w.z=z
        walkStep(w,a,{across:-side,run:true},7)
        assert.equal(w.zone,high?'upper':'cabin')
        const limit=high?wide?1.99:1.57:2.782-.101/2-.31
        assert.ok(w.x*side<=limit&&w.x*side>limit-.046,[z,w.x,limit])
        back(a,w)
      }
    }
  })

  test(model+' aft bulkhead return can be interrupted without changing aircraft or guidance',()=>{
    const a=createFlight('cruise',{model}),w=cabinWalkState(a)
    const before=structuredClone(a)
    for(const place of wide?['upper','cabin']:['cabin']){
      placeAt(a,w,place)
      walkStep(w,a,{ahead:1},50)
      const end=place==='upper'?19.26:wide?19.99:23.96
      assert.ok(w.z<=end&&w.z>end-.05)
      interact(w,a)
      for(let i=0;i<60;i++)step(a,w)
      step(a,w,{look:1})
      assert.equal(w.auto,null)
      interact(w,a)
      interact(w,a)
      assert.equal(w.auto,null)
      back(a,w)
    }
    assert.deepEqual(a,before)
  })
}
