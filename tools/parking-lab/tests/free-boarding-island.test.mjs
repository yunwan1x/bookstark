import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState,nearest,sweep} from '../src/physics/motor.js'
import {advance} from '../src/physics/physics.js'
import {sonarDistance} from '../src/physics/parking-sonar.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {coachSpec,takeCoach} from '../src/scenes/free/bus-duty.js'
import {island,islandEdge,boardingOffset} from '../src/scenes/free/boarding.js'
import {busStation} from '../src/scenes/free/traffic-path.js'

const load=(car,pose,seed=7)=>freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed,survey:2,pose})})
const layout=load(driverCars[0]),road=layout.net.get('school')
const centre=road.pose(busStation,island.centre)
const slab=layout.contacts(centre,[]).find(o=>o.boardingIsland)

test('站台的四条边保护车轮和低位车身，乘客仍可走过两处开口',()=>{
  assert.equal(slab.h,.128)
  assert.equal(slab.w,1.65)
  assert.equal(slab.l,24)
  for(const along of [island.front,island.rear]){
    const p=road.pose(busStation+along,island.centre)
    assert.ok(!layout.contacts(p,[],true).includes(slab))
  }
  for(const car of driverCars){
    for(const dir of [1,-1]){
      const start=road.pose(busStation-20*dir,7.7)
      if(dir<0)start.yaw+=Math.PI
      layout.contacts(start)
      const hit=sweep(start,layout,car,0,10)
      assert.equal(hit.obstacle,slab)
      assert.ok(hit.distance>6&&hit.distance<6.5)
      assert.equal(hit.part,car.id==='sealdmi'?(dir>0?'右前轮':'左前轮'):'车头')
    }
    for(const along of [island.front,island.rear])for(const sign of [1,-1]){
      const p=road.pose(busStation+along,4)
      p.yaw+=sign*Math.PI/2
      layout.contacts(p)
      const hit=sweep(p,layout,car,0,6*sign)
      assert.equal(hit.obstacle,slab)
      assert.ok(hit.distance>1.5&&hit.distance<2)
      if(sign<0)assert.ok(hit.part.endsWith('后轮'))
      const pose=advance(hit.pose,car,0,-.6*sign)
      const s={pose,wheel:0,v:0,gap:nearest(pose,layout,car),gear:sign>0?'D':'R'}
      assert.ok(Math.abs(sonarDistance(s,layout,car)-.6)<1e-6)
    }
    const cycleSide=road.pose(busStation,9.8)
    assert.ok(nearest(cycleSide,layout,car,null,0,[slab])===0)
  }
})

test('旧车位在岛面及护栏上时沿原站点退回机动车道，再次恢复不漂移',()=>{
  for(const car of driverCars){
    const p=road.pose(busStation-7,9.55)
    const world=load(car,p)
    assert.ok(world.session.restored)
    assert.ok(p.x-world.start.x>2.8)
    assert.equal(world.start.z,p.z)
    assert.equal(world.start.yaw,p.yaw)
    assert.ok(Math.abs(createState(world,car).gap-.015)<1e-6)
    assert.deepEqual(load(car,world.start).start,world.start)
  }
})

test('接班车和班线车停在同一位置，进出站时内外轮均不压站台',()=>{
  const car=driverCars[0],world=load(car,undefined,24)
  const personal=createState(world,car)
  world.advance(personal,0)
  const coach=takeCoach(world,personal)
  world.advance(coach,0)
  assert.ok(world.session.bus.atStop)
  assert.ok(Math.abs(world.session.info.offset-boardingOffset)<1e-8)
  assert.ok(nearest(coach.pose,world,coachSpec)>.1)
  assert.ok(Math.abs(islandEdge-boardingOffset-coachSpec.w/2-.135)<1e-8)
  for(const x of [5.8,6.5]){
    coach.pose=world.net.get('school').pose(busStation,x)
    world.advance(coach,0)
    assert.ok(!world.session.bus.atStop)
  }
  const sim=layout.session.traffic,p=road.pose(busStation,3.25)
  const bus=sim.city.find(v=>v.type==='bus'&&v.routeNumber===12)
  let arrived=false,left=false
  for(let i=0;i<450;i++){
    sim.update(p,.05)
    assert.ok(nearest(bus,layout,coachSpec,null,0,[slab])>.12)
    if(bus.door>.85){
      assert.ok(Math.abs(bus.offset-boardingOffset)<1e-8)
      arrived=true
    }
    if(arrived&&bus.local>busStation+18)left=true
  }
  assert.ok(arrived&&left)
})
