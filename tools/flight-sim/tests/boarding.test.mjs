import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {walkState,walkStep,walkAction,placeAt,interact,interiorRoute,doorZ,aisle} from '../src/sim/walk.js'
import {gateOpen,bridgeOpen,entranceY,bridgeY} from '../src/sim/boarding.js'
import {obstacles} from '../src/sim/gate-layout.js'

function follow(a,w,zone){
  assert.ok(w.auto)
  for(let i=0;w.auto&&i<3600;i++){
    const prev=w.height
    walkStep(w,a,{},1/30)
    assert.ok(Math.abs(prev-w.height)<.035)
    if(w.zone==='gate')assert.ok(gateOpen(w.x,w.z))
    if(w.zone==='bridge')assert.ok(bridgeOpen(w.x,w.z))
  }
  assert.equal(w.auto,null)
  assert.equal(w.zone,zone)
}
function action(a,w,zone){
  interact(w,a)
  follow(a,w,zone)
}
for(const id of ['circuit','circuitJP'])for(const model of ['b748','a380']){
  test(id+' '+model+' walks the gate, L1 and flight deck both ways without advancing flight time',()=>{
    const a=createFlight(id,{model}),w=walkState(a,'gate')
    assert.ok(w.jetway)
    assert.equal(w.height,5.6)
    assert.equal(w.boardTime,0)
    action(a,w,'cabin')
    assert.ok(Math.abs(w.x+aisle)<.001&&w.z===doorZ)
    action(a,w,'upper')
    assert.equal(interact(w,a),true)
    a.journey.phase='off'
    a.landing={time:300}
    placeAt(a,w,'flightdeck')
    interiorRoute(w,false)
    for(let i=0;i<2000&&w.zone!=='bridge';i++)walkStep(w,a,{},1/30)
    assert.equal(w.zone,'bridge')
    interact(w,a)
    assert.equal(w.auto,null)
    action(a,w,'gate')
    assert.equal(a.journey.phase,'done')
    assert.equal(walkAction(w),'前往出口梯')
    action(a,w,'apron')
    action(a,w,'gate')
    action(a,w,'cabin')
    assert.equal(a.time,0)
  })
}

test('apron under the bridge cannot jump to the deck and the lift towers block shoulders',()=>{
  const a=createFlight('circuit'),w=walkState(a,'entrance')
  Object.assign(w,{zone:'apron',height:0,x:-17,z:doorZ,yaw:Math.PI/2})
  walkStep(w,a,{ahead:1,run:true},2)
  assert.equal(w.zone,'apron')
  assert.ok(w.x> -10&&w.height===0)
  for(const z of [-52.16,-30.9]){
    Object.assign(w,{x:-17,z})
    walkStep(w,a,{ahead:1,run:true},2)
    assert.ok(w.x< -13.5&&w.x> -14.3)
  }
})

test('a walker can reverse through L1 and the ramp without climbing through a window',()=>{
  const a=createFlight('circuitJP'),w=walkState(a,'bridge')
  interact(w,a)
  walkStep(w,a,{},.73)
  walkStep(w,a,{across:1,run:true},2)
  assert.equal(w.auto,null)
  assert.ok(w.x>=-12.95&&w.x< -12.85)
  walkStep(w,a,{ahead:-1},5)
  assert.equal(w.zone,'gate')
  assert.equal(w.height,5.6)
  Object.assign(w,{x:-12,yaw:Math.PI})
  walkStep(w,a,{ahead:1,run:true},14)
  assert.equal(w.zone,'bridge')
  assert.ok(w.z> -26.86&&w.z<=-26.75)
  Object.assign(w,{z:doorZ,yaw:Math.PI/2})
  walkStep(w,a,{ahead:1},7.45)
  assert.equal(w.zone,'cabin')
  walkStep(w,a,{ahead:-1},2)
  assert.equal(w.zone,'bridge')
  assert.equal(walkAction(w),'返回候机厅')
  action(a,w,'gate')
})

test('the 32-riser exit has level landings and prevents side entry above the apron',()=>{
  assert.equal(bridgeY(-54),5.6)
  assert.equal(bridgeY(-30.2),4.96)
  assert.equal(bridgeY(-27.7),4.96)
  for(let i=0;i<=32;i++)assert.ok(Math.abs(entranceY(-52.5+i*.3)-(32-i)*.175)<1e-9)
  const a=createFlight('circuitJP'),w=walkState(a,'entrance')
  walkStep(w,a,{ahead:1},5)
  const h=w.height
  walkStep(w,a,{across:1},3)
  assert.ok(Math.abs(w.x-12.5)<=1.13&&w.height===h)
  walkStep(w,a,{ahead:1},8)
  assert.equal(w.zone,'gate')
  walkStep(w,a,{ahead:-1},16)
  assert.equal(w.zone,'apron')
  assert.equal(w.height,0)
  Object.assign(w,{x:9,z:-49,yaw:Math.PI/2})
  walkStep(w,a,{ahead:1,run:true},2)
  assert.equal(w.zone,'apron')
  assert.ok(w.x<10.61&&w.height===0)
})

test('aisles, queue barriers, readers, desks and shops constrain automatic and manual paths',()=>{
  for(const [x,z] of obstacles)assert.ok(!gateOpen(x,z))
  const a=createFlight('circuit')
  for(const [x,z] of [[-42,-84],[22,-84],[-29,-63],[-15,-65],[1,-69],[13,-56]]){
    const w=Object.assign(walkState(a,'gate'),{x,z,yaw:0,facing:0})
    assert.ok(gateOpen(x,z))
    action(a,w,'cabin')
  }
  const w=Object.assign(walkState(a,'gate'),{x:-12,z:-66,yaw:Math.PI})
  walkStep(w,a,{across:1,run:true},1)
  assert.ok(w.x> -13.26&&w.x< -13.1)
})

test('viewpoints preserve the boarding clock until a manual reset or switch to legacy access',()=>{
  const a=createFlight('circuit'),w=walkState(a,'gate')
  walkStep(w,a,{},2)
  for(const place of ['bridge','entrance','gate','cabin','door']){
    placeAt(a,w,place)
    assert.ok(w.jetway&&Math.abs(w.boardTime-2)<1e-8)
  }
  w.boardTime=0
  walkStep(w,a,{},.01)
  assert.equal(w.boardTime,.01)
  action(a,w,'gate')
  placeAt(a,w,'apron')
  assert.equal(w.jetway,true)
  for(const place of ['stairs','hall','captain']){
    placeAt(a,w,place)
    assert.equal(w.jetway,false)
    placeAt(a,w,'gate')
    assert.ok(w.jetway&&w.boardTime===0)
  }
  a.s+=8
  placeAt(a,w,'bridge')
  assert.ok(!w.jetway&&w.zone==='apron')
  assert.ok(!walkState(createFlight('takeoff'),'gate').jetway)
})
