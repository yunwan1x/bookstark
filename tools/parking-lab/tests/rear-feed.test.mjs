import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {defaultRearLens,validateRearLens,rearPixel,rearSpec,rearRay,rearGround} from '../src/camera/camera.js'
import {driverCars} from '../src/controls/drivers.js'
import {parkingBodyPose} from '../src/physics/parking-drive.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {makeVision}=await import('../src/mirrors/visibility.js')
const {rearCamera,transform}=await import('../src/mirrors/optics.js')
const {makeRearFeed}=await import('../src/mirrors/rear-feed.js')
const {Vector3,PerspectiveCamera}=await import('three')
hook.deregister()
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y)
const pose={x:0,z:0,yaw:0}
test('a body-mounted rear lens pitches and banks with the chassis but the ground and obstacles do not',()=>{
  const state={pose:{x:2,z:3,yaw:.63},pitchMotion:-.011,rollMotion:.004}
  for(const cfg of [{view:0,measure:true},{view:0,sensorCapture:true},{view:1},{view:3}])
    assert.equal(parkingBodyPose(state,cfg),state.pose)
  const p=parkingBodyPose(state,{view:0})
  const cam=new PerspectiveCamera()
  for(const car of driverCars){
    const q=new Vector3(.5,.13,car.l/2+2)
    const world=transform(p,q)
    const pix=rearPixel(car,q)
    const read=makeVision({},car,p).rearDisplay(world.x,world.z,world.y)
    const ndc=world.clone().project(rearCamera(cam,p,car))
    close(pix.u,read.u);close(pix.v,read.v)
    close(pix.u,(1-ndc.x)/2);close(pix.v,(1-ndc.y)/2)
    const spec=rearSpec(car)
    const middle=transform(p,new Vector3(spec.offset,spec.height,spec.back)).lerp(world,.5)
    const block=h=>makeVision({obstacles:[{x:middle.x,z:middle.z,w:.02,l:.02,h}]},car,p)
    assert.equal(block(middle.y+.012).rear(world.x,world.z,world.y),false)
    assert.equal(block(middle.y-.012).rear(world.x,world.z,world.y),true)
  }
})

test('the fisheye cube uses the same tilted sensor origin and axes as the optical model',()=>{
  const car={...driverCars[0],rearLens:defaultRearLens(driverCars[0],'fisheye')}
  const p={x:-6,y:0,z:4,yaw:-1.1,gradeAngle:.01,bankAngle:-.003}
  const feed=makeRearFeed({setRenderTarget(){},clear(){},render(){}})
  const spec=rearSpec(car),origin=transform(p,new Vector3(spec.offset,spec.height,spec.back))
  const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1]]
  let calls=0
  feed(p,car,{width:600},false,(cam,rt,body,traces,overlay,side,i)=>{
    const expected=transform(p,new Vector3(...axes[i])).sub(new Vector3(p.x,p.y,p.z))
    close(expected.distanceTo(cam.getWorldDirection(new Vector3())),0)
    close(cam.position.distanceTo(origin),0)
    calls++
  })
  assert.equal(calls,5)
})
test('lens validation rejects incomplete, nonfinite, singular, folded and inconsistent calibrations',()=>{
  const c=driverCars[0],pin=defaultRearLens(c),fish=defaultRearLens(c,'fisheye')
  assert.equal(validateRearLens(c,pin),'')
  assert.equal(validateRearLens(c,fish),'')
  for(const patch of [{model:'brown'},{fx:129},{fy:901},{cy:1640},{cx:'299.5'},{k4:NaN},{k3:undefined},
      {height:0},{offset:-c.w/2},{back:-.01},{pitch:-1},{yaw:21},{roll:16},{k1:-.14},
      // Positive derivative at both ends of interval but folds in the middle.
      {k1:-1,k2:.39}]){
    const bad={...fish,...patch}
    assert.ok(validateRearLens(c,bad))
    assert.deepEqual(rearSpec({...c,rearLens:bad}),rearSpec(c))
  }
  assert.ok(validateRearLens(c,{...pin,k2:.001}))
  assert.ok(validateRearLens(c,null))
  close(rearSpec({...c,rearLens:fish}).hfov*180/Math.PI,150)
})

