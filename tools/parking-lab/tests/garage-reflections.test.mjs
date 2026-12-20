import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from '../../../static/vendor/three/0.185.1/three.module.min.js'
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

test('side mirrors reuse only a valid target and matching optics, lights, wheels and swept steering visibility',()=>{
  const {cache,rt,state,frame}=fixture()
  state.roll=[0,0,0,0]
  const g={w:.18,h:.12,radius:1.3,center:new Vector3(),eye:new Vector3(),n:new Vector3(1,0,0),
    right:new Vector3(0,0,1),up:new Vector3(0,1,0)}
  const counts=[0,0,0]
  function draw(){
    frame()
    for(const i of [0,2])cache.side(i,{...g},rt,state,()=>{counts[i]++;return i===0})
    return [counts[0],counts[2]]
  }
  assert.deepEqual(draw(),[1,1])
  state.wheel=150
  assert.deepEqual(draw(),[1,2])
  assert.deepEqual(draw(),[1,2])
  for(const update of [()=>state.roll[3]++,()=>state.indicatorBits=1,()=>state.wiperStroke=.4,()=>state.braking=true,
    ()=>state.pose.x++,()=>rt.width++,()=>g.radius=0,()=>g.eye=new Vector3(.03,0,0),
    ()=>g.center=new Vector3(.02,0,0),()=>g.n=new Vector3(.94,.2,0),()=>cache.reset()]){
    const [a,b]=draw();update()
    assert.deepEqual(draw(),[a+1,b+1])
  }
  const [a,b]=draw()
  cache.invalidateSide(2)
  assert.deepEqual(draw(),[a,b+1])
  cache.invalidateSide(0)
  assert.throws(()=>cache.side(0,g,rt,state,()=>{throw Error('failed')}),/failed/)
  assert.deepEqual(draw(),[a+1,b+1])
})

test('fixed rear feed never retains a previous path, disposed attachment or old light state',()=>{
  const {cache,state,frame,rt}=fixture()
  let n=0
  function rear(guides=false){
    frame()
    cache.rear(rt,guides,()=>n++)
    return n
  }
  assert.equal(rear(),1)
  state.wheel=38
  assert.equal(rear(),1)
  assert.equal(rear(true),2)
  assert.equal(rear(true),3)
  assert.equal(rear(),4)
  assert.equal(rear(),4)
  cache.invalidateRear();assert.equal(rear(),5)
  state.braking=true;assert.equal(rear(),6)
  state.pose.z-=.0001;assert.equal(rear(),7)
  cache.reset();assert.equal(rear(),8)
})

test('a rejected or failed floor capture is retried before reuse',()=>{
  const {cache,eye,reflection,frame}=fixture()
  eye.position.y=5
  cache.floor(eye,reflection,()=>{})
  assert.equal(reflection.uniforms.planar.value,0)
  assert.throws(()=>cache.floor(eye,reflection,()=>{throw Error('test')}),/test/)
  assert.equal(frame().floor,2)
})
