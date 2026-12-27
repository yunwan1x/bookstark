import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {clearance,corners} from '../src/physics/physics.js'
import {mirrors} from '../src/physics/footprint.js'
import {fleet} from '../src/vehicles/fleet.js'
import {trafficModel,trafficPaint} from '../src/scenes/highway/highway-sim.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets,updateBays} from '../src/scenes/free/streets.js'
import {freeLayout} from '../src/scenes/free/journey.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {parkedEntry}=await import('../src/scenes/free/traffic-view.js')
hooks.deregister()
const streets=seed=>configureStreets(makeNetwork(),seed)

test('沿街车辆和两面后视镜避开行车道、路缘和弯道上的实际车位标线',()=>{
  for(const seed of [0,18,24,33,35,142,203,307,342,482,12345]){
    const net=streets(seed)
    let last
    for(const b of net.bays){
      const {road,car}=b
      if(road.lot)continue
      const bars=[-1,1].map(sign=>({...road.pose(b.s+sign*b.l/2,b.side*(road.width+b.w)/2),w:b.w-.15,l:.11}))
      const kerbs=net.nearby(car.x,car.z).filter(o=>o.kind==='kerb')
      assert.ok(kerbs.length)
      for(const part of [car,...mirrors(car)]){
        for(const p of corners(part)){
          const info=net.nearest(p.x,p.z,car.y)
          assert.equal(info.road,road)
          assert.ok(info.offset*b.side>road.width/2+.09,b.key)
        }
        for(const bar of bars)assert.ok(clearance(part,bar)>.20,b.key)
        for(const edge of kerbs)assert.ok(clearance(part,edge)>.015,b.key)
      }
      if(last?.road===road&&last.side===b.side)assert.ok(clearance(car,last.car)>.50,b.key)
      last=b
    }
  }
})

test('初始和远处换车后仍有不同的街区密度、停放姿态与车漆搭配',()=>{
  const samples=[0,1].map(()=>({pairs:0,paint:0,model:0,shops:[],quay:[]}))
  const offsets=[[],[],[]],away={pose:{x:1e5,z:1e5}}
  for(let seed=0;seed<16;seed++){
    const net=streets(seed)
    for(const [epoch,stats] of samples.entries()){
      updateBays(net,away,epoch*71,seed)
      let last
      for(const b of net.bays){
        const {road,car}=b
        if(road.lot)continue
        if(b.fixed||b.reserved){
          assert.equal(b.busy,b.fixed)
          for(const k of ['x','z','yaw'])assert.equal(car[k],b[k])
        }else{
          if(road.id==='shops'||road.id==='quay')stats[road.id].push(+b.busy)
          if(!epoch&&b.busy){
            const dx=car.x-b.x,dz=car.z-b.z,c=Math.cos(b.yaw),s=Math.sin(b.yaw)
            offsets[0].push(dx*c+dz*s)
            offsets[1].push(dx*s-dz*c)
            offsets[2].push(car.yaw-b.yaw)
          }
        }
        if(!b.busy)continue
        if(last?.road===road&&last.side===b.side&&b.s-last.s<=3*b.l+.01){
          stats.pairs++
          if(car.color===last.car.color)stats.paint++
          if(car.id===last.car.id)stats.model++
        }
        last=b
      }
    }
  }
  const mean=a=>a.reduce((n,x)=>n+x,0)/a.length
  for(const s of samples){
    assert.ok(s.pairs>800&&s.paint/s.pairs<.03&&s.model/s.pairs<.06)
    assert.ok(mean(s.shops)>mean(s.quay)+.15)
  }
  for(const [i,limit] of [.03,.18,.014].entries()){
    const values=offsets[i]
    assert.ok(values.filter(x=>x>limit).length>values.length*.15)
    assert.ok(values.filter(x=>x< -limit).length>values.length*.06)
  }
})

test('旧存档回到路边，训练位两侧保持原车，画面与车辆、步行碰撞查询一致',()=>{
  const net=streets(33),slot=net.bays.find(b=>b.key==='shops-1-3')
  assert.ok(slot.busy)
  const {x,y,z,yaw}=slot,pose={x,y,z,yaw}
  const storage={getItem:()=>JSON.stringify({seed:33,survey:2,pose})}
  const layout=freeLayout(fleet[0],false,[],storage)
  assert.ok(layout.session.restored)
  assert.deepEqual(layout.start,pose)
  const bays=layout.net.bays,ids=new Set()
  assert.equal(bays.find(b=>b.key===slot.key).busy,false)
  assert.deepEqual(bays.filter(b=>b.fixed&&b.busy).map(b=>b.car.id),['m03','b17'])
  assert.ok(bays.find(b=>b.key==='shops-1-9').reserved)
  for(const [index,b] of bays.entries()){
    const {view}=parkedEntry(b)
    assert.equal(view.id,net.bays[index].trafficId)
    assert.equal(trafficModel(view.id).id,b.car.id)
    assert.equal(trafficPaint(view.id),b.car.color)
    for(const k of ['x','y','z','yaw','gradeAngle','w','l','h','wb','track'])assert.equal(view[k],b.car[k])
    for(const walk of [true,false])assert.equal(layout.contacts(view,[],walk).includes(b.car),b.busy)
    ids.add(view.id)
  }
  assert.equal(ids.size,bays.length)
})
