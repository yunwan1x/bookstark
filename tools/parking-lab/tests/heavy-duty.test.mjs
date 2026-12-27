import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {createState,nearest} from '../src/physics/motor.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {takeHeavy,leaveHeavy,heavyDoor,heavyCommand,parkedHeavy} from '../src/scenes/free/heavy-duty.js'
import {atBay,driveLock,requestWork,stationHint} from '../src/scenes/free/heavy-work.js'
import {channels,booths} from '../src/scenes/highway/toll-layout.js'
import {heavyTarget,routeTo} from '../src/scenes/free/navigation.js'
import {takeCoach,returnCoach} from '../src/scenes/free/bus-duty.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {walkSpace,localPoint}=await import('../src/walk/space.js')
const {walkMotion}=await import('../src/walk/motion.js')
const {inspection}=await import('../src/walk/inspection.js')
hooks.deregister()

function scene(storage={value:{seed:24},getItem(){return JSON.stringify(this.value)},setItem(k,v){this.value=JSON.parse(v)}}){
  const car=driverCars[0],layout=freeLayout(car,false,[],storage),q=layout.session
  const personal=createState(layout,car)
  if(!q.resumeHeavy)layout.advance(personal,0)
  function pick(id){
    const s=takeHeavy(layout,personal,id)
    assert.equal(typeof s,'object',typeof s==='string'?s:'')
    const d=q.bus
    function run(n=1){
      for(let i=0;i<n;i++)layout.advance(s,.1)
    }
    // Dock the stopped vehicle at surveyed locations. Dynamic approaches
    // and steering are exercised separately in heavy-drive.
    function park(i){
      const {x,y,z,yaw}=d.stations[i]
      s.pose={x,y,z,yaw,bankAngle:0,gradeAngle:0}
      d.previous={x,z}
      run()
      assert.ok(atBay(d,i))
      assert.ok(nearest(s.pose,layout,d.spec)>0)
    }
    const act=()=>requestWork(d,layout)
    const cmd=k=>heavyCommand(layout,k)
    run()
    return {q,d,s,run,park,cmd,act,storage,layout,personal}
  }
  return {pick,q,personal,layout,storage}
}
test('长途客车 · 同站不同车道不能检票，作业中断能续接，原车行程不变',()=>{
  const original=scene()
  original.layout.navigate(original.layout.net.places.find(o=>o.key==='shops'))
  const a=original.pick('coach')
  a.s.pose.z-=5
  assert.ok(stationHint(a.d,0))
  a.act();assert.equal(a.d.phase,'free')
  a.park(0)
  a.cmd('6');a.act();a.act();a.act();a.act()
  assert.equal(a.d.baggage,4)
  a.act();assert.equal(a.d.operation,null)
  heavyDoor(a.d,'front');a.run(11)
  a.act();a.run(25)
  assert.ok(a.d.passengers>0&&a.d.passengers<6)
  assert.ok(a.q.traffic.people.some(v=>v.id>=7420))
  assert.ok(heavyDoor(a.d,'front'))
  assert.ok(driveLock(a.d))
  a.layout.persist()
  const b=scene(a.storage)
  assert.equal(b.q.resumeHeavy,'coach')
  const {d,q,layout,s,run,act,park}=b.pick(b.q.resumeHeavy)
  assert.equal(s.gear,'P');assert.equal(d.engine,false)
  assert.equal(d.passengers,a.d.passengers)
  run(60)
  assert.equal(d.phase,'outbound')
  assert.equal(q.destination.key,'coachEast')
  assert.equal(d.passengers,6)
  heavyDoor(d,'front');run(10);park(1)
  heavyDoor(d,'middle');run(10);act();run(85)
  assert.equal(d.passengers,0)
  act();act();act()
  heavyDoor(d,'middle');run(10)
  assert.equal(d.baggage,0)
  assert.equal(q.destination.key,'coachWest')
  park(0);act();act()
  assert.equal(d.trips,1);assert.equal(d.lastTrip.delivered,6)
  assert.equal(leaveHeavy(layout),b.personal)
  assert.equal(q.destination.key,'shops')
})
test('货车 · 绑定实际吨位和地磅，未捆扎禁止挂挡，过磅后经服务区运抵东仓',()=>{
  const {d,s,q,layout,act,cmd,park,run}=scene().pick('stake')
  cmd('steel');cmd('via');act();act();run(61)
  assert.equal(d.load,16)
  cmd('engine')
  assert.ok(driveLock(d))
  act();assert.ok(driveLock(d))
  act();assert.equal(driveLock(d),undefined)
  assert.equal(q.destination.key,'stakeScale')
  act();assert.equal(d.phase,'scale')
  park(2);act()
  assert.equal(d.weighed,28600)
  assert.equal(q.destination.key,'service')
  assert.equal(q.remaining[0].key,'stakeEast')
  run()
  assert.ok(q.route)
  park(1);act();assert.equal(d.phase,'outbound')
  cmd('engine');act();act();act();run(54)
  assert.equal(d.load,0);assert.equal(d.delivered,16)
  assert.equal(d.massKg,d.spec.tare)
  park(0);act();act()
  assert.equal(d.lastTrip.delivered,16)
  assert.equal(layout.navigate(layout.net.places.find(p=>p.key==='base')),false)
  assert.equal(s.gear,'P')
})
for(const id of ['coach','stake']){
  test(id+' · 驾驶员可从车门下车，检查各轴与前后，再返回座舱',()=>{
    const {d,s,q,layout}=scene().pick(id)
    const space=walkSpace({layout,car:d.spec,state:s})
    const out=space.exit()
    assert.ok(out)
    assert.equal(out.side,id==='coach'?1:-1)
    const walk=walkMotion(space,out,d.spec)
    walk.task=inspection(walk,d.spec,{},d)
    assert.equal(walk.task.checks.length,id==='coach'?6:10)
    function tick(){
      walk.advance(.05,{})
      walk.task.tick()
      assert.ok(Number.isFinite(walk.actor().y))
    }
    for(let i=0;i<85;i++)tick()
    assert.equal(walk.phase,'walk')
    for(const check of walk.task.checks){
      walk.task.act()
      for(let i=0;i<480&&d.checks<walk.task.checks.indexOf(check)+1;i++)tick()
      assert.equal(check.done,true,check.name+JSON.stringify(walk.task.prompt()))
    }
    assert.equal(walk.task.finished,true)
    assert.equal(d.checks,walk.task.checks.length)
    walk.back()
    for(let i=0;i<400&&walk.phase!=='done';i++)tick()
    assert.equal(walk.phase,'done')
    assert.equal(q.bus,d)
  })
  test(id+' · 不能在原车占用车位时重叠接车，交车后从车门再接车',()=>{
    const a=scene(),v=a.q.heavyFleet[id].model
    const pose=a.personal.pose
    a.personal.pose={x:v.x,z:v.z,y:v.y,yaw:v.yaw}
    assert.match(takeHeavy(a.layout,a.personal,id),/障碍/)
    a.personal.pose=pose
    const {q,layout,d,cmd,run}=a.pick(id)
    assert.equal(q.heavyParked.length,1)
    cmd('engine');assert.match(leaveHeavy(layout),/熄火/);cmd('engine')
    assert.equal(leaveHeavy(layout),a.personal);layout.advance(a.personal,0)
    assert.equal(q.heavyParked.length,2)
    const near={...localPoint(v,id==='coach'?2:-2,-4.7),y:v.y}
    assert.equal(parkedHeavy(q,near),v)
    const recovered=a.pick(id)
    assert.equal(recovered.d,d)
    for(const code of ['engineFault','air','tyre']){
      cmd(code);assert.ok(d.fault)
      cmd('repair');run(51)
      assert.equal(d.fault,'')
    }
  })
}
test('公交接班后切到大车再交车保留公交位置及联系人',()=>{
  const g=scene(),bus=takeCoach(g.layout,g.personal)
  assert.equal(typeof bus,'object')
  g.layout.advance(bus,0)
  const first=g.q.duty
  first.front=first.middle=0;first.frontOpen=first.middleOpen=false;first.model.hold=-1
  assert.equal(returnCoach(g.q),g.personal)
  g.layout.advance(g.personal,0)
  g.pick('stake')
  assert.equal(g.q.standbyBus,first)
  assert.equal(leaveHeavy(g.layout),g.personal)
  assert.equal(g.q.duty,first)
  assert.equal(takeCoach(g.layout,g.personal),bus)
})
test('门已收到关闭指令时不能检票或下客，再按任务操作不会抹掉服务区',()=>{
  const {d,act,cmd,run,q,park}=scene().pick('coach')
  cmd('via');cmd('6');act();act();act();act()
  heavyDoor(d,'front');run(10)
  heavyDoor(d,'front');act()
  assert.equal(d.operation,null)
  run(15);assert.equal(d.passengers,0)
  heavyDoor(d,'front');run(10);act();run(80);act()
  assert.equal(q.destination.key,'service')
  assert.equal(q.remaining[0].key,'coachEast')
  heavyDoor(d,'front');run(10);park(1)
  heavyDoor(d,'middle');run(10);heavyDoor(d,'middle');act()
  assert.equal(d.operation,null)
  assert.equal(d.passengers,6)
})
test('下车时按实际轮位存档，读档只续查剩余点位',()=>{
  function resume(h){
    const space=walkSpace({layout:h.layout,car:h.d.spec,state:h.s})
    const w=walkMotion(space,space.exit(),h.d.spec)
    w.task=inspection(w,h.d.spec,{},h.d)
    w.phase='walk'
    return w
  }
  const a=scene().pick('stake'),w=resume(a)
  for(const i of [0,3,8]){
    Object.assign(w.person,w.task.checks[i].spot)
    w.task.act();w.time+=3;w.task.tick()
  }
  assert.equal(a.d.checks,3)
  a.layout.persist()
  const b=scene(a.storage).pick('stake'),r=resume(b)
  assert.deepEqual(r.task.checks.map((o,i)=>o.done?i:-1).filter(i=>i>=0),[0,3,8])
  assert.equal(b.d.checks,3)
})
test('大车休息要对准斜列停车位，驶入入口和斜压线均不计休息',()=>{
  for(const id of ['coach','stake']){
    const {s,d,layout,cmd}=scene().pick(id)
    const site=layout.net.express.sites.find(o=>o.kind==='service')
    s.pose=site.world(11,-101);cmd('rest')
    assert.equal(d.rested,false)
    s.pose=site.world(15.05,-30);cmd('rest')
    assert.equal(d.rested,false)
    s.pose.yaw+=.4;cmd('rest')
    assert.equal(d.rested,true)
  }
})
test('路边保存、交车以后，刷新占用率不能在停留的大车中生成第二辆车',()=>{
  for(const [x,z] of [[531.65,-1375.5],[2486.15,-201.3]]){
    const a=scene().pick('stake')
    a.s.pose={x,z,y:0,yaw:Math.PI,gradeAngle:0,bankAngle:0}
    a.layout.advance(a.s,0)
    a.layout.persist()
    const b=scene(a.storage)
    const r=b.pick('stake')
    assert.equal(r.s.pose.x,x)
    const p=leaveHeavy(r.layout)
    r.q.time=202
    r.layout.advance(p,0)
    assert.equal(b.pick('stake').s.pose.x,x)
  }
})

