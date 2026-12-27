import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,continueTaxi,step,stepSize} from '../src/sim/flight.js'
import {linkAt,sideOf,nosePosition,onPavement} from '../src/sim/taxiways.js'
import {atStand} from '../src/sim/runway.js'
import {landingReport} from '../src/ui/landing.js'
import {command,setTarget} from '../src/sim/systems.js'

function advance(a,seconds,input={}){
  for(let i=0;i<seconds/stepSize;i++)step(a,input)
  assert.equal(a.ended,'')
}

for(const id of ['circuit','circuitJP']){
  test(id+' angled hookup aligns wheels smoothly through tow pauses and taxi handover',()=>{
    const a=createFlight(id),g=a.ground
    assert.equal(command(a,'startup'),'')
    advance(a,40)
    command(a,'parking')
    advance(a,3,{power:1,turn:1})
    command(a,'idle')
    advance(a,3,{brake:true})
    command(a,'parking')
    assert.ok(Math.abs(Math.cos(a.yaw))>.05)
    assert.equal(command(a,'push'),'')
    step(a)
    command(a,'push')
    const held=g.steer
    advance(a,7)
    assert.equal(g.steer,held)
    assert.equal(g.tug.phase,'connect')
    command(a,'push')
    let paused=false
    for(let i=0;i<140/stepSize&&g.tug;i++){
      const {steer,bodySteer}=g
      step(a)
      assert.ok(Math.abs(g.steer-steer)<=.7*stepSize)
      assert.ok(Math.abs(g.bodySteer-bodySteer)<=.7*stepSize)
      if(!paused&&g.tug?.travel>145){
        paused=true
        step(a,{brake:true})
        advance(a,6)
        assert.equal(g.tug.speed,0)
        const pose=[a.x,a.s,a.yaw,g.steer]
        advance(a,2)
        assert.deepEqual([a.x,a.s,a.yaw,g.steer],pose)
        command(a,'push')
      }
    }
    assert.ok(paused&&g.pushed&&a.system.parking)
    assert.equal(command(a,'taxi'),'')
    advance(a,2)
    step(a,{turn:-1})
    assert.ok(!g.guide&&a.throttle===0)
    assert.equal(command(a,'taxi'),'')
    advance(a,115)
    assert.ok(!g.guide&&a.system.parking&&Math.abs(a.x)<1)
  })
}

test('dry and wet brakes heat only on the rolling, braked side',()=>{
  for(const wet of [false,true]){
    const stops=[]
    for(const key of ['brake','leftBrake','rightBrake']){
      const a=createFlight('takeoff',{wet})
      const {s,x}=a,initial=[...a.ground.temps]
      advance(a,20,{[key]:true,throttle:.4})
      assert.deepEqual([a.s,a.x],[s,x])
      assert.deepEqual(a.ground.temps,initial)
      advance(a,5,{throttle:.65})
      command(a,'idle')
      advance(a,2,{[key]:true})
      const [left,right]=a.ground.temps
      assert.equal(left>initial[0],key!=='rightBrake')
      assert.equal(right>initial[1],key!=='leftBrake')
      stops.push(a)
    }
    const [both,left,right]=stops
    assert.ok(left.x<0&&right.x>0&&Math.abs(left.x+right.x)<1e-6)
    assert.ok(both.s<left.s&&both.s<right.s)
  }
})

for(const id of ['final','inbound']){
  test(id+' resumes the current exit arc but skips a missed turn after the landing report',()=>{
    const a=createFlight(id,{auto:true,stand:id==='final'?0:1})
    advanceUntil(a,120,()=>a.ended)
    assert.equal(a.ended,'着陆完成')
    continueTaxi(a)
    assert.equal(command(a,'taxi'),'')
    const {exit,stand}=a.ground
    const missed=structuredClone(a)
    command(missed,'taxi')
    const crossing=linkAt(a.region,exit,sideOf(a.region))
    advanceUntil(missed,150,()=>missed.s>crossing,{throttle:.15})
    assert.equal(command(missed,'taxi'),'')
    assert.equal(missed.ground.exit,exit+1)

    advanceUntil(a,120,()=>Math.abs(a.x)>5)
    command(a,'taxi')
    command(a,'stand')
    assert.equal(a.ground.stand,1-stand)
    assert.equal(command(a,'taxi'),'')
    assert.equal(a.ground.exit,exit)
    advanceUntil(a,400,()=>!a.ground.guide)
    assert.ok(atStand(a)&&a.system.parking)
    assert.equal(command(a,'shutdown'),'')
    assert.ok(!a.system.idle.some(Boolean)&&a.system.cabin.external)
  })
}

