import test from 'node:test'
import assert from 'node:assert/strict'
import {createHighway,roadPose} from '../src/scenes/highway/highway-sim.js'
import {driverCars} from '../src/controls/drivers.js'
import {clearance,curvature} from '../src/physics/physics.js'

const close=(actual,expected,tol=1e-8)=>assert.ok(Math.abs(actual-expected)<tol,
  actual+' vs '+expected+' tolerance '+tol)

test('路程以中线弧长计，弯道法向车道宽度及浮动原点一致',()=>{
  for(let s=-900;s<30000;s+=7.37){
    const p=roadPose(s),q=roadPose(s+.01)
    close(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z),.01,1e-6)
    close(Math.atan2(q.x-p.x,p.z-q.z),p.yaw,3e-5)
    assert.ok(Math.abs(q.yaw-p.yaw)/.01<.0011)
    for(const d of [-18,-14.25,-10.5,-3.75,0,3.75]){
      const a=roadPose(s,d),b=roadPose(s,d,s+134)
      close(a.x-p.x,d*Math.cos(p.yaw))
      close(a.z-p.z,d*Math.sin(p.yaw))
      close(a.x,b.x)
      close(a.y-roadPose(s+134).y,b.y)
      close(a.y,p.y+d*p.crossSlope)
      close(a.z-roadPose(s+134).z,b.z)
      close(a.yaw,b.yaw)
    }
  }
})

test('保留起始路段和首轮超车，后续不再每 1.38 公里重复',()=>{
  const sim=createHighway(driverCars[0])
  close(roadPose(150).x,11.492254547688125)
  close(roadPose(150).yaw,.08250410595052331)
  for(let i=0;i<70;i++){
    sim.tick(1)
    assert.ok(sim.traffic.every(o=>!o.signal))
  }
  close(sim.ego.s,2024.695398620707,.001)
  close(sim.gap,301.96453090061965,.001)
  assert.equal(sim.leadId,5)
  assert.ok(Math.abs(roadPose(4800).x-roadPose(4800+440*Math.PI).x)>5)
})

test('背景车变道前复查目标车道，后方间隙被占用时取消',()=>{
  const sim=createHighway(driverCars[0])
  let car
  for(let i=0;i<2400&&!car;i++){
    sim.tick(.1)
    car=sim.traffic.find(o=>o.signal)
  }
  assert.ok(car)
  const lane=car.lane
  const back=sim.traffic.filter(o=>o.lane===lane+car.signal&&o.s<car.s).at(-1)
  assert.ok(back)
  back.s=car.s-35
  sim.tick(.2)
  assert.equal(car.lane,lane)
  assert.equal(car.signal,0)
  assert.equal(car.offset,3.75*lane)
})

test('巡航调速有惯性、平缓制动和制动灯，速度设定限幅',()=>{
  const sim=createHighway(driverCars[0])
  assert.equal(sim.target,105)
  sim.setSpeed(50)
  assert.equal(sim.target,80)
  const before=sim.ego.v
  for(const dt of [-1,0,NaN,Infinity])sim.tick(dt)
  assert.equal(sim.ego.v,before)
  sim.tick(1)
  assert.ok(sim.ego.brake&&sim.ego.v>80/3.6&&sim.ego.v<before)
  sim.tick(17)
  close(sim.ego.v*3.6,80,.01)
  assert.ok(!sim.ego.brake)
  sim.setSpeed(160)
  assert.equal(sim.target,120)
  sim.setSpeed(NaN)
  assert.equal(sim.target,120)
  sim.tick(1)
  assert.ok(sim.ego.v>80/3.6&&sim.ego.v<90/3.6)
  sim.tick(19)
  // Until the adjacent car passes, the slower lorry takes precedence
  // over the driver's request to accelerate.
  assert.equal(sim.status,'跟随前车')
  assert.ok(sim.ego.v<100/3.6&&sim.ego.a<0)
  sim.tick(25)
  assert.ok(sim.ego.v>110/3.6&&sim.ego.v<=120/3.6)
})

test('快速后车正在接近时等待，留出左右变道余量',()=>{
  const sim=createHighway(driverCars[0])
  const rear=sim.traffic.find(o=>o.lane===-1&&o.s<0)
  rear.s=-40
  let waited=false,passing=false
  for(let i=0;i<600;i++){
    sim.tick(.1)
    const d=rear.s-sim.ego.s
    if(Math.abs(d)<30){
      waited=true
      assert.equal(sim.ego.signal,0)
      assert.equal(sim.ego.plannedOffset,0)
      assert.ok(Math.abs(sim.ego.offset)<.08)
    }
    if(sim.ego.signal===-1){
      assert.ok(d>100)
      passing=true
      break
    }
  }
  assert.ok(waited&&passing)
})

