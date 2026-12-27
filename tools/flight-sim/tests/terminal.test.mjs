import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {walkState,walkStep,walkAction,placeAt,interact} from '../src/sim/walk.js'
import {levels,stops,terminalLabel,navigateTerminal,terminalOpen} from '../src/sim/terminal.js'

function travel(w,a,id){
  assert.ok(w.auto,'no route for '+id)
  for(let i=0;w.auto&&i<9500;i++){
    const h=w.height
    walkStep(w,a,{},1/30)
    assert.ok(Math.abs(w.height-h)<.05,'jump along '+id)
  }
  assert.equal(w.auto,null,id+' stalled')
  if(id in stops){
    const [level,u,d]=stops[id]
    assert.equal(w.height,levels[level])
    assert.equal(w.lastStop,id,'stopped before '+id)
    if(id!=='gate')assert.ok(Math.hypot(w.x+12-u,w.z+92+d)<.004)
    assert.equal(w.zone,id==='gate'?'gate':'terminal')
  }else assert.equal(w.zone,id)
}
for(const [id,model] of [['circuit','b748'],['circuitJP','a380']]){
  test(model+' first-person movement from curb to seat without route assistance or teleport',()=>{
    const a=createFlight(id,{model}),w=walkState(a,'curb')
    const visited=new Set([w.zone])
    // Only use a turn and forward movement. No navigation helpers, jumps or
    // interaction keys until the pilot is standing at the cockpit threshold.
    function forward(yaw,goal){
      w.yaw=yaw
      const side=Math.abs(Math.sin(yaw))>.5,key=side?'x':'z'
      const sign=Math.sign(side?Math.sin(yaw):-Math.cos(yaw))
      for(let i=0;i<15000&&sign*(goal-w[key])>0;i++){
        walkStep(w,a,{ahead:1},1/120)
        assert.ok(w.first&&!w.auto)
        visited.add(w.zone)
      }
      assert.ok(Math.abs(w[key]-goal)<.02,'unable to reach '+goal)
    }
    forward(Math.PI,-27.7)
    forward(Math.PI/2,-1.245)
    forward(Math.PI,-6.48)
    forward(Math.PI/2,0)
    if(model==='a380'){
      forward(0,-13.27)
      forward(Math.PI/2,1.245)
      forward(0,-27.16)
      forward(-Math.PI/2,0)
    }
    forward(0,model==='a380'?-28.93:-29.44)
    assert.deepEqual([...visited],['terminal','gate','bridge','cabin','internal','upper'])
    assert.equal(walkAction(w),'进入驾驶舱')
    assert.equal(interact(w,a),true)
    assert.equal(a.time,0)
  })
}
test('all destinations connect to the existing gate in both directions through the public corridors',()=>{
  const a=createFlight('circuit')
  for(const [id,[level,x,d]] of Object.entries(stops)){
    assert.ok(terminalOpen(level,x,d),id)
    if(id==='gate')continue
    const w=walkState(a,'gate')
    for(const to of [id,'gate']){
      assert.equal(navigateTerminal(w,to),true,id+' → '+to)
      travel(w,a,to)
    }
  }
})
for(const [model,id] of [['b748','circuit'],['a380','circuitJP']]){
  test(model+' landside front door to check-in, boarding, cabin and controls',()=>{
    const a=createFlight(id,{model}),w=walkState(a,'curb')
    for(const key of ['kiosk','bag','security','border']){
      interact(w,a)
      travel(w,a,key)
      assert.equal(walkAction(w),stops[key][5])
      interact(w,a)
      assert.ok(w.stamps?.[key])
      assert.equal(w.noticeUntil,w.time+3)
      assert.equal(w.boardTime,0)
    }
    interact(w,a)
    travel(w,a,'gate')
    assert.ok(w.boardTime<10)
    for(const to of ['cabin','upper']){
      interact(w,a)
      travel(w,a,to)
    }
    assert.equal(interact(w,a),true)
    assert.equal(a.time,0)
  })
  test(model+' inbound arrival, immigration, bag, customs, exit, rail and parking',()=>{
    const a=createFlight(id,{model})
    a.ground.afterLanding=true
    const w=walkState(a,'gate')
    assert.equal(walkAction(w),'前往入境大厅')
    for(const key of ['immigration','reclaim','customs']){
      interact(w,a)
      travel(w,a,key)
      interact(w,a)
      assert.equal(w.stamps[key],true)
    }
    for(const key of ['exit','info']){
      interact(w,a);travel(w,a,key)
    }
    interact(w,a)
    interact(w,a)
    travel(w,a,'rail')
    assert.equal(w.level,0)
    assert.equal(navigateTerminal(w,'carpark'),true)
    travel(w,a,'carpark')
    assert.equal(terminalLabel(w),'地下停车场')
  })
}
test('guided progress checks prerequisites, supports cancellation and resets at curb',()=>{
  const a=createFlight('circuit'),w=walkState(a,'security')
  interact(w,a)
  assert.equal(w.auto.terminal,'kiosk')
  assert.ok(!w.stamps?.security)
  walkStep(w,a,{ahead:1},1/30)
  assert.equal(w.auto,null)
  placeAt(a,w,'kiosk')
  interact(w,a)
  assert.equal(w.stamps.kiosk,true)
  placeAt(a,w,'curb')
  assert.deepEqual(w.stamps,{})
  assert.equal(w.notice,null)
  assert.ok(!walkState(createFlight('takeoff'),'curb').jetway)
})
test('a lift closes, changes height without teleporting, restores the third person and returns',()=>{
  const a=createFlight('circuitJP'),w=walkState(a,'lift2')
  w.first=false
  for(const to of [1,0,2]){
    interact(w,a)
    assert.equal(w.ride.to,to)
    assert.equal(w.first,true)
    assert.equal(navigateTerminal(w,'bag'),false)
    for(let i=0;i<197;i++){
      const before=w.height
      walkStep(w,a,{ahead:0},1/30)
      assert.ok(Math.abs(w.height-before)<.17)
    }
    assert.equal(w.level,to)
    assert.equal(w.height,levels[to])
    assert.ok(terminalOpen(to,w.x+12,-w.z-92))
    assert.equal(w.ride,null)
    assert.equal(w.first,false)
  }
})
test('belt and escalator carry a stationary passenger and glass blocks off-axis entry',()=>{
  const a=createFlight('circuit'),w=walkState(a,'belt')
  w.x=-6
  walkStep(w,a,{},1)
  assert.ok(Math.abs(w.x+5.15)<.002)
  placeAt(a,w,'transit')
  for(let i=0;i<50;i++)walkStep(w,a,{ahead:1},1/30)
  assert.ok(w.ramp)
  walkStep(w,a,{},24)
  assert.equal(w.level,1)
  assert.equal(w.height,0)
  assert.ok(!w.ramp)
  placeAt(a,w,'curb')
  w.x+=6
  walkStep(w,a,{ahead:1,run:true},3)
  assert.ok(w.z< -188)
  placeAt(a,w,'curb')
  walkStep(w,a,{ahead:1,run:true},3)
  assert.ok(w.z> -188)
})