test('两款车的安全带与锁车联锁，交车上锁后可正常接车',()=>{
  for(const id of ['coach','stake']){
    const a=scene().pick(id)
    a.cmd('engine')
    a.cmd('belt');a.run()
    assert.match(driveLock(a.d),/安全带/)
    assert.equal(a.d.model.belt,false)
    a.layout.persist()
    const r=scene(a.storage).pick(id)
    assert.equal(r.d.belt,false)
    r.cmd('belt');r.cmd('engine')
    assert.equal(driveLock(r.d),undefined)
    r.d.walking=true
    r.cmd('lock')
    assert.equal(r.d.locked,false)
    r.cmd('engine')
    r.cmd('lock')
    assert.match(heavyDoor(r.d,'front'),/上锁/)
    r.cmd('lock')
    r.d.walking=false
    assert.equal(leaveHeavy(r.layout),r.personal)
    assert.equal(r.d.locked,true)
    assert.equal(takeHeavy(r.layout,r.personal,id),r.s)
    assert.equal(r.d.locked,false)
  }
})
test('检票或下车作业从已有进度继续时，乘客人数不会跳回起点',()=>{
  const {d,act,run,park}=scene().pick('coach')
  d.phase='boarding';d.passengers=4
  heavyDoor(d,'front');run(11);act();run()
  assert.equal(d.passengers,4)
  run(100);assert.equal(d.passengers,12)
  heavyDoor(d,'front');run(11);park(1)
  d.passengers=5
  heavyDoor(d,'middle');run(11);act();run()
  assert.equal(d.passengers,5)
  run(80);assert.equal(d.passengers,0)
})

