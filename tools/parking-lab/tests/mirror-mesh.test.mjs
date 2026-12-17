import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {Vector3,Raycaster,Texture,PerspectiveCamera}=await import('three')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
const {mirrorGeometry,driverCamera}=await import('../src/mirrors/optics.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
hook.deregister()

const origin={x:0,yaw:0,z:0}
const feeds=[0,1,2].map(()=>({texture:new Texture()}))
function glassPoint(g,cfg,i,u,v){
  return (i!==1&&cfg.convex)?sphereRay(g,cfg.radius/100,u,v).origin:
    g.center.clone().addScaledVector(g.right,g.w*(u-.5)).addScaledVector(g.up,g.h*(.5-v))
}
test('physical glass shares aperture, orientation and UV with the optical pass',t=>{
  let vertices=0
  for(const car of driverCars){
    const obj=makeMirrors(car,feeds)
    for(const [yaw,pitch,radius] of [[0,0,100],[-12,12,200],[12,-12,0],[0,0,120]]){
      const cfg={...defaultEye(),convex:!!radius,radius,mirror:[[yaw,pitch],[yaw,pitch],[yaw,pitch]]}
      obj.update(cfg);obj.group.updateMatrixWorld(true)
      for(const [i,mesh] of obj.glasses.entries()){
        const g=mirrorGeometry(origin,car,cfg,i)
        assert.equal(mesh.material.uniforms.reflection.value,feeds[i].texture)
        const {position,uv}=mesh.geometry.attributes
        for(let k=0;k<position.count;k++){
          const u=1-uv.getX(k),v=1-uv.getY(k)
          const q=(2*u-1)**4+(2*v-1)**4
          if(k>=position.count-64)assert.ok(Math.abs(q-1)<1e-6)
          else assert.ok(q<1)
          const p=new Vector3().fromBufferAttribute(position,k).applyMatrix4(mesh.matrixWorld)
          assert.ok(p.distanceTo(glassPoint(g,cfg,i,u,v))<2e-8)
          vertices++
        }
      }
    }
  }
  t.diagnostic(vertices+' verified lens vertices')
})

test('glass follows two-axis adjustment inside a stationary mount without self-occlusion',t=>{
  const ray=new Raycaster()
  let samples=0,maxDepthError=0,maxFeedError=0
  for(const car of driverCars){
    const obj=makeMirrors(car,feeds)
    for(const [height,seat,convex,yaw,pitch] of [[0,0,true,0,0],[12,-14,false,12,12],[-10,14,true,-12,-12],[12,14,true,12,-12],[-10,-14,false,-12,12]]){
      const cfg={...defaultEye(),height,seat,convex,mirror:[[yaw,pitch],[yaw,pitch],[yaw,pitch]]}
      obj.update(cfg);obj.group.updateMatrixWorld(true)
      for(const [i,glass] of obj.glasses.entries()){
        const g=mirrorGeometry(origin,car,cfg,i)
        for(const u of [.02,.17,.501,.83,.98])for(const v of [.02,.29,.498,.73,.98]){
          if((2*u-1)**4+(2*v-1)**4>.98)continue
          const point=glassPoint(g,cfg,i,u,v)
          ray.set(g.eye,point.clone().sub(g.eye).normalize())
          const hit=ray.intersectObject(obj.group)[0]
          assert.ok(hit?.object===glass,JSON.stringify({car:car.id,i,u,v,height,seat,convex,yaw,pitch,hit:hit?.object.name}))
          maxDepthError=Math.max(maxDepthError,point.distanceTo(hit.point))
          maxFeedError=Math.max(maxFeedError,Math.abs(hit.uv.x-1+u),Math.abs(hit.uv.y-1+v))
          samples++
        }
      }
    }
  }
  assert.ok(maxDepthError<.0001&&maxFeedError<.0005)
  t.diagnostic(JSON.stringify({samples,maxDepthError,maxFeedError}))
})

test('turning 47 degrees right brings the right physical mirror through the window',()=>{
  const cfg={...defaultEye(),look:47*Math.PI/180,headPitch:0}
  const car=driverCars[0],obj=makeMirrors(car,feeds),cabin=makeCabin(car)
  cabin.add(obj.group);cabin.updateMatrixWorld(true)
  const g=mirrorGeometry(origin,car,cfg,2)
  const hit=new Raycaster(g.eye,g.center.clone().sub(g.eye).normalize()).intersectObject(cabin)[0]
  assert.equal(hit?.object.name,'Right mirror')
  const camera=driverCamera(new PerspectiveCamera(),origin,car,cfg,1235/1008)
  const projected=hit.point.clone().project(camera)
  assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1)
  assert.ok(Math.abs(hit.uv.x-.5)<1e-5&&Math.abs(hit.uv.y-.5)<1e-5)
})
