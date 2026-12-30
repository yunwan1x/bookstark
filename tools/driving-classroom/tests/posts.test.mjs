import assert from 'node:assert/strict'
import test from 'node:test'
import {openCourse} from '../src/courses/catalog.js'
import {align} from '../src/model/drive.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'
import {shotFor} from '../src/scene/cameras.js'
import {voice} from '../src/courses/posts-voice.js'
import {wheelAt} from '../src/ui/readout.js'
import {FPS} from '../src/model/vehicle.js'
const {record:run,cache}=openCourse('posts')
test('right mirror exercise shows the foot, then the pillar passes out of view',()=>{
  const g=mirror('right')
  const cue=reflectedGoal(run,run.frames[run.study.preferred],g)
  assert.ok(cue.u>.1&&cue.u<.4&&cue.v>.1&&cue.v<.4)
  assert.equal(reflectedGoal(run,run.frames.at(-1),g),null)
  assert.equal(shotFor(run.frames[run.study.preferred]),'right')
})
test('show the correction until centered and ask only after both rear corners clear the posts',()=>{
  const i=run.eventIndex.straight
  assert.equal(shotFor(run.frames[i]),'wheel')
  assert.ok(Math.abs(run.frames[i].wheel)<.0001)
  const o=run.objects.find(o=>o.id==='gateR')
  const start=run.frames[run.study.loop[0]]
  assert.ok(start.z+run.car.rear>o.z+o.l/2)
  assert.ok(run.study.loop[0]<run.min.gateR.i&&run.study.loop[1]>run.min.gateR.i)
})
test('straight uncorrected and overcorrected entries touch opposite mirror housings while the doors clear',()=>{
  assert.equal(run.last,30*FPS)
  assert.equal(run.contact,null)
  assert.ok(Math.abs(run.min.gateR.d-.11616)<.001&&Math.abs(run.min.gateL.d-.12624)<.001)
  assert.ok(Math.abs(run.frames.at(-1).x)<.001)
  for(const [variant,id] of [[1,'gateR'],[2,'gateL']]){
    const route=cache.read({variant})
    const hit=route.contact
    assert.deepEqual(route.start,run.start)
    assert.equal(hit.id,id)
    assert.equal(hit.part,variant===1?'右外镜':'左外镜')
    assert.ok(route.min[id].d<1e-6&&route.min[id].body>.1)
    assert.equal(route.frames.at(-1).s,hit.s)
    assert.equal(align(run,route,run.last),hit.i)
  }
})

test('both steering peaks hand the narration to the new action on the next source sample',()=>{
  const {unwind,counter,recentre,straight,watch}=run.eventIndex
  const {frames}=run
  assert.equal(unwind,334)
  assert.equal(counter,380)
  assert.equal(recentre,428)
  assert.deepEqual([426,427,428].map(i=>wheelAt(frames,i).action),['向右转动','向右转动','向左回正'])
  assert.equal(straight,474)
  assert.equal(shotFor(frames[watch]),'backup')
  assert.equal(shotFor(frames[watch-1]),'front')
  assert.ok(frames[counter-1].wheel<0&&frames[counter].wheel>0)
  assert.ok(Math.abs(frames[counter].yaw*180/Math.PI)>5.9)
  assert.ok(Math.abs(frames[straight].yaw)<.0001)
  for(const [start,end,sign] of [[run.eventIndex.turn+1,unwind,-1],[unwind,recentre,1],[recentre,straight,-1]]){
    for(let i=start;i<end;i++){
      assert.ok((frames[i].wheel-frames[i-1].wheel)*sign>0,'wrong action at '+i)
      const cues=voice.filter(([a,b])=>i/FPS>=a&&i/FPS<b)
      assert.equal(cues.length,1)
      assert.match(cues[0][2],sign>0?/右/:/左/)
    }
  }
})
