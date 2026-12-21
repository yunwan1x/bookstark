import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCity} from '../src/scenes/city/city-sim.js'
import {LEN,edge,far,list,pairs,pose,stages} from '../src/scenes/city/route.js'
import {start,step,requestLane,actorState,cleared,bridgeFree,secondClear,moment} from '../src/scenes/city/drive.js'
import {opens} from '../src/scenes/city/platoon.js'
import {vehicleStream} from '../src/scenes/city/flow.js'
import {busTime} from '../src/scenes/city/book.js'
import {fleet} from '../src/vehicles/fleet.js'

const car=fleet.find(c=>c.id==='sealdmi')
const keys=list.map(it=>it.key)
test('city route has one continuous path through 16 sign and 16 marking encounters',()=>{
  assert.equal(keys.length,32)
  assert.equal(list.filter(it=>it.sign).length,16)
  assert.equal(new Set(keys).size,32)
  assert.deepEqual([...pairs.flat()].sort(),[...keys].sort())
  assert.deepEqual(stages.map(st=>list.filter(it=>it.stage===st.i).length),[6,7,3,6,6,4])
  let p=pose(0)
  for(let s=.5;s<=LEN;s+=.5){
    const v=pose(s)
    assert.ok(Math.abs(Math.hypot(p.x-v.x,p.z-v.z)-.5)<.00012)
    assert.ok(Math.abs(v.yaw-p.yaw)<.006)
    assert.ok(Math.abs(v.y-p.y)<.05)
    p=v
  }
})

test('all 32 demonstrations stop and yield for their own conflicts and reach the pickup bay',()=>{
  let blocked=false
  for(let seed=0;seed<32;seed++){
    const q=start(seed,true),seen=[]
    for(let i=0;!q.finish&&i<57000;i++){
      const s=q.s,visited=q.visited
      step(q)
      assert.ok(q.s>=s&&q.s-s<26/60)
      assert.ok(q.off+car.w*.5<=edge(q.s)&&q.off-car.w*.5>=far(q.s))
      if(visited<q.visited)seen.push(...keys.slice(visited,q.visited))
      if(s<515&&q.s>=515)assert.ok(q.stopped&&!actorState(q).stopWait)
      if(s<805&&q.s>=805)assert.ok(!q.crossing||moment(q,'ped')>8.94)
      if(s<1340&&q.s>=1340)assert.ok(cleared(q)&&opens(q,'queue'))
      if(s<1740&&q.s>=1740)assert.ok(!q.leftOnly||q.to===1&&q.elapsed>2.6)
      if(s<1844&&q.s>=1844)assert.ok(opens(q,'centre'))
      if(s<3930&&q.s>=3930)assert.equal(q.to,1)
      if(s<4775&&q.s>=4775&&q.passConflict)assert.ok(actorState(q).passCar<4750&&q.off>2.4)
      if(s<4955&&q.s>=4955)assert.ok(bridgeFree(q))
      if(s<5355&&q.s>=5355)assert.ok(secondClear(q))
      if(s<6030&&q.s>=6030)assert.ok(opens(q,'home'))
      if(!q.v&&q.s>1325&&q.s<1340&&opens(q,'queue')&&!cleared(q))blocked=true
    }
    assert.ok(q.finish&&q.off>=2.1&&q.v===0,'arrival for seed '+seed)
    assert.deepEqual(seen,keys)
    assert.equal(q.notices,0,'seed '+seed)
    assert.equal(q.protect,0)
  }
  assert.ok(blocked,'a green light with a blocked exit is not permission to enter the yellow box')
})

test('lane selection uses the current bus timetable and the side of each line',()=>{
  for(const [s,to,side,id] of [
    [105,0,1,'禁止驶入'],[245,0,0,'禁止通行'],[349,0,1,'直行指示'],[1100,0,1,'专用时段'],
    [1510,1,0,'白色虚实线'],[1760,0,1,'临近路口'],[1475,0,1,'右侧间距不足'],
    [2028,0,0,'潮汐车道'],[3132,1,1,'紧急停车带'],[3956,1,0,'导流线'],[4642,0,0,'黄色虚实线']
  ]){
    const q=Object.assign(start(),{s,to,from:to,lane:to,v:9,sideOffset:0})
    requestLane(q,side)
    assert.equal(q.events[0]?.id,id)
    assert.equal(q.to,to)
    assert.equal(q.notices,1)
  }
  const outside=Object.assign(start(4),{s:1100,v:9})
  assert.equal(busTime(outside),'16:35')
  assert.equal(busTime(start()),'17:35')
  requestLane(outside,1)
  assert.equal(outside.to,1)
  const pullout=Object.assign(start(),{s:4723,v:5})
  requestLane(pullout,1)
  assert.ok(pullout.passBay&&!pullout.notices)
})

test('driver inputs take over a demonstration, automatic braking and kerb stops are recorded',()=>{
  const sim=createCity(car)
  sim.setMode('auto')
  sim.rate=8
  sim.tick(.45)
  assert.ok(sim.ego.v>0)
  sim.setInput({brake:true})
  assert.equal(sim.mode,'assist')
  assert.equal(sim.rate,1)
  sim.setInput({angle:70,gas:true})
  sim.tick(.25)
  assert.equal(sim.mode,'manual')
  assert.ok(sim.ego.wheel>0)
  sim.reset()
  assert.equal(sim.ego.s,0)
  assert.equal(sim.ego.v,0)
  const q=Object.assign(start(),{gas:true})
  for(let i=0;!q.finish&&i<50000;i++)step(q)
  assert.ok(q.finish&&q.protect>0)
  for(const id of ['stopSign','green','speed','meet'])assert.ok(q.events.some(e=>e.id===id&&!e.ok))
  const stopped=Object.assign(start(),{s:5850})
  for(let i=0;i<120;i++)step(stopped)
  assert.ok(stopped.events.some(e=>e.id==='kerb'&&!e.ok))
})

test('rewind restores queues and traffic identities, including across the expressway merge',()=>{
  const sim=createCity(car,8)
  const visit=s=>{
    sim.setMode('auto')
    while(sim.city.s<s&&sim.time<950)sim.tick(.5)
    assert.ok(sim.ego.s>=s)
  }
  visit(2020)
  assert.ok(sim.city.expressArrivals)
  sim.retry({s:1750})
  assert.equal(sim.mode,'assist')
  assert.ok(sim.city.s<=1670&&!sim.city.merged)
  assert.equal(sim.city.platoon.length,12)
  const snapshot=()=>vehicleStream(sim.city).map(c=>[c.id,c.s,c.offset,c.v])
  const old=snapshot()
  visit(2140)
  sim.retry({s:1750})
  assert.deepEqual(snapshot(),old)
  const time=sim.time
  sim.retry()
  assert.ok(time-sim.time>=8&&time-sim.time<=8.51)
  sim.reset(32)
  assert.equal(sim.city.seed,0)
  assert.equal(sim.city.visited,0)
})
