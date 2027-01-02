import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createHighway,trafficModel,freightSize} from '../src/scenes/highway/highway-sim.js'
import {approach,departure,firstExit,interval} from '../src/scenes/highway/highway-junction.js'
import {nextStop,stopNear,outerEdge,parkingPlace,spurPath,practiceStart} from '../src/scenes/highway/highway-stops.js'
import {visits} from '../src/scenes/highway/highway-visit.js'
import {directions} from '../src/scenes/highway/stop-ui.js'
import {booths,channels,islands,tollEdge,tollTraffic,medianEnd,limitLine} from '../src/scenes/highway/toll-layout.js'
import {islands as serviceIslands} from '../src/scenes/highway/service-plan.js'

const run=(practice,parked=false,car=driverCars[0])=>createHighway(car,{practice,parked,interchanges:true})
function drive(sim,until,limit=80){
  const start=sim.time
  while(!until()&&sim.time-start<limit){
    sim.tick(.143)
    assert.ok(!sim.stops.warning,sim.stops.warning)
  }
  assert.ok(until(),JSON.stringify([sim.stops.place?.kind,sim.ego.s,sim.ego.offset,sim.ego.v]))
}
test('the approach, braking bay and merge have a continuous surface clear of interchange decks',()=>{
  let p=nextStop(0)
  assert.equal(p.kind,'service')
  const kinds=new Set()
  for(let i=0;i<60;i++){
    assert.strictEqual(stopNear(p.s+300),p)
    const hub=firstExit+Math.floor((p.s-firstExit)/interval)*interval
    assert.ok(p.s-320>=hub+departure&&p.s+320<=hub+interval-approach)
    kinds.add(p.kind)
    for(let d=-368;d<=368;d+=2){
      const limit=outerEdge(p,d)
      for(const lane of p.toll?[0,1,2]:[0]){
        const x=spurPath(p,d,lane!==0,lane)
        assert.ok(limit-x>1.12,[p.kind,x,d,limit].join(' '))
        if(p.toll&&Math.abs(d)<162){
          assert.ok(x-tollEdge(d,islands[4])>2.88)
          assert.ok(tollEdge(d,islands[7])-x>2.88)
        }
      }
    }
    p=nextStop(p.s+1)
  }
  assert.equal(kinds.size,3)
  assert.equal(booths.length,10)
  assert.deepEqual(channels,booths.slice(4,7))
})

test('未预选设施时，靠右经过预加载区不会触发进站制动，驶入后使用当站停车线',()=>{
  const ego={l:driverCars[0].l,v:27,a:0,offset:7.4}
  const sim={ego,mode:'assist',target:105}
  const t=visits(sim,null,trafficModel,freightSize)
  const dt=1/30
  let site=nextStop(0)
  for(const kind of ['service','emergency','toll','service']){
    assert.equal(site.kind,kind)
    for(const d of [-410,-320]){
      Object.assign(ego,{s:site.s+d,offset:7.4,a:0})
      t.step(dt);t.limit(dt)
      assert.equal(t.inSpur,false)
      assert.equal(t.selected,null)
      assert.equal(ego.a,0)
    }
    // A single steering step can land between the old 6.97 and 7 m thresholds.
    Object.assign(ego,{s:site.s-269,offset:6.98})
    t.step(dt);t.limit(dt)
    assert.equal(t.inSpur,true)
    assert.equal(t.selected,site)
    assert.equal(t.stop,site.toll?site.s+limitLine-ego.l/2:site.s)
    assert.ok(Number.isFinite(ego.a)&&ego.a<0&&ego.v===27)
    ego.s=site.s+411
    t.step(dt)
    assert.equal(t.stop,undefined)
    assert.equal(t.selected,null)
    site=nextStop(site.s+1)
  }
})

