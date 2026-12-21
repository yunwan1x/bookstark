import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks?.({resolve(s,ctx,next){
  const out=next(s==='three'?vendor:s,ctx)
  if(s==='three'||ctx.parentURL===vendor)out.format='module'
  return out
}})
const T=await import('three')
const {trianglesOf,sightTrace}=await import('../src/cockpit/sight-index.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {parkedTrace}=await import('../src/scenes/garage/parked-occlusion.js')
const {makeDmiWiperRig}=await import('../src/vehicles/active-wipers.js')
const {wheelColumn,wheelRotor}=await import('../src/cockpit/dashboard.js')
const {prepareCabinSight,prepareWheelSight,frontGroundBlind}=await import('../src/cockpit/cabin-occlusion.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {bonnetGeometry}=await import('../src/cockpit/bonnet.js')
hook?.deregister()

test('parked vehicle sight lines match independent mesh picks, including parallel and reflected wheel rays',()=>{
  for(const id of ['su7','golf','sealdmi']){
    const car=driverCars.find(c=>c.id===id),model=makeCar(car),trace=parkedTrace(car)
    assert.equal(trace,parkedTrace({...car,x:200,z:-6,color:0x777777}))
    model.updateMatrixWorld(true)
    const caster=new T.Raycaster()
    function check(x,y,z,dx,dy,dz){
      const direction=new T.Vector3(dx,dy,dz),length=direction.length()
      caster.set(new T.Vector3(x,y,z),direction.normalize())
      const first=caster.intersectObject(model,true).find(h=>h.object.name!=='Wheel contact'&&h.distance>1e-6)
      const hit=!!first&&first.distance<length-1e-5
      assert.equal(trace(x,y,z,dx,dy,dz),hit,JSON.stringify({id,x,y,z,dx,dy,dz}))
    }
    for(const sign of [-1,1]){
      for(const z of [car.l/2-car.rear-car.wb,car.l/2-car.rear,0,car.l/2+.02]){
        check(3*sign,.29,z,-6*sign,-0,0)
        check(3*sign,.29,z,-.8*sign,0,-0)
      }
      check(0,car.h*.5,4*sign,0,0,-8*sign)
      check(car.w*.23,3,sign*.3,-0,-4,0)
      check(0,car.h*.51,0,4*sign,0,0)
    }
    for(let i=0;i<38;i++){
      const x=4*Math.sin(i*.65),z=5*Math.cos(i*.65),k=i%3===0?.47:1.6
      check(x,1.28,z,k*(Math.cos(i*.31)-x),(i%11-7)*.19,k*(2.45*Math.sin(i*.52)-z))
    }
    assert.equal(trace(0,0,0,0,0,0),false)
  }
})

test('parked sight segments stop just before their target and ignore rays above the roof',()=>{
  const car=driverCars.find(c=>c.id==='golf'),trace=parkedTrace(car)
  const model=makeCar(car)
  model.updateMatrixWorld(true)
  const caster=new T.Raycaster(new T.Vector3(0,.64,5),new T.Vector3(0,0,-1))
  const hit=caster.intersectObject(model,true)[0]
  assert.ok(hit&&hit.distance>1)
  assert.equal(trace(0,.64,5,0,0,-hit.distance),false)
  assert.equal(trace(0,.64,5,0,0,-hit.distance-.0001),true)
  assert.equal(trace(0,car.h+.4,5,0,0,-10),false)
})

test('indexed sight rays agree with independent triangle picks across partial leaves and winding',()=>{
  const ray=new T.Ray(),point=new T.Vector3(),trace=sightTrace(ray,point),caster=new T.Raycaster()
  for(const side of [T.FrontSide,T.BackSide,T.DoubleSide]){
    const m=new T.Mesh(new T.SphereGeometry(1,23,7),new T.MeshBasicMaterial({side}))
    m.position.set(.25,.45,-2.15);m.rotation.y=.7;m.userData.mirror=1
    const index=trianglesOf(m)
    for(let j=-14;j<=14;j++)for(let i=-8;i<=8;i++){
      ray.origin.set(0,0,0);ray.direction.set(j*.058,i*.092,-1).normalize()
      caster.ray.copy(ray)
      const expected=caster.intersectObject(m).length>0
      assert.equal(trace.test(index,1,()=>true),false)
      assert.equal(trace.test(index,-1,()=>true),expected)
    }
  }
})

test('a dynamic blade snapshot survives later motion and the visibility prefix omits render-only detail',()=>{
  const g=new T.BufferGeometry(),m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
  const p=new T.Float32BufferAttribute([-1,-1,0,1,-1,0,0,1,0, 1,-1,0,3,-1,0,2,1,0],3)
  g.setAttribute('position',p.setUsage(T.DynamicDrawUsage))
  const saved=trianglesOf(m,3,true)
  p.array.fill(20);p.needsUpdate=true
  const ray=new T.Ray(new T.Vector3(0,0,1),new T.Vector3(0,0,-1))
  const trace=sightTrace(ray,new T.Vector3())
  assert.equal(trace.test(saved,-1,()=>true),true)
  ray.origin.x=2
  assert.equal(trace.test(saved,-1,()=>true),false)
})

test('rendered cabin and parked wipers give the independent visibility result after the car has moved',()=>{
  const original=driverCars.find(c=>c.id==='sealdmi'),car={...original}
  const model={...car,separateFrontWipers:true}
  const cabin=makeCabin(model,{interior:{width:1,height:1}}),shell=makeCar({...model,noHousing:true})
  const rig=makeDmiWiperRig(car)
  rig.attach(cabin.getObjectByName('Bonnet'));rig.attach(shell.children[0])
  const g=cabin.children[0].geometry
  assert.ok(g.userData.sightCount>0&&g.userData.sightCount<g.index.count)
  prepareCabinSight(car,cabin,shell)
  prepareWheelSight(car,wheelColumn(true),wheelRotor(null,car).rotor)
  cabin.position.set(10,0,-6);cabin.rotation.y=1.5;shell.rotation.y=.7
  cabin.updateMatrixWorld();shell.updateMatrixWorld();rig.pose(.84)
  const pose={x:0,z:0,yaw:0}
  for(const [look,wheel,seat] of [[0,0,0],[-.73,260,-13],[.91,-90,10],[2.9,10,0]]){
    const cfg={...defaultEye(),look,seat,wheel,currentGaze:true,displayAspect:16/9}
    const reference=makeVision({},original,pose,cfg),shared=makeVision({},car,pose,cfg)
    for(let i=0;i<500;i++){
      const x=7*Math.cos(i*.24),z=8*Math.sin(i*.24),y=(i%23)/10
      assert.equal(shared(x,z,y),reference(x,z,y))
    }
    assert.ok(Math.abs(frontGroundBlind(original,cfg)-frontGroundBlind(car,cfg))<.0001)
  }
})

test('fitted bonnets have independent buffers and account for separate wipers',()=>{
  const car=driverCars.find(c=>c.id==='sealdmi'),get=c=>bonnetGeometry(c,.61*c.h,-.192*c.l)
  const a=get(car),x=a.attributes.position.getX(0),n=a.index.count
  a.attributes.position.setX(0,400);a.dispose()
  const b=get(car)
  assert.notEqual(b.attributes.position.array,a.attributes.position.array)
  assert.notEqual(b.index.array,a.index.array)
  assert.equal(b.attributes.position.getX(0),x)
  assert.equal(b.index.count,n)
  assert.notEqual(get({...car,separateFrontWipers:true}).index.count,n)
})
