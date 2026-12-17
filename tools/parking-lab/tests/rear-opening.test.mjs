import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {previewRect} from '../src/cockpit/display.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const {Vector3,Raycaster}=await import('three')
const {driver}=await import('../src/mirrors/optics.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
hook.deregister()
const pose={x:0,z:0,yaw:0}
const cfg={height:0,side:0,seat:0,look:Math.PI,fov:96,convex:true,radius:120,mirror:[[0,0],[0,0],[0,0]]}

test('rear sight agrees with actual three-dimensional cabin triangles at nine rear targets on each vehicle',t=>{
  const ray=new Raycaster()
  let blocked=0,clear=0
  for(const car of fleet){
    const eye=driver(car,cfg),cabin=makeCabin(car)
    cabin.updateMatrixWorld(true)
    const see=makeVision({},car,pose,cfg)
    for(const [x,z,h] of [[0,5,.7],[0,5,.6],[0,6,.4],[.7,5,.9],[0,5,.9],[0,5,1.1],[0,8,.3],[0,5,1.7],[0,7,.8]]){
      ray.set(eye,new Vector3(x,h,z).sub(eye).normalize())
      const hits=ray.intersectObject(cabin,true)
      assert.equal(see.direct(x,z,h),!hits.length,JSON.stringify({id:car.id,x,z,h,hit:hits[0]?.point}))
      if(hits.length)blocked++
      else clear++
    }
  }
  assert.ok(blocked&&clear)
  t.diagnostic(JSON.stringify({probes:clear+blocked,blocked,clear}))
})

test('rear deck edge changes with driver height, seat position and vehicle length',t=>{
  let checked=0
  for(const car of fleet)for(const height of [-5,0,5])for(const seat of [-14,0,14]){
    const config={...cfg,seat,height},eye=driver(car,config)
    const see=makeVision({},car,pose,config)
    const edge=(car.id==='sealdmi'?.409:.498)*car.l,base=(car.id==='sealdmi'?.752:.64)*car.h
    // Keep x centred at the aperture, away from both head restraints.
    const z=5,x=eye.x*(1-(z-eye.z)/(.346*car.l-eye.z))
    const intercept=eye.y-(eye.y-base)*(z-eye.z)/(edge-eye.z)
    assert.equal(see.direct(x,z,intercept-.001),false)
    assert.equal(see.direct(x,z,intercept+.001),true)
    checked+=2
  }
  t.diagnostic(JSON.stringify({checked}))
})

test('inspection panel fits the driver viewport without cropping or stretching',()=>{
  for(const [width,height] of [[322,122],[322,175],[260,130]])for(const aspect of [4/3,16/9,21/9]){
    const [x,y,w,h]=previewRect([57,84,width,height],aspect)
    assert.ok(x>=57&&y>=84&&x+w<=57+width&&y+h<=84+height)
    assert.ok(Math.abs(2*x+w-(114+width))<=1&&Math.abs(2*y+h-(168+height))<=1)
    assert.ok(Math.abs(w/aspect-h)<=.5)
    assert.ok(w===width||h===height)
  }
})
