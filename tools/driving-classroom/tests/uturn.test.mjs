import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {openCourse} from '../src/courses/catalog.js'
import {goalRay,mirror,reflectedGoal} from '../src/model/optics.js'
import {align} from '../src/model/drive.js'
import {viewOf} from '../src/scene/cameras.js'
import {outline} from '../src/model/vehicle.js'
import {compareViewport} from '../src/model/measures.js'

const {record:b,cache}=openCourse('uturn')
const runs=[b,cache.read({variant:1}),cache.read({variant:2})]
test('gear changes are held at rest, reverse distance controls the final sweep',()=>{
  const [base,short,long]=runs
  assert.equal(base.contact,null)
  assert.equal(short.contact.id,'land')
  assert.equal(short.contact.i,1225)
  assert.equal(long.contact.id,'rail')
  assert.equal(long.contact.i,889)
  assert.ok(Math.abs(b.min.land.d-.33626014)<1e-6)
  assert.ok(Math.abs(b.min.rail.d-.38000662)<1e-6)
  assert.ok(Math.abs(b.frames.at(-1).yaw+Math.PI)<.00001)
  assert.ok(b.frames.at(-1).x<0)
  const rear=outline(b.frames[b.min.rail.i],b.car)
  const front=outline(b.frames[b.min.land.i],b.car)
  assert.ok(front[0][0]<front[1][0])
  assert.ok(rear[3][0]>rear[2][0])
  const stopped=outline(short.frames[short.contact.i],short.car)
  assert.ok(Math.abs(stopped[1][0]+4.52)<1e-5 && stopped[0][0]>-3.47)
  assert.equal(long.frames.at(-1).gear,'R')
  assert.match(short.study.why,/右前角/)
  for(const c of runs){
    const a=c.eventIndex.firstStop,h=c.eventIndex.secondStop
    for(let j=1;j<=c.last;j++){
      const f=c.frames[j],prev=c.frames[j-1]
      if(f.gear!==prev.gear){
        assert.ok(!f.speed&&!prev.speed&&f.brake>.99&&prev.brake>.99)
        assert.equal(f.s,prev.s)
      }
      if(j<a)assert.equal(f.x,b.frames[j].x)
      if(!c.contact||j<c.contact.i){
        if(f.speed<-.001)assert.equal(f.gear,'R')
        if(f.speed>.001)assert.equal(f.gear,'D')
        assert.ok(f.yaw<=prev.yaw+1e-7)
      }
    }
    const back=c.drive(a/30).at-c.drive(h/30).at
    const given=b.drive(a/30).at-b.drive(h/30).at
    assert.ok(Math.abs(back-given-[0,-1,1][c.variant])<1e-5)
  }
})
test('the left mirror marker hits the actual reflector, not the iron rail or the opposite mirror',()=>{
  const lens=mirror('left')
  const group=new T.Group(),stage={course:b,ceiling:new T.Group()}
  const world=b.outdoor.build({group,stage,maps:{},uniforms:{}})
  group.updateMatrixWorld(true)
  const caster=new T.Raycaster()
  const target=new T.Vector3(...b.goal.point)
  let mm=0
  for(let i=777;i<=860;i++){
    const f=b.frames[i],hit=reflectedGoal(b,f,lens)
    assert.ok(hit&&goalRay(b,f,hit.p,hit.ray),'left mirror at '+i)
    assert.equal(reflectedGoal(b,f,mirror('right')),null)
    const d=target.clone().sub(hit.world)
    caster.set(hit.world,d.clone().normalize())
    caster.far=d.length()+.001
    const face=caster.intersectObjects(group.children)[0]
    assert.equal(face.object.name,'Street_basic')
    const color=face.object.geometry.getAttribute('rgb')
    assert.ok(color.getX(face.face.a)>.73&&color.getY(face.face.a)<.18)
    mm=Math.max(mm,face.point.distanceTo(target)*1000)
  }
  console.log('maximum reflector displacement in mm',mm)
  assert.ok(mm<.01)
  world.dispose()
})
test('the dock and the nearest front corner stay framed. Every alignment retains all cars',()=>{
  for(let i=0;i<=b.last;i+=3){
    const f=b.frames[i]
    if(f.director==='front'){
      const {pos,at,fov}=viewOf(f,'front')
      const [a,,z]=outline(f,b.car).slice(0,2).sort((p,q)=>p[0]-q[0])[0]
      for(const x of [a,-4.52]){
        const u=new T.Vector3(x,.64,z)
        assert.ok(u.sub(pos).angleTo(at.clone().sub(pos))<fov*Math.PI*.58/180,'corner outside at '+i)
      }
    }
    for(const method of ['event','distance']){
      const entries=runs.map(c=>[c,c.frames[align(b,c,i,method)]])
      const {centerX,centerZ,width}=compareViewport(entries,f)
      for(const [c,g] of entries)for(const [x,,z] of outline(g,c.car)){
        assert.ok(Math.abs(x-centerX)<width/2-.36&&Math.abs(z-centerZ)<width*.81)
      }
    }
  }
})
