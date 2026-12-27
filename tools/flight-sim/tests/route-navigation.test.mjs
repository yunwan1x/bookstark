import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {enter} from '../src/sim/fmc.js'
import {regions,rad} from '../src/sim/regions.js'
import {direct,inverse,geoToLocal} from '../src/sim/globe.js'
import {flyRoute,initRoute} from '../src/sim/route.js'
import {headingText,headingOf} from '../src/sim/guidance.js'
import {cduPage,position,progress} from '../src/render/cdu-pages.js'
import {airFrame,ndField,drawAirMap,drawRose} from '../src/ui/air-map.js'
import {atTick,flightTrack,recordStep,readTrack} from '../src/sim/recorder.js'

const hk=regions.hk,jp=regions.tokyo
function cruiseAt(distance){
  const a=createFlight('cruise')
  const fix=direct(jp.lat,jp.lon,240,distance)
  Object.assign(a,geoToLocal(hk,fix.lat,fix.lon))
  initRoute(a)
  a.yaw=(a.route.course-hk.bearing)*rad
  a.vx=245*Math.sin(a.yaw)
  a.vs=245*Math.cos(a.yaw)
  return a
}

test('remote navigation and CDU agree on the destination, track and variation',()=>{
  const a=cruiseAt(1500000)
  const {lat,lon,variation,course}=a.route
  const {bearing}=inverse(lat,lon,jp.lat,jp.lon)
  assert.deepEqual(position(a),{lat,lon})
  assert.equal(ndField(a),jp)
  assert.equal(airFrame(a).range,160)
  assert.equal(airFrame(a).distance.toFixed(1),progress(a).distance)
  assert.equal(progress(a).bearing,headingText(bearing+variation)+'°')
  assert.equal(progress(a).eteLabel,'ETE H:M')
  assert.match(progress(a).ete,/^1:4\d$/)
  assert.deepEqual(cduPage(a)[2].slice(0,2).map(r=>r[3]),['VHHH','RJTT'])
  assert.deepEqual(cduPage(a)[2][2].slice(2),['FIX MAG',headingText(course+variation)+'°'])
  enter(a,'NAV')
  const rows=cduPage(a)[2]
  assert.equal(rows[1][1],headingText(course+variation)+'°')
  assert.deepEqual(rows[2].slice(1),['337°','RWY','34L'])
  enter(a,'DIR')
  assert.match(enter(a,'EXEC'),/羽田/)
  const lines=[]
  const c=new Proxy({lineTo(x,y){lines.push([x,y])}},{get:(o,k)=>o[k]??(()=>{})})
  drawAirMap(c,a,()=>{},()=>{})
  assert.ok(lines.some(([x,y])=>Math.abs(x)<1e-6&&y< -500))
})

test('handover to Haneda keeps true heading and replay positions continuous',()=>{
  const a=cruiseAt(120050)
  recordStep(a)
  flyRoute(a,.5)
  assert.equal(a.region,jp)
  a.time=.5
  recordStep(a)
  for(let i=1;i<=1600;i++){a.time=i;a.vh=i%2?2:-2;recordStep(a)}
  const track=readTrack(JSON.parse(JSON.stringify(flightTrack(a))))
  assert.equal(track.route,true)
  assert.equal(track.msl,true)
  const legacy=readTrack({...track,msl:undefined})
  assert.equal(legacy.msl,undefined)
  const [p,q]=track.points
  assert.equal(q[0],60)
  const mid=atTick(track.points,30)
  const dist=(p,q)=>inverse(p[2]/1e6,p[1]/1e6,q[2]/1e6,q[1]/1e6).distance
  assert.ok(dist(p,q)>120&&dist(p,q)<123)
  assert.ok(Math.abs(dist(p,mid)-dist(mid,q))<.1)
  assert.equal(p[3],q[3],'MSL height is independent of runway datum')
  assert.equal(p[9],q[9])
  assert.equal(p[5],q[5])
  for(const [i,value] of [[1,181e6],[2,-91e6],[9,360]]){
    const broken=structuredClone(track)
    broken.points[0][i]=value
    assert.equal(readTrack(broken),undefined)
  }
})

test('ILS rose course uses the same magnetic datum as the heading card during cruise',()=>{
  const a=cruiseAt(1500000)
  a.system.instruments.nd=2
  const angles=[]
  const c=new Proxy({rotate(x){angles.push(x)}},{get:(o,k)=>o[k]??(()=>{})})
  drawRose(c,a,()=>{},()=>{},true)
  const course=headingOf(a)+angles.at(-1)/rad
  assert.ok(Math.abs(course-jp.magnetic)<1e-6)
})

test('missed approach does not point back at the fix until clear',()=>{
  const a=cruiseAt(120050)
  flyRoute(a,.5)
  a.missed=true
  a.clearedField=false
  assert.equal(cduPage(a)[2][2][2],undefined)
  enter(a,'DIR')
  assert.match(enter(a,'EXEC'),/飞越跑道末端后/)
  a.clearedField=true
  assert.equal(cduPage(a)[2][2][2],'FIX MAG')
})
