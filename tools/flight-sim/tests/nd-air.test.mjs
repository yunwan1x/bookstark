import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize,continueTaxi} from '../src/sim/flight.js'
import {command,setTarget} from '../src/sim/systems.js'
import {routePoint,sideOf} from '../src/sim/taxiways.js'
import {airFrame,circuitTrack,drawAirMap} from '../src/ui/air-map.js'
import {departureHUD,departureCue} from '../src/ui/departure.js'
import {instruments} from '../src/ui/instruments.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
for(const id of ['circuit','circuitJP']){
  test(id+' ND circuit, threshold and drift follow a crosswind flight through touchdown',()=>{
    const a=createFlight(id,{crosswind:id==='circuit'?-5:5,wind:10})
    let captured=false
    const track=circuitTrack(sideOf(a.region)),ranges=[],legs=new Set()
    assert.equal(command(a,'journey'),'')
    for(let i=0;i<1400/stepSize&&!a.touch&&!a.ended;i++){
      step(a)
      if(a.grounded||i%60)continue
      if(a.journey.phase==='cruise'&&!captured){
        captured=true
        assert.ok(Math.abs(a.bank)>.25&&Math.abs(a.system.yokeX)<.05&&Math.abs(a.system.aileron)<.05)
      }
      const {point,range,distance,drift}=airFrame(a)
      if(ranges.at(-1)!==range)ranges.push(range)
      legs.add(a.journey.leg)
      const hit=routePoint(track,a.x,a.s)
      assert.ok(Math.abs(hit.error)<100)
      assert.ok(Math.cos(hit.heading-a.yaw-drift)>.95)
      const [x,y]=point(a.x+a.vx,a.s+a.vs)
      close(Math.atan2(x,-y),Math.atan2(Math.sin(drift),Math.cos(drift)))
      const d=Math.hypot(...point(0,a.region.threshold))
      close(d,118*distance/range)
    }
    assert.ok(captured&&a.touch)
    assert.deepEqual([...legs],['out','first','down','last','final'])
    assert.deepEqual(ranges,[10,20,10,6,3])
  })
}

function layers(a){
  const paths=[],lines=[],marks=[]
  let points
  const c=new Proxy({
    beginPath(){points=[]},
    lineTo(x,y){points.push([x,y])},
    stroke(){paths.push({color:this.strokeStyle,points})},
    strokeRect(){marks.push(this.strokeStyle)}
  },{get:(obj,key)=>obj[key]??(()=>{})})
  drawAirMap(c,a,()=>{},(...args)=>lines.push(args))
  return {paths,lines,marks}
}
const magenta='#f861ef'

test('armed APP retains direct-to steering and waypoint sequence until LOC captures',()=>{
  const a=createFlight('inbound')
  a.x=145
  command(a,'direct');command(a,'cmd')
  setTarget(a,'heading',145)
  assert.match(command(a,'app'),/预位/)
  const fixes=new Set()
  for(let i=0;i<40/stepSize&&!a.ap.loc;i++){
    if(i%30===0){
      const {paths,marks}=layers(a)
      assert.notEqual(paths[0].color,magenta)
      assert.deepEqual(marks,[magenta])
      assert.deepEqual(paths[1].points.at(-1),airFrame(a).point(0,a.ap.directS))
      fixes.add(a.ap.directS)
    }
    step(a)
  }
  assert.deepEqual([...fixes],[-2840,460])
  assert.ok(a.ap.loc)
  assert.equal(a.ap.heading,145)
  assert.equal(layers(a).paths[0].color,magenta)
  assert.deepEqual(layers(a).marks,[])
  assert.match(command(a,'ga'),/复飞/)
  assert.equal(a.ap.mode,'GA')
  assert.notEqual(layers(a).paths[0].color,magenta)
  command(a,'manual')
  assert.deepEqual(layers(a).marks,[])
})

test('armed APP retains the heading bug until localizer capture',()=>{
  const a=createFlight('final')
  command(a,'hdg')
  command(a,'app')
  const bug=()=>layers(a).lines.filter(l=>l[4]===magenta)
  assert.equal(bug().length,4)
  step(a)
  assert.ok(a.ap.loc)
  assert.equal(bug().length,0)
})

test('touchdown maps, taxi tiller and handover cues agree after clearing the runway',t=>{
  const fields={}
  const original=globalThis.document
  globalThis.document={getElementById:id=>fields[id]??={querySelectorAll:()=>[]}}
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const labels=[]
  const c=new Proxy({fillText:text=>labels.push(text)},{get:(obj,key)=>obj[key]??(()=>{})})
  const render=instruments({getContext:()=>c})
  for(const id of ['inbound','final']){
    const a=createFlight(id,{auto:true})
    labels.length=0
    render(a)
    assert.ok(labels.includes('3 NM'))
    for(let i=0;i<120/stepSize&&!a.ended;i++)step(a)
    assert.equal(a.ended,'着陆完成')
    labels.length=0
    render(a)
    assert.ok(labels.includes('100 M'))
    departureHUD(a,false)
    assert.ok(fields.departurePanel.hidden)
    continueTaxi(a)
    command(a,'stand')
    command(a,'taxi')
    let peak=0
    for(let i=0;i<200/stepSize&&Math.abs(a.x)<80;i++){
      step(a)
      peak=Math.max(peak,Math.abs(a.ground.steer))
      assert.equal(a.system.yokeX,0)
      assert.equal(a.system.aileron,0)
    }
    assert.ok(peak>.45&&Math.abs(a.x)>=80)
    step(a,{turn:.5})
    assert.ok(!a.ground.guide&&a.system.yokeX>0&&a.system.aileron>0)
    departureHUD(a,false)
    assert.ok(!fields.departurePanel.hidden)
    assert.match(fields.groundMode.textContent,/P2/)
    assert.match(departureCue(a),/P2/)
  }
})

test('coupled bank capture unloads the wheel; direct and assisted pilot takeover retain authority',()=>{
  const a=createFlight('circuit')
  command(a,'journey')
  let taxiTurn=false
  for(let i=0;i<500/stepSize&&a.journey.phase!=='cruise';i++){
    step(a)
    if(a.ground.guide&&Math.abs(a.ground.steer)>.3){
      taxiTurn=true
      assert.equal(a.system.yokeX,0)
      assert.equal(a.system.aileron,0)
    }
  }
  assert.ok(taxiTurn&&a.ap.cmd)
  assert.equal(a.journey.phase,'cruise')
  // Same frame captured by trip-route, and a settled turn 40 seconds later.
  for(const [x,s] of [[-2022.102,13096.323],[-6747.359,13574.577]]){
    assert.ok(Math.hypot(a.x-x,a.s-s)<1)
    assert.ok(Math.abs(a.bank)>.29)
    assert.ok(Math.abs(a.system.yokeX)<.02&&Math.abs(a.system.aileron)<.02)
    for(let i=0;i<40/stepSize;i++)step(a)
  }
  for(const direct of [false,true]){
    const b=structuredClone(a)
    b.journey.direct=direct
    for(let i=0;i<.3/stepSize;i++)step(b,{turn:.7})
    assert.ok(!b.journey.auto&&!b.ap.cmd&&b.direct===direct)
    close(b.system.yokeX,.7)
    if(direct)close(b.system.aileron,.7)
    else assert.ok(b.system.aileron>.55)
  }
})
