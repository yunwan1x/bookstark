import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {command,setThrottle,setTarget} from '../src/sim/systems.js'
import {annunciations,headingOf} from '../src/sim/guidance.js'
import {feet,jet,knots} from '../src/sim/aero.js'
import {cues} from '../src/ui/landing.js'
import {describeDisplay} from '../src/ui/explain.js'

function run(a,seconds){
  for(let i=0;i<seconds*120;i++)step(a)
  assert.ok(!a.ended)
}

test('FMA explanation retains armed approach modes beside active guidance until capture',()=>{
  const a=createFlight('inbound')
  command(a,'app')
  assert.equal(describeDisplay(a,'fma')[2],'— / TRK（预位 LOC） / FPA（预位 G/S）')
  step(a)
  assert.equal(describeDisplay(a,'fma')[2],'— / LOC / G/S')
  command(a,'battery')
  command(a,'gen')
  assert.equal(describeDisplay(a,'fma')[2],'航电断电')
  const b=createFlight('takeoff')
  command(b,'at')
  assert.equal(describeDisplay(b,'fma')[2],'预位 ARM / — / —')
})

test('offset approach only suggests a go-around while the descent-rate margin allows it',()=>{
  for(const height of [11,8,5]){
    const a=createFlight('final',{challenge:true})
    while(a.h>height&&!a.ended&&a.time<60)step(a)
    assert.ok(!a.ended&&a.h>height-.1)
    const cue=cues(a,false)
    const result=command(a,'ga')
    if(height===11){
      assert.match(cue,/可点复飞/)
      assert.ok(a.missed)
    }else{
      assert.match(cue,/复飞不可用/)
      assert.match(result,/高度不足/)
    }
  }
})

test('airborne scenarios start in force equilibrium at the planned speed and glide slope',()=>{
  for(const id of ['cruise','city','bay','inbound','final']){
    for(const wind of [0,20])for(const crosswind of [-10,0,10]){
      const a=createFlight(id,{wind:wind/knots,crosswind:crosswind/knots})
      const f=a.air
      assert.ok(Math.abs(f.airspeed-a.v)<1e-8)
      assert.ok(Math.hypot(f.fs/a.mass,f.fx/a.mass,f.fh/a.mass-jet.g)<1e-6,id)
      if(a.descent){
        assert.ok(Math.abs(a.vx)<1e-8)
        assert.ok(Math.abs(Math.atan2(a.vh,a.vs)*180/Math.PI+a.descent)<1e-8)
      }
    }
  }
})
function starting(){
  const a=createFlight('start')
  assert.equal(command(a,'startup'),'')
  run(a,12)
  assert.ok(a.system.start[3]&&a.system.idle[3]>0)
  return a
}

test('manual stop, fuel interruption and throttle advance cancel an automatic start',()=>{
  for(const action of ['engine','feed','throttle']){
    const a=starting(),s=a.system
    if(action==='throttle')setThrottle(a,.8)
    else assert.equal(command(a,action,3),'')
    if(action==='feed')command(a,'feed',3)
    run(a,8)
    assert.equal(a.ground.sequence,false,action)
    assert.ok(!s.start.some(Boolean)&&!s.idle.some(Boolean),action)
    assert.ok(!a.spool.some(Boolean))
    setThrottle(a,0)
    assert.equal(command(a,'engine',3),'')
    assert.match(command(a,'engine',2),/上一台/)
    run(a,7)
    assert.deepEqual(s.idle,[0,0,0,1])
  }
})

test('APU shutdown drops its bus and starter immediately, then hydraulics recover on battery',()=>{
  const a=starting(),s=a.system
  command(a,'battery')
  assert.ok(s.bus)
  command(a,'apu')
  assert.ok(!s.bus&&!s.start[3]&&!s.idle[3]&&!a.ground.sequence)
  command(a,'battery')
  assert.match(command(a,'engine',3),/APU/)
  command(a,'battery')
  run(a,6)
  assert.equal(s.hyd,0)
  command(a,'battery')
  run(a,2)
  assert.equal(s.hyd,1)
  command(a,'apu')
  run(a,11)
  assert.equal(command(a,'engine',3),'')
  run(a,7)
  command(a,'battery')
  command(a,'apu')
  assert.ok(s.bus)
  command(a,'gen')
  assert.ok(!s.bus)
  command(a,'gen')
  assert.ok(s.bus)
})

test('CMD with FD off captures altitude and heading instead of restarting hidden VS and DIR',()=>{
  const a=createFlight('cruise'),h=a.h,heading=headingOf(a)
  setTarget(a,'altitude',24000)
  setTarget(a,'vs',-3000)
  for(const key of ['vs','direct','fd'])assert.equal(command(a,key),'')
  assert.deepEqual(annunciations(a).active,['','',''])
  command(a,'cmd')
  command(a,'at')
  run(a,30)
  assert.deepEqual(annunciations(a).active,['SPD','HDG','ALT'])
  assert.ok(Math.abs(a.h-h)<2)
  assert.ok(Math.abs(headingOf(a)-heading)<.1)
  assert.equal(a.ap.altitude,24000)
  assert.equal(a.ap.vs,-3000)
})

test('CMD with FD on follows selected VS and captures the selected altitude',()=>{
  const a=createFlight('cruise')
  setTarget(a,'altitude',31500)
  setTarget(a,'vs',-2000)
  for(const key of ['vs','cmd','at'])assert.equal(command(a,key),'')
  run(a,15)
  assert.equal(annunciations(a).active[2],'VS')
  assert.ok(a.vh<0)
  run(a,75)
  assert.equal(annunciations(a).active[2],'ALT')
  assert.ok(Math.abs((a.h+a.region.elevation)*feet-31500)<5)
})

test('manual control selection takes over from approach and go-around without re-engagement',()=>{
  for(const ga of [false,true])for(const direct of [false,true]){
    const a=createFlight('inbound',{auto:true,direct})
    if(ga)assert.match(command(a,'ga'),/复飞/)
    run(a,2)
    assert.ok(a.ap.cmd&&a.ap.at)
    const power=a.throttle
    assert.match(command(a,'control'),direct?/姿态辅助/:/手动配平/)
    assert.equal(a.direct,!direct)
    assert.ok(!a.ap.cmd&&!a.ap.at&&!a.ap.managed&&!a.ap.protect)
    const trim=a.trim
    run(a,5)
    assert.ok(!a.ap.cmd&&!a.ap.at)
    assert.equal(a.throttle,power)
    assert.equal(a.trim,trim)
  }
})