function advanceUntil(a,seconds,stop,input={}){
  for(let i=0;i<seconds/stepSize&&!a.ended&&!stop();i++)step(a,input)
  assert.ok(stop(),a.ended||'time limit reached')
}

test('touchdown checks the outer main tyres and taxi follows the steered nose tyres',()=>{
  for(const id of ['final','inbound'])for(const wet of [false,true]){
    const a=createFlight(id,{auto:true,wet})
    advanceUntil(a,100,()=>a.h<.05)
    assert.ok(!a.touch)
    const sign=sideOf(a.region)
    for(const margin of [-.02,.02]){
      const b=structuredClone(a)
      b.x=sign*(a.region.width/2-5.5-.8617+margin)
      advanceUntil(b,1,()=>b.touch)
      assert.equal(b.ended,margin>0?'偏出跑道接地':'')
    }
    advanceUntil(a,80,()=>a.ended)
    assert.equal(a.ended,'着陆完成')
    continueTaxi(a)
    command(a,'parking')
    let off=false
    for(let i=0;i<20/stepSize&&!off;i++){
      step(a,{throttle:.32,tiller:.6*sign})
      const [x,s]=nosePosition(a),heading=a.yaw+a.ground.steer
      const outside=[-.7112,.7112].some(dx=>
        !onPavement(a.region,x+dx*Math.cos(heading),s-dx*Math.sin(heading)))
      assert.equal(a.ended,'')
      assert.equal(a.ground.soft>0,outside)
      off=outside
    }
    assert.ok(off,'steered nose crossed the painted edge')
    advance(a,1,{brake:true})
  }
})

test('failed automatic takeoff returns the parked aircraft to the pilot',()=>{
  const a=createFlight('circuit',{direct:true})
  command(a,'battery')
  setTarget(a,'altitude',0)
  assert.equal(command(a,'journey'),'')
  advanceUntil(a,300,()=>a.journey.phase==='takeoff')
  assert.ok(a.system.parking&&a.journey.auto)
  step(a)
  assert.ok(!a.journey.auto&&a.direct&&!a.ap.at&&!a.ap.cmd)
  assert.ok(a.system.parking)
  assert.deepEqual(a.ground.brake,[1,1])
  assert.match(command(a,'journey'),/出发机位/)
  advance(a,2)
  assert.ok(a.system.parking&&!a.ground.guide&&a.throttle===0)
})

test('taxi preserves the original manual takeover and touchdown report even after a bounce',()=>{
  for(const [id,height] of [['inbound',2],['final',12]]){
    const a=createFlight(id,{auto:true})
    advanceUntil(a,90,()=>a.h<height)
    command(a,'manual')
    command(a,'idle')
    advanceUntil(a,10,()=>a.touch)
    const first={...a.touch}
    advanceUntil(a,90,()=>a.ended)
    assert.equal(a.ended,'着陆完成')
    const report=landingReport(a).stats
    assert.equal(Object.fromEntries(report).接地方式,'手动接管')
    assert.equal(Object.fromEntries(report).接地质量,height===12?'弹跳':'平稳')
    const rollEnd=a.s
    continueTaxi(a)
    assert.equal(command(a,'taxi'),'')
    advance(a,10)
    assert.ok(a.s>rollEnd+10)
    assert.deepEqual(a.landing,{...first,rollEnd})
    assert.deepEqual(landingReport(a).stats,report)
  }
})