test('each island, self-service unit and departure channel recognises its own service',async()=>{
  const {counters}=await import('../src/render/terminal-departures.js')
  const a=createFlight('circuit')
  assert.deepEqual(Object.values(counters).map(c=>c.length),[15,10,7,7])
  const prior={}
  for(const [key,places] of Object.entries(counters)){
    for(const [u,d] of places){
      const w=Object.assign(walkState(a,'curb'),{x:u-12,z:-92-d,stamps:{...prior}})
      assert.ok(terminalOpen(2,u,d),key+' blocked '+u)
      assert.equal(walkAction(w),stops[key][5])
      interact(w,a)
      assert.ok(w.stamps[key])
    }
    prior[key]=true
  }
})
test('L2 arrival preview leads to L1, and a visit to a shop never completes security',()=>{
  const a=createFlight('circuitJP'),w=walkState(a,'transit')
  interact(w,a)
  travel(w,a,'immigration')
  for(const key of ['duty','food','lounge','g03','g04','cab','carpark']){
    placeAt(a,w,key)
    assert.equal(walkAction(w),stops[key][5])
    interact(w,a)
    assert.equal(w.stamps[key],true)
    assert.ok(!w.stamps.security)
  }
})

test('cab receipt opens the pedestrian route to the taxi rank by the first car',()=>{
  for(const id of ['circuit','circuitJP']){
    const a=createFlight(id),w=walkState(a,'cab')
    interact(w,a)
    assert.ok(w.stamps.cab)
    assert.match(walkAction(w,a),/出租车候车区/)
    interact(w,a)
    travel(w,a,'rank')
    assert.equal(terminalLabel(w),'出租车候车区')
    assert.ok(w.pitch<0&&w.yaw<0)
    assert.ok(-w.z-92<102.72)
  }
})
