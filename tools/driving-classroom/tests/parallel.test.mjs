import assert from 'node:assert/strict'
import test from 'node:test'
import {openCourse} from '../src/courses/catalog.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'
import {shotFor} from '../src/scene/cameras.js'
import {align} from '../src/model/drive.js'
import {warning} from '../src/model/measures.js'

const {record:b,cache}=openCourse('parallel')
test('right glass shows the roadside grate descending before countersteer',()=>{
  const g=mirror(b.study.view)
  const seen=i=>reflectedGoal(b,b.frames[i],g)
  const i=b.study.preferred
  assert.equal(shotFor(b.frames[i]),'right')
  assert.ok(seen(i-12).v<seen(i).v&&seen(i).v<seen(i+12).v)
  assert.ok(seen(i).u>.1&&seen(i).u<.8)
  assert.ok(b.eventIndex.turn>i)
  assert.equal(shotFor(b.frames[b.eventIndex.look]),'wheel')
  assert.ok(b.frames[b.eventIndex.unwind].wheel>500)
  assert.ok(b.frames.slice(b.eventIndex.look,b.eventIndex.turn).every(f=>Math.abs(f.wheel)<.001&&f.speed<0))
  assert.equal(seen(0),null)
})
test('parallel parking reverses into the bay then moves forward only after a full stop',()=>{
  const hold=b.eventIndex.hold
  assert.equal(b.contact,null)
  for(const [id,v] of [['ahead',.193475],['behind',.605],['edge',.246023]])
    assert.ok(Math.abs(b.min[id].d-v)<.001)
  // Countersteering briefly brings the outside shoulder of the front
  // tyre closer than the rear one. In the late turn the rear touches first.
  assert.equal(b.min.edge.wheel,1)
  assert.equal(cache.read({variant:2}).contact.wheel,3)
  assert.equal(shotFor(b.frames[b.min.ahead.i]),'front')
  const f=b.frames.at(-1)
  assert.ok(b.frames[hold+10].speed===0&&b.frames[b.eventIndex.trim+10].speed>0)
  assert.ok(Math.abs(f.yaw)<.00001&&Math.abs(f.z-1.29)<.00001&&Math.abs(f.x-1.26)<.00001)
  assert.equal(f.gear,'P')
})
test('only the slanted straight changes between alternatives and each freezes at its own limit',()=>{
  for(const [variant,id,sign,what] of [[1,'ahead',-1,'外接框'],[2,'edge',1,'右后轮']]){
    const c=cache.read({variant})
    assert.deepEqual(c.start,b.start)
    const at=run=>run.drive(run.events.find(e=>e.id==='turn').t).at
    assert.ok(Math.abs(at(b)-at(c)-sign*.60)<.00001)
    assert.equal(c.contact.id,id)
    assert.ok(warning(c.contact).startsWith(what))
    assert.ok(c.min[id].d<.000001)
    assert.equal(c.frames.at(-1).s,c.contact.s)
    assert.equal(align(b,c,b.last),c.contact.i)
  }
})
