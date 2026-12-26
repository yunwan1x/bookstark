import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createFlight, step, clock, scenarios, toggleGear, stepSize } from '../src/sim/flight.js'
import { atmosphere, forces, jet, knots, polar } from '../src/sim/aero.js'
import { projection, regions, rad } from '../src/sim/regions.js'

function fly(a,seconds,inputs) {
  for(let i=0;i<Math.round(seconds/stepSize)&&!a.ended;i++)step(a,inputs(a))
  return a
}
const rotate=a=>({power:1,pull:a.air.ias>=155&&a.pitchTarget<10*rad?1:0})
const land=a=>({brake:!!a.touch,power:a.h<15.5?-1:0})

test('air density, stall and drag respond to altitude and configuration',()=>{
  assert.ok(Math.abs(atmosphere(0).density-1.225)<.001)
  assert.ok(atmosphere(9900).density<.5)
  const base=polar(.08,0,0,.3)
  assert.ok(polar(.08,20,0,.3).cl>base.cl)
  assert.ok(polar(.08,0,1,.3).cd>base.cd)
  assert.ok(polar(.45,0,0,.3).stall)
  assert.ok(polar(.45,0,0,.3).cl<polar(.27,0,0,.3).cl)
  const a=createFlight('takeoff')
  assert.equal(a.air.lift,0)
  a.vs=40
  const low=forces(a)
  a.vs=80
  assert.equal(forces(a).lift,4*low.lift)
})
test('lifting the nose produces takeoff, pulling at rest cannot',()=>{
  const idle=fly(createFlight(),10,()=>({pull:1}))
  assert.equal(idle.h,0)
  const level=fly(createFlight(),33,()=>({power:1}))
  assert.ok(level.grounded)
  const flying=fly(createFlight(),33,rotate)
  assert.ok(!flying.grounded && flying.h>0)
  assert.ok(flying.s<regions.hk.length)
  assert.ok(flying.air.fh>jet.g*flying.mass)
})
test('heavier aircraft needs more runway, headwind reduces ground roll',()=>{
  function liftoff(wind,mass){
    const a=createFlight('takeoff',{wind})
    a.mass=mass
    while(a.time<60&&a.grounded&&!a.ended)step(a,rotate(a))
    assert.ok(!a.ended&&!a.grounded)
    return a.s
  }
  const normal=liftoff(0,318000)
  assert.ok(liftoff(9,318000)<normal)
  assert.ok(liftoff(0,350000)>normal)
})
test('same input timeline is invariant across render rates and time scale',()=>{
  function replay(rate,speed){
    const advance=clock()
    const a=createFlight()
    for(let i=0;i<rate*60/speed;i++)advance(1/rate,()=>step(a,rotate(a)),speed)
    return [a.time,a.s,a.vs,a.pitch,a.h]
  }
  const baseline=replay(60,1)
  for(const fps of [24,30,60,120,144])assert.deepEqual(replay(fps,1),baseline)
  assert.deepEqual(replay(30,4),baseline)
})
test('landing, failed gear, hard landing and runway overrun',()=>{
  const dry=fly(createFlight('final'),110,land)
  assert.equal(dry.ended,'着陆完成')
  for(const wind of [0,10/knots,20/knots]){
    const wet=fly(createFlight('final',{wet:true,wind}),110,land)
    assert.equal(wet.ended,'着陆完成')
    assert.ok(wet.touch.s>0&&wet.touch.s<800)
    if(!wind)assert.ok(wet.s>dry.s)
  }
  for(const [gear,vh,reason] of [[0,-2,'起落架未放下'],[1,-8,'接地下降率过大']]){
    const a=Object.assign(createFlight('final'),{s:300,h:.008,vh,gear,gearTarget:gear})
    step(a)
    assert.equal(a.ended,reason)
    const time=a.time
    step(a)
    assert.equal(a.time,time)
  }
  const a=createFlight()
  a.s=regions.hk.length-.01;a.vs=32
  step(a)
  assert.equal(a.ended,'冲出跑道末端')
})
test('bank produces a turn, thrust changes with spool and gear has a travel time',()=>{
  const a=createFlight('bay')
  const yaw=a.yaw
  const old=a.air.thrust
  step(a,{power:1})
  assert.ok(a.air.thrust>old&&a.air.thrust<old*1.001)
  toggleGear(a)
  fly(a,3,()=>({turn:1}))
  assert.ok(a.gear>.48&&a.gear<.52)
  assert.ok(a.bank>0&&a.yaw>yaw&&a.vx*Math.cos(yaw)-a.vs*Math.sin(yaw)>0)
  fly(a,4,()=>({}))
  assert.equal(a.gear,1)
  const b=createFlight()
  toggleGear(b)
  assert.equal(b.gearTarget,1)
})
test('independent engines yaw toward the engine with lower thrust',()=>{
  const a=createFlight('bay')
  const yaw=a.yaw
  fly(a,3,()=>({cut:3}))
  assert.ok(a.air.engines[3]<a.air.engines[0])
  assert.ok(a.yaw>yaw)
})
test('all starts are finite and terrain contact ends a session',()=>{
  for(const id in scenarios) {
    const a=fly(createFlight(id),17,()=>({}))
    for(const v of [a.vh,a.x,a.h,a.air.ias,a.air.beta,a.pitch,a.yaw])assert.ok(Number.isFinite(v))
    assert.ok(!a.ended)
  }
  const a=createFlight('bay')
  step(a,{},()=>a.h+100)
  assert.equal(a.ended,'接触跑道外地面')
})
test('geographic data layout and runway reference frames are reversible',async()=>{
  for(const r of Object.values(regions)){
    const p=projection(r)
    for(const [x,s] of [[0,0],[0,r.threshold],[0,r.length],[433,-3000],[-2000,3500]]){
      const uv=p.uv(x,s)
      assert.ok(uv.every(v=>v>0&&v<1))
      const local=p.local(...uv)
      assert.ok(Math.abs(local.x-x)+Math.abs(local.s-s)<1e-7)
    }
    let offset=0
    const buf=await readFile('assets/'+r.id+'.bin')
    for(const scale of [r.demScale,1]){
      for(let i=0;i<r.cols*r.rows/scale**2;i++){
        const length=buf.readUInt32LE(offset)
        assert.equal(buf.readUInt16BE(offset+4),scale===1?0xffd8:0x8950)
        offset+=4+length
      }
    }
    assert.equal(offset,buf.length)
  }
})
