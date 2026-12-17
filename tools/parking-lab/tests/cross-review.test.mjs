import {test} from 'node:test'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fleet,credits} from '../src/vehicles/fleet.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {evaluateTrial,randomStart,newAttempt,resultText} from '../src/training/training.js'
import {createState,forecast,step,demoFrames} from '../src/physics/motor.js'
import {angles,clearance} from '../src/physics/physics.js'
import {freeRay,streetCamera,updateWheels} from '../src/vehicles/exterior.js'
import {landmark,changes,targets,courseProblem} from '../src/training/landmark.js'
import {routeWarnings} from '../src/physics/dimensions.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){return next(name==='three'?vendor:name,ctx)}})
const {practiceProp,setObstacle,fits}=await import('../src/training/risk.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {Vector3}=await import('three')
hook.deregister()
test('random session → standard start cannot hit an invisible practice post',()=>{
 for(const car of fleet){
  const standard={...makeLayout(1,car),includeMirrors:true}
  const count=standard.obstacles.length
  const variant=randomStart(standard,car,1,()=>.3),post=practiceProp(0,4,.3)
  assert.ok(fits(variant,car,createState(variant,car),post))
  setObstacle(variant,post)
  setObstacle(standard,null)
  assert.equal(standard.obstacles.length,count)
  assert.equal(variant.obstacles.length,count+1)
  const start=createState(standard,car),r={}
  forecast(start,standard,car,r)
  assert.notEqual(r.obstacle,post);assert.ok(r.distance>6)
  step(start,standard,car,{gas:true},3);assert.ok(!start.hit)
 }
})
test('body result distinguishes subcentimetre line crossings and front, back, left, right',()=>{
 for(const car of fleet){
   const b=makeLayout(1,car).target,t=newAttempt()
   for(const sign of [-1,1]){
     const s={gear:'P',v:0,pose:{x:b.x+sign*((b.w-car.w)/2+.0002),z:b.z-sign*.02,yaw:0},gap:1}
     const r=evaluateTrial(t,s,car,b)
     assert.ok(!r.parked)
     const text=resultText(t,s,car,b)
     assert.match(text,sign===1?/右侧超线/:/左侧超线/)
     assert.match(text,sign===1?/靠前/:/靠后/)
   }
 }
})
test('a low eye point is outside the body and cannot look through a wall or parked car',t=>{
 const o={x:0,z:-4,w:3,l:1,yaw:Math.PI/2},centre={x:0,z:0,yaw:0}
 assert.ok(Math.abs(freeRay(centre,0,-1,o,0)-2.5)<1e-10)
 assert.equal(freeRay(centre,1,0,o),Infinity)
 assert.equal(streetCamera(centre,fleet[0],{obstacles:[{...o,x:0,z:0}]},0,1),null)
 let total=0,clear=0
 for(const car of fleet)for(const i of [0,1,2,3,4]){
   const l=makeLayout(i,car)
   const frames=demoFrames(l,car,{keyframesOnly:true})
   for(const {pose} of frames)for(const orbit of [-.62,0,1.57,-1.57,Math.PI]){
     total++
     const eye=streetCamera(pose,car,l,orbit,16/9)
     if(!eye)continue
     assert.ok(Math.abs(eye.delta)<=Math.PI*42/180+1e-10);clear++
     const sample={x:eye.x,z:eye.z,w:.1,l:.1,yaw:0}
     assert.ok(clearance(sample,{...pose,...car})>.1)
     for(const box of l.obstacles){
       assert.ok(clearance(sample,box)>.09)
       for(let j=1;j<=20;j++)assert.ok(clearance({...sample,x:pose.x+(eye.x-pose.x)*j/20,z:pose.z+(eye.z-pose.z)*j/20},box)>0)
     }
   }
 }
 t.diagnostic(JSON.stringify({total,clear,high:total-clear}));assert.ok(clear>0&&clear<total)
})
test('wheel rotation follows the steering axis and signals follow driving inputs on all cars',()=>{
 for(const car of fleet){
   if(credits[car.id])registerMesh(car.id,Uint8Array.from(readFileSync(new URL('../mods/'+car.id+'.bin',import.meta.url))).buffer)
   const obj=makeCar(car),panel=obj.userData
   const a=angles(car,360)
   for(const roll of [[1.2,-2.5,3,4],[0,0,0,0]]){
    updateWheels(obj,a,{roll,gear:'R',braking:true})
    for(const [i,name] of ['left','right'].entries()){
      const actual=new Vector3(1,0,0).applyQuaternion(panel[name].quaternion)
      const expected=new Vector3(1,0,0).applyAxisAngle(new Vector3(0,1,0),-a[name])
      assert.ok(actual.distanceTo(expected)<1e-12)
      assert.equal(panel[name].rotation.x,roll[i])
    }
    assert.equal(panel.rearLeft.rotation.x,roll[2]);assert.equal(panel.rearRight.rotation.x,roll[3])
    assert.deepEqual(panel.left.material.uniforms.signalState.value.toArray(),[1,1])
    updateWheels(obj,a,{roll,gear:'P'})
    assert.deepEqual(panel.left.material.uniforms.signalState.value.toArray(),[0,0])
   }
 }
})
test('new head pitch invalidates fixed landmarks without replacing the selected pose',()=>{
 const car=fleet[0],layout=makeLayout(1,car)
 const s=createState(layout,car)
 s.roll=[.1,.2,.3,.4]
 const config={mirror:[[0,0],[0,0],[0,0]],height:0,seat:0,side:0,look:0,headPitch:0,cut:.8,camera:true}
 const api={car,layout,s,config,index:1}
 const m=landmark(api,{x:0,y:0},{i:0},targets(api)[0])
 assert.deepEqual(changes(m,api),[])
 assert.match(courseProblem({...m,driver:{...m.driver,height:13}},api),/坐高/)
 config.headPitch=-.12;s.roll[0]=.5
 assert.deepEqual(changes(m,api),['转头角度']);assert.equal(m.s.roll[0],.1)
 assert.ok(routeWarnings({...car,eye:1.32})[0].includes('基础眼高'))
})