test('错过分流口后在隔离栏主线侧交还控制，不追向车位或收费杆',()=>{
  for(const key of ['service','emergency','etc','toll']){
    const sim=run(key),{ego:e,stops:t}=sim
    sim.setMode('assist')
    e.s=t.place.s-6
    e.yaw=e.pathYaw=sim.network.heading(e.s)
    for(const [mode,offset] of [['assist',6.98],['auto',7.4]]){
      e.offset=offset
      sim.setMode(mode)
      t.step(1/30);t.limit(1/30)
      assert.equal(t.inSpur,false)
      assert.equal(t.active,false)
      assert.equal(t.selected,null)
      assert.equal(e.a,0)
      assert.equal(t.waiting,false)
    }
  }
})

test('a normal trip may request the next exit, hold the car while walking, and rejoin live traffic',()=>{
  const m=run(),e=m.ego,t=m.stops
  assert.equal(t.canWalk(),false)
  const p=nextStop(e.s)
  assert.equal(directions(m,{})[3],'select')
  assert.equal(t.request(p),true)
  drive(m,()=>t.waiting)
  assert.ok(t.active&&t.canWalk()&&t.inSpur)
  assert.ok(Math.abs(e.s-p.s)<.08)
  const pose=[e.s,e.offset,e.x,e.y,e.z,e.travel],s=m.traffic[0].s
  m.observe(14.6)
  assert.deepEqual([e.s,e.offset,e.x,e.y,e.z,e.travel],pose)
  assert.notEqual(m.traffic[0].s,s)
  assert.equal(t.request(p),false)
  assert.equal(t.depart(),true)
  drive(m,()=>e.s>p.s+423)
  assert.ok(!t.selected&&!t.active&&!t.canWalk()&&Math.abs(e.offset)<5)
  assert.equal(m.contactCount,0)
})
test('a late service request takes the opening after a faster right-lane vehicle passes',()=>{
  const m=run(),e=m.ego,t=m.stops
  m.setSpeed(95)
  while(e.s<195)m.tick(1/30)
  assert.equal(directions(m,{})[3],'select')
  assert.ok(t.request(nextStop(e.s)))
  let signal,move
  while(m.time<95&&!t.waiting){
    m.tick(1/30)
    if(e.signal===1)signal??=m.time
    if(e.offset>.2)move??=m.time
    assert.ok(!t.warning)
  }
  assert.ok(t.waiting&&t.canWalk())
  assert.ok(move-signal>=2)
  assert.equal(m.contactCount,0)
})

test('a blocked service exit keeps the car on the motorway and offers an explicit retry',()=>{
  const m=run(),e=m.ego,t=m.stops
  m.setSpeed(99)
  while(e.s<195)m.tick(1/30)
  const place=nextStop(e.s)
  assert.ok(t.request(place))
  while(e.s<place.s-200)m.tick(.1)
  assert.ok(!t.selected&&!t.active&&!t.inSpur)
  const [,reason,,action]=directions(m,{})
  assert.match(reason,/继续直行/)
  assert.equal(action,'reset')
  assert.equal(m.contactCount,0)
})

