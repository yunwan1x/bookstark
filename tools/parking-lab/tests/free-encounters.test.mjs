import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'
import {createTraffic} from '../src/scenes/free/traffic.js'
import {overlaps,flowStep,vehicle} from '../src/scenes/free/traffic-flow.js'
import {encounters} from '../src/scenes/free/encounters.js'
import {circuit,inside} from '../src/scenes/free/traffic-path.js'
import {streetAdvisory} from '../src/scenes/free/street-events.js'
import {coachSize,stakeSize} from '../src/vehicles/heavy-spec.js'
import {waterAt} from '../src/scenes/free/road-water.js'
import {weatherFor} from '../src/scenes/free/weather.js'
import {setRoadGrip} from '../src/physics/road-contact.js'

const world=()=>configureStreets(makeNetwork(addExpress),7)
const player=pose=>({...pose,v:0,w:1.86,l:4.82,h:1.57,external:true})
const step=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}

test('长途客车与高栏货车使用各自的碰撞尺寸，仅在高速和配套设施出现',()=>{
  const net=world(),{city,highways}=createTraffic(net,7)
  assert.ok(!city.some(v=>v.heavy))
  for(const spec of [coachSize,stakeSize]){
    const v=highways.flat().find(o=>o.heavy===spec.heavy)
    assert.equal(v.body.name,spec.name)
    for(const key of ['l','w','h','massKg','wb','track','rear'])assert.equal(v.body[key],spec[key])
    assert.ok(net.express.sites.some(site=>site.sim.parked?.some(o=>o.heavy===spec.heavy&&o.l===spec.l)))
  }
  const court=net.express.sites.find(site=>site.sim.parked)
  for(const v of court.sim.parked.filter(o=>o.heavy))
    for(const other of court.sim.parked)if(other!==v)assert.ok(!overlaps(v,other,.2))
})

test('车门在左后侧，遇到旁车不穿模，锁回后离开再接近才能重新触发',()=>{
  const net=world(),road=net.get('shops'),b=road.doorBay
  const p=player(road.pose(b.s-13,2)),blocking=player(road.pose(b.s,3.12))
  const e=encounters(net)
  assert.equal(b.car.id,'b17')
  step(44,()=>{
    e.update(p,.05,[],[p,blocking])
    if(e.leaf)assert.ok(!overlaps(e.leaf,blocking))
  })
  assert.ok((b.leftDoor||0)<.7)
  step(40,()=>e.update(p,.05,[],[p]))
  assert.ok(b.leftDoor>1&&e.leaf.z<b.car.z-1.1)
  assert.match(streetAdvisory({s:b.s-13,road,yaw:p.yaw},{pose:p}),/车门/)
  step(225,()=>e.update(p,.05,[],[p]))
  assert.equal(e.leaf,undefined)
  e.update(road.pose(b.s-82),.05,[],[])
  step(38,()=>e.update(p,.05,[],[p]))
  assert.ok(e.leaf)
  b.busy=false
  e.update(p,.05,[],[p])
  assert.equal(e.leaf,undefined)
})

test('公交到站才有人从车头走出，行人回到岛内后公交可以离站',()=>{
  const net=world(),tr=createTraffic(net,7),r=net.get('school')
  const p=r.pose(500,1.85),spot=r.blindSpot,bus=tr.city.find(v=>v.routeNumber===12&&v.type==='bus')
  let crossed=false
  step(100,()=>{
    tr.update(p,.2)
    if(spot.active){
      const a=spot.person
      assert.ok(bus.hold>0&&tr.obstacles.includes(a))
      assert.ok(!overlaps(a,bus))
      if(a.x-r.pose(spot.at).x<4.6)crossed=true
    }
  })
  assert.ok(crossed&&!spot.active)
  assert.ok(bus.local>516)
})

test('巷口有车时电动车等候，路口让开后沿弧线并入单行道',()=>{
  const net=world(),r=net.get('arcade'),e=encounters(net)
  const at=net.nodes.get('sideArch').through.s
  const parked=player(r.pose(at,0)),p=player(r.pose(at-20,0))
  step(200,()=>e.update(p,.05,[],[parked,p]))
  assert.equal(e.rider.travel,10.5)
  let arc=false
  step(170,()=>{
    const before=e.rider.travel
    e.update(p,.05,[],[p])
    assert.ok(e.rider.travel-before<=.234)
    arc||=e.rider.steerCurve<0
  })
  assert.ok(arc&&e.rider.travel>25)
  assert.ok(Math.abs(e.rider.yaw-Math.PI/2)<.01)
})

test('商街前车打灯靠边，停车后从左侧重新汇入',()=>{
  const net=world(),tr=createTraffic(net,7)
  const {route}=tr.city.find(v=>v.pickupAt)
  const car=vehicle(624,route,443,'car',()=>.5)
  let stopped=false,leaving=false,signal=false
  step(500,i=>{
    flowStep([car],[],[],i*.05,.05)
    signal||=car.signal===1&&car.v>1
    if(car.hold>1&&car.v===0&&car.offset>3.1)stopped=true
    leaving||=stopped&&car.signal===-1&&car.v>0
    assert.ok(!car.rearDoor)
  })
  assert.ok(signal&&stopped&&leaving&&car.local>520)
  assert.ok(car.offset<2.14)
})

test('榆林老巷双向会车靠边，慢车通过后回到原来的位置',()=>{
  const net=world()
  const cars=[false,true].map((reverse,i)=>{
    const route=circuit(net,inside,reverse,[])
    const lane=route.legs.find(l=>l.road.id==='hutong')
    return vehicle(28+i,route,lane.local(189+i*29),'car',()=>.6)
  })
  const [a,b]=cars
  let passed=false
  step(375,i=>{
    flowStep(cars,[],[],i*.05,.05)
    assert.ok(!overlaps(a,b))
    if(Math.abs(a.local-b.local)<2){
      assert.ok(a.offset>1.6&&b.offset>1.6&&a.v<2&&b.v<2)
      passed=true
    }
  })
  assert.ok(passed&&a.local>b.local+20&&a.offset<1.45)
})

test('暴雨扩大原有积水范围，积水处高速抓地力下降，车库仍干燥',()=>{
  const net=world(),road=net.get('school')
  assert.equal(weatherFor('storm').name,'暴雨')
  let rain=0,storm=0,deep
  for(let s=264;s<459;s+=.5)for(let off=.55;off<3.51;off+=.12){
    const d=waterAt(road,s,off,'storm')
    rain+=waterAt(road,s,off,'rain')
    storm+=d
    if(d>.98)deep={road,s,offset:off+.8}
  }
  assert.ok(storm>rain*2&&rain>1)
  const grip=(weather,info=deep)=>{
    const profile={}
    setRoadGrip({pose:road.pose(deep.s,deep.offset),v:23},{net,session:{weather}},profile,1,info)
    return profile.grip
  }
  assert.ok(grip('storm')<grip('rain'))
  assert.equal(grip('storm',{road:{kind:'garage'}}),1)
})
