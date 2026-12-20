import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState,nearest,step,shiftGear} from '../src/physics/motor.js'
import {parkingDrive} from '../src/physics/parking-drive.js'
import {parkingZones} from '../src/physics/parking-zones.js'
import {advance} from '../src/physics/physics.js'

const yard={start:{x:0,z:0,yaw:0},obstacles:[]}
const drive={realistic:true,physicalContact:true,creep:true}

test('tight creep slows smoothly, responds symmetrically to reversing and returns to the straight-line preset',()=>{
  for(const car of driverCars)for(const gear of ['D','R'])for(const side of [-1,1]){
    const s={...createState(yard,car),gear,hold:false}
    const straight=parkingDrive(car).creep/3.6*(gear==='D'?1:-1)
    s.v=straight
    step(s,yard,car,{...drive,steering:side},2.5)
    const tight=s.v/straight
    assert.ok(tight<.97&&tight>.8)
    assert.ok(s.rollMotion*side>0)
    step(s,yard,car,{...drive,center:true},3)
    assert.equal(s.v,straight)
    assert.equal(s.rollMotion,0)
    assert.equal(s.rollRate,0)
  }
})

test('progressive brake pressure, release, small rebound and eventual sleep at different input frame rates',()=>{
  for(const car of driverCars)for(const dir of [-1,1]){
    const state=()=>({...createState(yard,car),gear:dir===1?'D':'R',hold:false,v:dir*7/3.6})
    const sample=state(),braking={...drive,brake:true}
    step(sample,yard,car,braking,1/120)
    const first=(7/3.6-Math.abs(sample.v))*120
    assert.ok(first>parkingDrive(car).coast&&first<parkingDrive(car).brake)
    step(sample,yard,car,braking,.1)
    assert.equal(sample.brakeRise,1)
    const speed=Math.abs(sample.v)
    step(sample,yard,car,drive,.01)
    assert.equal(sample.brakeRise,0)
    assert.ok(Math.abs(speed-Math.abs(sample.v)-parkingDrive(car).coast*.01)<1e-9)
    let previous=Infinity
    for(const brake of [.25,.5,.75,1]){
      let reference
      for(const hz of [120,59,30,20]){
        const s=state()
        let dip=0,rebound=0
        for(let i=0;i<3*hz;i++){
          step(s,yard,car,{...drive,brake},1/hz)
          dip=Math.max(dip,-dir*s.pitchMotion)
          if(!s.v)rebound=Math.max(rebound,dir*s.pitchMotion)
        }
        assert.ok(s.hold&&s.v===0&&s.pitchMotion===0&&s.pitchRate===0)
        assert.ok(dip>0&&rebound>0&&rebound<dip*.1)
        const travel=-dir*s.pose.z
        reference??=travel
        assert.ok(Math.abs(reference-travel)<.001)
      }
      assert.ok(reference>0&&reference<previous)
      previous=reference
    }
  }
})

test('corner swing follows the closing part of the body, including a reversing nose and a departing tail',()=>{
  const read=parkingZones()
  for(const car of driverCars)for(const side of [-1,1])for(const yaw of [0,.78,-1.8]){
    for(const gear of ['R','D']){
      const dir=gear==='R'?-1:1
      const u=side*(car.w/2+.18),v=dir*(car.l/2-.36)
      const post={x:u*Math.cos(yaw)-v*Math.sin(yaw),z:v*Math.cos(yaw)+u*Math.sin(yaw),w:.1,l:.1,yaw}
      const layout={start:{x:0,z:0,yaw},pillars:[post],obstacles:[post]}
      const s={...createState(layout,car),gear}
      for(const wheel of [0,-side*car.lock,side*car.lock,0]){
        s.wheel=wheel
        const d=nearest(advance(s.pose,car,wheel,dir*.001),layout,car,null,wheel)
        const r=read(s,layout,car)
        if(d<s.gap-.00002){
          assert.equal(r.label,(side<0?'左':'右')+(dir<0?'前角':'后角')+'外摆')
          assert.ok(Math.abs(r.distance-s.gap)<1e-8)
        }else assert.equal(r,null)
        if(dir<0&&wheel===-side*car.lock)assert.ok(r)
      }
    }
  }
})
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
