import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {createState,nearest} from '../src/physics/motor.js'
import {freeLayout} from '../src/scenes/free/journey.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const resolved=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)resolved.format='module'
  return resolved
}})
const {walkSpace}=await import('../src/walk/space.js')
const {walkMotion}=await import('../src/walk/motion.js')
hooks.deregister()

const car=fleet.find(c=>c.id==='sealdmi')
const start=()=>freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:24})})

test('a driver leaving either B2 or the gate walks the entire grade without a phantom wall',()=>{
  for(const fromB2 of [true,false]){
    const layout=start(),state=createState(layout,car),ramp=layout.net.get('ramp')
    if(!fromB2)state.pose=ramp.pose(70,1.7)
    layout.advance(state,0)
    const space=walkSpace({layout,car,state}),person={...space.exit().door}
    space.move(person,0,-1.7-person.z)
    assert.ok(Math.abs(person.z+1.7)<.001)
    for(let i=0;i<=70;i++){
      const x=fromB2?23+i:93-i
      space.move(person,x-person.x,0)
      assert.ok(Math.abs(person.x-x)<.001)
      assert.ok(Math.abs(person.y-ramp.pose(x-23).y)<.001)
    }
  }
})

test('bridge decks have no walkable sidewalk beyond the river railing',()=>{
  const layout=start(),state=createState(layout,car)
  layout.advance(state,0)
  const space=walkSpace({layout,car,state})
  for(const id of ['home','south','bridge','old']){
    const road=layout.net.get(id),deck=road.stretches.filter(seg=>seg.bridge)
    assert.ok(deck.length)
    for(const {m} of deck)for(const side of [-1,1]){
      const width=road.edge(m,side)
      const water=road.pose(m,side*(width+1.67)),lane=road.pose(m,side*(width-1.1))
      assert.ok(!space.open(water.x,water.z),id+' water at '+m)
      assert.ok(space.open(lane.x,lane.z),id+' road at '+m)
    }
  }
})

test('the sidewalk stops at the bridge approach and a driver on foot can return through the same door',()=>{
  const layout=start(),state=createState(layout,car),road=layout.net.get('home')
  state.pose=road.pose(117,2.5)
  layout.advance(state,0)
  assert.ok(nearest(state.pose,layout,car)>0)
  const space=walkSpace({layout,car,state}),out=space.exit(1)
  assert.ok(out)
  const q=walkMotion(space,out,car)
  const tick=()=>{layout.advance(state,.04,q.person);q.advance(.04)}
  for(let i=0;i<80&&q.phase==='out';i++)tick()
  assert.equal(q.phase,'walk')
  for(const s of [117,216]){
    const p=road.pose(s,7.35)
    space.move(q.person,p.x-q.person.x,p.z-q.person.z)
  }
  const edge=road.stretches.find(seg=>seg.bridge).s
  const at=layout.net.nearest(q.person.x,q.person.z,q.person.y)
  assert.ok(at.s>edge-.5&&at.s<edge-.28)
  assert.ok(space.open(q.person.x,q.person.z))
  q.back()
  assert.ok(q.trail)
  for(let i=0;i<300&&q.phase!=='done';i++){
    tick()
    assert.notEqual(q.phase,'return','no quick return through obstacles')
  }
  assert.equal(q.phase,'done')
  assert.equal(q.person.x,out.door.x)
  assert.equal(q.person.z,out.door.z)
})

test('distant parking refresh never fills a space around a walker or the vehicle left behind',()=>{
  for(const onFoot of [true,false]){
    const layout=start(),state=createState(layout,car)
    layout.advance(state,0)
    const bay=layout.net.bays.find(b=>b.key==='mallLot-1-0')
    assert.ok(!bay.busy&&!bay.reserved)
    const p={x:bay.x,z:bay.z,y:bay.y,yaw:bay.yaw}
    assert.ok(Math.hypot(state.pose.x-p.x,state.pose.z-p.z)>340)
    if(!onFoot)layout.session.parkedBody={...p,w:car.w,l:car.l,h:car.h}
    layout.session.time=67
    layout.advance(state,.25,onFoot?p:null)
    assert.equal(bay.busy,false)
    if(onFoot)assert.ok(walkSpace({layout,car,state}).open(p.x,p.z))
    layout.session.parkedBody=null
    layout.advance(state,.25)
    assert.equal(bay.busy,true,'the deferred refresh runs once the bay is clear and out of view')
  }
})
