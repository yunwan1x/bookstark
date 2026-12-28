import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createState,nearest} from '../src/physics/motor.js'
import {fleet} from '../src/vehicles/fleet.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets,updateBays} from '../src/scenes/free/streets.js'
import {lotDeparture} from '../src/scenes/free/traffic-lot.js'
import {trafficModel,trafficPaint} from '../src/scenes/highway/highway-sim.js'

const car=fleet.find(c=>c.id==='su7')
const world=seed=>configureStreets(makeNetwork(),seed)
const load=pose=>freeLayout(car,false,[],{getItem:()=>JSON.stringify({survey:2,seed:7,pose})})
const street={includeMirrors:true}

test('商场车位原车打灯驶出，前后轮随动，绕开限位器、邻车双镜与 12 号位，驶入另一个空位',()=>{
  for(const seed of [0,1,7,17,24,33,42,103]){
    const net=world(seed),lot=lotDeparture(net)
    const {from,to}=lot,slots=from.road.parking
    const reserved=slots.find(b=>b.reserved)
    assert.ok(from.busy&&!to.busy&&!reserved.busy)
    assert.ok(reserved.s-from.s>19&&reserved.s-from.s<30)
    const id=from.trafficId,initial={...from.car}
    // Fill every other space, including the goal, and check the two
    // mirror housings against the car as it pulls out and noses in.
    const row=slots.filter(b=>b!==from&&b!==to&&b.number!==to.number+1).map(b=>b.car)
    let moved=false,turned=false,passed=false,braking=false,prev=initial,speed=0
    const remote={pose:net.get('garage').pose(8)}
    updateBays(net,remote,0,seed)
    for(let i=0;i<2000;i++){
      lot.update(from,.05,[])
      if(i===260)updateBays(net,remote,69,seed)
      const v=lot.car
      if(!v)break
      assert.ok(!from.busy&&!to.busy&&!reserved.busy)
      assert.equal(v.id,id)
      assert.equal(lot.body.id,trafficModel(v.id).id)
      assert.equal(v.color,trafficPaint(id))
      for(const k of ['x','z','y','yaw','v'])assert.equal(v[k],lot.body[k])
      if(i<30)assert.ok(!v.v&&!v.travel&&v.signal===1&&v.brake)
      assert.ok(Math.hypot(v.x-prev.x,v.z-prev.z)<.14)
      const a=(v.yaw+prev.yaw)/2,rear=v.l/2-v.rear
      const slip=(v.x-prev.x)*Math.cos(a)+(v.z-prev.z)*Math.sin(a)-2*rear*Math.sin((v.yaw-prev.yaw)/2)
      assert.ok(Math.abs(slip)<.001)
      const ds=v.travel-(prev.travel||0)
      assert.ok(Math.abs(v.yaw-prev.yaw-v.steerCurve*ds)<.0015)
      assert.ok(Math.abs(speed-v.v)<.13&&v.v<2.78)
      if(v.v)moved=true
      if(v.steerCurve>.19&&v.signal===1&&v.turnTravel>.3)turned=true
      if(v.z>reserved.z&&!v.signal&&v.v>2.5)passed=true
      if(passed&&v.brake)braking=true
      const local=net.nearby(v.x,v.z).filter(o=>!o.walkOnly&&Math.hypot(v.x-o.x,v.z-o.z)<10)
      assert.ok(nearest(v,street,lot.body,null,0,local)>0)
      assert.ok(nearest(v,street,lot.body,null,0,row)>.1)
      prev={...v};speed=v.v
    }
    assert.ok(moved&&turned&&passed&&braking)
    assert.ok(!lot.car&&!lot.body&&to.busy&&!from.busy)
    assert.equal(to.trafficId,id)
    assert.equal(to.car.color,initial.color)
    assert.equal(new Set(slots.map(b=>b.trafficId)).size,slots.length)
    assert.ok(Math.hypot(prev.x-to.car.x,prev.z-to.car.z)<.02)
    assert.ok(to.car.travel>to.s-from.s&&Math.abs(to.car.turnTravel-Math.PI)<.001)
    assert.ok(nearest(to.car,street,to.car,null,0,[to.stop])>0)
  }
})

