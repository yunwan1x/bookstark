import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeNetwork} from '../src/scenes/free/network.js'
import {routeTo} from '../src/scenes/free/navigation.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {createState,shiftGear,step,nearest} from '../src/physics/motor.js'
import {curvature} from '../src/physics/physics.js'
import {driverCars} from '../src/controls/drivers.js'
import {channels,fan} from '../src/scenes/highway/toll-layout.js'
import {entryPlane,entrance} from '../src/scenes/highway/service-plan.js'

const network=()=>configureStreets(makeNetwork(addExpress),137)
const goal=(net,key)=>net.places.find(p=>p.key===key)
const around=(net,p)=>net.nearby(p.x,p.z).concat(net.express.obstacles).filter(o=>
  Math.abs(o.y-p.y)<2&&Math.abs(o.x-p.x)<14+o.w+o.l&&Math.abs(o.z-p.z)<14+o.w+o.l)

test('all three channels of both toll plazas and the marked stops fit each car including mirrors',()=>{
  const net=network()
  const gap=(p,car)=>nearest(p,{obstacles:around(net,p),parked:[],includeMirrors:true},car,{})
  for(const car of driverCars){
    for(const site of net.express.sites.filter(s=>s.toll)){
      for(const lane of channels)for(let s=-225;s<=220;s+=2){
        const p=site.world(fan(s,lane),s)
        p.yaw+=Math.atan((fan(s+.1,lane)-fan(s-.1,lane))*5)
        assert.ok(gap(p,car)>.15,[car.id,site.name,lane,s].join(' '))
      }
    }
    for(const key of ['charge','fuel','service','emergency']){
      assert.ok(gap(goal(net,key),car)>.15,car.id+' '+key)
    }
  }
})

test('ETC checks speed and manual payment is stationary and survives saving under the arm',()=>{
  const ex=network().express,[entry,exit]=ex.sites
  const state={car:driverCars[0],vehicle:{gear:'D',pose:entry.world(channels[0],-8),v:7}}
  const tick=(site,i=0)=>{ex.update(1,state);return ex.obstacles.includes(site.sim.arms[4+i])}
  assert.ok(tick(entry))
  assert.match(ex.message,/ETC/)
  state.vehicle.v=4
  assert.ok(!tick(entry))
  assert.ok(ex.obstacles.includes(entry.sim.arms[5]))
  assert.equal(ex.snapshot().receipt,null)
  state.vehicle.pose=entry.world(channels[0],5)
  tick(entry)
  assert.equal(ex.snapshot().receipt.type,'ETC')
  state.vehicle.pose=exit.world(channels[1],-6)
  assert.ok(tick(exit,1))
  assert.equal(ex.actionLabel,'')
  state.vehicle.v=0
  assert.ok(tick(exit,1))
  assert.match(ex.actionLabel,/缴费/)
  ex.action()
  assert.ok(!tick(exit,1))
  const saved=ex.snapshot(),next=network().express
  next.restore(saved)
  const booth=next.sites[1]
  state.vehicle.pose=booth.world(channels[1],2.6)
  next.update(.2,state)
  assert.ok(!next.obstacles.includes(booth.sim.arms[5]))
  assert.equal(next.snapshot().paid,0)
  state.vehicle.pose=booth.world(channels[1],5)
  for(let i=0;i<10;i++)next.update(.2,state)
  assert.equal(next.snapshot().paid,1)
  assert.equal(next.snapshot().receipt,null)
})

test('walk from the accessible crossing into the hall and operate the glass doors',()=>{
  const net=network(),ex=net.express,site=ex.sites.find(s=>s.key==='service')
  const state={vehicle:{pose:goal(net,'service'),gear:'P',v:0}}
  const doors=()=>ex.obstacles.filter(o=>o.name==='感应门').length
  ex.update(1,state)
  assert.equal(doors(),2)
  state.walker=site.world(entryPlane-1,entrance)
  ex.update(.8,state)
  assert.equal(doors(),0)
  assert.ok(ex.walkHeight(site.world(45.75,entrance))<.1)
  assert.equal(ex.walkHeight(site.world(47,entrance)),.127)
  state.walker=site.world(60,entrance)
  ex.update(2,state)
  assert.equal(doors(),2)
  assert.equal(ex.walkHeight(state.walker),.145)
  assert.match(ex.message,/服务大厅/)
})

