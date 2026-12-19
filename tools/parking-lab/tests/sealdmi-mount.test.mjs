import test from 'node:test'
import assert from 'node:assert/strict'
import {Float32BufferAttribute} from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {dmiMount} from '../src/vehicles/sealdmi.js'

function fixture(skins,points){
  const plane=z=>[0,.25,z,1,.25,z,0,.75,z]
  const pos=new Float32BufferAttribute([...skins.flatMap(([z])=>plane(z)),
    ...points.flatMap(([x,y,z])=>[x,y,z])],3)
  const materials=skins.flatMap(([,part])=>[part,part,part])
  const first=materials.length
  const mounts=points.flatMap(([, , ,depth,theta],i)=>[first+i,depth,theta])
  const words=new Uint32Array(pos.array.buffer)
  const point=i=>[...words.slice((first+i)*3,(first+i+1)*3)]
  return {pos,materials,first,mounts,words,point}
}

test('DM-i trim casts preserve exact painted skin, signed sides, and mount precision',()=>{
  const {pos,materials,first,mounts,words,point}=fixture(
    [[2,1],[2.035,1],[2.12,1],[2.065,7],[-2,1],[-2.02,1],[-2.2,1]],
    [[.2,.4,1.93,.017235938,.65],[.2,.4,1.96,.017,0],[.2,.4,-1.96,.017,0],
      [-.2,.4,1.96,.013,.65],[.2,.8,-1.96,.017,0],[-0,.4,-1.96,.017,-0],
      [.96,.7,1.96,.017,0]])
  const skin=words.slice(0,first*3)
  dmiMount(pos,materials,[0,first],mounts)
  assert.deepEqual(words.slice(0,first*3),skin)
  // Float32 corner storage must not imply rounding the intermediate cast.
  assert.deepEqual(point(0),[0x3e86fc84,0x3ecccccd,0x4000e0cf])
  // Pick the furthest valid paint (not nearest, non-paint, or outside the range).
  assert.deepEqual(point(1),[0x3e4ccccd,0x3ecccccd,0x400353f8])
  assert.deepEqual(point(2),[0x3e4ccccd,0x3ecccccd,0xc0025e35])
  assert.deepEqual(point(3),[0xbe879eb8,0x3ecccccd,0x4002e700])
  // Missing Y bucket, signed zero, and triangle-edge rejection respectively.
  assert.deepEqual(point(4),[0x3e4ccccd,0x3f4ccccd,0xbffd0e56])
  assert.deepEqual(point(5),[0x80000000,0x3ecccccd,0xc0025e35])
  assert.deepEqual(point(6),[0x3f75c28f,0x3f333333,0x3ffd0e56])
})

test('DM-i mount indices are processed in order with individual depth and angle',()=>{
  const {pos,materials,first,mounts,point}=fixture([[2,1],[2.035,1]],
    [[.2,.4,1.96,.013,.65],[.2,.4,1.96,.023,.65],[.2,.4,1.96,.013,.65]])
  mounts.push(first,.023,-.7,first,.027,.631)
  dmiMount(pos,materials,[0,first],mounts)
  assert.deepEqual(point(0),[0x3e861247,0x3ecccccd,0x4003a2a0])
  assert.deepEqual(point(1),[0x3e8ab7f3,0x3ecccccd,0x4003696e])
  assert.deepEqual(point(2),[0x3e879eb8,0x3ecccccd,0x4002e700])
})