test('raw OpenCV principal point is mirrored exactly once, pixel centres use half-pixel offset',()=>{
  for(const c of driverCars)for(const model of ['pinhole','fisheye']){
    const lens={...defaultRearLens(c,model),cx:334,cy:143.5,yaw:0,pitch:0,roll:12.5,offset:-.13}
    const car={...c,rearLens:lens}
    const p=rearPixel(car,{x:lens.offset,y:lens.height,z:c.l/2+1})
    close(p.u*600-.5,599-lens.cx);close(p.v*330-.5,lens.cy)
    const ray=rearRay(car,p.u,p.v)
    close(ray.direction.z,1);close(ray.origin.x,lens.offset)
    assert.equal(rearGround(car,p.u,p.v),null)
    assert.equal(rearRay(car,NaN,.5),null)
  }
})

test('custom pinhole frustum agrees after yaw, tilt, roll, optical-centre offset and moving the car',()=>{
  const cam=new PerspectiveCamera()
  const p={x:12.1,z:-9.73,yaw:-1.14}
  for(const c of driverCars){
    const car={...c,rearLens:{...defaultRearLens(c),height:.72,back:.18,offset:.24,pitch:22.7,yaw:8.1,roll:-9.3,fx:222,fy:197,cx:312,cy:135}}
    rearCamera(cam,p,car)
    for(let x=-2;x<=2;x+=.25)for(let dz=.3;dz<9;dz+=.65){
      const z=c.l/2+dz,u=new Vector3(x,.02,z)
      const pix=rearPixel(car,u)
      if(!Number.isFinite(pix.u))continue
      const projected=u.applyAxisAngle(new Vector3(0,1,0),-p.yaw).add(new Vector3(p.x,0,p.z)).project(cam)
      close(pix.u,(1-projected.x)/2);close(pix.v,(1-projected.y)/2)
    }
  }
})

test('distorted, rectified and tilted lens inverse rays, ground map and display stay in register',t=>{
  let points=0,ground=0,cropped=0
  for(const c of driverCars){
    const pin=defaultRearLens(c),fish=defaultRearLens(c,'fisheye')
    for(const lens of [pin,fish,{...pin,pitch:61,yaw:15,roll:-11},
        {...fish,k1:-.051,k2:.008,k3:-.001,k4:.0002,pitch:38,yaw:-17,roll:9,cx:310,cy:142,offset:-.24}]){
      const car={...c,rearLens:lens},view=makeVision({},car,pose),off=makeVision({},car,pose,{camera:false})
      for(let i=0;i<23;i++)for(let j=0;j<13;j++){
        const u=(i+.5)/23,v=(j+.5)/13,ray=rearRay(car,u,v)
        if(!ray){cropped++;continue}
        const {origin:o,direction:d}=ray
        const {x,y,z}=new Vector3().copy(o).addScaledVector(d,4)
        const pixel=view.rearDisplay(x,z,y)
        assert.ok(pixel)
        close(pixel.u,u);close(pixel.v,v)
        assert.ok(view.rear(x,z,y))
        assert.equal(off.rearDisplay(x,z,y),null)
        const target=rearGround(car,u,v)
        if(target){
          const check=view.rearDisplay(target.x,target.z)
          close(check.u,u);close(check.v,v)
          ground++
        }
        points++
      }
      assert.equal(view.rearDisplay(lens.offset,c.l/2-.01,0),null)
      assert.equal(view.rearDisplay(lens.offset,c.l/2+180,0),null)
    }
  }
  assert.ok(points>2000&&ground>1200&&cropped>100)
  t.diagnostic(JSON.stringify({points,ground,cropped}))
})

test('occlusion follows camera translation, and auxiliary feeds do not leak through a gaze filter',()=>{
  const c=driverCars[0]
  const lens={...defaultRearLens(c,'fisheye'),pitch:0,height:.7,offset:.5}
  const car={...c,rearLens:lens}
  const obstacle={x:.5,z:c.l/2+1.,w:.07,l:.12,h:1.3}
  const env={props:[obstacle]},args=[.5,c.l/2+2,.7]
  assert.equal(makeVision(env,car,pose).rearDisplay(...args),null)
  assert.ok(makeVision(env,{...car,rearLens:{...lens,offset:0}},pose).rearDisplay(...args))
  assert.equal(makeVision({},car,pose,{currentGaze:true,expand:1}).rearDisplay(...args),null)
  assert.ok(makeVision({},car,pose,{currentGaze:true,expand:3}).rearDisplay(...args))
})