test('商场遇快速来车先让行，车道中静止车辆前平稳停车，驶离后恢复',()=>{
  const stops=[]
  for(const hz of [20,60,120]){
    const lot=lotDeparture(world(7)),{from}=lot,r=from.road
    const ego={...car,v:4}
    for(let i=0;i<10*hz;i++){
      Object.assign(ego,r.pose(from.s-26+i*ego.v/hz,1.3))
      lot.update(ego,1/hz,[ego])
      if(i<7*hz)assert.equal(lot.car.travel,0)
      assert.ok(nearest(ego,street,car,null,0,[lot.body])>1)
    }
    assert.ok(lot.car.v>0)
    Object.assign(ego,r.pose(from.s+34,1.25),{v:0})
    for(let i=0;i<25*hz;i++){
      const before=lot.car.v
      lot.update(ego,1/hz,[ego])
      assert.ok((before-lot.car.v)*hz<2.7)
      assert.ok(nearest(ego,street,car,null,0,[lot.body])>1)
    }
    assert.ok(!lot.car.v&&lot.car.brake)
    stops.push(lot.car.travel)
    for(let i=0;i<5*hz;i++)lot.update(ego,1/hz,[])
    assert.ok(lot.car.v>2.5)
  }
  assert.ok(Math.max(...stops)-Math.min(...stops)<.002)
})

test('下车行人站在出库车前时持续等候，实车、步行与碰撞查询只保留一个车身',()=>{
  const layout=load(),{traffic}=layout.session,lot=traffic.lot
  const state=createState(layout,car),{from}=lot,r=from.road
  state.pose=r.pose(from.s-14,1.35)
  const walker=r.pose(from.s,2.8)
  assert.ok(layout.contacts(from,[]).includes(from.car))
  for(let i=0;i<96;i++){
    layout.advance(state,.05,walker)
    assert.ok(lot.car.signal===1&&lot.car.brake&&!lot.car.travel)
    assert.ok(traffic.obstacles.includes(lot.body))
    for(const walking of [false,true]){
      const obstacles=layout.contacts(lot.body,[],walking)
      assert.ok(obstacles.includes(lot.body)&&!obstacles.includes(from.car))
    }
  }
  for(let i=0;i<125;i++)layout.advance(state,.05,r.pose(from.s-6,-2))
  assert.ok(lot.car.travel>5&&lot.car.steerCurve>.15)
})

test('旧存档停在出库车位时优先还原驾驶员，原位不生成邻车',()=>{
  const b=lotDeparture(world(7)).from
  const {x,y,z,yaw}=b.car,pose={x,y,z,yaw}
  const layout=load(pose),lot=layout.session.traffic.lot
  assert.ok(layout.session.restored&&!lot.from.busy)
  assert.deepEqual(layout.start,pose)
  const state=createState(layout,car)
  for(let i=0;i<64;i++)layout.advance(state,.05)
  assert.ok(!lot.car&&!lot.body&&nearest(state.pose,layout,car)>0)
})

test('通道中的侧行玩家还未走到车头时就减速，跨过后继续行驶',()=>{
  const lot=lotDeparture(world(7))
  let walker,brake,min=Infinity,peak=0
  for(let i=0;i<520;i++){
    const v=lot.car,speed=v?.v??0
    if(!walker&&v?.travel>20){
      walker={x:v.x+4,z:v.z+7.9,y:v.y,yaw:Math.PI,w:.59,l:.59,h:1.79,vx:-1.4,vz:0,walk:1}
    }
    if(walker)walker.x+=walker.vx*.05
    lot.update(lot.from,.05,walker?[walker]:[])
    if(!walker)continue
    if(v.brake)brake??=walker.x-v.x
    min=Math.min(min,nearest(v,street,lot.body,null,0,[walker]))
    peak=Math.max(peak,(speed-v.v)*20)
  }
  assert.ok(peak<2.51&&min>1&&brake>2&&lot.car.v>2.5,[peak,min,brake,lot.car.v].join(' / '))
})

