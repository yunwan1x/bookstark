import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {guidePoint} from '../src/scenes/free/atlas.js'
import {from520} from '../src/scenes/free/migrate.js'
import {routeTo} from '../src/scenes/free/navigation.js'
import {localCircuits} from '../src/scenes/free/traffic.js'
import {circuit,sample,buildCrossings} from '../src/scenes/free/traffic-path.js'
import {vehicle,overlaps} from '../src/scenes/free/traffic-flow.js'
import {driverCars} from '../src/controls/drivers.js'
import {roadsideFleet} from '../src/vehicles/road-fleet.js'
import {curvature} from '../src/physics/physics.js'
import {createState,shiftGear,step} from '../src/physics/motor.js'

const net=configureStreets(makeNetwork(addExpress),35)
const place=key=>net.places.find(p=>p.key===key)
const branches=net.roads.filter(r=>r.district)
const car=driverCars.find(c=>c.id==='sealdmi')||driverCars[0]
test('the northern mainline is a 24 km east-west ring and each new T junction lands on the surveyed street',()=>{
  const trunk=net.roads.filter(r=>r.kind==='highway'&&!r.custom)
  const length=trunk.reduce((n,r)=>n+r.length,0)
  assert.ok(Math.abs(length-24000)<60)
  const points=trunk.flatMap(r=>r.points)
  const span=k=>Math.max(...points.map(p=>p[k]))-Math.min(...points.map(p=>p[k]))
  assert.ok(span('x')>3*span('z')&&Math.max(...points.map(p=>p.z))<=-4400)
  assert.equal(branches.length,13)
  const crossings=net.roads.flatMap(r=>r.crossings||[])
  assert.equal(crossings.length,24)
  for(const c of crossings){
    const node=net.nodes.get(c.id),p=node.through.road.pose(c.s)
    assert.ok(Math.hypot(p.x-node.x,p.z-node.z,p.y-node.y)<.005,c.id)
    assert.ok(node.arms.size>=3,c.id)
  }
})
test('all district stops are reachable in both directions, including the blind court and one-way hutong',()=>{
  for(const a of net.places.filter(p=>net.get(p.roadId).district)){
    for(const b of net.places){
      const plan=routeTo(net,net.nearest(a.x,a.z,a.y),a.yaw,b)
      assert.ok(plan,a.key+' to '+b.key)
      let prev
      for(const e of plan.path){
        assert.ok(!e.road.oneWay||e.sign===1,e.road.id)
        const p=e.road.pose(e.a)
        if(prev)assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z,p.y-prev.y)<.1,a.key+' to '+b.key)
        prev=e.road.pose(e.b)
      }
    }
  }
  for(const r of branches.filter(r=>r.lot)){
    const bays=net.bays.filter(b=>b.road===r)
    assert.ok(bays.length>=40&&bays.some(b=>b.reserved&&!b.busy),r.id)
  }
})
test('district traffic takes each turning arc without sweeping across a kerb',()=>{
  const lights=buildCrossings(net)
  assert.equal(localCircuits.length,8)
  for(const path of localCircuits){
    const route=circuit(net,path,false,lights)
    assert.ok(route,path[0])
    const v=vehicle(33,route,0,path[0]==='arcade'?'cycle':'car',()=>.4)
    for(let s=0;s<route.length;s+=.4){
      const p=sample(v,s),body={...v.body,...p}
      assert.ok(!net.nearby(p.x,p.z).some(o=>overlaps(o,body,0)),path[0]+' at '+s)
    }
  }
})
test('west-side filling bay uses the same parking interlock and tank as Yunqi',()=>{
  const ex=net.express
  const v={pose:place('forecourt'),gear:'D',v:0},state={vehicle:v,car:{phev:true}}
  ex.update(.1,state)
  assert.equal(ex.actionLabel,'')
  v.gear='P'
  ex.update(.1,state)
  assert.equal(ex.actionLabel,'开始加油')
  ex.action()
  ex.update(1,state)
  assert.equal(ex.snapshot().refuel,58)
  v.gear='D'
  ex.update(1,state)
  assert.equal(ex.snapshot().refuel,58)
  assert.equal(ex.actionLabel,'')
})
test('5.20 saves follow the school and both rest areas, and retain existing trip data on fallback',()=>{
  const old={x:136,z:-665,y:0,yaw:0}
  const p=from520(net,old)
  assert.ok(Math.abs(p.x+159)<.01&&Math.abs(p.z+665)<.01)
  for(const [key,x,z,yaw] of [['service',1875,-10847.6,Math.PI/2],['emergency',4947.6,-8155,Math.PI]]){
    const q=from520(net,{x,z,yaw,y:0}),site=net.express.sites.find(s=>s.key===key)
    assert.ok(Math.hypot(q.x-site.base.x,q.z-site.base.z)<.01)
    assert.ok(Math.cos(q.yaw-site.base.yaw)>.999)
  }
  let save=JSON.stringify({pose:old,seed:35,metres:357,seconds:4242,destination:'shops',express:{charge:75,refuel:20}})
  const store={getItem:()=>save,setItem:(k,v)=>save=v}
  const l=freeLayout(car,false,[],store)
  assert.ok(l.session.restored)
  assert.equal(l.session.destination.key,'shops')
  l.advance(createState(l,car),0)
  l.persist()
  assert.equal(JSON.parse(save).survey,2)
  assert.deepEqual(freeLayout(car,false,[],store).start,l.start)
  save=JSON.stringify({...JSON.parse(save),pose:{...old,x:1e5}})
  const fallback=freeLayout(car,false,[],store)
  assert.equal(fallback.start.x,0)
  assert.equal(fallback.session.metres,357)
  assert.equal(fallback.net.express.snapshot().charge,75)
  assert.equal(fallback.net.express.snapshot().refuel,20)
})

