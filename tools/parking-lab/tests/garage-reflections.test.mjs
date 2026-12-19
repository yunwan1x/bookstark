import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {garageReflections} from '../src/rendering/garage-reflections.js'

function fixture(){
  const cache=garageReflections(),eye=new PerspectiveCamera(),centre=new PerspectiveCamera()
  const state={pose:{x:1,z:2,yaw:3},gear:'P',wheel:0,braking:false,readingLights:0,wiperStroke:0}
  const rt={width:720,height:170},planar={value:0},reflection={uniforms:{planar}}
  const cells={beams:0,fog:false,target:false,w:1280,h:720}
  const draws={hood:0,floor:0,mirror:0}
  function frame(still=true){
    const {beams,fog,target,w,h}=cells
    if(still)cache.begin(state,beams,fog,target,w,h)
    else cache.reset()
    cache.mirror(centre,rt,state,()=>draws.mirror++)
    cache.hood(()=>draws.hood++)
    cache.floor(eye,reflection,()=>{planar.value=1;draws.floor++})
    assert.equal(planar.value,1,'a reused reflection must still be bound for this pass')
    planar.value=0
    return {...draws}
  }
  frame();frame()
  return {cache,state,cells,rt,eye,centre,reflection,frame}
}

test('stationary steering reuses static captures, independently of driver and mirror camera changes',()=>{
  const {frame,state,eye,centre,cache,rt}=fixture()
  state.wheel=230
  assert.deepEqual(frame(),{hood:1,floor:1,mirror:2})
  eye.rotation.y=.3
  assert.deepEqual(frame(),{hood:1,floor:2,mirror:2})
  eye.position.y=.05
  assert.equal(frame().floor,3)
  eye.fov++;eye.updateProjectionMatrix()
  assert.equal(frame().floor,4)
  centre.projectionMatrix.elements[8]+=.1
  assert.equal(frame().mirror,3)
  centre.position.x+=.001
  assert.equal(frame().mirror,4)
  rt.width++
  assert.equal(frame().mirror,5)
  cache.invalidateMirror()
  assert.equal(frame().mirror,6)
  state.readingLights=2
  assert.equal(frame().mirror,7)
  state.wiperStroke=.23
  assert.deepEqual(frame(),{hood:1,floor:4,mirror:8})
})

test('lighting, gear, markers, viewport and pose invalidate the indoor captures even at zero speed',()=>{
  const {frame,state,cells}=fixture()
  let n=1
  for(const [obj,changes] of [[state.pose,{x:2,z:3,yaw:4,y:.01,gradeAngle:.02,bankAngle:.03}],
    [state,{gear:'R',braking:true}],[cells,{beams:1,fog:true,target:true,w:1024,h:768}]]){
    for(const [key,value] of Object.entries(changes)){
      obj[key]=value;n++
      assert.deepEqual(frame(),{hood:n,floor:n,mirror:2*n-1},key)
      frame()
      assert.deepEqual(frame(),{hood:n,floor:n,mirror:2*n},key)
    }
  }
  for(const still of [false,false,true]){
    n++
    assert.equal(frame(still).floor,n)
  }
})

test('a rejected or failed floor capture is retried before reuse',()=>{
  const {cache,eye,reflection,frame}=fixture()
  eye.position.y=5
  cache.floor(eye,reflection,()=>{})
  assert.equal(reflection.uniforms.planar.value,0)
  assert.throws(()=>cache.floor(eye,reflection,()=>{throw Error('test')}),/test/)
  assert.equal(frame().floor,2)
})