test('车尾尚在收费杆下不能交车，车尾过杆后能交回',()=>{
  for(const id of ['coach','stake']){
    const {d,s,q,layout,personal,run}=scene().pick(id)
    const site=layout.net.express.sites.find(o=>o.key==='qing')
    const lane=id==='coach'?channels[1]:booths.at(-1)
    s.pose=site.world(lane,-8);run(4)
    layout.net.express.action()
    run(15)
    s.pose=site.world(lane,2.9);run()
    assert.match(leaveHeavy(layout),/栏杆/)
    assert.equal(q.bus,d)
    s.pose=site.world(lane,14);run(3)
    assert.equal(leaveHeavy(layout),personal)
  }
})
test('地图大车落点和实际柴油岛、大车位一致，经过检查位也能按途经顺序驶离',()=>{
  const a=scene().pick('stake'),{d,s,q,layout,cmd,run}=a,net=layout.net
  const area=net.express.sites.find(o=>o.key==='service')
  for(const key of ['service','forecourt','fuel']){
    const base=net.places.find(o=>o.key===key)
    const goal=heavyTarget(net,base)
    const pos=(key==='forecourt'?net.pumps:area).local(goal)
    assert.ok(Math.abs(pos.l-(key==='service'?15.05:46.4))<.01)
    assert.equal(heavyTarget(net,goal),goal)
    assert.ok(routeTo(net,net.nearest(goal.x,goal.z),goal.yaw,base,'stake').close)
    assert.equal(base.heavyStop,undefined)
  }
  d.phase='outbound';d.viaService=true;cmd('navigate')
  s.pose=area.world(3.75,0);run(4)
  assert.equal(q.destination.key,'service')
  s.pose=area.world(37.5,0);run(4)
  s.pose=area.world(46.4,92);run(4)
  s.pose=net.get('G40').pose(10,6.15);run(4)
  assert.equal(q.destination.key,'stakeEast')
  assert.equal(d.rested,false)
  assert.equal(d.visited,true)
  layout.persist()
  const b=scene(a.storage).pick('stake')
  b.act()
  assert.equal(b.q.destination.key,'stakeEast')
})
test('地磅校验双胎外缘和车身角度，卸货要求车尾靠近胶墩',()=>{
  const {d,s,act,cmd,run,park,layout,q}=scene().pick('stake')
  cmd('steel');act();act();run(62);act();act()
  const place=(id,dist,offset,angle=0)=>{
    s.pose=layout.net.get(id).pose(dist,offset);s.pose.yaw+=angle;run(4)
    assert.equal(q.route.close,false)
    act()
  }
  place('outer',335,10.95)
  assert.equal(d.weighed,0)
  place('outer',335,12,.19)
  assert.equal(d.weighed,0)
  park(2);act();assert.equal(d.weighed,28600)
  place('home',1543.3,12)
  assert.equal(d.tarp,true)
  place('home',1540,12,.11)
  assert.equal(d.tarp,true)
  park(1);act()
  assert.equal(d.tarp,false)
})
