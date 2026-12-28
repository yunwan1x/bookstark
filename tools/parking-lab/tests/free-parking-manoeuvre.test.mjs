import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {bayClearance,parkingHint} from '../src/scenes/free/parking-guide.js'
import {createState,shiftGear,step} from '../src/physics/motor.js'
import {curvature} from '../src/physics/physics.js'

const {abs,sqrt}=Math,dt=1/30
const clamp=x=>Math.max(0,Math.min(1,x))

// Seeds keep both neighbouring spaces occupied. Only traffic motion is frozen.
for(const [id,seed] of [['mallLot',9],['parkLot',11],['homesLot',2]])for(const car of driverCars){
  test(car.id+' reverses into '+id+', parks and drives out',()=>{
    const layout=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed})})
    const {net,session}=layout,road=net.get(id)
    const bay=road.parking.find(b=>b.reserved),{side}=bay
    const neighbours=road.parking.filter(b=>abs(b.number-bay.number)===1)
    session.traffic.update=()=>{}
    layout.start=road.pose(bay.s-5,-side*.8)
    const s=createState(layout,car)
    layout.advance(s,0)
    assert.ok(layout.includeMirrors)
    const clearance=()=>bayClearance(bay,s.pose,car)
    function frame(target,gas=0,brake=1){
      layout.advance(s,dt)
      const hit=step(s,layout,car,{target,held:true,gas,brake,creep:true,physicalContact:true},dt)
      if(hit!=null||s.hit||s.rigid||!(s.gap>0))assert.fail(JSON.stringify([s.pose,s.contact]))
    }
    function shift(gear){
      frame(s.wheel)
      assert.equal(shiftGear(s,gear,false,true),undefined)
      frame(s.wheel)
    }
    function drive(target,remaining){
      if(target!==s.wheel){
        frame(target)
        assert.notEqual(s.wheel,target) // Even at rest the rack takes time to turn.
      }
      for(let i=0;i<90&&s.wheel!==target;i++)frame(target)
      assert.equal(s.wheel,target)
      for(let i=0;i<450;i++){
        const d=remaining()
        if(d<.012&&!s.v)break
        const aim=d<.012?0:Math.min(1.3,sqrt(1.86*d))
        const error=aim-abs(s.v)
        frame(target,clamp(error*1.1),aim?clamp(-error*1.7):1)
      }
      assert.ok(!s.v&&abs(remaining())<.06,JSON.stringify(s.pose))
    }

    // Drive past the bay until the rear axle can trace a quarter circle
    // on full lock. Undo the same arc on departure.
    const axle=car.l/2-car.rear,lock=side*car.lock,radius=1/abs(curvature(car,lock))
    const alongAisle=()=>side*clearance().lateral
    const aisle=clearance().along,turnStart=aisle-radius+axle
    shift('D')
    drive(0,()=>radius+axle-alongAisle())
    shift('R')
    drive(lock,()=>radius*side*(s.pose.yaw-bay.yaw))
    drive(0,()=>clearance().along-.09) // Leave room behind the rear tyres.
    assert.match(parkingHint(session),/停稳后挂 P/)
    shift('P')
    assert.ok(s.hold&&clearance().inside)
    assert.ok(parkingHint(session).includes(bay.zone+' · '+bay.number+' 号位 · 已停妥'))
    assert.equal(neighbours.length,2)
    assert.ok(neighbours.every(b=>b.busy&&layout.obstacles.includes(b.car)))
    assert.ok(layout.obstacles.includes(bay.stop)&&layout.obstacles.some(b=>b.kind==='kerb'))
    shift('D')
    drive(0,()=>turnStart-clearance().along)
    drive(lock,()=>radius*side*(layout.start.yaw-s.pose.yaw))
    drive(0,()=>10-alongAisle())
    assert.ok(abs(clearance().along-aisle)<.15)
  })
}
