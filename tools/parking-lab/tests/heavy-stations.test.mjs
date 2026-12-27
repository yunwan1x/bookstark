import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {heavyStations} from '../src/scenes/free/heavy-stations.js'
import {heavySpec} from '../src/vehicles/heavy-spec.js'
import {nearest} from '../src/physics/motor.js'
import {booths,fan} from '../src/scenes/highway/toll-layout.js'
import {routeTo,previewRoute,heavyRestriction} from '../src/scenes/free/navigation.js'

const fresh=()=>configureStreets(makeNetwork(addExpress),91)
const goal=(net,key)=>net.places.find(p=>p.key===key)
function gap(net,id,pose,extra=[]){
  const obstacles=net.nearby(pose.x,pose.z).filter(o=>!o.walkOnly&&Math.abs((o.y||0)-pose.y)<2)
  return nearest(pose,{obstacles:obstacles.concat(extra),parked:[],includeMirrors:true},heavySpec(id))
}
test('客运站、物流园和地磅有独立停位和对齐方向，主路不误报到站',()=>{
  const net=fresh()
  assert.equal(net.places.length,30)
  for(const id of ['coach','stake'])for(const p of heavyStations(net,id)){
    const r=net.get(p.roadId)
    assert.ok(gap(net,id,p)>.44,p.label)
    assert.ok(r.edge(p.s,1)-p.offset-heavySpec(id).w/2>.8)
    const q=net.nearest(p.x,p.z,p.y)
    assert.equal(q.road,r)
    assert.ok(routeTo(net,q,p.yaw,p,id).close)
    const through=r.pose(p.s,r.width*.25)
    assert.ok(!routeTo(net,net.nearest(through.x,through.z),p.yaw,p,id).close)
    for(const u of r.furniture)assert.ok(u.side<0||Math.abs(u.s-p.s)>21,p.label)
  }
  const [yard,dock,scale]=heavyStations(net,'stake'),road=net.get(yard.roadId)
  for(let s=yard.s;s<=scale.s+16;s+=.5)
    assert.ok(gap(net,'stake',road.pose(s,yard.offset))>.23,'地磅 '+s)
  const receiving=net.get(dock.roadId)
  const approach=receiving.pose(dock.s-30,3)
  assert.match(routeTo(net,net.nearest(approach.x,approach.z),dock.yaw,dock,'stake').label,/从卸货台左侧绕过/)
  for(let s=dock.s+16;s>=dock.s;s-=.5)
    assert.ok(gap(net,'stake',receiving.pose(s,dock.offset))>.23,'卸货台 '+s)
  assert.equal(gap(net,'stake',receiving.pose(dock.s-2,dock.offset)),0)
})

test('两款大车可以经两端收费站和云栖服务区往返，不向地库、胡同和小车位规划路线',()=>{
  const net=fresh()
  for(const id of ['coach','stake']){
    const [a,b]=heavyStations(net,id)
    const near=p=>net.nearest(p.x,p.z,p.y)
    const via=previewRoute(net,near(a),a.yaw,[goal(net,'service'),b],id)
    for(const road of ['qingToll','merge','G3','serviceLane','binToll','bridge','home'])
      assert.ok(via.path.some(p=>p.road.id===road),road)
    assert.equal(via.path.at(-1).sign,1)
    for(const p of [via,routeTo(net,near(b),b.yaw,a,id),routeTo(net,near(a),a.yaw,b,id)]){
      assert.ok(p.total>1000)
      assert.ok(p.path.every(t=>!heavyRestriction(net,{roadId:t.road.id})))
    }
    for(const key of ['base','gate','shops','alley','yard','arcade','mews','mallLot','charge']){
      assert.ok(heavyRestriction(net,goal(net,key)),key)
      assert.equal(routeTo(net,near(a),a.yaw,goal(net,key),id),null,key)
    }
  }
})

