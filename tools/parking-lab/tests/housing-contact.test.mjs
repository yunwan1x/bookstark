import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {mirrorShell,mirrorWidth} from '../src/physics/footprint.js'
import {nearest,sweep} from '../src/physics/motor.js'
import {clearance} from '../src/training/measure-math.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {Vector3}=await import('three')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
hook.deregister()
const origin={x:0,z:0,yaw:0}
const near=(a,b,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<epsilon,a+' != '+b)

test('the original Golf, Seal and L6 columns cannot pass through a rendered mirror',()=>{
 for(const [id,x,z] of [['golf',1.114,-.265],['seal',1.1575,-.328],['l6',1.2,-.343625]]){
   const car=driverCars.find(c=>c.id===id)
   const column={x,z,w:.36,l:.36,h:2.5,yaw:0}
   const layout={obstacles:[column],includeMirrors:true}
   const report={}
   near(nearest(origin,layout,car,report),0)
   assert.equal(report.a.part,'右后视镜')
   near(clearance(layout,car,{pose:origin},column,true).distance,0)
   near(nearest(origin,{...layout,includeMirrors:false},car),.04)
   near(clearance(layout,car,{pose:origin},column,false).distance,.04)
   const start={...origin,z:-.4}
   const impact=sweep(start,layout,car,0,-.6)
   assert.equal(impact.part,'右后视镜')
   near(impact.distance,column.z-.18-start.z-(report.a.z+report.a.l/2))
   assert.ok(impact.distance<.4)
 }
})

test('both outer glass frames, seals, shells and door mounts fit the fixed contact volume',t=>{
 const v=new Vector3()
 let count=0,maxError=0,poses=0
 const golf=driverCars.find(c=>c.id==='golf')
 const cases=[...driverCars,{...golf,l:3.5,h:1.1,w:1.8,eye:.84},
   {...golf,l:5.5,h:2.35,w:2.25,eye:2.01}]
 for(const car of cases){
  const model=makeMirrors(car,[{},{},{}])
  const shells=[-1,1].map(side=>mirrorShell(car,side))
  for(const yaw of [-12,0,12])for(const pitch of [-12,0,12])for(const radius of [0,100,200]){
   const cfg={...defaultEye(),convex:!!radius,radius,mirror:Array(3).fill([yaw,pitch])}
   model.update(cfg);model.group.updateMatrixWorld(true);poses++
   model.group.traverse(node=>{
    const xyz=node.geometry?.attributes.position
    if(!xyz)return
    for(let i=0;i<xyz.count;i++){
     v.fromBufferAttribute(xyz,i).applyMatrix4(node.matrixWorld)
     if(Math.abs(v.x)<=car.w/2)continue
     const b=shells[Number(v.x>0)]
     const err=Math.max(Math.abs(v.x-b.x)-b.w/2,Math.abs(v.y-b.y)-b.h/2,Math.abs(v.z-b.z)-b.l/2)
     if(err>1e-6)assert.fail(JSON.stringify({id:car.id,yaw,pitch,radius,mesh:node.name,v,b,err}))
     maxError=Math.max(maxError,err)
     count++
    }
   })
   for(const side of [-1,1]){
    const b=mirrorShell(car,side)
    near(b.w,mirrorWidth)
    assert.deepEqual(b,shells[Number(side>0)])
   }
  }
 }
 assert.ok(count>200000)
 t.diagnostic(JSON.stringify({poses,outboardVertices:count,maxErrorM:maxError}))
})

test('in-place dimension edits invalidate the cached shell',()=>{
 const c={...driverCars[0]},a=mirrorShell(c,-1)
 c.l-=.35;c.h+=.05
 const b=mirrorShell(c,-1)
 assert.notEqual(a.z,b.z)
 assert.notEqual(a.y,b.y)
 assert.deepEqual(b,mirrorShell({...c},-1))
})
