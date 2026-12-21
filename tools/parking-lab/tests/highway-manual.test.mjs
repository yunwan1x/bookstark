import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createHighway,roadPose} from '../src/scenes/highway/highway-sim.js'
import {railFaces} from '../src/scenes/highway/highway-contact.js'

for(const car of driverCars){
  test(car.id+' · either steering direction takes just the wheel, braking wins over gas and stays manual',()=>{
    for(const steer of [-1,1]){
      const sim=createHighway(car),e=sim.ego
      assert.equal(sim.mode,'auto')
      sim.setInput({steer})
      sim.tick(1)
      assert.equal(sim.mode,'assist')
      assert.ok(e.wheel*steer>5&&e.offset*steer>.5&&e.v>100/3.6)
      sim.setInput({brake:true,gas:true})
      sim.tick(5)
      assert.equal(sim.mode,'manual')
      assert.ok(e.brake&&Math.abs(e.v)<1e-9)
      const stopped=e.s
      sim.setInput()
      sim.tick(10)
      assert.equal(sim.mode,'manual')
      assert.ok(!e.brake&&Math.abs(e.s-stopped)<1e-6)
      sim.setInput({gas:true})
      sim.tick(1)
      assert.ok(e.s>stopped+.4&&e.v>1)
    }
  })

  test(car.id+' · assist slows for the opening truck without steering for the player',()=>{
    const sim=createHighway(car),e=sim.ego
    sim.setMode('assist')
    const front=sim.traffic.find(v=>v.id===sim.leadId)
    front.s=95
    sim.tick(3)
    assert.ok(e.following&&e.v<25&&sim.gap>50)
    assert.equal(e.wheel,0)
    assert.equal(e.signal,0)
    assert.equal(sim.contactCount,0)
  })

  test(car.id+' · re-engaging in a bend preserves the pose, with bounded return to a real lane',()=>{
    const sim=createHighway(car),e=sim.ego
    sim.setInput({steer:1})
    sim.tick(2)
    const pose=()=>[e.offset,e.s,e.yaw,e.pathYaw,e.v,e.wheel]
    const before=pose()
    sim.setMode('auto')
    assert.deepEqual(pose(),before)
    for(let i=0;i<150;i++){
      const offset=e.offset,wheel=e.wheel
      sim.tick(1/30)
      assert.ok(Math.abs(e.offset-offset)<.2&&Math.abs(e.lateralLoad)<6)
      assert.ok(Math.abs(e.wheel-wheel)<4)
    }
    assert.equal(sim.contactCount,0)
    assert.ok(Math.abs(e.offset-3.75)<.1)
  })

  test(car.id+' · sustained steering against the rail retains forward motion and permits steering away',()=>{
    const sim=createHighway(car),e=sim.ego
    sim.setInput({steer:-1,gas:true})
    for(let i=0;i<140;i++){
      sim.tick(.1)
      const yaw=e.yaw-roadPose(e.s).yaw
      const extent=(Math.abs(Math.sin(yaw))*e.l+Math.abs(Math.cos(yaw))*e.w)/2
      assert.ok(e.offset-extent>=railFaces.median-.002&&Math.abs(yaw)<.45)
    }
    assert.ok(sim.contactCount>0)
    const previous=e.offset
    sim.setInput({steer:1})
    sim.tick(2.7)
    assert.equal(sim.mode,'manual')
    assert.ok(e.offset>previous+.5)
  })
}

test('manual override cancels an automatic lane change and its indicator without snapping to a lane',()=>{
  const sim=createHighway(driverCars[0]),e=sim.ego
  for(let i=0;i<300&&Math.abs(e.offset)<1;i++)sim.tick(.1)
  assert.ok(e.signal&&Math.abs(e.offset)>1)
  const x=e.offset
  sim.setInput({angle:4})
  assert.equal(sim.mode,'assist')
  assert.equal(e.signal,0)
  assert.equal(e.offset,x)
  sim.tick(.25)
  assert.equal(e.wheel,4)
  sim.setInput()
  sim.tick(.4)
  assert.equal(e.wheel,0)
})