for(const car of driverCars)test(car.id+' follows both payment channels without clipping the islands or leaving the main car on cruise',()=>{
  for(const key of ['etc','toll']){
    const m=run(key,false,car),e=m.ego,t=m.stops
    const lane=Number(key==='toll'),s=t.place.s
    assert.equal(t.pay(),false)
    drive(m,()=>t.distance> -21)
    assert.ok(Math.abs(e.offset-channels[lane])<.1)
    assert.equal(t.channel,lane)
    assert.equal(t.canWalk(),false)
    assert.ok(e.v<=(lane?1.5:5.56))
    if(lane){
      drive(m,()=>t.waiting)
      m.tick(3.6)
      assert.ok(Math.abs(t.distance+car.l/2+3.2)<.06)
      assert.equal(t.gates[1],0)
      assert.equal(directions(m,{})[3],'pay')
      assert.equal(t.pay(),true)
      assert.equal(t.pay(),false)
      m.tick(.49)
      assert.ok(t.gates[1]>.4&&t.gates[1]<.8)
      assert.equal(e.v,0)
    }else{
      drive(m,()=>t.read)
      assert.ok(!t.waiting&&!t.paid)
      assert.equal(t.pay(),false)
    }
    drive(m,()=>t.distance>3)
    assert.equal(t.gates[lane],1)
    assert.ok(t.gates.every((v,i)=>i===lane||v===0))
    drive(m,()=>t.finished)
    assert.ok(t.distance>car.l/2+4.9)
    drive(m,()=>t.distance>32)
    assert.equal(t.gates[lane],0)
    drive(m,()=>e.s>s+400)
    assert.equal(m.contactCount,0)
    assert.ok(e.v>14&&Math.abs(e.offset)<5)
  }
})
test('manual contact with a closed arm cannot skip payment or hide the button',()=>{
  for(const lane of [1,2]){
    const m=run('toll',true),e=m.ego,t=m.stops
    m.setMode('manual')
    e.offset=channels[lane]
    m.setInput({gas:true})
    for(let i=0;i<40&&!t.warning;i++)m.tick(.12)
    assert.ok(t.atBarrier)
    assert.ok(t.distance+e.l/2<2.92)
    assert.equal(e.v,0)
    assert.equal(t.channel,lane)
    assert.equal(directions(m,{})[3],'pay')
    m.setInput({})
    assert.ok(t.pay())
    m.tick(1.3)
    assert.equal(t.warning,'')
    assert.equal(t.gates[lane],1)
    m.setInput({gas:true})
    drive(m,()=>t.finished)
  }
})
test('the aerial ETC reader checks speed, and the third staffed lane does not inherit a payment',()=>{
  const m=run('etc'),t=m.stops,e=m.ego
  m.setMode('manual')
  e.s=t.place.s-9;e.offset=channels[0]
  e.v=22/3.6;t.step(.1)
  assert.equal(t.read,false)
  e.v=19/3.6;t.step(.1)
  assert.ok(t.read)
  e.offset=channels[1];e.v=0;t.step(.1)
  assert.ok(t.pay())
  e.offset=channels[2];t.step(1)
  assert.equal(t.gates[2],0)
  for(const kind of ['emergency','service']){
    const entry=practiceStart(kind,true)
    const pose={s:entry.s,offset:entry.offset,v:0,yaw:0}
    assert.equal(parkingPlace(entry.place,pose,0),true)
    assert.equal(parkingPlace(entry.place,{...pose,v:.1},0),false)
    assert.equal(parkingPlace(entry.place,{...pose,yaw:Math.PI},0),false)
    assert.equal(parkingPlace(entry.place,{...pose,offset:3.75},0),false)
    assert.equal(parkingPlace(entry.place,{...pose,s:entry.s+14},0),false)
  }
})

test('四轴货车两向通过收费站，转角随车道曲率变化，进入直道后回正',()=>{
  const plaza=tollTraffic(trafficModel,freightSize,true)
  const road={pose:(s,x)=>({x,z:-s,yaw:0,gradeAngle:0,crossSlope:0})}
  const last=new Map(),seen=new Set()
  for(let i=0;i<240;i++){
    plaza.update(road,0,0,i*.1)
    for(const v of plaza.vehicles){
      if(v.heavy!=='stake')continue
      if(Math.abs(v.s)<87){
        assert.equal(Math.abs(v.steerCurve),0)
        assert.equal(Math.abs(v.turnTravel),0)
      }
      const prev=last.get(v.id)
      if(prev&&Math.abs(v.s)>96&&Math.abs(v.s)<140){
        const length=Math.hypot(v.z-prev.z,v.x-prev.x)
        const turn=v.yaw-prev.yaw
        assert.ok(Math.abs(turn/length-(v.steerCurve+prev.k)/2)<.000002)
        assert.ok(Math.abs(turn-(v.turnTravel-prev.angle))<1e-9)
        assert.ok(Math.abs(v.steerCurve)>.0005)
        seen.add(v.opposite)
      }
      last.set(v.id,{x:v.x,z:v.z,yaw:v.yaw,k:v.steerCurve,angle:v.turnTravel})
    }
  }
  assert.equal(seen.size,2)
})