test('only a parked, compatible car may replenish and shifting to drive disconnects it',()=>{
  for(const car of driverCars)for(const key of ['fuel','charge']){
    const net=network(),ex=net.express,vehicle={pose:goal(net,key),v:0,gear:'D'}
    const tick=()=>ex.update(1,{car,vehicle})
    tick()
    assert.equal(ex.actionLabel,'')
    vehicle.gear='P'
    tick()
    const allowed=key==='fuel'?!car.ev:car.ev||car.phev
    assert.equal(!!ex.actionLabel,allowed)
    if(!allowed)continue
    const meter=key==='fuel'?'refuel':'charge',before=ex.snapshot()[meter]
    ex.action()
    tick()
    assert.match(ex.actionLabel,/停止/)
    const after=ex.snapshot()[meter]
    assert.ok(after>before)
    vehicle.gear='D'
    tick()
    assert.equal(ex.actionLabel,'')
    assert.equal(ex.snapshot()[meter],after)
  }
})

// Pure pursuit supplies only steering, pedals and the manual-toll button.
// The stock chassis drives every metre, including the interchange underpasses.
// Main-line NPCs are covered separately. Toll traffic and parked cars stay live.
function driveRoute(missed,extraLap=false){
  const net=network(),ex=net.express,car=driverCars.find(c=>c.phev)
  const lap=extraLap?['G3','G3park','G40','G40bay','G40north','G40south','G3south']:[]
  const roads=['qingToll','merge',...lap,'G3','serviceLane','G40','emergencyLane','G40north',
    ...(missed?['G40south','returnRamp']:['leave']),'tollApproach','binToll'].map(id=>net.get(id))
  let length=0
  const starts=roads.map(road=>{const s=length;length+=road.length;return s})
  function point(distance){
    const index=Math.max(0,starts.findLastIndex(u=>u<=distance))
    const road=roads[index],along=distance-starts[index]
    return {road,along,next:roads[index+1],pose:road.drivePose?.(along)??road.pose(along,road.custom?0:6.15)}
  }
  const layout={freeDrive:true,includeMirrors:true,parked:[],obstacles:[],start:point(30).pose,
    surface(x,z,yaw=0,y){
      const q=net.nearest(x,z,y),a=yaw-q.yaw
      return {y:q.y,gradeAngle:q.gradeAngle*Math.cos(a),bankAngle:-q.gradeAngle*Math.sin(a),
        kind:q.road.kind,limit:q.road.limit}
    }}
  const vehicle=createState(layout,car),state={car,vehicle}
  shiftGear(vehicle,'D',false,true)
  let progress=30,dt=1/15
  for(let t=0;progress<length-10&&t<4500;t+=dt){
    ex.update(dt,state)
    if(ex.actionLabel)ex.action()
    const {road,along,next,pose:p}=point(progress)
    const {pose,v}=vehicle
    const dist=(pose.x-p.x)*Math.sin(p.yaw)-(pose.z-p.z)*Math.cos(p.yaw)
    const offset=(pose.x-p.x)*Math.cos(p.yaw)+(pose.z-p.z)*Math.sin(p.yaw)
    progress+=Math.min(1.25*v*dt+.1,dist)
    const goal=point(progress+5.3+v*.72).pose
    const dx=goal.x-pose.x,dz=goal.z-pose.z
    const k=2*(dx*Math.cos(pose.yaw)+dz*Math.sin(pose.yaw))/Math.max(.1,dx*dx+dz*dz)
    let lo=-car.lock,hi=car.lock
    for(let i=0;i<15;i++){
      const a=(lo+hi)/2
      if(curvature(car,a)<k)lo=a
      else hi=a
    }
    let speed=road.kind==='toll'?5:road.kind==='service'?6:road.custom?13:24
    if(next?.custom&&road.length-along<270){
      speed=Math.min(speed,['service','toll'].includes(next.kind)?5:13)
    }
    if(road.kind==='toll'){
      const site=ex.sites.find(u=>u.road===road)
      const d=site.local(pose).s
      if(d>=-26&&d<2&&site.sim.gates[1]<.91)speed=Math.sqrt(Math.max(0,-5.5-d)*3)
    }
    const delta=speed-v
    const gas=delta>=0&&speed>0?Math.min(.85,.16+delta*.37):0
    const brake=delta<-.25?Math.min(.78,-delta*.27):speed===0?1:0
    layout.obstacles=around(net,pose)
    const hit=step(vehicle,layout,car,{target:(lo+hi)/2,gas,brake,creep:true,physicalContact:true},dt)
    assert.equal(hit,undefined,road.id+' at '+along)
    assert.ok(Math.abs(offset)<1.9,road.id+' at '+along)
  }
  assert.ok(progress>=length-10,'stopped on '+point(progress).road.id)
  assert.ok(ex.snapshot().paid>5)
  assert.equal(ex.snapshot().receipt,null)
}

