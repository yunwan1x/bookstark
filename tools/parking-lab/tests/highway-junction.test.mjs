import test from 'node:test'
import assert from 'node:assert/strict'
import {createHighway,roadPose,wheelAngle} from '../src/scenes/highway/highway-sim.js'
import {driverCars} from '../src/controls/drivers.js'
import {firstExit,interval,approach,departure,atAxis,auxiliary,bridge,crossAt,deck,join,
  turnStart,turnEnd,mergeEnd,junctionNetwork,guidance,designs,blend} from '../src/scenes/highway/highway-junction.js'

const run=car=>createHighway(car,{interchanges:true})
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)

test('the ramp clears the crossing, climbs continuously and joins westbound traffic tangentially',()=>{
  const upper=atAxis(crossAt,'west'),lower=atAxis(bridge,'main')
  assert.equal(distance(upper,lower),deck)
  assert.equal(upper.y,deck)
  const point=d=>atAxis(d,'loop',auxiliary)
  assert.equal(point(bridge).y,0)
  assert.deepEqual(point(0),atAxis(0,'main',auxiliary))
  assert.deepEqual(point(join),atAxis(join,'west',auxiliary))
  assert.equal(point(turnEnd).yaw-point(turnStart).yaw,1.5*Math.PI)
  for(let i=1;i<=join;i++){
    const p=point(i-1),q=point(i)
    assert.ok(Math.abs(distance(p,q)-1)<.011)
    assert.ok(q.y-p.y>=0&&q.y-p.y<.04)
    assert.ok(Math.abs(p.yaw-q.yaw)<.014)
  }
})

test('pavement position, bank and bearing stay continuous at both tile seams, including successive turns',()=>{
  const n=junctionNetwork(roadPose)
  for(const id of [0,1,2,3]){
    const s=firstExit+id*interval
    n.advance({s:s-approach,offset:0})
    n.advance({s,offset:id===1?0:7.5})
    for(const u of [s-approach,s,s+join,s+departure]){
      for(const x of [-3.75,0,7.5]){
        const a=n.point(u-.001,x),b=n.point(u+.001,x)
        assert.ok(distance(a,b)<.0024)
        assert.ok(Math.abs(a.yaw-b.yaw)<.0001)
        assert.ok(Math.abs(a.crossSlope-b.crossSlope)<.0001)
      }
    }
    const before=n.point(s+3000)
    n.advance({s:s+3000,offset:0})
    assert.deepEqual(n.point(s+3000),before)
  }
})

for(const car of driverCars)test(car.id+' follows the loop, slows for the bend and merges without contacts',()=>{
  const sim=run(car),{ego:e,network:n}=sim
  let split=false,curve=false,merge=false,diverted=false,deckTraffic=false
  for(let t=0;t<260&&n.route===0;t+=.2){
    sim.tick(.2)
    const d=e.s-firstExit
    if(d>20&&d<100){
      split=n.current.chosen&&e.lane===2
      diverted||=sim.traffic.some(v=>v.lane===2)
      deckTraffic||=n.crossing.some(v=>v.y>8)
    }
    if(d>turnStart+50&&d<turnEnd-50){
      curve=true
      assert.ok(Math.abs(e.v*3.6-40)<.6)
      assert.ok(Math.abs(e.offset-auxiliary)<.2)
      assert.match(guidance(sim),/40/)
    }
    if(d>join&&d<mergeEnd&&e.signal===-1)merge=true
    assert.ok(Number.isFinite(e.yaw+e.x+e.y+e.z+e.wheel))
    assert.ok(Math.abs(e.lateralAcceleration)<3)
  }
  assert.deepEqual([split,curve,merge,diverted,deckTraffic],[true,true,true,true,true])
  assert.equal(n.route,1)
  assert.equal(sim.contactCount,0)
})

test('through selection applies to one junction and leaves the next exit available',()=>{
  const sim=run(driverCars[1])
  sim.network.choose(true)
  sim.tick(95)
  assert.equal(sim.network.current.chosen,false)
  assert.ok(sim.ego.lane<2)
  sim.tick(695)
  assert.equal(sim.network.route,1)
  assert.equal(sim.contactCount,0)
})

