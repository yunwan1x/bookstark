import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {feedRect,feedInside,driverPitch} from '../src/cockpit/display.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(specifier,context,next){
  const out=next(specifier==='three'?vendor:specifier,context)
  if(specifier==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const {Vector3,PerspectiveCamera}=await import('three')
const {driverCamera,driver,mirrorGeometry}=await import('../src/mirrors/optics.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
hook.deregister()
const pose={x:0,z:0,yaw:0}
const cfg={height:0,side:0,seat:0,look:0,fov:96,convex:true,radius:120,mirror:[[0,0],[0,0],[0,0]]}

test('inspection zoom fits within the viewport at the optical aspect',()=>{
  for(const aspect of [4/3,16/9,21/9,844/390,390/238]){
    for(const [i,target] of [179/118,276/65,179/118,600/330,264/330].entries()){
      const r=feedRect(i,aspect)
      assert.ok(r.x>=-1e-10&&r.y>=-1e-10&&r.x+r.w<=1+1e-10&&r.y+r.h<=1+1e-10)
      assert.ok(Math.abs(r.w*aspect/r.h-target)<1e-10)
    }
  }
  assert.equal(feedInside(0,.09,.95),false)
  assert.equal(feedInside(0,.5,.95),true)
  assert.equal(feedInside(3,.09,.95),true)
})

test('mirror edge ray and bonnet at zero yaw reproduce the original review cases',()=>{
  const car=fleet[0],see=makeVision({},car,pose,{...cfg,displayAspect:1672/941})
  const {origin,ray}=sphereRay(mirrorGeometry(pose,car,cfg,0),1.2,.09,.95)
  const point=origin.addScaledVector(ray,3.15)
  assert.equal(see.mirror(point.x,point.z,point.y),-1)
  assert.equal(see(-.41223,-6.6,.3),1)
  const cam=new PerspectiveCamera()
  const track=[-.001,0,.001].map(look=>{
    const config={...cfg,look}
    const p=new Vector3(-.41223,.3,-6.6).project(driverCamera(cam,pose,car,config,1672/941))
    return [(1+p.x)*836,(1-p.y)*470.5]
  })
  assert.ok(track[0][0]>track[1][0]&&track[1][0]>track[2][0])
  assert.ok(track.every(([x,y])=>Math.abs(x-836)<1&&Math.abs(y-398.33)<.01))

})

test('seven vehicles and all seat endpoints keep the bonnet in view',()=>{
  for(const car of fleet)for(const seat of [-14,14])for(const height of [-10,12]){
    const config={...cfg,seat,height},eye=driver(car,config)
    const pitch=driverPitch(car,eye,config)
    assert.equal(pitch,driverPitch(car,eye,{...config,displayAspect:21/9}))
    for(const aspect of [4/3,16/9,21/9]){
      const cam=driverCamera(new PerspectiveCamera(),pose,car,config,aspect)
      const line=new Vector3(eye.x,car.h*.56,-car.l/2).project(cam)
      assert.ok(Math.abs(line.x)<1e-10&&line.y>.1&&line.y<.21)
    }
  }
})

test('三镜两档放大窗与单镜检查使用同一玻璃宽高比，画面中心不偏移',()=>{
  for(const [i,a] of [179/118,276/65,179/118].entries()){
    for(const width of [108,121,213,252,331,404,425,490]){
      const aspect=width/Math.round(width/a)
      const r=feedRect(i,aspect,i===1?.029:.025)
      assert.ok(Math.abs(r.w*aspect/r.h-a)<1e-9)
      assert.equal(r.x+r.w/2,.5)
      assert.equal(r.y+r.h/2,.5)
      assert.ok(r.w<1&&r.h<1)
    }
  }
})

test('changing horizontal FOV leaves the 96° reference axis and mirror aim unchanged',()=>{
  const cam=new PerspectiveCamera()
  for(const car of fleet)for(const look of [0,-.27,.55,2.35])for(const neck of [false,true]){
    const set={...cfg,neck,look,headPitch:-.21,seat:7,height:5}
    const eye=driver(car,set)
    const hood=Math.atan2(car.eye+.05-car.h*.56,car.l/2-.15)
    const ref=.095+(hood+Math.atan(.084*Math.tan(96*Math.PI/360))-.095)*Math.max(0,Math.cos(look))**4+.21
    const forward=new Vector3(Math.sin(look),-Math.tan(ref),-Math.cos(look)).normalize()
    for(const fov of [75,96,104,112]){
      const adjusted={...set,fov}
      assert.ok(Math.abs(driverPitch(car,eye,adjusted)-ref)<1e-12)
      driverCamera(cam,pose,car,adjusted,1.93)
      assert.ok(cam.getWorldDirection(new Vector3()).distanceTo(forward)<1e-12)
      assert.ok(Math.abs(cam.projectionMatrix.elements[0]-1/Math.tan(fov*Math.PI/360))<1e-12)
    }
  }
})
