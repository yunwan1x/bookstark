import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'
import {vehicle,flowStep,overlaps} from '../src/scenes/free/traffic-flow.js'
import {createTraffic,localCircuits} from '../src/scenes/free/traffic.js'
import {citizens} from '../src/scenes/free/traffic-people.js'
import {buildCrossings,busStation,circuit,lightTime,motorway,outside,schoolGate} from '../src/scenes/free/traffic-path.js'

const net=configureStreets(makeNetwork(addExpress),7)
const motorwayRoute=circuit(net,motorway,false,[])
const outer=circuit(net,outside,false,[])
const school=outer.legs.find(l=>l.road.id==='school')
const rand=()=>.5

test('高速同速跟车时小雨间距大于雨后，雨后大于晴天',t=>{
  function drive(weather){
    const car=vehicle(16,motorwayRoute,1612,'car',rand,1)
    const truck=vehicle(15,motorwayRoute,1662,'truck',rand,1)
    // The same lead speed in all three runs isolates headway from speed.
    truck.v=truck.cruise=16
    truck.rainSlow=0
    car.cooldown=1000
    const row=[car,truck]
    for(let i=0;i<600;i++){
      flowStep([],[row],[],i*.05,.05,weather)
      assert.ok(!overlaps(car,truck))
    }
    assert.ok(Math.abs(truck.v-car.v)<.02)
    return truck.s-car.s-(truck.l+car.l)*.5
  }
  const gap=['clear','wet','rain'].map(drive)
  assert.ok(gap[1]-gap[0]>3&&gap[2]-gap[1]>3)
  t.diagnostic('领车 16 m/s，晴、雨后、小雨净距 '+gap.map(d=>d.toFixed(2)).join(' / ')+' m')
})

test('驾驶员在地库时，街上骑手随雨减速，隧道深处的车辆不受露天雨量影响',()=>{
  const sim=createTraffic(net,7),garage=net.get('garage').pose(12)
  const rider=vehicle(13,outer,school.local(283),'cycle',rand)
  const tunnel=vehicle(34,motorwayRoute,704,'truck',rand,1)
  sim.city.length=0
  sim.city.push(rider)
  sim.highways.length=0
  sim.highways.push([tunnel])
  const start=rider.v,cruise=tunnel.v
  for(let i=0;i<200;i++){
    const before=rider.v
    sim.update(garage,.05,{rain:0,weather:i<90?'rain':'clear'})
    assert.ok(Math.abs(rider.v-before)<.18)
    if(i===86)assert.ok(rider.v<start*.86)
    assert.ok(Math.abs(tunnel.v-cruise)<1e-6)
  }
  assert.ok(rider.v>start*.99)
})

test('校门红灯变绿后依次起步，雨天反应时间增加，车队仍能通过',t=>{
  function start(weather){
    const district=makeNetwork(),lights=buildCrossings(district)
    for(const light of lights)light.lamp=0
    const route=circuit(district,outside,false,lights)
    const leg=route.legs.find(l=>l.road.id==='school')
    const row=[195,179,164].map((s,i)=>vehicle(i+7,route,leg.local(s),'car',rand))
    const move=[]
    for(let i=0;i<495;i++){
      if(i===320){
        assert.ok(row.every(v=>v.v===0&&v.brake))
        for(const l of lights)l.lamp=2
      }
      flowStep(row,[],[],i*.05,.05,weather)
      row.forEach((v,j)=>{
        if(i>=320&&v.v>.05)move[j]??=(i-320)*.05
        if(j)assert.ok(!overlaps(v,row[j-1]))
      })
    }
    assert.ok(row.every(v=>v.local>schoolGate))
    assert.ok(move[0]>.15&&move[1]-move[0]>.3&&move[2]-move[1]>.3)
    return move
  }
  const dry=start('clear'),rain=start('rain')
  assert.ok(dry.every((s,i)=>rain[i]>s))
  t.diagnostic('小雨绿灯后起步 '+rain.map(d=>d.toFixed(2)).join(' / ')+' s')
})

