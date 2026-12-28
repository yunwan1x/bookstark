import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {createState,nearest,sweep,step} from '../src/physics/motor.js'
import {advance} from '../src/physics/physics.js'
import {parkingSonar} from '../src/physics/parking-sonar.js'
import {parkingZones} from '../src/physics/parking-zones.js'

const load=(car,pose,wheel=0)=>freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:7,survey:2,pose,wheel})})
const street=load(driverCars[0])
function approach(at,sign){
  const pose={...street.net.get('mallLot').pose(at,0),yaw:sign*Math.PI/2}
  return {...street,obstacles:street.contacts(pose,[]),start:pose}
}
function strike(car,layout,sign){
  const contact=sweep(layout.start,layout,car,0,10*sign)
  const start={...advance(contact.pose,car,0,-.02*sign),y:0}
  const s=createState({...layout,start},car),hits=[]
  Object.assign(s,{v:sign*3,gear:sign>0?'D':'R',hold:false})
  for(let i=0;i<20;i++)step(s,layout,car,{physicalContact:true,onImpact:(o,v)=>hits.push({o,v})},.05)
  assert.ok(s.gap>0)
  return {contact,s,hits}
}

test('bumper and sonar reach the light base before the tyre can meet the kerb',()=>{
  for(const car of driverCars)for(const sign of [1,-1]){
    const layout=approach(270,sign)
    const {contact,hits}=strike(car,layout,sign)
    assert.equal(contact.obstacle.name,'路灯基座')
    assert.equal(contact.part,sign>0?'车头':'车尾')
    assert.equal(hits.length,1)
    const pole=layout.obstacles.find(o=>o.name==='路灯'&&o.x===contact.obstacle.x&&o.z===contact.obstacle.z)
    assert.ok(pole&&layout.contacts(contact.pose,[],true).includes(pole))
    const before=advance(contact.pose,car,0,-.5*sign)
    const scan=parkingSonar()({pose:before,gear:sign>0?'D':'R',v:0,wheel:0,gap:.5},layout,car)
    assert.ok(Math.abs(scan-.5)<1e-6)
    const kerb=sweep(layout.start,{...layout,obstacles:layout.obstacles.filter(o=>o.kind!=='fixture')},car,0,sign*10)
    assert.ok(kerb.distance>contact.distance+pole.w)
    assert.equal(nearest(kerb.pose,layout,car,null,0,[pole]),0)
  }
})

test('saves inside a newly solid lamp back out to the same station, once',()=>{
  for(const car of driverCars){
    const layout=approach(270,1)
    const hit=sweep(layout.start,layout,car,0,8)
    const old={...advance(hit.pose,car,0,.16),y:0}
    const world=load(car,old,145)
    assert.ok(world.session.restored)
    assert.equal(world.session.wheel,145)
    assert.ok(Math.abs(world.start.x-hit.pose.x+.015)<1e-6)
    assert.equal(world.start.z,old.z)
    assert.equal(world.start.yaw,old.yaw)
    assert.ok(nearest(world.start,world,car,null,145)>0)
    assert.deepEqual(load(car,world.start,145).start,world.start)
  }
})

test('square kerb contact has one impulse and no yaw, including adjacent kerb sections',()=>{
  for(const car of driverCars)for(const sign of [1,-1]){
    const full=approach(280,sign),p=full.start
    const pieces=[-1,1].map(k=>({x:p.x+3.7,z:p.z+k,yaw:0,w:.16,l:2,h:.12,kind:'kerb'}))
    for(const layout of [full,{...full,obstacles:pieces}]){
      const {contact,s,hits}=strike(car,layout,sign)
      assert.equal(contact.obstacle.kind,'kerb')
      assert.ok(contact.part.endsWith(sign>0?'前轮':'后轮'))
      assert.equal(hits.length,1)
      assert.ok(hits[0].v>2.9)
      assert.ok(s.rigid.still&&Math.abs(s.pose.yaw-p.yaw)<1e-8)
    }
    for(const piece of pieces){
      const {s}=strike(car,{...full,obstacles:[piece]},sign)
      assert.ok(Math.abs(s.pose.yaw-p.yaw)>.005)
    }
    const {s}=strike(car,{...full,start:{...p,yaw:p.yaw+.11}},sign)
    assert.ok(Math.abs(s.pose.yaw-p.yaw-.11)>.005)
  }
})

test('a moving obstacle changes the free-drive sonar even when another object fixes the minimum gap',()=>{
  const car=driverCars[0],s={pose:{x:0,z:0,yaw:0},gear:'D',wheel:0,gap:.6,v:0}
  const o={x:0,z:0,yaw:0,w:2,l:.4}
  const layout={freeDrive:true,obstacles:[o,{x:car.w/2+.8,z:0,w:.4,l:.6,yaw:0}]}
  const read=parkingSonar(),zones=parkingZones()
  for(const d of [1.46,.71,1.01,1.51]){
    o.z=-car.l/2-.2-d
    assert.ok(Math.abs(read(s,layout,car)-d)<1e-7)
    assert.ok(Math.abs(zones(s,layout,car).distance-d)<1e-7)
  }
})
