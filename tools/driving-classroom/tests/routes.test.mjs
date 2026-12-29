import assert from 'node:assert/strict'
import test from 'node:test'
import {routes} from '../src/model/routes.js'
import {bay,prepareBay} from '../src/courses/bay.js'

test('start, resume, discard and finish use one computation per distinct route',()=>{
  const pending=[],calls=[]
  function* partial({d}){calls.push(d);for(let i=0;i<120;i++)yield;return {d}}
  const plan=routes(partial,({d})=>d,{enqueue:f=>pending.push(f),limit:3})
  plan.warm([{d:3},{d:4}])
  plan.warm([{d:3},{d:7}])
  assert.equal(pending.length,1)
  const first=plan.read({d:3})
  while(pending.length)pending.shift()({timeRemaining:()=>0})
  assert.deepEqual(calls,[3,7])
  assert.equal(plan.read({d:3,eye:45}),first)
  assert.equal(plan.read({d:7}).d,7)
  plan.warm([{d:8}]);plan.clear()
  pending.shift()({timeRemaining:()=>20})
  assert.notEqual(plan.read({d:3}),first)
  assert.deepEqual(calls,[3,7,3])
})
test('recompute the selected motion, keep a changed eye on the same trajectory',()=>{
  const queue=[],frames=routes(prepareBay,p=>[p.shift||0,p.startX||0,p.startZ||0].join('/'),{enqueue:f=>queue.push(f)})
  const spec={startZ:.03,startX:-.11,shift:-.3}
  frames.warm([spec,{...spec,shift:.3}])
  queue.shift()({timeRemaining:()=>1})
  const route=frames.read(spec)
  assert.equal(route,frames.read({...spec,eye:.4}))
  assert.deepEqual(route.frames,bay(spec).frames)
  assert.notEqual(route,frames.read({...spec,shift:.31}))
  while(queue.length)queue.shift()({timeRemaining:()=>2})
  assert.deepEqual(frames.read({...spec,shift:.3}).frames,bay({...spec,shift:.3}).frames)
})
