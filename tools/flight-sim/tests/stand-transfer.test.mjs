import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {createTraffic,stepTraffic,requestArrival} from '../src/sim/taxi-traffic.js'
import {commandService,beltProgress,serviceStep,newService} from '../src/sim/baggage-service.js'
import {transferCommand,passengerPose,riderPose,shuttle,party,stair,transferAction} from '../src/sim/stand-transfer.js'
import {trafficCamera} from '../src/sim/departure-traffic.js'
import {onPavement} from '../src/sim/taxiways.js'

function session(id='circuit'){
  const a=createFlight(id),list=[],field=createTraffic(a.region,list,[]),t=field.inbound
  const tick=(seconds,person)=>{for(let i=0;i<seconds*30;i++)stepTraffic(list,a,1/30,person)}
  requestArrival(list,a)
  tick(460)
  assert.equal(t.phase,'parked')
  assert.ok(!transferCommand(t))
  commandService(t)
  tick(65)
  assert.ok(transferCommand(t))
  t.watch=true
  return {field,a,t,tick,p:t.transfer}
}
for(const id of ['circuit','circuitJP']){
  test(id+' 98 stair and shuttle alignment interlocks, clearance and moving footprints',()=>{
    const {field,a,t,tick,p}=session(id)
    const person={x:field.side*201,z:-t.s+8}
    tick(6,person)
    assert.equal(p.offset,9)
    assert.equal(p.door,0)
    assert.ok(!transferCommand(t))
    let last=trafficCamera(a,1)
    for(let i=0;i<31*30;i++){
      tick(1/30)
      const camera=trafficCamera(a,1)
      assert.ok(Math.hypot(camera.x-last.x,camera.s-last.s)<.7)
      last=camera
      if(p.door>0)assert.ok(!p.offset&&p.bus===187&&!p.velocity)
      for(const {body,bounds} of t.transferBodies){
        assert.equal(body.x,bounds[0])
        assert.equal(body.z,bounds[1])
        assert.ok(onPavement(a.region,body.x,-body.z))
      }
      assert.ok(t.transferBodies[0].bounds[1]+4.19<t.transferBodies[1].bounds[1]-1.46)
    }
    assert.equal(p.stage,'ready')
    assert.equal(p.door,1)
    assert.equal(transferAction(t),'开始离机')
  })
  test(id+' 100 ramp intrusion, user pause, boarding count and safe departure',()=>{
    const {field,t,tick,p}=session(id)
    tick(31)
    assert.ok(transferCommand(t))
    tick(24)
    assert.equal(p.boarded,1)
    const time=p.time
    tick(5,{x:field.side*191,z:-t.s+14})
    assert.equal(p.time,time)
    transferCommand(t)
    tick(10)
    assert.equal(p.time,time)
    transferCommand(t)
    const phases=new Set()
    for(let i=0;i<70*30;i++){
      tick(1/30)
      phases.add(p.stage)
      if(p.boarded<party)assert.ok(p.gate===1&&p.door===1&&p.bus===187&&!p.offset)
      if(p.offset>0)assert.ok(p.door===0&&p.gate===0)
      if(p.bus>187)assert.equal(p.offset,9)
    }
    assert.deepEqual([...phases],['walk','close','withdraw','leave','done'])
    assert.equal(p.boarded,party)
    assert.equal(p.bus,220)
    assert.equal(transferCommand(t),false)
    assert.equal(field.owner,null)
  })
}
test('99 continuous sill, stair and apron movement with separated passenger slots',()=>{
  const seen=new Set()
  for(let i=0;i<party;i++){
    let previous
    for(let n=0;n<5200;n++){
      const pose=passengerPose(n/100,i)
      if(!pose)continue
      seen.add(i)
      assert.ok(pose.y>=0&&pose.y<=stair.sill)
      if(previous){
        assert.ok(pose.z>=previous.z&&pose.z-previous.z<.02)
        assert.ok(Math.abs(pose.y-previous.y)<.01)
      }
      const next=passengerPose(n/100,i+1)
      if(next)assert.ok(pose.z-next.z>1.4)
      previous=pose
    }
    assert.ok(previous.z>23.5)
  }
  assert.equal(seen.size,party)
})