test('玩家先停入邻车目标位后，邻车沿本车道持续等候，空出后再借道',()=>{
  const layout=load(),traffic=layout.session.traffic,lot=traffic.lot
  const state=createState(layout,car),{from,to}=lot,r=from.road
  // This aisle has no through traffic. Keep the actual session, bay
  // refresh, contact index and driver state for all 70 seconds.
  traffic.city.length=traffic.highways.length=0
  const start=from.s+12
  let stopped
  for(let i=0;i<1400;i++){
    state.pose=i<600?r.pose(start+(to.s-start)*i/600,1.3):{x:to.x,z:to.z,y:to.y,yaw:to.yaw}
    state.gear=i<600?'D':'P';state.v=i<600?(to.s-start)/30:0
    layout.advance(state,.05)
    if(i>=900){
      stopped??=lot.car.travel
      assert.ok(lot.car.brake&&!lot.car.v&&lot.car.travel===stopped)
      assert.ok(lot.car.x<r.pose(to.s).x-1.2)
      assert.ok(nearest(state.pose,street,car,null,0,[lot.body])>10)
    }
  }
  state.pose=r.pose(from.s-9)
  for(let i=0;i<440;i++)layout.advance(state,.05)
  assert.ok(!lot.car&&to.busy)
})

test('提前预判借道期间的对向车，平稳等到对向车尾通过后再转入停车位',()=>{
  for(const [speed,arrival,offset] of [[4,900,-1.65],[2,980,-1.3],[6,1120,-1.65]]){
    const lot=lotDeparture(world(7)),{from,to}=lot,r=from.road
    let held=false,restart=false
    for(let i=0;i<2000;i++){
      const ego={...car,...r.pose(to.s+10-(i-arrival)*speed*.05,offset),yaw:0,v:speed}
      const before=lot.car?.v||0
      lot.update(from,.05,i<790?[]:[ego])
      if(!lot.car)break
      if(i<790)continue
      assert.ok((before-lot.car.v)*20<2.51)
      assert.ok(nearest(ego,street,car,null,0,[lot.body])>.34)
      if(!lot.car.v&&lot.car.brake&&lot.car.x<r.pose(to.s).x-1.2)held=true
      if(held&&lot.car.v&&!restart){
        assert.ok(ego.z<lot.car.z-5)
        restart=true
      }
    }
    assert.ok(held&&restart&&to.busy)
  }
})

test('目标位仍空着但外侧前角要扫过的相邻位已被玩家占用时，也在本车道等候',()=>{
  const lot=lotDeparture(world(7)),{from,to}=lot
  const side=to.road.parking[to.number]
  const parked={...car,x:side.x,y:side.y,z:side.z,yaw:side.yaw,v:0}
  for(let i=0;i<1300;i++)lot.update(from,.05,[parked])
  assert.ok(!to.busy&&!lot.car.v&&lot.car.brake&&lot.car.travel>75)
  assert.ok(lot.car.x<to.road.pose(to.s).x-1.2)
  for(let i=0;i<440;i++)lot.update(from,.05,[])
  assert.ok(!lot.car&&to.busy)
})

test('出库右转、向左借道和向右入位的灯光依次预告，回正方向盘时不会提前打右灯',()=>{
  for(const seed of [0,7,17,24,103])for(const hz of [20,30,60,120]){
    const lot=lotDeparture(world(seed)),{from}=lot,states=[]
    const heading=from.yaw+Math.PI/2
    let leftStart,rightStart,firstLeft,firstRight
    for(let i=0;i<hz*110;i++){
      lot.update(from,1/hz,[])
      const v=lot.car
      if(!v)break
      if(states.at(-1)!==v.signal)states.push(v.signal)
      if(v.signal===-1)leftStart??=i
      if(v.signal===1&&leftStart)rightStart??=i
      if(states.length<2)continue
      const a=v.yaw-heading
      if(a<-.01)firstLeft??=i
      if(a>.01)firstRight??=i
      if(a<-.10)assert.equal(v.signal,-1)
      if(a>.06&&v.v)assert.equal(v.signal,1)
    }
    assert.deepEqual(states,[1,0,-1,0,1,0])
    for(const lead of [firstLeft-leftStart,firstRight-rightStart]){
      assert.ok(lead/hz>1.4&&lead/hz<2.8,seed+' '+hz+' Hz, '+lead/hz+' s')
    }
  }
})