test('drive through both tolls, rest area, emergency bay and Binhe exit',()=>driveRoute(false))
test('drive back through the next interchange after missing Binhe',()=>driveRoute(true))
test('staying on the motorway for an extra lap still permits service access and a single paid exit',()=>driveRoute(false,true))

test('replanning inside the actual taper retains the exit until the through lane has missed it',()=>{
  const net=network()
  for(const [id,key] of [['G3park','service'],['G40bay','emergency'],['G40south','base'],['G3south','base']]){
    const main=net.get(id),{branch,end}=main.taper
    const route=p=>routeTo(net,net.nearest(p.x,p.z,p.y),p.yaw,goal(net,key))
    let last=Infinity
    for(let s=1;s<end+25;s++){
      const next=route(branch.drivePose(s))
      assert.ok(next.path.slice(0,2).some(o=>o.road===branch),id+' '+s)
      assert.ok(next.total<last+2,id+' jumped to '+next.total)
      last=next.total
    }
    const missed=route(main.pose(end+18,6.15))
    assert.ok(!missed.path.slice(0,2).some(o=>o.road===branch),id)
    if(id==='G40south')assert.equal(missed.path[1].road.id,'returnRamp')
  }
})

test('the confirmed exit fare stays fixed between the booth and the barrier, including a reload',()=>{
  for(const lane of [0,1]){
    const ex=network().express,exit=ex.sites[1]
    ex.restore({odometer:19788,receipt:{start:0,type:'人工'}})
    const vehicle={gear:'P',pose:exit.world(channels[lane],-6),v:0}
    const state={vehicle,car:driverCars[0]}
    ex.update(.1,state)
    if(lane){
      assert.equal(ex.actionLabel,'缴费 9 元')
      ex.action()
    }
    ex.update(1,state)
    vehicle.gear='D';vehicle.v=2
    vehicle.pose=exit.world(channels[lane],0)
    ex.update(3,state)
    const saved=ex.snapshot()
    assert.equal(saved.gate.fare,9)
    assert.equal(saved.paid,0)
    const restored=network().express
    restored.restore(JSON.parse(JSON.stringify(saved)))
    for(const account of [ex,restored]){
      vehicle.pose=exit.world(channels[lane],5)
      account.update(2.5,state)
      account.update(.1,state)
      assert.equal(account.snapshot().paid,9)
      assert.match(account.message,/已扣费 9 元/)
      vehicle.pose=exit.world(channels[lane],15)
      account.update(.1,state)
      assert.ok(!account.snapshot().gate)
    }
  }
})
