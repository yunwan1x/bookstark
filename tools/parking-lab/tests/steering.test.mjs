import test from 'node:test'
import assert from 'node:assert/strict'
import {fleet} from '../src/vehicles/fleet.js'
import {angles,curvature} from '../src/physics/physics.js'
import {steeringPoints,createCalibration,measurement,rearRadius,checkSteering} from '../src/cockpit/steering.js'

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' != '+expected)
test('outer front wheel measurement follows the wheel axis for either lock and all steering nodes',()=>{
  for(const car of fleet){
    for(const sign of [-1,1]){
      const side=sign<0?'left':'right',outside=sign<0?'right':'left'
      for(const a of [...steeringPoints(car),270]){
        const r=Math.abs(1/curvature(car,sign*a))
        const outer=car.wb/Math.abs(Math.sin(angles(car,sign*a)[outside]))
        for(const [datum,value] of [['rear',r],['front',outer],['diameter',outer*2]]){
          near(measurement(car,r,datum),value)
          near(rearRadius(car,value,datum),r)
          const result=checkSteering(car,side,a,datum,value)
          near(result.predicted,value)
          near(result.delta,0)
          near(result.percent,0)
        }
      }
    }
  }
})
test('conversion uses the current front track, including non-standard geometry',()=>{
  const car={wb:3,track:1.6,rearTrack:1.7}
  near(measurement(car,3.2,'front'),5)
  near(rearRadius(car,10,'diameter'),3.2)
  near(rearRadius({...car,track:1.8},10,'diameter'),3.1)
  near(rearRadius({...car,wb:4},5,'front'),2.2)
})
test('independent intermediate errors are signed, side-specific and never influence the calibration',()=>{
  const c=createCalibration(fleet[0],{left:[20,12,6,4],right:[22,15,7.5,5]})
  const before=JSON.stringify(c)
  for(const [side,expected] of [['left',8],['right',10]]){
    const q=checkSteering(c,side,270,'rear',9)
    near(q.predicted,expected)
    near(q.delta,expected-9)
    near(q.percent,(expected-9)/9*100)
    assert.equal(q.knot,false)
    const outer=checkSteering(c,side,270,'diameter',11)
    near(outer.predicted,2*Math.hypot(expected+c.track/2,c.wb))
    near(outer.delta,outer.predicted-11)
    assert.equal(checkSteering(c,side,180,'rear').knot,true)
  }
  assert.equal(JSON.stringify(c),before)
})
test('invalid radii, datums, geometry and out-of-lock angles are rejected without clamping',()=>{
  const car=fleet[0]
  for(const bad of [NaN,Infinity,0,-10]) {
    assert.throws(()=>rearRadius(car,bad,'rear'))
    assert.throws(()=>checkSteering(car,'left',bad,'rear',7))
  }
  for(const datum of ['front','diameter'])assert.throws(()=>rearRadius(car,3.01,datum))
  assert.throws(()=>rearRadius({...car,track:NaN},6,'front'))
  assert.throws(()=>rearRadius(car,1e200,'front'))
  assert.throws(()=>measurement(car,Number.MAX_VALUE,'diameter'))
  assert.throws(()=>rearRadius(car,6,'outsideBody'))
  assert.throws(()=>checkSteering(car,'left',car.lock+.01,'rear',7))
  assert.throws(()=>checkSteering(car,'inner',180,'rear',7))
  assert.throws(()=>checkSteering(car,'right',180,'diameter',-15))
})

test('a check measurement cannot put the turn centre within the front track width',()=>{
  for(const car of fleet){
    const rear=car.track/2-.01
    const front=Math.hypot(car.wb,rear+car.track/2)
    for (const [datum,value] of [['rear',rear],['front',front],['diameter',front*2]]){
      assert.throws(()=>checkSteering(car,'right',270,datum,value))
      assert.throws(()=>rearRadius(car,value,datum))
    }
  }
})