test('超宽车道的称重、抬杆、过站和跨会话缴费只由玩家货车触发一次',()=>{
  let net=fresh(),ex=net.express
  const vehicle={gear:'D',v:2}
  const bus={heavy:'stake',fuel:.7,load:10,massKg:22600}
  const q={bus,vehicle,car:heavySpec('stake')}
  const wide=booths.length-1,axis=booths[wide]
  let fare
  for(const entry of [true,false]){
    const site=ex.sites.find(s=>s.toll&&s.entry===entry)
    for(let d=-262;d<253;d++){
      const p=site.world(fan(d,axis),d)
      p.yaw+=Math.atan((fan(d+.1,axis)-fan(d-.1,axis))*5)
      vehicle.pose=p
      ex.update(.25,q)
      assert.ok(!net.expressTraffic.some(v=>v.plazaLane===wide))
      if(d===-8){
        assert.equal(ex.actionLabel,'')
        assert.ok(ex.obstacles.includes(site.sim.arms[wide]))
        vehicle.v=0;ex.update(.3,q)
        assert.match(ex.actionLabel,entry?/称重取卡/:/缴费/)
        if(!entry)fare=Math.round((ex.dutySnapshot().odometer-bus.tolls.receipt.start)/1000*bus.tolls.receipt.cents/100)
        ex.action()
        ex.update(1,q)
        assert.equal(site.sim.plaza.arms[wide],1)
        assert.equal(site.sim.active,3)
        assert.ok(!ex.obstacles.includes(site.sim.arms[wide]))
        vehicle.v=2
      }
      assert.ok(gap(net,'stake',p,ex.obstacles)>.24,site.name+' '+d)
    }
    assert.equal(ex.snapshot().paid,0)
    const saved=ex.dutySnapshot()
    if(entry){
      assert.ok(saved.receipt.cents>90)
      bus.tolls=JSON.parse(JSON.stringify(saved))
      net=fresh();ex=net.express
      bus.massKg=12600
      vehicle.v=20
      ex.update(500,q)
      vehicle.v=2
    }else{
      assert.equal(saved.receipt,null)
      assert.ok(fare>0)
      assert.equal(saved.paid,fare)
    }
  }
})

test('柴油站按各车油箱加注，空挡或发动机运转时断开，私家车账户不变',()=>{
  for(const id of ['coach','stake'])for(const key of ['fuel','forecourt']){
    const net=fresh(),ex=net.express,marker=goal(net,key),car=heavySpec(id)
    const vehicle={pose:marker,v:0,gear:'P'},bus={heavy:id,fuel:.24,engine:true}
    const tick=()=>ex.update(1,{bus,car,vehicle})
    const personal=ex.snapshot()
    const site=key==='fuel'?ex.sites.find(s=>s.key==='service'):net.pumps
    tick();assert.match(ex.message,/0 号柴油岛/)
    vehicle.pose=site.world(46.4,92)
    assert.ok(gap(net,id,vehicle.pose)>.4)
    const info=net.nearest(vehicle.pose.x,vehicle.pose.z)
    assert.ok(routeTo(net,info,vehicle.pose.yaw,marker,id).close)
    tick();assert.equal(ex.actionLabel,'');assert.match(ex.message,/熄火/)
    bus.engine=false
    tick();assert.match(ex.actionLabel,/加柴油/)
    ex.action()
    tick()
    assert.ok(Math.abs(bus.fuel-(.24+8/car.tank))<1e-9)
    const after=bus.fuel
    vehicle.gear='N';tick()
    assert.equal(ex.actionLabel,'');assert.equal(bus.fuel,after)
    assert.deepEqual(ex.snapshot(),personal)
  }
})

test('服务区大车位和车道分属护栏两侧，连续坡路给出坡度和缓速提醒',()=>{
  const net=fresh(),ex=net.express,site=ex.sites.find(s=>s.key==='service')
  for(const id of ['coach','stake']){
    const bus={heavy:id,fuel:.66},car=heavySpec(id),vehicle={gear:'P',v:0}
    const update=pose=>{
      vehicle.pose=pose
      const info=net.nearest(pose.x,pose.z,pose.y)
      ex.update(.1,{bus,car,vehicle,info})
      return info.road
    }
    for(const d of [-45,-30,-15,0,15,30,45]){
      const p=site.world(15.05,d)
      p.yaw+=.4
      assert.ok(gap(net,id,p)>.15)
      assert.equal(update(p).id,'serviceLane')
      if(!d)assert.ok(routeTo(net,net.nearest(p.x,p.z),p.yaw,goal(net,'service'),id).close)
    }
    assert.equal(update(site.world(3.75,0)).id,'G3park')
    update(site.world(37.5,0))
    assert.match(ex.message,/检查位/)
    const r=net.get('G40')
    update(r.pose(r.length*.25,6.15))
    assert.match(ex.message,/上坡/)
    update(r.pose(r.length*.75,6.15))
    assert.match(ex.message,/连续下坡.*缓速器/)
  }
})