for(const mode of ['manual','assist'])test(mode+' uses actual position across the split and permits pilot takeover',()=>{
  const sim=run(driverCars[0])
  while(sim.ego.s<firstExit-20)sim.tick(.1)
  sim.setMode(mode)
  sim.network.choose(true)
  sim.tick(1.2)
  assert.equal(sim.network.current.chosen,true)
  assert.equal(sim.ego.lane,2)
  assert.ok(Math.abs(sim.ego.offset-auxiliary)<.2)
  sim.setMode('auto')
  sim.tick(150)
  assert.equal(sim.network.route,1)
  assert.equal(sim.contactCount,0)
})

test('late pilot takeover on the exit lane respects the physical split despite earlier through selection',()=>{
  const car=driverCars[0],sim=run(car),{ego:e,network:n}=sim
  n.choose(true)
  while(e.s<firstExit-440)sim.tick(.1)
  const x=e.offset
  while(e.s<firstExit-35){
    const d=e.s-firstExit,heading=e.pathYaw-n.heading(e.s)
    const path=x+(3.75-x)*blend((d+440)/145)+3.75*blend((d+280)/168)
    sim.setInput({angle:wheelAngle(car,(path-e.offset)*.003-.115*heading)})
    sim.tick(1/30)
  }
  assert.ok(Math.abs(e.offset-auxiliary)<.1&&n.through&&sim.mode==='assist')
  assert.equal(sim.contactCount,0)
  sim.setMode('auto')
  for(let i=0;i<400;i++){
    sim.tick(1/30)
    assert.equal(e.signal,0)
    assert.ok(Math.abs(e.offset-auxiliary)<.2)
  }
  assert.ok(n.current.chosen&&!n.through)
  assert.equal(sim.contactCount,0)
})

test('faster mainline traffic can finish passing without bringing the acceleration lane to a halt',()=>{
  const sim=run(driverCars[0])
  sim.setSpeed(95)
  let seed=7126,min=Infinity
  while(sim.time<200){
    seed=seed*16807%2147483647
    sim.tick(.015+seed/2147483647*.032)
    const d=sim.ego.s-firstExit
    if(d>=turnEnd&&d<=mergeEnd)min=Math.min(min,sim.ego.v*3.6)
  }
  assert.ok(min>36&&min<42)
  assert.ok(sim.ego.s>firstExit+mergeEnd)
  assert.equal(sim.contactCount,0)
})

test('each interchange has continuous alignment, grade, bank and its own exit direction',()=>{
  const net=junctionNetwork(roadPose)
  for(const [index,design] of designs.entries()){
    const s=firstExit+index*interval
    net.advance({s:s-1600,offset:0})
    assert.equal(net.current.design,design)
    net.advance({s,offset:auxiliary})
    let p=net.point(s,auxiliary),top=0
    for(let d=1;d<=join+1;d++){
      const q=net.point(s+d,auxiliary)
      assert.ok(distance(p,q)>.999&&distance(p,q)<1.012)
      assert.ok(Math.abs(q.y-p.y)<.057)
      assert.ok(Math.abs(q.yaw-p.yaw)<.014)
      assert.ok(Math.abs(q.crossSlope-p.crossSlope)<.004)
      p=q
      top=Math.max(top,atAxis(d,'loop',auxiliary,design).y)
    }
    const exit=atAxis(join,'loop',auxiliary,design)
    assert.deepEqual(exit,atAxis(join,'west',auxiliary,design))
    assert.ok(Math.abs(Math.sin(exit.yaw)-[ -1,1,-1,-1 ][index])<1e-6)
    assert.ok(Math.abs(top-[9,12,18,18][index])<.01)
    net.advance({s:s+mergeEnd+5,offset:3.75})
    assert.equal(net.route,(index+1)%designs.length)
    net.advance({s:s+3000,offset:0})
  }
})

for(const design of designs)test(design.id+' handles its own speed limit and mainline traffic',()=>{
  const sim=run(driverCars[2])
  assert.equal(sim.network.select(design.id),true)
  sim.setSpeed(120)
  let topTraffic=false,bend=false
  for(let i=0;i<1000&&sim.ego.s<firstExit+mergeEnd+30;i++){
    sim.tick(.2)
    const d=sim.ego.s-firstExit
    if(d>design.start&&d<turnEnd-20){
      bend=true
      assert.ok(sim.ego.v*3.6<design.limit+1.6)
      assert.match(guidance(sim),new RegExp(design.limit))
      if(sim.network.crossing.some(o=>o.id>=9000))topTraffic=true
    }
  }
  assert.equal(topTraffic,design.id==='stack')
  assert.ok(bend&&sim.network.current.chosen)
  assert.equal(sim.ego.lane,1)
  assert.equal(sim.contactCount,0)
})
