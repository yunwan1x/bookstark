import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState,step,shiftGear} from '../src/physics/motor.js'
import {parkingDrive} from '../src/physics/parking-drive.js'
import {parkingZones} from '../src/physics/parking-zones.js'

const yard={start:{x:0,z:0,yaw:0},obstacles:[]}
const drive={realistic:true,physicalContact:true,creep:true}
test('stock drive profiles respect hold, directional take-up, braking and settling',()=>{
  for(const car of driverCars){
    const s=createState(yard,car)
    const run=(t,input)=>step(s,yard,car,{...drive,...input},t)
    run(.2)
    assert.equal(s.v,0)
    run(.05,{gas:true})
    const reverse=-s.v
    assert.ok(reverse>0)
    run(.4,{brake:true})
    assert.ok(s.hold)
    shiftGear(s,'D',false,true)
    run(.05,{gas:true})
    assert.ok(s.v>reverse&&s.v<parkingDrive(car).gas*.05)
    assert.ok(s.pitchMotion>0)
    run(1.5)
    assert.equal(s.v,parkingDrive(car).creep/3.6)
    run(.3,{steering:1})
    assert.ok(s.rollMotion>0)
    run(.1,{brake:true})
    assert.ok(s.pitchMotion<0)
    run(1.5,{brake:true})
    assert.equal(s.v,0)
    assert.equal(s.pitchMotion,0)
    assert.equal(s.rollMotion,0)
    assert.equal(s.traction,0)
  }
})

test('frame clearance agrees with 120 Hz sweeps including freshly placed posts',()=>{
  for(const car of driverCars)for(const gear of ['D','R'])for(const wheel of [0,car.lock,-car.lock]){
    for(const gap of [.03,.22,1.7]){
      const layout={...yard,includeMirrors:true,obstacles:[]}
      const a={...createState(layout,car),wheel,gear,v:gear==='D'?1.6:-1.6,hold:false}
      const b=structuredClone(a)
      layout.obstacles.push({x:0,z:Math.sign(-a.v)*(car.l/2+.1+gap),w:2,l:.2,yaw:0})
      const input={...drive,gas:true,steering:wheel?0:1}
      step(a,layout,car,input,.05)
      for(let i=0;i<6;i++)step(b,layout,car,input,1/120)
      for(const key of ['pose','v','wheel','gap','pitchMotion','rollMotion','roll','rigid'])assert.deepEqual(a[key],b[key])
      if(gap===.03)assert.ok(a.rigid)
    }
  }
})

test('nearby pillars switch zones with gear and sides, leaving the opposite end clear',()=>{
  const read=parkingZones(),car=driverCars[0]
  for(const sign of [-1,1])for(const end of [-1,0,1]){
    const post={x:sign*(car.w/2+.14),z:-end*(car.l/2+.14),w:.1,l:.1,yaw:0}
    const layout={...yard,obstacles:[post]}
    const s=createState(layout,car)
    for(const gear of ['D','R']){
      s.gear=gear
      const result=read(s,layout,car)
      if(end&&end!==(gear==='D'?1:-1))assert.equal(result,null)
      else{
        assert.equal(result.label,(sign<0?'左':'右')+(end?(end>0?'前角':'后角'):'侧'))
        assert.ok(Math.abs(result.distance-s.gap)<1e-9)
      }
    }
    s.gear='P'
    assert.equal(read(s,layout,car),null)
  }
})