test('大车从 G3 分流，按 14 米后轴转弯半径斜停，驶出后可重新汇入主路',()=>{
  const net=fresh(),site=net.express.sites.find(s=>s.key==='service')
  for(const id of ['coach','stake']){
    const car=heavySpec(id),rear=car.l/2-car.rear,angle=.4,r=14
    const mid=-30-rear*Math.cos(angle)
    const bend=r*Math.sin(angle)
    const ease=value=>{
      const t=Math.min(1,Math.max(0,value))
      return t*t*(3-2*t)
    }
    // Reference the rear axle. Two tangent circular arcs meet at the
    // painted stall; translate back to the vehicle centre for contacts.
    const path=d=>{
      const t=d-mid,u=Math.abs(t)
      if(u>30)return 15.05-11.3*ease((Math.abs(d)-166)/178)
      const dx=Math.sqrt(r*r-Math.max(0,bend-u)**2)-r*Math.cos(angle)
      return 15.05+(Math.sign(t)*dx-rear*Math.sin(angle))*(1-ease((u-bend)/(30-bend)))
    }
    for(let i=-740;i<=760;i++){
      const d=mid+i/2,a=Math.atan((path(d+.03)-path(d-.03))/.06)
      const p=site.world(path(d)+rear*Math.sin(a),d+rear*Math.cos(a))
      p.yaw+=a
      assert.ok(gap(net,id,p)>.32,id+' '+d)
    }
  }
})

test('从检查位绕过油价牌驶入蓝色柴油岛，后视镜和后轴均能通过',()=>{
  const net=fresh(),site=net.express.sites.find(s=>s.key==='service')
  // A Hermite curve for the rear axle, with matching slopes at each
  // control point. The line of sight to the diesel pump crosses the
  // price pylon, so a straight chord from the inspection bay is unsafe.
  const path=d=>{
    const knots=[[0,37.5,0],[54,37.5,0],[69,40.65,.51],[75,43.47,.324],
      [92,46.1,0],[109,46.1,0],[160,32.1,0],[176,32.1,0]]
    if(d<0)return knots[0][1]
    const i=knots.findIndex(k=>k[0]>d)
    if(i<0)return knots.at(-1)[1]
    const [a,y,u]=knots[i-1],[b,z,v]=knots[i],t=(d-a)/(b-a)
    return y+(z-y)*t*t*(3-2*t)+(d-a)*(b-d)*((b-d)*u-(d-a)*v)/(b-a)**2
  }
  for(const id of ['coach','stake']){
    const car=heavySpec(id),rear=car.l/2-car.rear
    for(let d=0;d<=176;d+=.25){
      const a=Math.atan((path(d+.03)-path(d-.03))/.06)
      const p=site.world(path(d)+rear*Math.sin(a),d+rear*Math.cos(a))
      p.yaw+=a
      assert.ok(gap(net,id,p)>.115,id+' '+d)
    }
  }
})

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {buildSlice}=await import('../src/scenes/free/street-model.js')
const {MeshBasicMaterial}=await import('three')
hooks.deregister()
test('站台、库门、地磅和指示牌随对应路块装卸，前门通道保持净空',()=>{
  const net=fresh(),mat=new MeshBasicMaterial(),m=new Proxy({},{get:()=>mat})
  for(const id of ['coach','stake'])for(const p of heavyStations(net,id).slice(0,2)){
    const r=net.get(p.roadId),a=Math.floor(p.s/100)*100,z=a+100
    const b=buildSlice(m,r,{a,z,segments:r.stretches.filter(s=>s.m>=a&&s.m<z)})
    const board=b.root.getObjectByName('stationBoards')
    assert.ok(board&&board.geometry.attributes.position.count>=12)
    for(const o of b.root.children){
      const {position,uv}=o.geometry.attributes
      assert.equal(position.count,uv.count)
      assert.ok(position.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
      for(let j=0;j<position.count;j++){
        const y=position.getY(j)
        if(y<.2||y>4.2)continue
        const dx=position.getX(j)-p.x,dz=position.getZ(j)-p.z
        const x=dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw),d=dx*Math.sin(p.yaw)-dz*Math.cos(p.yaw)
        if(Math.abs(d)<6.32)assert.ok(x< -3.5||x>(id==='coach'?4.75:3.65),[p.label,o.name,x,y,d].join(' '))
      }
    }
    b.dispose()
  }
  mat.dispose()
})
