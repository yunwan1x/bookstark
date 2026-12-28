import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {availableCoach,byFrontDoor,coachSpec,doorLock,returnCoach,takeCoach,toggleDoor} from '../src/scenes/free/bus-duty.js'
import {createState,shiftGear,step,nearest} from '../src/physics/motor.js'
import {angles,curvature} from '../src/physics/physics.js'
import {mirrorShell} from '../src/physics/footprint.js'
import {freeProfile} from '../src/physics/free-drive.js'

function start(seed=24){
  const car=driverCars[0],storage={getItem:()=>JSON.stringify({seed}),setItem(k,s){this.last=JSON.parse(s)}}
  const layout=freeLayout(car,false,[],storage)
  const personal=createState(layout,car),q=layout.session
  layout.advance(personal,0)
  const state=takeCoach(layout,personal)
  assert.equal(typeof state,'object')
  layout.advance(state,0)
  function run(n,gas=0,brake=0,steering=0){
    for(let i=0;i<n;i++){
      step(state,layout,coachSpec,{gas,brake,steering,creep:true,returnMode:2,physicalContact:true},1/30)
      layout.advance(state,1/30)
    }
  }
  return {car,storage,personal,layout,q,state,run,d:q.bus}
}

test('coach wheelbase, mirrors, lock, traction and inner tyre agree with the model',()=>{
  const c=coachSpec
  assert.ok(Math.abs(c.l/2-c.rear-3.42)<1e-6)
  assert.ok(Math.abs(c.wb-c.l/2+c.rear-3.255)<1e-6)
  const {left,right}=angles(c,c.lock)
  assert.ok(left<right&&right<Math.PI*.3)
  const radius=1/curvature(c,c.lock)
  assert.ok(radius>7&&radius<9)
  for(const side of [-1,1]){
    const mirror=mirrorShell(c,side)
    assert.ok(mirror.z< -5&&mirror.x*side>1.35&&mirror.y>2)
  }
  const drive=freeProfile({},c)
  assert.ok(drive.road.power<16&&drive.road.drive<1.6&&drive.steer>300)
})

test('carrier, saved vehicle and personal car keep independent poses and colliders',()=>{
  const {q,state,car,layout,storage,d,personal}=start()
  assert.ok(q.bus.atStop)
  assert.equal(q.car,coachSpec)
  assert.ok(!q.traffic.city.some(v=>v.id===d.model.id))
  assert.ok(layout.contacts(personal.pose,[]).includes(q.parkedBody))
  assert.ok(!layout.obstacles.includes(d.model.body))
  layout.persist()
  assert.equal(storage.last.pose.x,personal.pose.x)
  assert.equal(storage.last.pose.z,personal.pose.z)
  assert.equal(returnCoach(q),personal)
  layout.advance(personal,0)
  assert.equal(q.car,car)
  assert.ok(layout.contacts(state.pose,[]).includes(q.parkedBody))
  assert.equal(takeCoach(layout,personal),state)
})

test('每次接同一辆公交都按本次停车处判断自驾车玻璃淋雨情况',()=>{
  const {layout,q,personal,state,d}=start()
  const home=personal.pose
  q.weather='rain'
  layout.advance(state,.1)
  assert.equal(d.underCover,true)
  assert.equal(q.air.beads,0)
  for(const [pose,covered] of [[layout.net.get('school').pose(100,1.85),false],[home,true]]){
    assert.equal(returnCoach(q),personal)
    personal.pose=pose
    layout.advance(personal,0)
    assert.equal(takeCoach(layout,personal),state)
    assert.equal(q.bus,d)
    const prior=q.air.beads
    layout.advance(state,.1)
    assert.equal(d.underCover,covered)
    assert.ok(covered?q.air.beads<prior:q.air.beads>prior)
  }
})

