import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {openCourse} from '../src/courses/catalog.js'
import {mirror,reflectedGoal,goalRay} from '../src/model/optics.js'
import {viewOf,shotFor} from '../src/scene/cameras.js'
import {section} from '../src/ui/study.js'
import {local,outline} from '../src/model/vehicle.js'
import {align} from '../src/model/drive.js'
import {compareViewport} from '../src/model/measures.js'
const {record:b,cache}=openCourse('turn')
const [base,early,late]=[b,cache.read({variant:1}),cache.read({variant:2})]
const branches=[base,early,late]
test('the swept inner shoulder, front shoulder, and outside corner limit different runs',()=>{
  assert.equal(b.contact,null)
  assert.equal(b.min.edge.wheel,3)
  assert.equal(b.min.innerFront.wheel,1)
  assert.equal(b.min.edge.i,575)
  assert.ok(Math.abs(b.min.edge.d-.2562094)<.000001)
  assert.ok(Math.abs(b.min.outer.d-.38065165)<.000001)
  assert.ok(b.min.innerFront.d>1.08)
  assert.equal(early.contact.wheel,3)
  assert.equal(early.contact.id,'edge')
  assert.equal(late.contact.id,'outer')
  assert.ok(Math.abs(b.frames.at(-1).yaw-Math.PI/2)<1e-5)
  assert.equal(shotFor(b.frames[b.min.outer.i]),'front')
  assert.equal(section(b,b.min.outer.i).focus,'outer')
  assert.equal(section(b,b.study.preferred,true).wheels,true)
  for(const c of branches){
    const frames=c.events.map(e=>c.eventIndex[e.id])
    assert.ok(frames.every((i,j)=>!j||i>frames[j-1]))
    for(const f of c.frames)assert.ok(f.gaps[0].d>=-1e-7)
  }
})
test('a real street mesh is hit at the highlighted sleeve, not the rear of the bollard',()=>{
  const glass=mirror('right')
  const group=new T.Group(),stage={course:b,ceiling:new T.Group()}
  const world=b.outdoor.build({group,stage,maps:{},uniforms:{}})
  group.updateMatrixWorld(true)
  const caster=new T.Raycaster()
  let mm=0
  for(let i=471;i<=555;i++){
    const f=b.frames[i],hit=reflectedGoal(b,f,glass)
    assert.ok(hit,'not in mirror at '+i)
    assert.ok(goalRay(b,f,hit.p,hit.ray))
    const target=new T.Vector3(...b.goal.point(f))
    const d=target.clone().sub(hit.world)
    caster.set(hit.world,d.clone().normalize())
    caster.far=d.length()+.001
    const face=caster.intersectObjects(group.children)[0]
    assert.equal(face.object.name,'Street_basic')
    const color=face.object.geometry.getAttribute('rgb')
    assert.ok(color.getX(face.face.a)>.94&&color.getZ(face.face.a)<.19)
    mm=Math.max(mm,face.point.distanceTo(target)*1000)
    const miss=reflectedGoal(b,f,glass,{object:b.goal.object,point:[target.x,.603,target.z]})
    if(miss)assert.equal(goalRay(b,f,miss.p,miss.ray),false)
  }
  console.log('maximum projection-to-triangle error in mm',mm)
  assert.ok(mm<.01)
  world.dispose()
})
test('exterior views and split-screen alignment never lose a vehicle',()=>{
  for(const mode of ['event','distance'])for(let i=0;i<=b.last;i+=3){
    const entries=branches.map(c=>[c,c.frames[align(b,c,i,mode)]])
    const {centerX,centerZ,width}=compareViewport(entries,b.frames[i])
    for(const [c,f] of entries)for(const [x,,z] of outline(f,c.car)){
      assert.ok(Math.abs(x-centerX)<=width/2-.37)
      assert.ok(Math.abs(z-centerZ)<=width*.82)
    }
    const f=b.frames[i],{pos,at}=viewOf(f,'front')
    assert.ok(pos.z> -2.4&&pos.x> -2.4)
    const pt=new T.Vector3(...local(f,-.88,-3.595,.57))
    assert.ok(pt.sub(pos).angleTo(at.sub(pos))<.36)
  }
})

import {garageEnvelope} from '../src/scene/orbit.js'
test('inspection stays inside both fences even when their centres are distant',()=>{
  const room=garageEnvelope(b,[])
  for(const azimuth of [2.42,-.72,3.06,-1.56,1.14,-2.42]){
    for(let i=0;i<=b.last;i+=5){
      const {pos}=viewOf(b.frames[i],'orbit',{azimuth,distance:6,elevation:.21},room)
      assert.ok(pos.x> -2.4&&pos.z> -2.4,'fence at '+i+' '+pos.toArray())
    }
  }
})
