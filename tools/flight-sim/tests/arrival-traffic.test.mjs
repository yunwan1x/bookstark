import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {departureWarning} from '../src/sim/runway.js'
import {createTraffic,stepTraffic,bindTrafficShape,requestArrival,canRequestArrival} from '../src/sim/taxi-traffic.js'
import {trackedJet,runwayOccupant,drillTarget} from '../src/sim/departure-traffic.js'
import {receiveReport} from '../src/sim/panel.js'
import {onPavement} from '../src/sim/taxiways.js'
import {commandService,serviceAction,bagCount} from '../src/sim/baggage-service.js'

function session(id='circuit',options={}){
  const a=createFlight(id,options),list=[],barriers=[]
  const field=createTraffic(a.region,list,barriers),t=field.inbound
  const nose={x:t.x,z:-t.s-6,hx:1,hz:.6,bottom:0,top:2}
  bindTrafficShape(t,[nose],barriers)
  const tick=(seconds,person)=>{for(let i=0;i<seconds*30;i++)stepTraffic(list,a,1/30,person)}
  a.system.bus=true
  const d=a.system.instruments
  d.monitor=true
  d.radio[d.source].active=121900
  return {a,field,t,tick,list,barriers,nose,one:field.queue[0]}
}
for(const id of ['circuit','circuitJP'])for(const wet of [true,false]){
  test(id+' wet='+wet+' landing, reattached wheels, rollout, exit and departure clearance',()=>{
    const {a,field,t,tick,list,barriers,nose,one}=session(id,{wet})
    assert.equal(nose.active,false)
    assert.equal(barriers[0][0],Infinity)
    assert.ok(canRequestArrival(barriers,a)&&requestArrival(list,a))
    assert.equal(requestArrival(list,a),false)
    let exit,contact
    const phases=new Set()
    for(let i=0;i<300*30&&!t.clear;i++){
      const {x,s,h}=t
      tick(1/30)
      phases.add(t.phase)
      assert.ok(Math.hypot(x-t.x,s-t.s)<3&&Math.abs(t.h-h)<.16)
      if(t.phase==='cleared'||t.phase==='flare'||t.phase==='rollout'||t.phase==='vacating'){
        assert.equal(runwayOccupant(a),t)
        assert.equal(field.owner,t)
        assert.equal(trackedJet(a),t)
      }
      if(t.phase==='rollout'&&!contact){
        contact=t.s-23-a.region.threshold
        assert.ok(nose.active&&Number.isFinite(barriers[0][0]))
        assert.match(receiveReport(a),/BW73 着陆滑跑/)
      }
      if(t.phase==='vacating'){
        exit=t.exit.id
        assert.ok(onPavement(a.region,t.x+23*Math.sin(t.turn),t.s+23*Math.cos(t.turn)))
      }
    }
    assert.ok(contact>=430&&contact<433)
    assert.ok(exit&&phases.has('flare')&&phases.has('cleared'))
    assert.equal(runwayOccupant(a),undefined)
    assert.equal(trackedJet(a),one)
    assert.equal(one.phase,'hold')
    tick(12)
    assert.equal(one.phase,'entry')
    assert.equal(t.phase,'inboundTaxi')
    assert.equal(t.bay.id,'R2')
    t.watch=true
    assert.equal(trackedJet(a),t)
    const tug=t.bay.tug
    for(let i=0;i<420*30&&t.phase!=='parked';i++){
      const {x,s}=t
      tick(1/30)
      phases.add(t.phase)
      assert.ok(Math.hypot(t.x-x,t.s-s)<.31)
      for(const arm of [6,23])assert.ok(onPavement(a.region,
        t.x+arm*Math.sin(t.turn),t.s+arm*Math.cos(t.turn)))
      if(t.speed||t.spool)assert.equal(tug.x,218)
      assert.equal(nose.x,barriers[0][0])
    }
    assert.ok(phases.has('shutdown')&&phases.has('unloading')&&phases.has('docking'))
    assert.equal(t.phase,'parked')
    assert.equal(t.speed,0)
    assert.equal(tug.x,190)
    assert.equal(tug.speed,0)
    assert.equal(field.bays[1].tug.x,218)
    assert.equal(t.s,980)
    assert.ok(Math.abs(t.x-field.side*197)<1e-6)
    assert.match(receiveReport(a),/BW73 地勤就位 R2/)
  })
}
test('occupied runway triggers missed approach without taking the departure reservation',()=>{
  const {a,t,field,list,tick,one}=session()
  one.drill=true
  tick(120)
  assert.ok(requestArrival(list,a))
  assert.equal(drillTarget(a),one)
  tick(30)
  assert.equal(t.phase,'pullup')
  assert.equal(field.owner,one)
  assert.equal(runwayOccupant(a),one)
  assert.match(receiveReport(a),/BW73 复飞/)
  const height=t.h
  tick(16)
  assert.ok(t.h>height&&t.gear===0&&t.spool>.95)
  tick(37)
  assert.equal(field.owner,null)
  assert.match(departureWarning(a),/BW73 复飞离场/)
  assert.equal(field.queue[1].phase,'hold')
  tick(79)
  assert.ok(t.clear)
  assert.equal(trackedJet(a),field.queue[1])
  assert.equal(field.owner,field.queue[1])
})
test('short final rechecks an incursion after landing clearance',()=>{
  const {a,t,field,tick,list}=session()
  requestArrival(list,a)
  tick(56)
  assert.equal(field.owner,t)
  tick(1,{x:0,z:-550})
  assert.equal(field.owner,null)
  assert.match(departureWarning(a),/BW73 复飞离场/)
  assert.equal(t.phase,'pullup')
  tick(8)
  assert.ok(t.vh>0&&t.h>0)
})
test('arrival selection requires a parked aircraft and IAS depends on the air column',()=>{
  const speed=options=>{
    const {a,t,list}=session('circuit',options)
    a.system.parking=false
    assert.equal(requestArrival(list,a),false)
    a.system.parking=true
    assert.ok(requestArrival(list,a))
    return t.speed
  }
  assert.ok(speed({wind:8})<speed({wind:0}))
  assert.ok(speed({qnh:970,isaOffset:25})>speed({qnh:1040,isaOffset:-25}))
})
test('wet hot tailwind case still reaches the final Tokyo exit on pavement',()=>{
  const {a,t,list,tick}=session('circuitJP',{wet:true,wind:-14,isaOffset:25,qnh:970})
  requestArrival(list,a)
  tick(120)
  assert.equal(t.exit.id,'B7')
  assert.ok(t.s<a.region.length)
  tick(90)
  assert.equal(t.phase,'inboundTaxi')
  tick(400)
  assert.equal(t.phase,'parked')
})
test('two blocked bays hold the arrival off the runway, then assign the vacant bay',()=>{
  const {a,t,field,tick,list}=session()
  requestArrival(list,a)
  while(!t.clear&&field.clock<240)tick(1/30)
  assert.ok(t.clear)
  a.x=field.side*225
  a.s=980
  tick(12,{x:field.side*208,z:-890})
  assert.equal(t.speed,0)
  assert.equal(t.bay,undefined)
  assert.match(receiveReport(a),/BW73 等待机位/)
  assert.equal(field.owner,null)
  assert.equal(a.taxiConflict,t.id)
  tick(5)
  assert.ok(t.speed>0)
  assert.equal(t.bay.id,'R1')
  tick(240)
  assert.equal(t.phase,'parked')
  assert.equal(t.s,890)
})
test('pedestrians stop the inbound jet and the baggage tractor independently',()=>{
  const {a,t,field,tick,list}=session('circuitJP')
  requestArrival(list,a)
  tick(215)
  const x=field.side
  tick(6,{x:x*116,z:-(t.s-40)})
  assert.equal(t.speed,0)
  assert.equal(a.taxiConflict,t.id)
  while(t.phase!=='unloading'&&field.clock<400)tick(1/30)
  assert.equal(t.phase,'unloading')
  const tug=t.bay.tug,body={},bounds=[]
  tug.parts.push({body,bounds,offset:4.6})
  tick(4)
  tick(9,{x:x*200,z:-989})
  assert.equal(tug.speed,0)
  assert.ok(tug.x>197&&tug.x<218)
  assert.equal(body.x,bounds[0])
  tick(25)
  assert.equal(body.x,x*(190+4.6))
  assert.equal(t.phase,'parked')
})