test('boarding door is on the right, requires a stop and accepts a walking handover',()=>{
  const {q,d,personal,layout}=start()
  const p=d.model
  returnCoach(q);layout.advance(personal,0)
  const at=(l,f)=>({x:p.x+Math.cos(p.yaw)*l+Math.sin(p.yaw)*f,
    z:p.z+Math.sin(p.yaw)*l-Math.cos(p.yaw)*f,y:p.y})
  const right=at(2.5,4.555)
  assert.equal(availableCoach(q,right),p)
  assert.ok(!byFrontDoor(p,at(-2.5,4.555)))
  assert.ok(!byFrontDoor(p,at(2.5,-.865)))
  assert.ok(!byFrontDoor({...p,v:1},right))
  assert.equal(takeCoach(layout,personal,p),d.state)
})

test('pneumatic doors interlock throughout travel and during a boarding cycle',()=>{
  const {q,state,d,run}=start()
  toggleDoor(d,'front');run(18)
  assert.ok(d.front>.4&&d.front<1&&!d.middle&&doorLock(d))
  assert.equal(typeof returnCoach(q),'string')
  toggleDoor(d,'middle');run(34)
  assert.ok(d.model.hold>0&&d.air<830)
  assert.match(toggleDoor(d,'middle'),/上下客/)
  run(157)
  assert.ok(d.served)
  toggleDoor(d,'middle');toggleDoor(d,'front')
  state.gear='D'
  run(12,1)
  assert.ok(doorLock(d));assert.equal(state.v,0)
  run(36,1)
  assert.ok(!doorLock(d)&&state.v>0)
  assert.match(toggleDoor(d,'middle'),/停稳/)
  assert.equal(typeof returnCoach(q),'string')
})

test('a handover and a short parking correction cannot replay the same passengers',()=>{
  const {state,d,q,run,personal,layout}=start()
  const doors=()=>{
    for(const key of ['front','middle'])assert.equal(toggleDoor(d,key),undefined)
  }
  doors();run(173)
  assert.ok(d.served)
  doors();run(32)
  assert.equal(returnCoach(q),personal)
  layout.advance(personal,.05)
  assert.equal(takeCoach(layout,personal),state)
  layout.advance(state,0)
  for(const gear of ['D','R']){
    assert.equal(shiftGear(state,gear,false,true),undefined)
    run(48,1);run(37,0,1)
    assert.equal(d.atStop,gear==='R')
  }
  assert.equal(shiftGear(state,'P',false,true),undefined)
  const passenger=()=>q.traffic.people.find(o=>o.id===8104)
  const {x,z}=passenger()
  doors();run(43)
  assert.ok(!passenger().onBoard&&Math.hypot(x-passenger().x,z-passenger().z)<.1)
  assert.ok(d.served&&d.model.hold<0)
  doors();run(32)
  assert.equal(shiftGear(state,'D',false,true),undefined)
  run(170,1)
  assert.ok(!d.served&&!d.atStop&&!state.hit)
})

test('bus leaves the bay, consumes energy, brakes and reverses on its own axle track',()=>{
  const {state,d,run}=start(33)
  assert.equal(shiftGear(state,'D',false,true),undefined)
  const z=state.pose.z
  run(152,1)
  assert.ok(!state.hit&&state.v>4&&state.v<9&&state.pose.z<z-10)
  assert.ok(d.charge<.86&&d.kw>0&&d.model.travel>10)
  assert.match(shiftGear(state,'R',false,true),/停稳/)
  run(110,0,1)
  assert.equal(state.v,0)
  assert.equal(shiftGear(state,'R',false,true),undefined)
  const stop=state.pose.z
  run(52,1,0,-.26)
  assert.ok(state.pose.z>stop&&state.v<0&&state.v>=-8/3.6)
  assert.ok(state.pose.yaw>0&&d.model.steerCurve<0)
})

test('coasting uses no brake air and a held pedal keeps the stop lamps on at rest',()=>{
  const {state,d,run}=start(33)
  shiftGear(state,'D',false,true)
  run(120,1)
  const moving=state.v,air=d.air
  run(30)
  assert.ok(state.v>0&&state.v<moving&&!state.hit)
  assert.equal(d.air,air)
  assert.equal(d.model.brake,false)
  run(1,0,1)
  assert.equal(d.air,air-19)
  assert.ok(d.model.brake)
  run(80,0,1)
  assert.equal(state.v,0)
  assert.equal(d.air,air-19)
  assert.ok(d.model.brake)
  run(1)
  assert.equal(d.model.brake,false)
  run(1,0,.2)
  assert.equal(d.air,air-38)
  assert.ok(d.model.brake)
})

