import test from 'node:test'
import assert from 'node:assert/strict'
import * as modules from 'node:module'
import {createFlight,step} from '../src/sim/flight.js'
import {riders,upperPassengers,occupiedUpper,party,riderMotion,riderLight} from '../src/sim/cabin-riders.js'
import {passengerPose,passengerCount} from '../src/sim/passengers.js'
import {upperSeats,upperBusiness,upperCoach} from '../src/sim/a380-cabin.js'
import {seatColumns,cabinRows,upperRows,upperRise,onboardOpen} from '../src/sim/walk.js'
import {cabinView} from '../src/sim/cabin-views.js'

test('assigned seats match the boarding queue, other seats fit both main decks',()=>{
  const seen=new Set()
  assert.equal(party.length,passengerCount)
  for(const [i,r] of riders.entries()){
    const key=r.row+'/'+r.x
    assert.ok(!seen.has(key))
    seen.add(key)
    if(i<passengerCount){
      const p=passengerPose(i,72)
      assert.ok(p.sit===1&&Math.abs(p.x-r.x)<.001&&Math.abs(p.z-r.z)<.001)
    }else{
      assert.ok(cabinRows.includes(r.row)&&r.row<19.89)
      assert.ok(seatColumns(r.row).includes(Math.abs(r.x)))
    }
  }
})

test('both reserved seats look out of the matching window at the same row',()=>{
  for(const model of ['a380','b748']){
    const left=cabinView(model,5),right=cabinView(model,6)
    assert.equal(left.x,-right.x)
    assert.equal(left.yaw,-right.yaw)
    assert.equal(left.z,right.z)
    assert.ok(Math.abs(left.z-left.row)<.22)
    assert.ok(!riders.some(({row,x})=>row===left.row&&Math.abs(x)>2.5))
    assert.equal(left.zone,2)
    assert.equal(right.zone,2)
  }
})

test('independent lighting, loss of power and emergency pack change rider brightness',()=>{
  const a=createFlight('cruise'),c=a.system.cabin
  c.levels=[0,1,3]
  assert.ok(riderLight(a,-15,0)<riderLight(a,0,0))
  assert.ok(riderLight(a,0,0)<riderLight(a,10,0))
  c.external=a.system.bus=false
  c.crewEmergency=true
  const backup=riderLight(a,10,0)
  c.backup=0
  assert.ok(riderLight(a,10,0)<backup)
  assert.ok(riderLight(a,10,1)>backup)
})

