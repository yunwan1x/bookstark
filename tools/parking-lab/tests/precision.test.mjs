import test from 'node:test'
import assert from 'node:assert/strict'
import {createState,step,demoFrames} from '../src/physics/motor.js'
import {cars,makeLayout} from '../src/scenes/garage/layout.js'
import {milestones} from '../src/training/lesson.js'
test('direct degree input moves at 360 deg/s, stops exactly and respects steering stops',()=>{
 for(const c of cars){
  const layout=makeLayout(0,c),s=createState(layout,c)
  step(s,layout,c,{target:180},.25)
  assert.equal(s.wheel,90)
  for(const target of [180,360,-540,432,-37,0]){
    step(s,layout,c,{target},3)
    assert.equal(s.wheel,Math.max(-c.lock,Math.min(c.lock,target)))
    assert.deepEqual(s.pose,layout.start)
  }
 }
})
test('lesson landmarks in order for all scenes, stopped at changes of steering lock',()=>{
 for(const c of cars)for(let i=0;i<5;i++){
  const layout=makeLayout(i,c)
  layout.includeMirrors=true
  const frames=demoFrames(layout,c),stops=milestones(i,frames)
  for(let j=1;j<4;j++)assert.ok(stops[j][0]>stops[j-1][0])
  if(i!==1)assert.equal(frames[stops[2][0]].v,0)
  assert.equal(frames[stops[3][0]].gear,'P')
 }
})