for(const id of ['circuit','circuitJP'])test(id+' chocks, crew clearance and player-controlled bag transfer',()=>{
  const {a,t,field,tick,list}=session(id)
  requestArrival(list,a)
  while(t.phase!=='chocking'&&field.clock<400)tick(1/30)
  assert.equal(t.phase,'chocking')
  assert.equal(t.spool,0)
  assert.equal(commandService(t),false)
  const worker={x:field.side*193,z:-t.s-4},job=t.service
  tick(12,worker)
  assert.ok(job.crew<.1&&!job.chocked)
  tick(11)
  assert.ok(job.chocked)
  assert.equal(t.bay.tug.speed,0)
  tick(26)
  assert.equal(serviceAction(t),'开始卸载')
  assert.ok(commandService(t))
  tick(2)
  assert.ok(job.door>0&&job.door<1)
  assert.equal(job.belt,0)
  tick(9)
  assert.equal(job.stage,'transfer')
  assert.ok(t.beltSections.every(({body,bounds})=>body.active&&body.x===bounds[0]&&body.z===bounds[1]))
  assert.ok(commandService(t))
  const paused={...job}
  tick(12)
  assert.deepEqual(job,paused)
  commandService(t)
  tick(6,worker)
  assert.match(receiveReport(a),/等待避让/)
  assert.equal(job.travel,paused.travel)
  tick(17)
  assert.ok(job.bags>0&&job.bags<bagCount)
  assert.match(receiveReport(a),/BW73 卸载 2\/6/)
  for(let n=0;n<1500;n++){
    tick(1/30)
    if(job.belt>0)assert.equal(job.door,1)
    if(job.travel>0)assert.equal(job.belt,1)
    if(job.stage==='close')assert.equal(job.bags,bagCount)
  }
  assert.equal(job.stage,'done')
  assert.ok(t.beltSections.every(({body,bounds})=>!body.active&&bounds[0]===Infinity))
  assert.equal(job.bags,bagCount)
  assert.equal(job.door,0)
  assert.equal(job.belt,0)
  assert.equal(commandService(t),false)
  assert.equal(serviceAction(t),'')
  assert.match(receiveReport(a),/BW73 卸载完成/)
  assert.equal(session(id).t.service,undefined)
})

for(const id of ['circuit','circuitJP'])test('97 '+id+' inbound crabs into the local layer and aligns through flare',()=>{
  const {a,t,tick,list}=session(id,{crosswind:-4,crossShear:6,wind:3,shear:5})
  requestArrival(list,a)
  const start=t.speed
  assert.ok(t.x<0)
  let reversed=false
  while(t.h&&t.s<a.region.length){
    tick(1/30)
    assert.ok(Math.abs(t.x+23*Math.sin(t.turn))<1e-6)
    if(t.x>.5)reversed=true
  }
  assert.equal(t.phase,'rollout')
  assert.equal(a.crosswind,-4)
  assert.ok(reversed&&t.speed>start)
  assert.equal(t.x,0)
})
