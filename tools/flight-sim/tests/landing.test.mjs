import test from 'node:test'
import assert from 'node:assert/strict'
import { createFlight,step } from '../src/sim/flight.js'
import { command,setTarget,setThrottle } from '../src/sim/systems.js'
import { deviation } from '../src/sim/guidance.js'
import { enter } from '../src/sim/fmc.js'
import { knots } from '../src/sim/aero.js'
import { rad } from '../src/sim/regions.js'
import { cues,landingReport } from '../src/ui/landing.js'

function run(a,seconds,input=()=>({})){
  for(let i=0;i<Math.round(seconds*120)&&!a.ended;i++)step(a,input(a))
  return a
}
function manual(a){
  if(a.touch)return {brake:true}
  if(a.h<15.5)return {power:-1,pull:+(a.pitchTarget/rad<4.5)}
  return {}
}
test('manual and assisted landings stop on both runways with zero, 10 or 20 kt wind',()=>{
  for(const wind of [0,10,20])for(const id of ['final','inbound']){
    for(const mode of ['manual','auto','challenge']){
      const a=createFlight(id,{wind:wind/knots,auto:mode!=='manual',challenge:mode==='challenge',wet:true})
      assert.ok(Math.abs(deviation(a))<.6)
      run(a,170,mode==='manual'?manual:undefined)
      assert.equal(a.ended,'着陆完成',id+' / '+wind+' / '+mode)
      assert.equal(a.touch.auto,mode!=='manual')
      assert.ok(a.touch.rate> -3.4&&Math.abs(a.touch.x)<4)
      assert.ok(a.s<a.region.length&&a.touch.s>a.region.threshold)
      assert.equal(a.vs,0)
      assert.equal(landingReport(a).stats.length,8)
    }
  }
})
test('challenge requires correction, late assistance is refused and early assistance can be overridden',()=>{
  const a=run(createFlight('final',{challenge:true}),30)
  assert.match(command(a,'app'),/距离不足/)
  assert.equal(a.ap.cmd,false)
  run(a,80,()=>({brake:true}))
  assert.equal(a.ended,'偏出跑道接地')
  for(const axis of ['power','turn','pull','rudder']){
    const b=createFlight('final',{auto:true})
    step(b,{[axis]:.1})
    assert.ok(!b.ap.at&&!b.ap.cmd)
  }
})
test('rollout uses ground interlocks, manual brake takeover, spoilers and reverse',()=>{
  const stops=[]
  for(const reverse of [false,true]){
    const a=createFlight('final',{wet:true,auto:true})
    assert.match(command(a,'reverse'),/接地/)
    run(a,45)
    assert.ok(a.touch&&a.system.spoiler>.7)
    const first=a.touch
    run(a,.2,()=>({brake:true}))
    assert.equal(a.system.autobrake,0)
    assert.ok(a.brake)
    command(a,'brake')
    if(reverse)assert.equal(command(a,'reverse'),'')
    run(a,100)
    assert.equal(a.ended,'着陆完成')
    assert.equal(a.touch,first)
    stops.push(a.s)
  }
  assert.ok(stops[1]+100<stops[0])
  const b=run(createFlight('final',{auto:true}),40)
  command(b,'autobrake');command(b,'autobrake')
  assert.match(cues(b,false),/手动刹车/)
})
test('go-around leaves approach and cannot engage too low or with failed systems',()=>{
  const a=run(createFlight('final',{auto:true}),29)
  const h=a.h
  assert.match(command(a,'ga'),/已接通/)
  run(a,18)
  assert.ok(a.missed&&a.h>h&&a.vh>0&&!a.touch)
  const b=createFlight('final',{auto:true})
  while(b.h>2.5&&!b.ended)step(b)
  assert.match(command(b,'ga'),/高度不足/)
  run(b,90)
  assert.equal(b.ended,'着陆完成')
  for(const failure of ['hydPump','feed']){
    const c=createFlight('final')
    command(c,failure,0)
    run(c,5)
    const old=c.throttle
    assert.doesNotMatch(command(c,'ga'),/已接通/)
    assert.doesNotMatch(command(c,'app'),/已接通/)
    assert.equal(c.throttle,old)
  }
})
test('power, hydraulic supply and independent engine throttles affect controls and forces',()=>{
  const a=createFlight('bay')
  command(a,'linked')
  setThrottle(a,.8,0)
  run(a,.2,()=>({power:1}))
  assert.ok(a.system.levers[0]>a.system.levers[1]+.2)
  assert.ok(a.air.engines[0]>a.air.engines[1])
  const mass=a.mass
  command(a,'cmd');command(a,'gen');command(a,'battery')
  step(a)
  assert.ok(!a.ap.cmd&&!a.system.bus)
  run(a,6)
  assert.equal(a.system.hyd,0)
  command(a,'gear');run(a,1)
  assert.equal(a.gear,0)
  command(a,'gen');run(a,3)
  assert.ok(a.gear>0&&a.mass<mass)
})
test('flight computer validates targets and retains direct mode after engaging CMD',()=>{
  const a=createFlight('takeoff')
  enter(a,'DIR')
  assert.match(enter(a,'EXEC'),/升空/)
  const b=createFlight('bay')
  enter(b,'DIR');enter(b,'EXEC')
  command(b,'cmd')
  step(b)
  assert.equal(b.ap.mode,'DIR')
  assert.ok(b.ap.heading>=0&&b.ap.heading<360)
  for(const c of '999')enter(b,c)
  assert.match(enter(b,'L1'),/359/)
  enter(b,'CLR')
  for(const c of '270')enter(b,c)
  enter(b,'L1')
  assert.notEqual(b.ap.heading,270)
  enter(b,'EXEC')
  assert.equal(b.ap.heading,270)
  setTarget(b,'heading',-1)
  assert.equal(b.ap.heading,359)
  setTarget(b,'altitude',4567)
  assert.equal(b.ap.altitude,4600)
})

test('editing or rejecting a second FMC entry invalidates the earlier selection',()=>{
  const a=createFlight('cruise'),speed=a.ap.speed
  for(const key of ['PERF','1','1','0','L1'])enter(a,key)
  assert.deepEqual(a.fmc.pending,['speed',110])
  for(const key of ['1','6','6'])enter(a,key)
  assert.match(enter(a,'L2'),/165/)
  assert.match(enter(a,'EXEC'),/选择/)
  assert.equal(a.ap.speed,speed)
  for(const key of ['CLR','DIR','2'])enter(a,key)
  assert.match(enter(a,'EXEC'),/选择/)
  for(const key of ['CLR','1','5','1','L2','EXEC'])enter(a,key)
  assert.equal(a.ap.vref,151)
})
