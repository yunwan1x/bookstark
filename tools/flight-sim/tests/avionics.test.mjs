import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {command,setTarget} from '../src/sim/systems.js'
import {annunciations,guidanceHeading} from '../src/sim/guidance.js'
import {enter} from '../src/sim/fmc.js'
import {landingHUD} from '../src/ui/landing.js'
import {knots} from '../src/sim/aero.js'
import {describeControl} from '../src/ui/explain.js'

function keys(a,...input){
  let last
  for(const key of input)last=enter(a,key)
  return last
}
function run(a,seconds){
  for(let i=0;i<seconds*120;i++)step(a)
}

test('CDU page navigation wraps, discards pending edits and rejects truncated values',()=>{
  const a=createFlight('bay'),alt=a.ap.altitude
  for(const [key,page] of [['PREV','PROG'],['NEXT','RTE'],['NEXT','PERF'],['PREV','RTE']]){
    assert.match(describeControl(a,'fmc:'+key)[0],/页/)
    keys(a,key)
    assert.equal(a.fmc.page,page)
  }
  keys(a,...'120000','L2','EXEC')
  assert.equal(a.ap.altitude,alt)
  keys(a,'CLR',...'12000','L2','PROG','EXEC')
  assert.equal(a.ap.altitude,alt)
  keys(a,'RTE',...'12000','L2','EXEC')
  assert.equal(a.ap.altitude,12000)
})

test('a CDU heading selection survives direct navigation until HDG is pressed',()=>{
  const a=createFlight('bay')
  keys(a,'DIR','EXEC')
  command(a,'cmd')
  keys(a,...'270','L1','EXEC')
  run(a,1)
  assert.equal(a.ap.mode,'DIR')
  assert.equal(a.ap.heading,270)
  assert.ok(Math.abs(guidanceHeading(a)-263)<1)
  command(a,'hdg')
  step(a)
  assert.equal(guidanceHeading(a),270)
})

test('APP annunciates live ALT capture while the glideslope remains armed',()=>{
  const a=createFlight('final')
  a.h=138
  setTarget(a,'altitude',500)
  setTarget(a,'vs',1000)
  setTarget(a,'speed',154)
  for(const key of ['vs','cmd','at','app'])command(a,key)
  assert.equal(annunciations(a).active[2],'VS')
  step(a)
  assert.equal(a.ap.vertical,'ALT')
  assert.deepEqual(annunciations(a).active,['SPD','LOC','ALT'])
  assert.equal(annunciations(a).armed[2],'G/S')
  assert.equal(a.ap.speed,154)
  run(a,12)
  assert.equal(annunciations(a).active[2],'G/S')
})

test('APP follows its announced DIR course until the localizer captures',()=>{
  const a=createFlight('inbound')
  a.x=165
  setTarget(a,'heading',144)
  for(const key of ['direct','cmd','app'])command(a,key)
  step(a)
  assert.equal(annunciations(a).active[1],'DIR')
  assert.ok(a.ap.cmdBank<0&&Math.abs(guidanceHeading(a)-68.66)<.1)
  run(a,30)
  assert.equal(annunciations(a).active[1],'LOC')
  assert.equal(a.ap.heading,144)
})

test('focused HUD uses the same active modes as the flight director',t=>{
  const a=createFlight('final')
  const nodes={}
  globalThis.document={getElementById:id=>nodes[id]??={}}
  t.after(()=>{delete globalThis.document})
  for(const key of ['cmd','at','app'])command(a,key)
  step(a)
  landingHUD(a,false,true)
  assert.equal(nodes.modeLine.textContent,'CMD  SPD  LOC  G/S')
  assert.equal(nodes.modeLine.hidden,false)
})

test('loss of electrical supply clears approach capture while overhead switches stay usable',()=>{
  const a=createFlight('final')
  command(a,'app')
  step(a)
  command(a,'battery')
  command(a,'gen')
  assert.ok(!a.system.bus)
  assert.deepEqual(annunciations(a).active,['','',''])
  assert.match(describeControl(a,'gen')[2],/已关闭.*断电/)
  assert.match(command(a,'cmd'),/断开/)
  assert.match(keys(a,'NEXT'),/未通电/)
  command(a,'gen')
  assert.ok(a.system.bus&&!a.ap.gs&&!a.ap.loc&&a.ap.mode!=='APP')
})

test('zero hydraulic pressure suspends gear and flaps until the pump recovers',()=>{
  const a=createFlight('bay')
  for(const key of ['cmd','at','hydPump'])command(a,key)
  run(a,6)
  assert.ok(!a.ap.cmd&&!a.ap.at&&!a.system.hyd)
  command(a,'gear')
  command(a,'flaps',10)
  run(a,1)
  assert.ok(!a.gear&&!a.flaps)
  for(const key of ['gear','flaps','cmd','at'])assert.match(describeControl(a,key)[2],/液压/)
  command(a,'hydPump')
  run(a,9)
  assert.ok(a.gear===1&&a.flaps===10&&!a.ap.cmd&&!a.ap.at)
  assert.equal(describeControl(a,'gear')[2],'已放下')
})

test('a high-power taxi at 23 kt outside the runway cannot start a rejected takeoff',()=>{
  const a=createFlight('start')
  command(a,'startup')
  run(a,40)
  command(a,'parking')
  for(let i=0;i<2500&&Math.hypot(a.vs,a.vx)*knots<23;i++)step(a,{power:1})
  assert.ok(a.throttle>.9&&Math.hypot(a.vs,a.vx)*knots>=23&&Math.abs(a.x)>100)
  command(a,'idle')
  step(a)
  assert.ok(a.ground.taxi&&!a.ground.rejected&&!a.ground.peak)
  for(let i=0;i<1800;i++)step(a,{brake:true})
  assert.ok(a.system.rto&&!a.ended)
})
