import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {command,setThrottle} from '../src/sim/systems.js'
import {annunciations} from '../src/sim/guidance.js'
import {cues} from '../src/ui/landing.js'

function run(a,seconds,input={}){
  for(let i=0;i<seconds*120&&!a.ended;i++)step(a,input)
}

test('same-frame independent throttle input cannot inherit automatic taxi thrust',()=>{
  const a=createFlight('start')
  command(a,'startup')
  run(a,40)
  command(a,'taxi')
  run(a,2)
  assert.ok(a.ground.guide&&a.throttle>.3)
  assert.match(command(a,'reverse'),/接地/)
  command(a,'battery')
  assert.ok(a.ground.guide&&a.system.bus)
  for(const key of ['linked','hydPump','feed','gen']){
    const b=structuredClone(a)
    command(b,key,1)
    if(key==='linked')setThrottle(b,.12,0)
    assert.deepEqual(b.system.levers,[key==='linked'?.12:0,0,0,0])
    assert.ok(!b.ground.guide)
    step(b)
    assert.deepEqual(b.system.levers,[key==='linked'?.12:0,0,0,0])
  }
})

test('manual forward thrust after reverse waits until sleeves are stowed',()=>{
  const a=createFlight('final',{auto:true})
  run(a,45)
  assert.equal(command(a,'reverse'),'')
  run(a,2)
  assert.equal(a.system.reversePower,1)
  command(a,'linked')
  step(a,{power:1})
  assert.ok(!a.system.reverse&&a.system.reversePower>0)
  assert.match(setThrottle(a,.1,1),/收回/)
  run(a,8)
  assert.equal(a.system.reversePower,0)
  assert.equal(setThrottle(a,.1,1),'')
  assert.deepEqual(a.system.levers,[0,.1,0,0])
})

test('go-around from flare retains thrust and vertical guidance on lateral selection',()=>{
  for(const id of ['final','inbound']){
    const a=createFlight(id,{auto:true})
    for(let i=0;i<9000&&a.h>12;i++)step(a)
    assert.ok(a.ap.flare)
    assert.match(command(a,'ga'),/已接通/)
    for(const key of ['hdg','direct']){
      const b=structuredClone(a)
      command(b,key)
      assert.deepEqual(annunciations(b).active,['THR REF',key==='hdg'?'HDG':'DIR','TO/GA'])
      assert.ok(!b.ap.managed&&!b.ap.loc&&!b.ap.gs&&!b.ap.flare)
      const c=structuredClone(b)
      command(c,'at')
      assert.ok(!c.ap.cmd&&!c.ap.at&&c.ap.vertical==='ALT')
      run(b,30)
      assert.ok(b.h>250&&b.vh>0&&!b.touch)
      assert.equal(annunciations(b).active[0],'SPD')
      run(b,70)
      assert.ok(b.ap.cmd&&b.ap.at&&b.ap.vertical==='ALT'&&Math.abs(b.h-b.ap.hold)<2)
    }
  }
})

test('wet rollout needs all four levers at idle for reverse, exit and completion',()=>{
  for(const id of ['final','inbound']){
    const a=createFlight(id,{auto:true,wet:true})
    for(let i=0;i<10000&&!a.touch;i++)step(a)
    run(a,3)
    command(a,'linked')
    assert.ok(a.system.braking)
    const b=structuredClone(a)
    setThrottle(b,.25,0)
    step(b)
    assert.equal(b.system.autobrake,0)
    command(b,'idle')
    step(b)
    assert.ok(!b.brake)
    setThrottle(a,.06,0)
    step(a)
    assert.match(cues(a,false),/收油/)
    assert.match(command(a,'reverse'),/收回/)
    assert.match(command(a,'exitTaxi'),/收油/)
    run(a,70,{brake:true})
    assert.ok(a.vs<.15&&!a.ended)
    command(a,'idle')
    step(a,{brake:true})
    assert.equal(a.ended,'着陆完成')
  }
})

test('wet rollout with reverse respects both runway edges and reduces stopping distance',()=>{
  for(const id of ['final','inbound']){
    const a=createFlight(id,{auto:true,wet:true})
    for(let i=0;i<10000&&!a.touch;i++)step(a)
    run(a,3)
    const b=structuredClone(a)
    command(a,'reverse')
    run(a,2)
    assert.ok(a.system.reversePower===1&&a.system.braking)
    for(const side of [-1,1])for(const margin of [-.01,.01]){
      const edge=structuredClone(a)
      edge.x=side*(a.region.width/2-6.3617+margin)
      step(edge)
      assert.equal(edge.ended,margin>0?'滑出跑道侧边':'')
    }
    run(a,90)
    run(b,90)
    assert.ok(a.ended==='着陆完成'&&b.ended===a.ended)
    assert.ok(a.s<b.s-300&&!a.system.reversePower)
  }
})