test('fore and aft seats respond differently, turns reverse and PA raises attention',()=>{
  const a=createFlight('final')
  Object.assign(a.seatMotion,{forward:.04,right:.02,nod:-.015})
  const front=riderMotion(a,-24,1),back=riderMotion(a,14,1)
  assert.ok(front.lean>back.lean&&front.dip>0&&back.dip<0)
  a.seatMotion.right*=-1
  a.system.cabin.remaining=3
  const reply=riderMotion(a,-24,1)
  assert.equal(reply.tilt,-front.tilt)
  assert.ok(reply.alert>front.alert)
})
test('seated skeletons share meshes, preserve feet and update only visible rows',
  {skip:!modules.registerHooks&&'requires Node 22.15+ module hooks'},async t=>{
  const hooks=modules.registerHooks({resolve(id,ctx,next){
    if(id==='three')return {url:new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href,shortCircuit:true}
    if(id.endsWith('.webp'))return {url:'data:text/javascript,export default 0',shortCircuit:true}
    return next(id,ctx)
  },load(url,ctx,next){
    if(url.endsWith('/people.bin'))return {format:'module',shortCircuit:true,
      source:"import {readFileSync} from 'node:fs'; export default readFileSync(new URL(import.meta.url))"}
    return next(url,ctx)
  }})
  t.after(()=>hooks.deregister())
  const T=await import('three')
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const {cabinRiders}=await import('../src/render/cabin-riders.js')
  const cabin=new T.Group(),camera=new T.PerspectiveCamera(66,16/9,.058,250)
  const draw=await cabinRiders(cabin,.75),a=createFlight('final')
  camera.rotation.y=Math.PI
  camera.position.set(-1.245,1.61,-18)
  draw(a,camera,false)
  const models=cabin.getObjectByName('seated-travellers').children
  assert.equal(new Set(models.map(o=>o.geometry)).size,7)
  assert.equal(new Set(models.map(o=>o.skeleton)).size,models.length)
  const visible=models.filter(o=>o.visible)
  assert.ok(visible.length>0&&visible.length<models.length)
  const model=visible[0],bone=name=>model.skeleton.getBoneByName(name)
  const foot=()=>bone('Foot1').getWorldPosition(new T.Vector3())
  const before=foot(),head=bone('Head').getWorldPosition(new T.Vector3())
  assert.ok(model.getObjectByName('lap-belt'))
  Object.assign(a.seatMotion,{forward:.045,heave:-.02,right:.015})
  draw(a,camera,false)
  assert.ok(foot().distanceTo(before)<.0001)
  assert.ok(bone('Head').getWorldPosition(new T.Vector3()).z<head.z-.03)
  draw(a,camera,true)
  assert.ok(models.slice(0,7).every(o=>!o.visible))
  camera.position.set(0,upperRise+1.49,-28.92)
  draw(a,camera,false)
  assert.ok(models.filter(o=>!o.position.y).every(o=>!o.visible))
  const upstairs=models.filter(o=>o.visible)
  assert.ok(upstairs.length>0&&upstairs.every(o=>o.position.y===upperRise))
  const color=upstairs[0].material.color.r
  const belt=upstairs[0].getObjectByName('lap-belt')
  const bright=belt.children.map(o=>o.material.color.clone())
  a.system.cabin.upperLight=0
  draw(a,camera,false)
  assert.ok(upstairs[0].material.color.r<color)
  const factor=upstairs[0].material.color.r/color
  for(const [i,part] of belt.children.entries())for(const channel of ['r','g','b'])
    assert.ok(Math.abs(part.material.color[channel]-bright[i][channel]*factor)<1e-8)
  a.system.cabin.upperLight=3
  draw(a,camera,false)
  belt.children.forEach((part,i)=>assert.ok(part.material.color.equals(bright[i])))
  camera.position.set(-1.245,1.61,-18)
  draw(a,camera,false)
  assert.deepEqual(models.filter(o=>o.visible),visible)
})

test('main wheel impact subsides while sustained braking leans both fleets forward',t=>{
  for(const model of ['b748','a380']){
    const a=createFlight('final',{model})
    for(let i=0;i<7200&&!a.touch;i++){
      step(a,{power:a.h<15.5?-1:0,pull:+(a.h<15.5&&a.pitchTarget<.0785)})
    }
    assert.ok(a.touch)
    const sample=steps=>{
      for(let i=0;i<steps;i++)step(a,{brake:true})
      return riderMotion(a,-2.58,6)
    }
    const impact=sample(9),rolling=sample(72)
    assert.ok(impact.dip>.01&&Math.abs(rolling.dip)<impact.dip)
    assert.ok(rolling.lean>impact.lean&&rolling.lean<.19)
    t.diagnostic(model+' '+[impact,rolling].map(m=>
      (m.dip*1000).toFixed(1)+' mm / '+(m.lean*180/Math.PI).toFixed(2)+' deg').join(' → '))
  }
})

for(const model of ['b748','a380'])test(model+' upper seats clear aisles and use independent lighting',()=>{
  const wide=model==='a380',assigned=upperPassengers[model],seen=new Set()
  const a=createFlight('cruise',{model})
  for(const {row,x,z,id} of assigned){
    assert.ok((wide?[...upperBusiness,...upperCoach]:upperRows).includes(row))
    assert.ok((wide?upperSeats(row):[1.154-.444,1.154+.444]).includes(Math.abs(x)))
    assert.ok(!onboardOpen({zone:'upper',wide},x,z))
    assert.ok(occupiedUpper(model,x,row)&&party.some(([n])=>n===id))
    seen.add(row+'/'+x)
  }
  assert.equal(seen.size,assigned.length)
  const c=a.system.cabin
  c.upperLight=0
  const z=assigned[0].z,main=riderLight(a,z,0),off=riderLight(a,z,0,true)
  c.upperLight=3
  assert.equal(riderLight(a,z,0),main)
  assert.ok(riderLight(a,z,0,true)>off)
})
