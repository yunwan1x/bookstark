import {test} from 'node:test'
import assert from 'node:assert/strict'
import {nearest} from '../src/physics/motor.js'
import {fleet} from '../src/vehicles/fleet.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'
import {vehicle,flowStep,overlaps} from '../src/scenes/free/traffic-flow.js'
import {createTraffic,localCircuits} from '../src/scenes/free/traffic.js'
import {citizens} from '../src/scenes/free/traffic-people.js'
import {buildCrossings,busStation,circuit,lightTime,inside,motorway,outside,sample,schoolGate} from '../src/scenes/free/traffic-path.js'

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

test('商场右转让同向外侧车道和骑行道，校区左转让对向直行，入弯后清空路口',()=>{
  const track=circuit(net,['school','avenue','-avenue','-school'],false,[])
  for(const kind of ['cycle','outer','oncoming']){
    const left=kind==='oncoming'
    const path=localCircuits.find(r=>r[0]===(left?'campus':'mall'))
    const route=circuit(net,path,left,[])
    const entry=route.legs.find(l=>l.road.id===(left?'school':'avenue'))
    const straight=kind==='cycle'?track:outer
    const inbound=straight.legs.find(l=>l.road.id===(left?'village':'avenue'))
    const junction=left?inbound.end:inbound.local(entry.origin+entry.span)
    for(const committed of [false,true]){
      const car=vehicle(268,route,entry.end-(committed?7:22),'car',rand)
      const through=vehicle(223,straight,junction-(committed?42:kind==='outer'?14:22),kind==='cycle'?'cycle':'car',rand,1)
      const row=[car,through]
      let first
      for(let i=0;i<340;i++){
        const a=car.v,b=through.v
        flowStep(row,[],[],i*.05,.05)
        if(car.leg!==entry)first??=car
        if(through.s>junction)first??=through
        assert.ok(!overlaps(car,through))
        assert.ok(a-car.v<.366&&b-through.v<.366)
      }
      assert.equal(first?.id,committed?car.id:through.id,kind)
      assert.ok(car.travel>50&&through.travel>70)
    }
  }
})

test('公交和出租停靠时按剩余距离制动，最后一帧也不突停',()=>{
  for(const dt of [1/60,.05,.2])for(const type of ['bus','car']){
    const v=vehicle(11,outer,school.local(busStation-47),type,rand,1)
    v.stopAt=school.local(busStation)
    v.taxi=type==='car'
    for(let i=0;i<9/dt&&v.hold<0;i++){
      const before=v.v
      flowStep([v],[],[],i*dt,dt)
      assert.ok(before-v.v<(v.taxi?3.2:2.8)*dt)
    }
    assert.ok(v.hold>=0&&v.v===0)
    assert.ok(Math.abs(v.local-busStation)<.025)
  }
})

test('在红灯前生成的车按停车距离初始化，车头在停车线前平稳停下',()=>{
  const lights=buildCrossings(net)
  for(const light of lights)lightTime(light,0)
  const route=circuit(net,outside,false,lights),leg=route.legs.find(l=>l.road.id==='school')
  const bar=lights.find(l=>l.key==='school').stopBars.find(b=>b.dir===1)
  const car=vehicle(80,route,leg.local(bar.s-16),'car',rand)
  assert.ok(car.v>5)
  for(let i=0;i<120;i++){
    const before=car.v
    flowStep([car],[],[],i*.05,.05)
    assert.ok(before-car.v<.16)
  }
  assert.equal(car.v,0)
  assert.ok(Math.abs(bar.s-car.local-car.l*.5-.77)<.03)
})

test('长青大道与南环双向双车道并排行驶，直行过路口不往中央线挤',()=>{
  for(const reverse of [false,true]){
    const route=reverse?circuit(net,outside,true,[]):outer
    const leg=route.legs.find(l=>l.road.id===(reverse?'south':'avenue'))
    const row=[0,1].map(lane=>vehicle(12+lane,route,leg.end-82,'car',rand,lane))
    for(let i=0;i<190;i++){
      flowStep(row,[],[],i*.05,.05)
      assert.ok(row.every(v=>v.v>12&&!v.signal))
      assert.ok(Math.abs(row[0].s-row[1].s)<.05)
      const width=Math.hypot(row[0].x-row[1].x,row[0].z-row[1].z)
      assert.ok(width>3.7&&width<4.05)
    }
    assert.ok(row.every(v=>v.leg===leg.next))
  }
})

test('南环右转入单车道先打灯给外侧并排车辆留车距，进路口前完成并线',()=>{
  const leg=outer.legs.find(l=>l.road.id==='south')
  const row=[0,1].map(lane=>vehicle(11+lane,outer,leg.end-122,'car',rand,lane))
  const [inside,through]=row
  let indicated,started,aligned
  for(let i=0;i<420;i++){
    const before=inside.v
    flowStep(row,[],[],i*.05,.05)
    assert.ok(!overlaps(inside,through))
    assert.ok(before-inside.v<.366)
    if(inside.signal===1)indicated??=i
    if(inside.offset>2.01)started??=i
    if(leg.end-inside.s<34&&inside.leg===leg&&inside.offset>5.95){
      aligned=true
      assert.ok(through.s-inside.s>7)
    }
  }
  assert.ok(started-indicated>23&&aligned)
  assert.ok(row.every(v=>v.leg===leg.next))
})