test('收费站四列车队连续运行两百秒，完全隐藏才回收，轮子和车身都不跳帧',()=>{
  const sim=run('toll'),plaza=tollTraffic(trafficModel,freightSize)
  const station=sim.stops.place.s
  const last=new Map(),cycles=new Set(),lanes=new Map()
  for(const car of plaza.vehicles){
    if(!lanes.has(car.plazaLane))lanes.set(car.plazaLane,[])
    lanes.get(car.plazaLane).push(car)
  }
  for(let frame=0;frame<=12000;frame++){
    plaza.update(sim.network,station,station,frame/60)
    for(const car of plaza.vehicles){
      const prev=last.get(car.id)
      if(prev){
        if(Math.abs(car.s-prev.s)>1){
          cycles.add(car.id)
          assert.equal(prev.visible+car.visibility,0)
        }
        const spin=car.travel-prev.travel
        assert.ok(spin>=-1e-7&&spin<.16)
        if(!car.v&&!prev.v)assert.ok(Math.abs(spin)<1e-6)
      }
      last.set(car.id,{s:car.s,travel:car.travel,v:car.v,visible:car.visibility})
      const distance=(car.s-station)*(car.opposite?-1:1)
      if(Math.abs(distance-2)<car.l/2)assert.equal(plaza.arms[car.plazaLane],1)
    }
    for(const cars of lanes.values()){
      cars.sort((a,b)=>a.s-b.s)
      for(let i=1;i<cars.length;i++){
        const a=cars[i-1],b=cars[i]
        assert.ok(b.s-a.s-(a.l+b.l)*.5>3.16)
      }
    }
  }
  assert.equal(cycles.size,plaza.vehicles.length)
})

test('手动驶向渐变分隔墙端部，前保险杠到墙时拦停',()=>{
  const sim=run('toll'),{ego:e,stops:t}=sim
  sim.setMode('manual')
  e.s=t.place.s-182;e.v=5;e.offset=38.5
  e.yaw=e.pathYaw=sim.network.heading(e.s)
  for(let i=0;i<90&&!t.warning;i++)sim.tick(.044)
  assert.ok(t.warning)
  assert.equal(e.v,0)
  assert.ok(Math.abs(t.distance)>medianEnd-1)
})
test('服务区停车按用途分配原车车型，充电车尾与限位器一致',()=>{
  const t=run('service',true).stops
  assert.equal(t.parked.length,27)
  const chargers=t.parked.filter(car=>car.charging)
  const fuel=t.parked.filter(car=>car.fuel)
  assert.equal(chargers.length,4)
  assert.equal(fuel.length,2)
  for(const car of chargers){
    assert.ok(trafficModel(car.id).ev)
    assert.ok(Math.abs(car.offset+car.l/2-44.94)<1e-6)
  }
  for(const car of fuel)assert.ok(!trafficModel(car.id).ev)
  for(const car of t.parked)assert.ok(car.parked&&!car.v&&!car.brake)
})

test('服务区油站入口的绿岛和灯杆都挡住车头，邻近通道仍能通过',()=>{
  for(const [x,d,edge] of [[42.68,73,82],[70.34,67,75.7155],[46.38,73,null]]){
    const sim=run('service'),{ego:e,stops:t}=sim
    sim.setMode('manual')
    e.s=t.place.s+d;e.v=5;e.offset=x
    e.yaw=e.pathYaw=sim.network.heading(e.s)
    for(let i=0;i<94&&!t.warning;i++)sim.tick(.044)
    if(edge===null){
      assert.equal(t.warning,'')
      assert.ok(t.distance>84)
    }else{
      assert.ok(t.warning)
      assert.equal(e.v,0)
      assert.ok(Math.abs(t.distance+e.l/2-edge)<.34)
    }
  }
})

test('服务区进出口两端绿化没有超出路缘，车道保留通行宽度',()=>{
  const {stops:t}=run('service',true)
  for(const rows of serviceIslands){
    for(const [d,left,right] of rows){
      assert.ok(right<outerEdge(t.place,d)-.17)
      const path=spurPath(t.place,d)
      assert.ok(left>path+2.8||right<path-2.8)
    }
  }
})
