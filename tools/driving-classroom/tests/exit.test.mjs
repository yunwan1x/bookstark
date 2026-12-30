import assert from 'node:assert/strict'
import test from 'node:test'
import {openCourse} from '../src/courses/catalog.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'
import {shotFor} from '../src/scene/cameras.js'
import {align} from '../src/model/drive.js'
import {compareViewport} from '../src/model/measures.js'
import {outline} from '../src/model/vehicle.js'

const {record:b,cache}=openCourse('exit')
const courses=[b,cache.read({variant:1}),cache.read({variant:2})]
test('near projector lens stays in the right mirror at closest pass',()=>{
  const g=mirror('right')
  assert.equal(b.goal.id,'exit.lamp')
  for(const i of [400,b.study.preferred,b.min.east.i,453]){
    const f=b.frames[i]
    const hit=reflectedGoal(b,f,g)
    assert.equal(shotFor(f),'right')
    assert.ok(hit&&hit.u>.1&&hit.u<.94&&hit.v>.1&&hit.v<.9)
  }
  assert.equal(reflectedGoal(b,b.frames[0],g),null)
})
test('the right rear projection passes close, and both alternative starts change the outcome',()=>{
  assert.equal(b.contact,null)
  assert.equal(b.min.inside.wheel,3)
  assert.ok(Math.abs(b.min.inside.d-.412417)<.0001&&b.min.inside.i===424)
  assert.ok(Math.abs(b.min.opposite.d-.811245)<.0001)
  assert.equal(shotFor(b.frames[b.min.opposite.i]),'front')
  assert.ok(Math.abs(b.frames.at(-1).yaw-Math.PI/2)<.00001)
  assert.equal(courses[1].contact.id,'east')
  assert.equal(courses[2].contact.id,'opposite')
})
test('all cars remain in view even after a branch stops at the first contact',()=>{
  for(const mode of ['distance','event'])for(let i=0;i<=b.last;i+=3){
    const entries=courses.map(c=>[c,c.frames[align(b,c,i,mode)]])
    const layout=compareViewport(entries,b.frames[i])
    for(const [c,f] of entries)for(const [x] of outline(f,c.car))
      assert.ok(Math.abs(x-layout.centerX)<layout.width*.5)
  }
})

import {section} from '../src/ui/study.js'
import {viewOf} from '../src/scene/cameras.js'
import {Vector3} from 'three'
test('the outside event targets the opposing row and the close-up retains the actual corner',()=>{
  assert.equal(section(b,580).focus,'opposite')
  assert.equal(section(b,580,true).focus,'east')
  assert.equal(section(b,476).wheels,true)
  assert.equal(section(b,420).focus,'east')
  for(const c of courses){
    const e=c.events.map(x=>c.eventIndex[x.id])
    assert.ok(e.every((x,j)=>!j||x>e[j-1]))
  }
  for(const f of b.frames){
    const {pos,at,fov}=viewOf(f,'front')
    const corner=outline(f,b.car)[0]
    const center=new Vector3(corner[0],.61,corner[2])
    const angle=center.sub(pos).angleTo(at.sub(pos))
    assert.ok(angle<.45*fov*Math.PI/180,'outside centre crop at '+f.i)
  }
})