test('明珠路双道右弯各自车身扫过范围互不相交，公交前后角避开骑行道和路缘',()=>{
  const track=circuit(net,['school','avenue','-avenue','-school'],false,[])
  function sweep(route,id,type,lane){
    const leg=route.legs.find(l=>l.road.id==='school')
    const v=vehicle(id,route,leg.end-20,type,rand,lane)
    return Array.from({length:161},(_,i)=>({...v.body,...sample(v,leg.end-20+i*.25)}))
  }
  const bus=sweep(outer,11,'bus',1)
  for(const other of [sweep(outer,9,'car',0),sweep(track,13,'cycle',0)]){
    for(const b of bus){
      assert.ok(!other.some(o=>overlaps(b,o,.18)))
      assert.ok(!net.nearby(b.x,b.z).some(o=>overlaps(b,o,.09)))
    }
  }
})

test('玩家侧身过街按真实位移预判，车道仍空时提前刹车，等人走开再起步',()=>{
  const district=configureStreets(makeNetwork(),7)
  const sim=createTraffic(district,7),route=circuit(district,outside,false,[])
  const leg=route.legs.find(l=>l.road.id==='school')
  const v=vehicle(87,route,leg.local(282),'car',rand)
  sim.city.length=0
  sim.city.push(v)
  const parked=leg.road.pose(244,-12)
  const walker=leg.road.pose(304,v.offset+2.4)
  const state={walker,vehicle:{pose:parked,v:0}}
  sim.update(walker,0,state)
  for(let i=1;i<=220;i++){
    if(i<=32||i>116)walker.x-=.075
    const old=v.v
    sim.update(walker,.05,state)
    assert.ok(!overlaps(v,{...walker,w:.59,l:.59,h:1.79},.2))
    assert.ok(old-v.v<.366)
    if(i===1)assert.ok(v.brake&&walker.x-v.x>2)
    if(i===116)assert.ok(!v.v&&v.local>297&&v.local<301)
  }
  assert.ok(v.local>312&&v.v>4)
})

test('住宅区转角后方排队使用实体距离，车头不冲进停在出口的车尾',()=>{
  const approach=outer.legs.find(l=>l.road.id==='home')
  const leader=vehicle(107,outer,approach.next.local(11.2),'car',rand)
  leader.v=0
  leader.stopAt=leader.s
  leader.hold=0
  const bus=vehicle(13,outer,approach.end-35,'bus',rand,1)
  const tail=vehicle(81,outer,approach.end-58,'car',rand)
  const row=[leader,bus,tail]
  for(let i=0;i<470;i++){
    const a=bus.v,b=tail.v
    flowStep(row,[],[],i*.05,.05)
    assert.ok(!overlaps(bus,leader,.2)&&!overlaps(tail,bus,.2))
    assert.ok(a-bus.v<.366&&b-tail.v<.366)
  }
  assert.ok(row.every(v=>v.leg===approach.next&&v.v>3))
})

test('骑手从骑行道驶入校园侧街时，两条机动车道都能沿原方向通过',()=>{
  const path=circuit(net,localCircuits.find(r=>r[0]==='campus'),false,[])
  const side=path.legs.find(l=>l.road.id==='campus')
  const rider=vehicle(253,path,side.start+.53,'cycle',rand)
  const through=[0,1].map(lane=>vehicle(112+lane,outer,school.local(side.prev.span-5),'car',rand,lane))
  const row=[rider,...through]
  for(let i=0;i<70;i++){
    flowStep(row,[],[],i*.05,.05)
    assert.ok(through.every(v=>v.v>9&&!overlaps(v,rider)))
  }
  assert.ok(through.every(v=>v.travel>30))
})

test('长青大道左弯的两条车道和骑行道都与路口导线同心',()=>{
  const node=net.nodes.get('ave'),h=node.half
  const route=circuit(net,outside,true,[])
  const track=circuit(net,['school','avenue','-avenue','-school'],false,[])
  for(const [path,type,lane,offset] of [[route,'car',0,1.875],[route,'car',1,5.625],[track,'cycle',0,8.4]]){
    const leg=path.legs.find(l=>l.road.id==='avenue'&&l.dir===-1)
    const car=vehicle(15,path,leg.end-28,type,rand,lane)
    for(let i=-110;i<=110;i++){
      const p=sample(car,leg.end+h*i/110)
      const radius=Math.hypot(p.x-node.x-h,p.z-node.z-h)
      assert.ok(Math.abs(radius-h-offset)<.01)
    }
  }
})

