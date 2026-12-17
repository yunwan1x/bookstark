import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const {PerspectiveCamera,Vector3,Raycaster,Scene}=await import('three')
const {driver,driverCamera,mirrorGeometry,transform}=await import('../src/mirrors/optics.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {makeField}=await import('../src/training/field.js')
hook.deregister()

const deg=Math.PI/180
const pose={x:4.13,z:-1.1,yaw:1.56}
const base={height:0,side:0,seat:0,look:0,fov:96,convex:true,radius:120,mirror:[[0,0],[0,0],[0,0]],displayAspect:16/9}

test('head tilt applies relative to each yaw, with no eye movement or change of mirror alignment',t=>{
  let samples=0
  for(const car of fleet)for(const yaw of [-180,-90,-38,0,35,90,180]){
    const cfg={...base,look:yaw*deg}
    const camera=new PerspectiveCamera()
    const aim=config=>driverCamera(camera,pose,car,config,16/9).getWorldDirection(new Vector3())
    const initial=aim(cfg),eye=camera.position.clone()
    for(const pitch of [-50,-40,-20,-3,0,3,20,35,50]){
      const changed={...cfg,headPitch:pitch*deg},d=aim(changed)
      const expected=Math.max(-40,Math.min(35,pitch))*deg
      assert.ok(Math.abs(Math.asin(d.y)-Math.asin(initial.y)-expected)<1e-12)
      assert.ok(Math.abs(d.x*initial.z-d.z*initial.x)<1e-12)
      assert.ok(camera.position.distanceTo(eye)<1e-12)
      for(const index of [0,1,2])assert.deepEqual(mirrorGeometry(pose,car,cfg,index),mirrorGeometry(pose,car,changed,index))
      samples++
    }
  }
  t.diagnostic(JSON.stringify({orientations:samples}))
})

test('yaw and pitch field agrees with camera clipping and physical cabin triangle occlusion',t=>{
  const ray=new Raycaster(),cam=new PerspectiveCamera()
  let shown=0,hidden=0,clipped=0
  for(const car of fleet){
    const cabin=makeCabin(car),eye=driver(car,base)
    cabin.updateMatrixWorld(true)
    // Keep probes away from approximate trim seams and use physical rays
    // through the middle of the windows, above the roof and below the sills.
    for(const heading of [-180,-90,0,90,180]){
      const z=heading===0?-6:Math.abs(heading)===90?eye.z:6
      const x=heading===0?eye.x:Math.abs(heading)===90?Math.sign(heading)*6:eye.x*(1-(6-eye.z)/(.346*car.l-eye.z))
      for(const y of [0,car.eye,car.eye+.32,car.eye+1.8]){
        const point=new Vector3(x,y,z),world=transform(pose,point)
        ray.set(eye,point.clone().sub(eye).normalize())
        ray.far=point.distanceTo(eye)
        const blocked=ray.intersectObject(cabin,true).length>0
        for(const bias of [-32,0,32])for(const degrees of [-40,-20,-3,3,20,35])for(const aspect of [4/3,16/9,21/9]){
          const cfg={...base,look:(heading+bias)*deg,headPitch:degrees*deg,displayAspect:aspect}
          const ndc=world.clone().project(driverCamera(cam,pose,car,cfg,aspect))
          const inFrame=Math.max(Math.abs(ndc.x),Math.abs(ndc.y),Math.abs(ndc.z))<=1
          const seen=makeVision({},car,pose,cfg).direct(world.x,world.z,world.y)
          assert.equal(seen,inFrame&&!blocked,JSON.stringify({car:car.id,heading,y,bias,degrees,aspect,ndc,blocked}))
          if(!inFrame)clipped++
          else if(blocked)hidden++
          else shown++
        }
      }
    }
  }
  assert.ok(shown&&hidden&&clipped)
  t.diagnostic(JSON.stringify({probes:shown+hidden+clipped,shown,hidden,clipped}))
})

test('3D bonnet clears a direct line of sight at nonzero pitch',()=>{
  for(const car of fleet){
    const cfg={...base,headPitch:5*deg}
    const eye=driver(car,cfg),hood=.56*car.h
    const z=-car.l/2-(hood-.3)*(car.l/2+eye.z)/(eye.y-hood)-.15
    const p=transform(pose,new Vector3(eye.x,.3,z))
    const ndc=p.clone().project(driverCamera(new PerspectiveCamera(),pose,car,cfg,cfg.displayAspect))
    // This target would be covered by the static wheel at v >= .45.
    assert.ok((1-ndc.y)/2>.45)
    assert.equal(makeVision({},car,pose,cfg).direct(p.x,p.z,p.y),true)
  }
})

test('pitch alone refreshes the field texture and returning upright restores it',t=>{
  const scene=new Scene(),update=makeField(scene),car=fleet[0],layout={}
  const texture=scene.children[0].material.map
  const bounds={x:pose.x,z:pose.z,sx:14,sz:12}
  function frame(pitch){
    const cfg={...base,headPitch:pitch*deg,cut:.8}
    update(true,cfg,layout,car,{pose},bounds,makeVision(layout,car,pose,cfg))
    return texture.image.data.slice()
  }
  const first=frame(0),before=texture.version
  const tilted=frame(-20)
  assert.equal(texture.version,before+1)
  let differences=0
  for(let i=0;i<tilted.length;i+=4)if(tilted[i]!==first[i])differences++
  assert.ok(differences>0)
  frame(-20)
  assert.equal(texture.version,before+1)
  assert.equal(Buffer.compare(frame(0),first),0)
  t.diagnostic(JSON.stringify({changedTexels:differences}))
})
