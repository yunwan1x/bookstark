import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectPixel} from '../src/rendering/sensor-view.js'
import {defaultRearLens,rearSpec,projectRear} from '../src/camera/camera.js'
import {driverCars} from '../src/controls/drivers.js'

for(const model of ['fisheye','pinhole'])test(model+' 同帧核对按显示方向读回像素，区分斜距、光轴深度与车尾纵距',()=>{
  const car={...driverCars[0],rearLens:defaultRearLens(driverCars[0],model)}
  const frame={width:600,height:330,objects:['未命中','车柱'],lens:rearSpec(car),
    labels:new Uint8Array(600*330*4),rgb:new Uint8Array(600*330*4)}
  const x=410,y=83
  const idx=4*((329-y)*600+(599-x))
  frame.labels.set([15,160,1,255],idx)
  frame.rgb.set([0,255,128,255],idx)
  for(const [a,b] of [[599-x,y],[x,329-y],[599-x,329-y]]){
    const m=inspectPixel(frame,car,a,b)
    assert.equal(m.id,0);assert.equal(m.range,undefined)
  }
  const m=inspectPixel(frame,car,x,y)
  assert.equal(m.object,'车柱');assert.equal(m.range,4)
  assert.deepEqual(m.rgb,[0,255,188])
  assert.ok(m.point[0]>0)
  assert.ok(m.behind>0&&m.behind<m.range&&m.depth>0&&m.depth<m.range)
  const p=projectRear(frame.lens,...m.point)
  const eps=model==='pinhole'?1e-9:1
  assert.ok(Math.abs(p.u*600-.5-x)<eps&&Math.abs(p.v*330-.5-y)<eps)
  assert.ok(Math.abs(p.depth-m.depth)<1e-9)
  assert.ok(Math.abs(m.point[2]-car.l/2-m.behind)<1e-9)
})
