import {driveHint,exitRestriction} from '../src/scenes/free/access.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {createState,nearest} from '../src/physics/motor.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {floorY,makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {routeTo,clockLabel,previewRoute,itineraries} from '../src/scenes/free/navigation.js'
import {configureStreets,updateBays} from '../src/scenes/free/streets.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {walkSpace}=await import('../src/walk/space.js')
const {explore}=await import('../src/walk/service-tour.js')
const {inspection}=await import("../src/walk/inspection.js")
const {pickupTask}=await import("../src/walk/pickup.js")
const {walkMotion}=await import('../src/walk/motion.js')
hooks.deregister()
const net=configureStreets(makeNetwork(addExpress),73)
const dm=fleet.find(c=>c.id==='sealdmi')
const roadIds=path=>path.map(e=>e.road.id)
const goal=k=>net.places.find(p=>p.key===k)
const path=(p,key)=>routeTo(net,net.nearest(p.x,p.z,p.y),p.yaw,goal(key))?.path
const load=storage=>freeLayout(dm,false,[],storage)
function saveStore(){
  let record=JSON.stringify({seed:24})
  return {setItem(k,v){record=v},getItem(){return record}}
}
test('the city ring, alleys and motorway share a continuous frame',()=>{
  const total=ids=>ids.split(' ').reduce((n,k)=>n+net.get(k).length,0)
  const ring=total('village school avenue south bridge river home')
  const side=total('shops yard hutong old')
  const outer=total('G3 G3park G40 G40bay G40north G40south G3south')
  assert.ok(ring>6000&&ring<10000)
  assert.ok(side>2000&&side<4000)
  assert.ok(outer>20000&&outer<30000)
  for(const r of net.roads){
    for(const [id,s] of [[r.from,0],[r.to,r.length]]){
      const p=r.pose(s),node=net.nodes.get(id)
      assert.ok(Math.hypot(p.x-node.x,p.y-node.y,p.z-node.z)<.08,r.id)
    }
    assert.ok(path(r.pose(r.length*.5,r.oneWay?0:1.81),'base'),r.id+' cannot go home')
  }
  for(const p of net.places)assert.ok(path(goal('base'),p.key),p.key)
})
test('route options use real forks, service lanes and a missed-exit connector',()=>{
  assert.deepEqual(roadIds(path(goal('base'),'yard')),['garage','ramp','village','shops','yard'])
  const outbound=path(goal('base'),'service')
  assert.deepEqual(roadIds(outbound),['garage','ramp','village','school','avenue','qingToll','merge','G3','serviceLane'])
  assert.ok(!roadIds(path(goal('base'),'bin')).includes('serviceLane'))
  const missed=path(net.get('G40south').pose(300,6.15),'base')
  assert.deepEqual(roadIds(missed).slice(0,4),['G40south','returnRamp','tollApproach','binToll'])
  assert.ok(missed.every(e=>e.sign===1||!e.road.oneWay))
})
test('a driver under an interchange stays on the lower road',()=>{
  let found=0
  for(const id of ['merge','leave','returnRamp','tollApproach']){
    const road=net.get(id)
    for(let s=0;s<road.length;s+=1){
      const p=road.pose(s),q=net.nearest(p.x,p.z,p.y)
      assert.ok(Math.abs(q.y-p.y)<.1,id)
      const high=net.nearest(p.x,p.z,p.y+8.3)
      if(high.dist<5&&high.y-p.y>5)found++
    }
  }
  assert.ok(found>5,'no upper/lower overlap tested')
})

test('the two-way gate responds to the correct lane, with a solid divider',()=>{
  const l=load(saveStore()),s=createState(l,dm)
  const p=l.net.get('ramp').pose(79,1.76)
  assert.equal(s.pose.y,floorY)
  s.pose=l.net.get('ramp').pose(73,1.76)
  l.advance(s,0)
  assert.ok(nearest(p,l,dm)<=0)
  for(let i=0;i<25;i++)l.advance(s,.05)
  assert.ok(nearest(p,l,dm)>.2)
  assert.ok(nearest({...p,z:-p.z},l,dm)<=0)
  assert.ok(nearest({...p,z:0},l,dm)<=0)
  assert.equal(l.session.gates[0].angle,1)
  assert.equal(l.session.gates[1].angle,0)
  const portal={...p,x:23,y:floorY}
  l.contacts(portal)
  assert.ok(nearest(portal,l,dm)>.2)
  assert.ok(nearest(portal,makeLayout(0,dm),dm)<=0)
})
test('vacancies change beyond sight while the kerbside training gap stays clear',()=>{
  const l=load(saveStore())
  const bays=l.net.bays,p=bays.find(b=>b.reserved&&b.road.id==='shops')
  assert.ok(!p.busy&&bays.length>=60)
  const vehicle={pose:p}
  updateBays(l.net,vehicle,0,24)
  const before=bays.map(b=>b.busy)
  updateBays(l.net,vehicle,69,24)
  assert.ok(bays.some((b,i)=>b.busy!==before[i]))
  bays.forEach((b,i)=>{
    if(Math.hypot(b.x-p.x,b.z-p.z)<340)assert.equal(b.busy,before[i])
    if(b.fixed||b.reserved)assert.equal(b.busy,b.fixed)
  })
  assert.ok(bays.filter(b=>b.busy&&Math.hypot(b.x-p.x,b.z-p.z)<=p.l+.01).length===2)
})
test('restore at the same kerb, stopped and facing the same way, with the same clock, route and steering',()=>{
  const storage=saveStore(),l=load(storage),s=createState(l,dm)
  s.pose=l.net.get('shops').pose(226.7,5.125)
  s.wheel=84;s.headlampMode=2
  l.advance(s,.1)
  assert.ok(nearest(s.pose,l,dm)>0)
  l.session.seconds=86396;l.session.metres=12830
  l.navigate(goal('service'))
  assert.ok(l.persist())
  const next=load(storage),v=createState(next,dm)
  assert.ok(next.session.restored)
  assert.equal(next.session.wheel,84)
  assert.equal(next.session.lights,2)
  assert.equal(next.session.metres,12830)
  assert.equal(next.session.destination.key,'service')
  assert.equal(clockLabel(next.session.seconds),'23:59')
  for(const key of ['x','z','yaw'])assert.equal(v.pose[key],s.pose[key])
  assert.ok(!v.v&&v.gear==='P'&&v.gap>0)
  next.advance(v,1)
  assert.equal(clockLabel(next.session.seconds),'00:00')
  assert.equal(clockLabel(l.session.seconds),'23:59')
  for(const invalid of ['{',JSON.stringify({pose:{x:8888,z:8888,yaw:0,y:0}})]){
    storage.setItem(null,invalid)
    assert.equal(load(storage).start.z,6.15)
  }
})
function onFoot(road,s){
  const l=load(saveStore()),v=createState(l,dm)
  v.pose=l.net.get(road).pose(s,0)
  l.advance(v,0)
  const site=l.atSite(v.pose)
  const space=walkSpace({layout:l,car:dm,state:v}),out=space.exit()
  assert.ok(out,road)
  const q=walkMotion(space,out,dm)
  q.phase='walk';q.progress=1
  const step=()=>{l.advance(v,.05,q.person);q.advance(.05);q.task?.tick()}
  return {l,v,site,space,out,q,step}
}
test('service visitors can walk through the opening doors, then back to their car',()=>{
  const {q,site,step}=onFoot('serviceLane',430)
  for(const i of [0,7]){
    assert.ok(explore(q,site,i),'route '+i)
    for(let j=0;j<1100&&q.trail;j++)step()
    assert.match(q.notice||'',i===0?/已到服务大厅/:/已回到车旁/)
  }
})
test('应急带标牌下行人可通行，镜头不会穿过高处的牌面',()=>{
  const {site,space}=onFoot('emergencyLane',431)
  for(const x of [14.84,15.48,16.15]){
    const p=site.world(x,15)
    assert.ok(space.open(p.x,p.z))
    assert.ok(!space.eyeClear(p.x,p.y+2.9,p.z))
  }
  for(const x of [14.31,16.79]){
    const p=site.world(x,15)
    assert.ok(!space.open(p.x,p.z))
  }
})
test('only the right door opens in the emergency box and a triangle can be placed via the protected walkway',()=>{
  const {l,q,v,site,step}=onFoot('emergencyLane',431)
  assert.ok(site?.refuge)
  assert.equal(l.atSite(site.world(11,47)),undefined)
  assert.equal(l.atSite({...v.pose,yaw:v.pose.yaw+Math.PI}),undefined)
  assert.equal(q.out.side,1)
  const t=q.task=inspection(q,dm,site)
  function go(){
    t.act()
    for(let j=0;j<3200&&(q.trail||t.animation);j++)step()
    assert.ok(!q.trail&&!t.animation)
  }
  go();go()
  assert.ok(t.alarm)
  t.act(true)
  assert.ok(!t.warning&&!t.animation)
  go();go()
  assert.ok(t.finished&&t.warning?.metres>163.7&&t.warning.metres<164.8,JSON.stringify(t.prompt()))
})
test('a lift departure unlocks the actual 026 vehicle before walking to its door',()=>{
  const l=load(saveStore()),v=createState(l,dm)
  l.advance(v,0)
  const space=walkSpace({layout:l,car:dm,state:v})
  const q=walkMotion(space,space.exit(),dm)
  const t=q.task=pickupTask(q,dm,l.deck,{pickup:true,drive:true})
  q.person.y=space.height(q.person.x,q.person.z)
  assert.ok(t.locked&&t.prompt()[1].includes('026'))
  t.board()
  let flash=false,walking=false
  for(let i=0;i<700&&q.phase!=='done';i++){
    q.advance(.04);t.tick()
    flash||=t.flash
    walking||=!!q.trail
    assert.ok(Math.abs(q.person.y-floorY)<.01)
  }
  assert.ok(walking&&flash&&!t.locked)
  assert.equal(q.phase,'done')
})
test('recommended routes preserve the chosen branch and do not reset the driver at a stop',()=>{
  const expected=['serviceLane leave binToll bridge old hutong yard shops','south bridge river home',
    'shops yard hutong old river home','G40south returnRamp tollApproach binToll bridge',
    'school outer forecourt outer school','mall hutong arcade hutong old quay parkLot quay south']
  assert.equal(itineraries.length,expected.length)
  const start=net.nearest(0,6.15,floorY)
  itineraries.forEach(([,keys],i)=>{
    const points=keys.split(' ').map(goal)
    const route=previewRoute(net,start,0,points)
    const ids=roadIds(route.path).filter((id,j,all)=>id!==all[j-1])
    let cursor=-1
    for(const k of expected[i].split(' ')){
      cursor=ids.indexOf(k,cursor+1)
      assert.ok(cursor>=0,ids.join('/'))
    }
    assert.equal(ids.at(-1),'garage')
    if(i===1||i===2)assert.ok(!ids.includes('qingToll'))
  })
  const storage=saveStore(),l=load(storage),v=createState(l,dm)
  l.advance(v,0)
  l.navigate(goal('shops'),[goal('yard'),goal('alley'),goal('base')])
  v.pose=l.net.get('shops').pose(226.7,5.125)
  l.advance(v,.3)
  const after=v.pose
  assert.equal(l.session.destination.key,'yard')
  assert.ok(l.persist())
  const restored=load(storage)
  assert.equal(restored.session.destination.key,'yard')
  assert.deepEqual(restored.session.remaining.map(p=>p.key),['alley','base'])
  assert.equal(v.pose,after)
  assert.ok(routeTo(net,net.nearest(goal('fuel').x,goal('fuel').z),0,goal('fuel')).close)
})
test('pedestrians stop at street furniture and the edge of paved junctions',()=>{
  const l=load(saveStore()),v=createState(l,dm)
  v.pose=l.net.get('shops').pose(226.7,5.125)
  l.advance(v,0)
  const space=walkSpace({layout:l,car:dm,state:v})
  for(const {p} of l.net.get('shops').furniture)assert.ok(!space.open(p.x,p.z))
  assert.ok(!space.open(690,-346))
  assert.ok(!space.open(640,-460+36))
})

test('approach loops recognise one facing lane, never a passing pedestrian',()=>{
  const l=load(saveStore()),s=createState(l,dm),r=l.net.get('ramp')
  const [out,back]=l.session.gates
  const tick=(n,walker)=>{for(let i=0;i<n;i++)l.advance(s,.05,walker)}
  s.pose=r.pose(56,1.76)
  tick(31,{x:101,z:1.9,y:0,yaw:0})
  assert.equal(out.angle,0)
  s.pose=r.pose(73,1.76)
  s.pose.yaw+=Math.PI
  tick(31)
  assert.equal(out.angle,0)
  s.pose=r.pose(73,1.76)
  tick(3)
  assert.equal(out.angle,0)
  tick(12)
  assert.ok(out.angle>.45&&out.angle<.9)
  assert.ok(out.arm.l<out.box.l&&out.arm.z>out.box.z)
  tick(16)
  assert.equal(out.angle,1)
  assert.equal(back.angle,0)
  s.pose=r.pose(91,1.76)
  tick(80,{x:102.2,z:1.67,y:0,yaw:0})
  assert.equal(out.angle,1)
  tick(44)
  assert.ok(out.angle<1&&out.angle>0)
  tick(14,{x:102,z:.95,y:0,yaw:0})
  assert.equal(out.angle,1)
  tick(72)
  assert.equal(out.angle,0)
  assert.equal(back.angle,0)
})
test('the raised entrance walk meets the road and leads through the pedestrian gate',()=>{
  const l=load(saveStore()),s=createState(l,dm)
  s.pose=l.net.get('ramp').pose(69,1.77)
  l.advance(s,0)
  const space=walkSpace({layout:l,car:dm,state:s})
  assert.equal(space.height(98,-5.3),.12)
  assert.equal(space.height(98,-1.8),0)
  assert.ok(space.open(97,-3.69))
  for(let x=98.5;x<105.5;x+=.07)assert.ok(space.open(x,-5.32),String(x))
  for(const [x,z] of [[102,-4.49],[102,-6.13],[102,-7.62],[102,5.8],[96.6,-7.35],[99.12,4.43],[102,0],[102,1.7]]){
    assert.ok(!space.open(x,z),[x,z].join(','))
  }
  assert.ok(!space.open(82,3.72))
})

test('the journey panel only offers an exit where a stationary driver can actually walk',()=>{
  const layout=load(saveStore()),s=createState(layout,dm)
  const show=(pose,v=0)=>{
    s.pose=pose;s.v=v;s.gear=v?'D':'P'
    layout.advance(s,.3)
    return layout.net.express.message||driveHint(layout)
  }
  for(const [id,at,v] of [['G3',1200,25],['G3',1200,0],['qingToll',46,4],['merge',1500,15],
    ['serviceLane',225,6],['emergencyLane',230,5]]){
    const pose=layout.net.get(id).pose(at,id==='G3'?6.15:0)
    assert.doesNotMatch(show(pose,v),/Y 下车/)
    assert.ok(exitRestriction(layout.session.info.road,layout.atSite(pose)))
  }
  const bay=layout.net.places.find(p=>p.key==='emergency')
  assert.match(show(bay),/已停稳 · Y 下车检查/)
  assert.match(show({...bay,yaw:bay.yaw+Math.PI}),/顺向停入黄框/)
  assert.doesNotMatch(show(bay,-.1),/已停稳/)
  assert.match(show(layout.net.places.find(p=>p.key==='service')),/Y 下车/)
})