test('low air, discharged pack and moving doors inhibit traction without extra pedal applications',()=>{
  const {state,d,run}=start()
  toggleDoor(d,'front')
  run(27)
  assert.equal(d.air,816)
  toggleDoor(d,'front')
  run(27)
  assert.equal(d.air,802)
  shiftGear(state,'D',false,true)
  d.air=450
  run(30,1)
  assert.equal(state.v,0)
  assert.ok(d.air>471&&d.air<473)
  d.charge=0
  run(60,1)
  assert.ok(d.air>480)
  assert.equal(state.v,0)
  d.charge=.8
  run(15,1)
  assert.ok(state.v>0)
})

test('driving and charging a duty bus never use the parked car’s ticket, mileage or tank',()=>{
  const car=driverCars.find(c=>c.phev)
  let record=JSON.stringify({seed:24,metres:817})
  const storage={getItem:()=>record,setItem:(k,v)=>record=v}
  const l=freeLayout(car,false,[],storage),personal=createState(l,car),q=l.session
  const ex=l.net.express
  l.advance(personal,0)
  ex.restore({odometer:1500,receipt:{start:200,type:'人工'},paid:4,refuel:37,charge:28})
  const before=ex.snapshot()
  const bus=takeCoach(l,personal)
  l.advance(bus,0)
  bus.gear='D';bus.v=5
  for(let i=0;i<100;i++){
    bus.pose=l.net.get('school').pose(512+i*.5,6.5)
    l.advance(bus,.1)
  }
  assert.ok(q.bus.metres>40&&q.bus.charge<.86)
  assert.ok(l.persist())
  assert.equal(JSON.parse(record).metres,817)
  assert.deepEqual(JSON.parse(record).express,JSON.parse(JSON.stringify(before)))
  assert.deepEqual(ex.snapshot(),before)
  bus.v=0;bus.gear='P'
  l.advance(bus,0)
  const at=key=>l.net.places.find(p=>p.key===key)
  bus.pose=at('fuel')
  ex.update(.1,q)
  assert.equal(ex.actionLabel,'')
  assert.match(ex.message,/纯电/)
  const site=ex.sites.find(s=>s.key==='service')
  bus.pose={...site.world(39.19,-41.56),yaw:site.base.yaw-Math.PI/2}
  l.contacts(bus.pose)
  assert.ok(nearest(bus.pose,l,coachSpec)>0)
  const initial=q.bus.charge
  ex.update(.1,q)
  assert.equal(ex.actionLabel,'开始充电')
  ex.action()
  ex.update(2,q)
  assert.ok(Math.abs(q.bus.charge-initial-.016)<1e-8)
  const charged=q.bus.charge
  assert.equal(returnCoach(q),personal)
  l.advance(personal,0)
  assert.deepEqual(ex.snapshot(),before)
  assert.equal(ex.actionLabel,'')
  assert.equal(takeCoach(l,personal),bus)
  ex.update(1,{...q,vehicle:bus})
  assert.equal(q.bus.charge,charged)
  assert.equal(ex.actionLabel,'开始充电')
})

test('changing the bus route leaves the personal route untouched and persists the personal via points',()=>{
  const car=driverCars[0]
  let record=JSON.stringify({seed:24})
  const l=freeLayout(car,false,[],{getItem:()=>record,setItem:(k,v)=>record=v})
  const s=createState(l,car),q=l.session,at=key=>l.net.places.find(p=>p.key===key)
  l.advance(s,0)
  l.navigate(at('service'),[at('bridge'),at('base')])
  const bus=takeCoach(l,s)
  l.advance(bus,0)
  assert.ok(!q.destination&&!q.route)
  l.navigate(at('charge'),[at('depot')])
  l.persist()
  assert.equal(JSON.parse(record).destination,'service')
  assert.deepEqual(JSON.parse(record).remaining,['bridge','base'])
  l.advance(returnCoach(q),0)
  assert.equal(q.destination.key,'service')
  assert.deepEqual(q.remaining.map(p=>p.key),['bridge','base'])
  assert.ok(q.route)
  l.advance(takeCoach(l,s),0)
  assert.equal(q.destination.key,'charge')
  assert.deepEqual(q.remaining.map(p=>p.key),['depot'])
})