test('高速变道打灯期间，预判快速接近的驾驶员并取消并线，路空后重新打灯',()=>{
  const car=vehicle(5,motorwayRoute,1500,'car',rand,1)
  const truck=vehicle(6,motorwayRoute,1570,'truck',rand,1)
  truck.v=truck.cruise=18
  const road=car.road,row=[car,truck]
  for(let i=0;i<17;i++)flowStep([],[row],[],i*.05,.05)
  assert.equal(car.signal,-1)
  const station={road,s:car.local-82,offset:2.4}
  const rear={...road.pose(station.s,station.offset),v:40,w:1.92,l:4.63,h:1.57,external:true,station}
  flowStep([],[row],[rear],.85,.05)
  assert.equal(car.signal,0)
  assert.equal(car.manoeuvre,null)
  assert.equal(car.lane,1)
  let blink
  for(let i=18;i<235;i++){
    flowStep([],[row],[],i*.05,.05)
    if(car.signal===-1)blink??=i
    if(car.lane<.99)assert.ok(i-blink>20)
    assert.ok(!overlaps(car,truck))
  }
  assert.equal(car.lane,0)
})

test('刚开始转向时相邻车道突然被占用，车身平稳回正且车轮没有越线',()=>{
  const car=vehicle(5,motorwayRoute,1520,'car',rand,1)
  const truck=vehicle(6,motorwayRoute,1590,'truck',rand,1)
  truck.v=truck.cruise=18
  const road=car.road,row=[car,truck]
  let peak=0,speed=0
  for(let i=0;i<88;i++){
    const station={road,s:car.local-13,offset:2.4}
    const other={...road.pose(station.s,station.offset),v:car.v,w:1.88,l:4.67,h:1.53,external:true,station}
    const prior=car.lane
    flowStep([],[row],i<40?[]:[other],i*.05,.05)
    const lateral=(car.lane-prior)*3.75/.05
    assert.ok(Math.abs(lateral-speed)<.21)
    speed=lateral
    peak=Math.max(peak,(1-car.lane)*3.75)
    assert.ok(!overlaps(car,truck))
  }
  assert.ok(peak>.4&&peak+car.w*.5<3.75*.5)
  assert.equal(car.lane,1)
  assert.equal(car.signal,0)
})

test('公交车关门后等待左侧车辆通过，在空档中驶离站台',()=>{
  const bus=vehicle(11,outer,school.local(busStation),'bus',rand,1)
  bus.stopAt=bus.s
  bus.v=0
  bus.hold=8.55
  for(let i=0;i<140;i++){
    const z=-14+.4*i
    const car={...school.road.pose(busStation+z,bus.offset-2.66),w:1.88,l:4.75,h:1.56,v:8,external:true}
    flowStep([bus],[],[car],i*.05,.05,'rain')
    assert.ok(!overlaps(bus,car))
    if(z<8.5){
      assert.equal(bus.signal,-1)
      assert.equal(bus.door,0)
      assert.equal(bus.v,0)
    }
  }
  assert.ok(bus.v>2&&bus.local>busStation+4)
})

test('南环快速路与明珠路左转车先让直行车，已经进路口的车能驶离',()=>{
  for(const name of ['quay','outer']){
    const branch=circuit(net,localCircuits.find(path=>path[0]===name),false,[])
    const exit=branch.legs.find(l=>l.conflict&&!l.conflict.merge)
    const main=circuit(net,outside,exit.dir===1,[])
    const inbound=main.legs.find(l=>l.road===exit.road)
    for(const committed of [false,true]){
      const left=vehicle(11,branch,exit.end-(committed?8:42),'car',rand)
      const ahead=inbound.local(exit.conflict.s-(committed?49:63)*inbound.dir)
      const straight=vehicle(12,main,ahead,'car',rand,1)
      const row=[left,straight]
      let first
      for(let i=0;i<320;i++){
        const a=left.v,b=straight.v
        flowStep(row,[],[],i*.05,.05,'rain')
        if(left.leg!==exit)first??=left
        if((straight.local-exit.conflict.s)*inbound.dir>0)first??=straight
        assert.ok(!overlaps(left,straight))
        assert.ok(a-left.v<.366&&b-straight.v<.366)
      }
      assert.equal(first?.id,committed?left.id:straight.id)
      assert.equal(left.road.id,name)
      assert.ok(straight.travel>90&&left.travel>53)
    }
  }
})

