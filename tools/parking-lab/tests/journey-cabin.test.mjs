import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cabinAir,advanceAir} from '../src/scenes/free/cabin-air.js'
import {acousticFrame,passBy,journeySound} from '../src/controls/journey-sound.js'
import {roadWater} from '../src/scenes/free/road-water.js'

function drive(){
  const pose={x:0,y:0,z:0,yaw:0}
  return {car:{id:'sealdmi'},vehicle:{pose,v:0},traffic:{obstacles:[]},
    weather:'rain',rain:.51,day:1,info:{road:{kind:'city',id:'school',width:15,lanes:2,length:1000},offset:1.91,s:503},air:cabinAir()}
}
function run(q,seconds,hz=60){
  for(let i=0;i<seconds*hz;i++)advanceAir(q.air,q,1/hz)
}

test('the demister dries the inner pane but cannot wipe off external beads',()=>{
  const q=drive(),a=q.air
  run(q,30)
  assert.ok(a.condensation>.45&&a.beads>.96)
  const mist=a.condensation
  a.defog=true
  run(q,1)
  assert.ok(a.condensation<mist&&a.condensation>.2&&a.fan>.65)
  run(q,5)
  assert.ok(a.condensation<.06&&a.beads>.99)
  q.rain=0
  run(q,1)
  assert.ok(a.beads>.8)
  q.vehicle.v=23
  run(q,14)
  assert.ok(a.beads<.04)
})
test('lowering the glass ventilates at speed and has a bounded stroke at different rendering rates',()=>{
  const final=[]
  for(const hz of [20,30,59,120]){
    const q=drive(),a=q.air
    q.vehicle.v=15
    run(q,30,hz)
    a.target=.36;run(q,1,hz);assert.equal(a.opening,.36)
    a.target=1;run(q,1,hz);assert.ok(a.opening>.84&&a.opening<.90)
    run(q,8,hz);assert.equal(a.opening,1)
    assert.ok(a.condensation<.22)
    final.push(a.condensation)
    a.target=0;q.bus={front:0,middle:0};run(q,5,hz);assert.equal(a.opening,1)
    q.bus=null;run(q,3,hz);assert.equal(a.opening,0)
  }
  assert.ok(Math.max(...final)-Math.min(...final)<.003)
})
test('stereo passer moves across channels when looking back and ignores stopped cars and overpasses',()=>{
  const q=drive(),v={x:-3,z:0,y:0,w:2,l:5,v:18,kind:'traffic'}
  q.traffic.obstacles.push(v)
  const [l,r]=passBy(q)
  assert.ok(l>.8&&r<.13)
  assert.ok(passBy(q,Math.PI)[1]>.8)
  v.v=0
  assert.deepEqual(passBy(q),[0,0])
  v.y=4;v.v=30
  assert.deepEqual(passBy(q),[0,0])
})
test('wet tyre hiss and roof impacts respond independently at the tunnel portal',()=>{
  const q=drive()
  q.vehicle.v=16
  let found=false
  for(let s=40;s<950;s+=.75){
    q.info.s=s
    if(roadWater(q.info,q.weather)>.6){found=true;break}
  }
  assert.ok(found)
  const rain=acousticFrame(null,q)
  assert.ok(rain.rain&&rain.splash>.56&&!rain.space)
  q.rain=0;q.weather='wet'
  const wet=acousticFrame(null,q)
  assert.ok(wet.wet&&wet.splash>0&&!wet.rain)
  q.weather='rain';q.info={road:{id:'G3',kind:'highway'},s:700,offset:6.12}
  const tunnel=acousticFrame(null,q)
  assert.equal(tunnel.space,1)
  assert.ok(!tunnel.wet&&!tunnel.splash&&!tunnel.rain)
})

test('powertrain, door or window position and wiper travel are independent inputs',()=>{
  const q=drive(),s=q.vehicle
  s.v=13;s.axleThrust=3
  assert.ok(acousticFrame(null,q).fires>.65)
  q.car.id='su7'
  assert.equal(acousticFrame(null,q).fires,0)
  assert.ok(acousticFrame(null,q).motor>.6)
  q.car.id='golf'
  assert.equal(acousticFrame(null,q).motor,0)
  q.air.target=1;run(q,1)
  s.wiperActive=true;s.wiperStroke=.5
  const mid=acousticFrame(null,q)
  assert.ok(mid.sweep>.9&&mid.windowMotor&&mid.open>.48)
  q.bus={front:0,middle:1}
  assert.equal(acousticFrame(null,q).open,1)
  assert.equal(acousticFrame(null,q,true).sweep,0)
})
test('a pending Web Audio resume cannot leak into a later scene',async()=>{
  let ready,accesses=0
  const audio=journeySound({warm:()=>new Promise(r=>ready=r),get context(){accesses++}},assert.fail)
  const pending=audio.toggle(()=>{})
  assert.ok(audio.on)
  audio.close()
  ready(true);await pending
  assert.equal(audio.on,false)
  assert.equal(accesses,0)
})

test('an outdoor bus shift does not wet the personal car parked inside B2 or play its blower',()=>{
  const q=drive(),air=q.air
  q.bus={front:0,middle:0}
  air.defog=true;air.ac=true;air.fan=.84
  assert.equal(acousticFrame(null,q).fan,0)
  run(q,30)
  assert.equal(air.beads,0)
  for(let i=0;i<50;i++)advanceAir(air,q,.1,true)
  assert.ok(air.beads>.95)
})
test('air conditioning and ventilation clear the side pane, and engine noise fades as the walker leaves',()=>{
  const q=drive(),air=q.air
  run(q,30)
  air.ac=true;air.temperature=26
  run(q,12)
  assert.ok(air.condensation<.44)
  q.car.id='golf'
  const net={nearest:()=>null}
  q.walker={x:0,z:0}
  assert.equal(acousticFrame(net,q,true).fires,1)
  q.walker.x=25
  assert.ok(acousticFrame(net,q,true).fires<.03)
})