test('auxiliary use immediately after a full charge does not reconnect or show 99% on the bus',()=>{
  const {q,state,d,layout}=start()
  const ex=layout.net.express,site=ex.sites.find(s=>s.key==='service')
  state.pose={...site.world(39.19,-41.56),yaw:site.base.yaw-Math.PI/2}
  d.previous=state.pose
  d.charge=.99
  layout.advance(state,.1)
  assert.ok(nearest(state.pose,layout,coachSpec)>0)
  ex.action()
  for(let i=0;i<60;i++)layout.advance(state,1/30)
  assert.ok(d.charge<1&&d.charge>.999)
  assert.equal(ex.actionLabel,'')
  for(let i=0;i<5;i++)layout.advance(state,1)
  assert.match(ex.message,/100%/)
  assert.equal(ex.actionLabel,'')
  d.charge=.994
  layout.advance(state,.1)
  assert.equal(ex.actionLabel,'开始充电')
})

test('all coach trips end at the stop and the height barrier never grants a bus access to B2',async()=>{
  const {coachItineraries,previewRoute,garageStop}=await import('../src/scenes/free/navigation.js')
  const {q,layout,state}=start()
  const at=key=>layout.net.places.find(p=>p.key===key)
  for(const [,keys] of coachItineraries){
    const stops=keys.split(' ').map(at)
    assert.equal(stops.at(-1).key,'bus')
    const preview=previewRoute(layout.net,q.info,state.pose.yaw,stops)
    assert.ok(preview&&preview.path.every(e=>!['garage','ramp'].includes(e.road.id)),keys)
  }
  for(const key of ['base','gate']){
    assert.ok(garageStop(at(key)))
    assert.equal(layout.navigate(at(key)),false)
    assert.equal(layout.navigate(at('bridge'),[at(key)]),false)
  }
  state.pose={...layout.net.get('ramp').pose(85,-1.8),yaw:-Math.PI/2}
  for(let i=0;i<30;i++)layout.advance(state,.1)
  assert.ok(q.gates.every(g=>g.angle===0))
  layout.advance(returnCoach(q),0)
  layout.navigate(at('base'))
  assert.equal(q.destination.key,'base')
})


test('taking over a scheduled coach keeps its wheel phase before independent front and rear travel',()=>{
  const car=driverCars[0]
  const candidate={x:0,y:0,z:0,yaw:0,v:0,travel:33,turnTravel:1.4}
  const layout={freeDrive:true,obstacles:[],session:{car,traffic:{city:[candidate]},remaining:[]}}
  const state=takeCoach(layout,{gear:'P',v:0,pose:{x:9,z:0,yaw:0}},candidate)
  for(let i=0;i<4;i++){
    const side=i%2?1:-1
    const phase=side*candidate.travel/coachSpec.tireRadius-candidate.turnTravel*1.088/coachSpec.tireRadius
    assert.ok(Math.abs(-side*state.roll[i]-phase)<1e-9)
  }
  state.gear='D';state.wheel=coachSpec.lock
  step(state,layout,coachSpec,{gas:1},1)
  assert.ok(state.roll[0]<state.roll[2]&&state.roll[1]<state.roll[3])
})

test('公交关门指令与另一扇门到位交错时不会困在上下客流程',()=>{
  for(const key of ['front','middle']){
    const other=key==='front'?'middle':'front'
    const {d,run,q,personal}=start(24)
    assert.equal(toggleDoor(d,key),undefined)
    run(30)
    assert.equal(toggleDoor(d,other),undefined)
    run(22)
    assert.equal(toggleDoor(d,key),undefined)
    run(160)
    assert.equal(d[key],0)
    assert.equal(d[other],1)
    assert.ok(!d.served&&d.model.hold<0)
    assert.equal(toggleDoor(d,other),undefined)
    run(30)
    assert.equal(returnCoach(q),personal)
  }
})