for(const car of driverCars)test(car.id+' 高速超车前先打灯，平滑跨线、超过慢车再回中间道',()=>{
  const sim=createHighway(car),e=sim.ego,dt=1/60,b=car.l/2-car.rear
  const truck=sim.traffic.find(o=>o.lane===0&&o.type==='truck'&&o.s>0)
  let prev=roadPose(0),signal=0,at=0,active=false,lane=0
  const changes=[]
  for(let i=0;i<80/dt;i++){
    const {yaw,v,wheel,offset,plannedOffset,rearSlip,frontSlip}=e
    sim.tick(dt)
    const current=roadPose(e.s,e.offset)
    const dx=current.x-prev.x,dz=current.z-prev.z
    const mid=(yaw+e.yaw)/2,turn=e.yaw-yaw
    const along=dx*Math.sin(mid)-dz*Math.cos(mid)
    const right=dx*Math.cos(mid)+dz*Math.sin(mid)
    const rearTransverse=right-2*b*Math.cos((prev.gradeAngle+current.gradeAngle)/2)*Math.sin(turn/2)
    close(Math.atan2(rearTransverse,along),-(rearSlip+e.rearSlip)*.5,1e-7)
    close(Math.hypot(dx,current.y-prev.y,dz),(v+e.v)*dt/2,1e-5)
    const k=(w,f,r)=>(Math.tan(Math.atan(car.wb*curvature(car,w))-f)+Math.tan(r))/car.wb
    close(turn/dt,(k(e.wheel,e.frontSlip,e.rearSlip)*e.v+k(wheel,frontSlip,rearSlip)*v)/2,4e-5)
    assert.ok(Math.abs(e.lateralAcceleration)<2)
    assert.ok(Math.abs(e.wheel-wheel)<dt*8)
    assert.ok(Math.abs(e.offset-offset)<dt*1.3)
    close(e.plannedOffset+e.correction,e.offset)
    assert.ok(Math.abs(e.correction)<.08)
    if(!signal&&e.signal){
      at=sim.time
      active=false
    }
    if(!active&&Math.abs(e.plannedOffset-plannedOffset)>1e-8){
      assert.equal(e.signal,Math.sign(e.plannedOffset-plannedOffset))
      assert.ok(sim.time-at>=1.95)
      if(e.signal===1)assert.ok(e.s-truck.s>80)
      active=true
    }
    if(e.lane!==lane){
      assert.ok(active&&sim.time-at>7.6)
      assert.equal(e.signal,0)
      changes.push(e.lane)
    }
    lane=e.lane;signal=e.signal;prev=current
  }
  assert.deepEqual(changes,[-1,0])
  assert.equal(e.plannedOffset,0)
  assert.ok(Math.abs(e.offset)<.08)
})

test('半小时变速巡航，六车道循环补车不在眼前跳出、不发生车身重叠',t=>{
  const sim=createHighway(driverCars[0]),e=sim.ego
  let minGap=Infinity,minFast=Infinity,minBody=Infinity,peak=0
  const merges=[0,0],past=new Map()
  const ids=new Set(),targets=[105,120,80,118,96,86,110]
  const observed=new Set()
  for(let i=0;i<7200;i++){
    if(i%181===0)sim.setSpeed(targets[Math.floor(i/181)%targets.length])
    const a=e.a
    sim.tick(.25)
    assert.ok(e.a>=-2.55&&e.a<=1.5&&Math.abs(e.a-a)<=.313)
    minGap=Math.min(minGap,sim.gap)
    if(e.v>100/3.6)minFast=Math.min(minFast,sim.gap)
    const cars=[...sim.traffic,e].sort((a,b)=>a.s-b.s)
    if(sim.leadId===null)assert.equal(sim.gap,Infinity)
    else{
      const leader=sim.traffic.find(c=>c.id===sim.leadId)
      assert.ok(leader&&!leader.opposite&&leader.s>e.s)
      close(sim.gap,leader.s-e.s-(leader.l+e.l)/2)
    }
    peak=Math.max(peak,cars.length)
    assert.equal(new Set(cars.map(c=>c.id)).size,cars.length)
    const lanes=new Set()
    for(let j=0;j<cars.length;j++){
      const c=cars[j]
      if(c!==e){
        assert.ok(c.v>0&&Math.sign(Math.cos(c.yaw))===(c.opposite?-1:1))
        lanes.add(c.lane)
        if(i&&!ids.has(c.id))assert.ok(Math.abs(c.s-e.s)>315)
        ids.add(c.id)
        observed.add((c.opposite?'-':'+')+c.type)
        const prev=past.get(c.id)
        if(prev){
          assert.ok(Math.abs(c.offset-prev.offset)<.31)
          if(c.lane!==prev.lane){
            assert.equal(c.lane-prev.lane,prev.signal)
            assert.equal(c.signal,0)
            assert.equal(c.offset,c.lane*3.75)
            assert.ok(sim.time-prev.at>=7.5)
            merges[prev.signal<0?0:1]++
          }
        }
        const at=prev?.signal?prev.at:sim.time
        if(c.signal){
          assert.ok(!c.opposite&&c.type==='car')
          if(sim.time-at<1.75)assert.equal(c.offset,c.lane*3.75)
          const side=c.pathYaw-roadPose(c.s).yaw
          assert.ok(side*c.signal>=0&&Math.abs(side)<.06)
          for(const other of cars)if(other.lane===c.lane+c.signal)
            assert.ok(Math.abs(other.s-c.s)-(c.l+other.l)/2>40)
        }
        past.set(c.id,{at,signal:c.signal,lane:c.lane,offset:c.offset})
      }
      const p=roadPose(c.s,c.offset,e.s)
      close(c.x,p.x);close(c.z,p.z)
      for(let k=j+1;k<cars.length&&cars[k].s-c.s<30;k++){
        minBody=Math.min(minBody,clearance(c,cars[k]))
      }
    }
    assert.equal(lanes.size,6)
  }
  assert.ok(minGap>50&&minFast>100&&minBody>.5)
  assert.ok(peak<50&&ids.size>1000&&observed.size===4)
  assert.ok(merges.every(n=>n>0))
  t.diagnostic(JSON.stringify({vehicles:ids.size,minGap,minFast,minBody,peak,distance:e.s,merges}))
})
