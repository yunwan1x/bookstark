import test from 'node:test'
import assert from 'node:assert/strict'
import {firstContact} from '../src/physics/sweep.js'

const box=(x,z,w,l)=>({x,z,w,l,yaw:0})
const straight={x:0,z:0,vx:1,vz:0,k:0}

test('analytical edge sweep preserves signed zero and clamps only within the original horizon tolerance',()=>{
  const a=box(-.5,0,1,1)
  assert.ok(Object.is(firstContact(a,box(.5,0,1,1),straight,1),-0))
  const b=box(1,0,1,1),edge=.5,limit=edge-5e-13
  assert.equal(firstContact(a,b,straight,edge),edge)
  assert.equal(firstContact(a,b,straight,limit),limit)
  assert.equal(firstContact(a,b,straight,edge-2e-12),Infinity)
})

test('a polygon edge still finds the same first root after a repeated vertex',()=>{
  const a=box(0,0,2,2),b=box(2.5,0,1,4)
  const outline=[{x:2,z:-2},{x:2,z:-2},{x:3,z:-2},{x:3,z:2},{x:2,z:2}]
  assert.equal(firstContact(a,b,straight,2),1)
  assert.equal(firstContact(a,{...b,outline},straight,2),1)
  assert.equal(firstContact(a,{...b,outline:outline.slice().reverse()},straight,2),1)
})

test('the rotating tangent double root is retained for both turns',()=>{
  const t=Math.PI/2,b=box(1.5,0,1,1)
  for(const k of [-1,1]){
    const a=box(0,-k,0,0),m={x:0,z:0,vx:0,vz:0,k}
    assert.equal(firstContact(a,b,m,2),t)
    assert.equal(firstContact(a,b,m,t-5e-13),t-5e-13)
    assert.equal(firstContact(a,b,m,t-2e-12),Infinity)
  }
})