// The controller can only steer and operate the pedals. After spawning at
// the entrance it has no access to the vehicle pose for corrections.
test('a full chassis traverses all 13 added roads with occupied bays and mirrors enabled',t=>{
  let metres=0
  for(const r of branches){
    const side=r.oneWay?0:Math.min(1.68,r.width*.239)
    const point=s=>r.pose(s,side)
    const layout={freeDrive:true,includeMirrors:true,parked:[],obstacles:[],start:point(1),
      surface:()=>({y:0,gradeAngle:0,bankAngle:0,kind:r.kind,limit:r.limit})}
    const v=createState(layout,car),dt=1/20
    shiftGear(v,'D',false,true)
    let s=1
    for(let i=0;s<r.length-2&&i<r.length*10;i++){
      const {pose:p}=v,a=point(s)
      s+=Math.min(.6,(p.x-a.x)*Math.sin(a.yaw)-(p.z-a.z)*Math.cos(a.yaw))
      const b=point(s+4.6),dx=b.x-p.x,dz=b.z-p.z
      const k=2*(dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw))/Math.max(.1,dx*dx+dz*dz)
      let lo=-car.lock,hi=car.lock
      for(let n=0;n<14;n++){
        const angle=(lo+hi)/2
        if(curvature(car,angle)<k)lo=angle
        else hi=angle
      }
      layout.obstacles=net.nearby(p.x,p.z).filter(o=>!o.walkOnly&&Math.abs(o.y-p.y)<2)
      for(const b of net.bays)if(b.busy&&Math.hypot(p.x-b.x,p.z-b.z)<12)layout.obstacles.push(b.car)
      const delta=Math.min(r.limit/3.6,5)-v.v
      const hit=step(v,layout,car,{target:(lo+hi)/2,gas:delta>0?.28:0,brake:delta<-.24?.28:0,creep:true,physicalContact:true},dt)
      assert.equal(hit,undefined,r.id+' at '+s+' '+hit?.name)
      assert.ok(Math.hypot(p.x-a.x,p.z-a.z)<1.3,r.id+' at '+s)
    }
    assert.ok(s>=r.length-2,r.id+' stopped at '+s)
    metres+=s-1
  }
  t.diagnostic(Math.round(metres)+' m driven on added streets')
})

test('the non-scale overview preserves junctions and fits every road and stop in the frame',()=>{
  for(const r of net.roads){
    for(const p of r.points){
      const q=guidePoint(p)
      assert.ok(Math.abs(q.x-6060)<6380&&Math.abs(q.z+3540)<4147,r.id)
    }
    for(const c of r.crossings||[]){
      const a=guidePoint(r.pose(c.s)),b=guidePoint(net.nodes.get(c.id))
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.015,c.id)
    }
  }
  for(const p of net.places){
    const a=guidePoint(p),b=guidePoint(net.get(p.roadId).pose(p.s,p.offset))
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.02,p.key)
  }
})

test('car parks use the full fleet independently of occupancy and keep the body inside its space',()=>{
  const models=new Set()
  for(const r of branches.filter(r=>r.lot)){
    const bays=net.bays.filter(b=>b.road===r)
    for(const [i,b] of bays.entries()){
      const c=b.car
      if(b.busy)models.add(c.id)
      if(i)assert.notEqual(c.id,bays[i-1].car.id)
      const yaw=Math.abs(c.yaw-b.yaw),shift=Math.hypot(c.x-b.x,c.z-b.z)
      assert.ok(2*shift+c.w*Math.abs(Math.cos(yaw))+c.l*Math.abs(Math.sin(yaw))<b.w)
      assert.ok(c.l*Math.abs(Math.cos(yaw))+c.w*Math.abs(Math.sin(yaw))<b.l-.34)
    }
  }
  assert.deepEqual(models,new Set(roadsideFleet.map(c=>c.id)))
})

test('5.20.3 saves stay on the open carriageway through both exits and the merge',()=>{
  // Positions taken from the old outside lane and the three ramp tapers.
  const cases=[
    [2663.85,-4400,Math.PI,'G40south',50],
    [2663.85,-4290,Math.PI,'G40south',160],
    [1840.734,-2664.852,-1.47146,'G3south',75],
    [1170.584,-4277.874,-.00033,'merge',net.get('merge').length-172],
    [2662.552,-4405.189,-3.09221,'G40south',45],
    [1881.189,-2664.313,-1.42786,'G3south',35]
  ]
  for(const [x,z,yaw,id,at] of cases){
    const save={seed:24,pose:{x,z,yaw,y:8.3},destination:'bridge',remaining:['base']}
    const l=freeLayout(car,false,[],{getItem:()=>JSON.stringify(save)})
    assert.ok(l.session.restored,id+' restored without hitting a rail')
    const pos=l.net.nearest(l.start.x,l.start.z,l.start.y)
    assert.equal(pos.road.id,id)
    assert.ok(Math.abs(pos.s-at)<1,id+' station '+pos.s)
    assert.equal(l.session.destination.key,'bridge')
    assert.equal(l.session.remaining[0].key,'base')
  }
})