test('西郊路弯道车头平滑过测点，20–120 Hz 的横向加速度一致',()=>{
  const route=circuit(net,localCircuits.find(r=>r[0]==='outer'),false,[])
  const leg=route.legs.find(l=>l.road.id==='outer')
  const peaks=[]
  for(const hz of [20,60,120]){
    const v=vehicle(703,route,leg.local(1100),'car',rand)
    v.v=10.43;v.speedFactor=v.v/leg.speed
    let peak=0
    for(let i=0;i<7*hz;i++){
      const yaw=v.yaw
      flowStep([v],[],[],i/hz,1/hz)
      peak=Math.max(peak,v.v*Math.abs(Math.sin(v.yaw-yaw))*hz)
    }
    assert.ok(peak>.65&&peak<1.25)
    peaks.push(peak)
  }
  assert.ok(Math.max(...peaks)-Math.min(...peaks)<.02)
})

test('南环提前预判并道区停放的玩家车辆，平稳停车并在空出时驶离',()=>{
  const leg=outer.legs.find(l=>l.road.id==='south')
  const ego={...leg.road.pose(leg.road.length-68,6),w:1.94,l:4.97,h:1.51,v:0,external:true}
  const positions=[]
  for(const hz of [20,60,120]){
    const v=vehicle(87,outer,leg.end-160,'car',rand,0)
    for(let i=0;i<12*hz;i++){
      const old=v.v
      flowStep([v],[],[ego],i/hz,1/hz)
      assert.ok((old-v.v)*hz<5)
      assert.ok(!overlaps(v,ego,.24))
    }
    assert.ok(v.v===0&&v.brake&&v.local<leg.road.length-68)
    positions.push(v.s)
    for(let i=0;i<7*hz;i++)flowStep([v],[],[],12+i/hz,1/hz)
    assert.ok(v.local>leg.road.length-50&&v.offset>5.4)
  }
  assert.ok(Math.max(...positions)-Math.min(...positions)<.04)
})

test('并排经过玩家车时按真实双侧后视镜避让，有净距时保持通行',()=>{
  const leg=outer.legs.find(l=>l.road.id==='south'),car=fleet.find(o=>o.id==='su7')
  for(const gap of [.241,.25,.27,.28,.5]){
    const v=vehicle(87,outer,leg.local(260),'car',rand,0)
    const offset=v.offset+(v.w+car.w)*.5+gap
    const ego={...car,...leg.road.pose(310,offset),station:{road:leg.road,s:310,offset,yaw:v.yaw},v:0,external:true}
    const layout={includeMirrors:true,obstacles:[v.body]}
    for(let i=0;i<1200;i++){
      const before=v.v
      flowStep([v],[],[ego],i/120,1/120)
      assert.ok(nearest(ego,layout,car)>.025)
      assert.ok((before-v.v)*120<7.31)
    }
    if(gap<.3)assert.ok(!v.v&&v.local<310)
    else assert.ok(v.local>340)
  }
})

test('公交和大型轿车通过住宅区、河堤与南环匝口时，前后角不扫上圆弧路缘',()=>{
  const quay=localCircuits.find(r=>r[0]==='quay')
  const inner=circuit(net,inside,false,[])
  for(const [route,type] of [[outer,'bus'],[inner,'car'],[circuit(net,quay,true,[]),'car']]){
    for(const leg of route.legs){
      if(leg.turn<.5||leg.turn>2)continue
      const v=vehicle(11,route,leg.end-20,type,rand,1)
      const body={...v.body}
      if(type==='car'){body.w=2.02;body.l=5.06}
      for(let i=-160;i<=160;i++){
        const p=sample(v,leg.end+i*.1,body)
        assert.ok(!net.nearby(p.x,p.z).some(o=>overlaps(p,o,.09)),leg.road.id+' → '+leg.next.road.id)
      }
    }
  }
})

test('双桥路末端直行车队过街后，滨河街左转车才开始越过对向车道',()=>{
  const back=circuit(net,inside,true,[])
  const bridge=outer.legs.find(l=>l.road.id==='bridge')
  const river=back.legs.find(l=>l.road.id==='river')
  for(const [dist,speed,turn] of [[20,6,26],[26,5.5,18],[34,0,29]]){
    const left=vehicle(394,back,river.end-turn,'car',rand)
    const first=vehicle(59,outer,bridge.end-dist,'car',rand)
    const last=vehicle(60,outer,bridge.end-dist-12,'car',rand)
    const row=[left,first,last]
    first.v=last.v=speed
    left.v=Math.min(speed,5)
    for(let i=0;i<340;i++){
      const before=row.map(v=>v.v)
      flowStep(row,[],[],i*.05,.05)
      assert.ok(row.every((v,j)=>before[j]-v.v<.366))
      assert.ok(!overlaps(left,first,.2)&&!overlaps(left,last,.2))
      if(last.leg===bridge)assert.ok(left.s<river.end-river.blend)
    }
    assert.ok(left.leg===river.next&&last.leg===bridge.next)
  }
})