test('riders cross the same door, clear the aisle, pause and leave with the shuttle',()=>{
  const {t,tick,p}=session()
  tick(31)
  transferCommand(t)
  const positions=()=>Array.from({length:party},(_,i)=>riderPose(p,i))
  let last=positions()
  for(let frame=0;frame<60*30;frame++){
    tick(1/30)
    const now=positions()
    for(let i=0;i<party;i++){
      const pose=now[i]
      if(!pose)continue
      if(last[i]){
        const before=last[i]
        assert.ok(Math.hypot((pose.x??stair.x)-(before.x??stair.x),pose.z-before.z,pose.y-before.y)<.07)
      }
      if(i<p.boarded){
        assert.equal(pose.y,shuttle.floor)
        assert.ok(Math.abs(pose.z-shuttle.z)<.51)
        assert.ok(Math.abs(pose.x-p.bus)<5)
      }
    }
    if(frame===900){
      transferCommand(t)
      tick(4)
      assert.deepEqual(positions(),now)
      transferCommand(t)
    }
    last=now
  }
  assert.equal(p.boarded,party)
  const parked=positions()
  assert.ok(parked.every(v=>v.motion===0))
  for(let i=1;i<party;i++)assert.ok(parked[i].x-parked[i-1].x>.6)
  tick(40)
  assert.equal(p.stage,'done')
  positions().forEach((v,i)=>assert.ok(Math.abs(v.x-parked[i].x-(p.bus-shuttle.stop))<1e-6))
})

for(const id of ['circuit','circuitJP'])test(id+' close views stay on the boarding side and follow the chassis',()=>{
  const {a,field,p,tick,t}=session(id)
  for(const aspect of [390/844,16/9])for(const camera of [1,2]){
    p.camera=camera
    const before=trafficCamera(a,aspect)
    tick(4)
    const after=trafficCamera(a,aspect)
    const {body}=t.transferBodies[1]
    assert.ok((after.x-body.x)*field.side*(camera===1?1:-1)>6.25)
    assert.ok(-after.s<body.z-1.46)
    assert.equal(before.y,after.y)
    assert.equal(before.yaw,after.yaw)
  }
  const original=p.bus,at=trafficCamera(a,1)
  tick(8)
  assert.ok(p.bus>original)
  assert.ok(Math.abs(trafficCamera(a,1).x-at.x-field.side*(p.bus-original))<1e-6)
})

for(const id of ['circuit','circuitJP'])test(id+' stair supports stay planted until doors close and retract before rolling',()=>{
  const {p,t,tick,a,field}=session(id)
  p.camera=3
  let down=false,up=false,previous=0,blocked=false
  for(let i=0;i<120*30&&p.stage!=='done';i++){
    tick(1/30)
    if(p.stage==='ready')assert.ok(transferCommand(t))
    const view=trafficCamera(a,16/9)
    assert.equal(view.x,field.side*(stair.x+9))
    assert.ok(Math.abs(view.s+t.transferBodies[0].body.z+4)<1e-6)
    assert.ok(p.jacks>=0&&p.jacks<=1)
    if(p.jacks>0)assert.equal(p.offset,0)
    if(p.door>0||p.gate>0)assert.equal(p.jacks,1)
    if(p.jacks>0&&p.jacks<1){
      if(p.jacks>previous)down=true
      if(p.jacks<previous)up=true
      if(!blocked){
        const height=p.jacks
        tick(1,{x:field.side*191,z:-t.s+14})
        assert.equal(p.jacks,height)
        blocked=true
      }
    }
    previous=p.jacks
  }
  assert.ok(down&&up&&blocked)
  assert.equal(p.stage,'done')
  assert.equal(p.jacks,0)
})

test('conveyor cleats track the bag and stop during pauses, obstructions and stowage',()=>{
  const job={...newService(),chocked:true,stage:'transfer',belt:1}
  const t={service:job,bay:{tug:{speed:0}}}
  serviceStep(t,2.87)
  assert.ok(Math.abs(beltProgress(job)-.5)<1e-6)
  job.paused=true
  serviceStep(t,1)
  job.paused=false
  t.blocked=true
  serviceStep(t,1)
  assert.ok(Math.abs(beltProgress(job)-.5)<1e-6)
  t.blocked=false
  serviceStep(t,3)
  assert.equal(beltProgress(job),1)
  serviceStep(t,1)
  assert.equal(beltProgress(job),1)
  serviceStep(t,.2)
  assert.equal(job.bags,1)
  assert.equal(beltProgress(job),0)
})