test('小区内街汇入回家连接路前观察后方车流，留在支路等待空档',()=>{
  const branch=circuit(net,localCircuits.find(path=>path[0]==='residence'),false,[])
  const entry=branch.legs[0],main=outer.legs.find(l=>l.road.id==='home')
  const side=vehicle(669,branch,entry.end-15.74,'car',rand)
  const lead=vehicle(652,outer,main.local(entry.next.origin-35),'car',rand)
  const row=[side,lead]
  let slowed=false
  for(let i=0;i<360;i++){
    flowStep(row,[],[],i*.05,.05,'rain')
    if(lead.local<entry.next.origin+3){
      assert.ok(side.leg===entry&&entry.end-side.s>entry.blend)
      if(side.v<1)slowed=true
    }
    assert.ok(!overlaps(lead,side))
  }
  assert.ok(slowed&&side.road===main.road&&side.local>entry.next.origin+15)
})

test('行人正走向车道时预先让行，平行行走或离开时不误刹',()=>{
  function approaching(yaw){
    const v=vehicle(39,outer,school.local(282),'car',rand)
    const walker={...school.road.pose(294,v.offset+2.1),yaw,w:.5,l:.52,h:1.68,v:1.34,walk:1,kind:'pedestrian'}
    flowStep([v],[],[walker],0,.05,'rain')
    return v
  }
  assert.ok(approaching(-Math.PI/2).brake)
  assert.ok(!approaching(Math.PI/2).brake)
  assert.ok(!approaching(0).brake)
})

test('校门亲子错过放行后留在原路缘，下一次绿灯共同过街',()=>{
  const district=configureStreets(makeNetwork(),7)
  const light=buildCrossings(district).find(l=>l.key==='school'),road=light.road
  const crowd=citizens(district,[light],rand),p=road.pose(schoolGate)
  const rider={...road.pose(schoolGate-.64,-8.4),w:.63,l:.34,h:1.41,v:0}
  for(let i=0;i<1440;i++){
    const t=i*.05
    lightTime(light,t)
    crowd.update(p,t,.05,[],t<17?[rider]:[],null,'rain')
    const [adult,child]=crowd.people
    assert.equal(adult.progress,child.progress)
    if(t<55.7)assert.ok(child.progress<-light.width)
    if(t>71)assert.ok(child.progress>light.width)
  }
})

test('突然降雨时步行者加快脚步并低头，切回晴天没有滑移或跳帧',()=>{
  const crowd=citizens(net,[],()=>.1),p=net.get('shops').pose(217)
  let prev,dry,wet
  for(let i=0;i<92;i++){
    crowd.update(p,i*.05,.05,[],[],null,i>7&&i<62?'rain':'clear')
    const o=crowd.people.find(o=>o.options.delivery)
    if(prev){
      const ds=Math.hypot(o.x-prev.x,o.z-prev.z)
      assert.ok(ds<.09&&Math.abs(ds-(o.options.phase-prev.phase))<1e-6)
    }
    if(i===6)dry=o.v
    if(i===41){wet=o.v;assert.ok(o.options.nod>.15)}
    if(i===91)assert.equal(o.options.nod,0)
    prev={x:o.x,z:o.z,phase:o.options.phase}
  }
  assert.ok(dry>.7&&wet>dry*1.06)
})
