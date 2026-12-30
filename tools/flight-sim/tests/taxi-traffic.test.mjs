import assert from 'node:assert/strict'
import test from 'node:test'
import {createTraffic,holdNose,trafficConflict} from '../src/sim/taxi-traffic.js'
import {serviceRoad,stepRoad} from '../src/sim/service-road.js'
import {createFlight} from '../src/sim/flight.js'
import {alertState,receiveReport} from '../src/sim/panel.js'
import {regions} from '../src/sim/regions.js'
import {sideOf} from '../src/sim/taxiways.js'
import {contactAt} from '../src/sim/ground-contact.js'
import {parkedObstacles} from '../src/render/ground-obstacles.js'

function setup(region){
  const obstacles=[],barriers=[]
  serviceRoad(sideOf(region),obstacles,barriers)
  const {queue}=createTraffic(region,obstacles,barriers)
  const [t]=queue
  return {t,queue,obstacles,barriers}
}
for(const region of Object.values(regions)){
  test(region.airport+' departures hold independently, keep tail clearance, never enter runway',()=>{
    for(const wet of [false,true]){
      const {queue,obstacles}=setup(region),a={wet}
      for(let i=0;i<200;i++){
        stepRoad(obstacles,a,1)
        const [one,two]=queue
        assert.equal(one.x,-116*sideOf(region))
        assert.ok(one.s>=holdNose-.001&&two.s-one.s>=82.99)
        assert.ok(two.speed<=(wet?5.4:7.4)+.001)
      }
      assert.ok(queue.every(t=>t.phase==='hold'&&t.speed===0))
    }
  })
  test(region.airport+' walking barriers and aircraft geometry follow the same traffic',()=>{
    const {t,obstacles,barriers}=setup(region)
    const first=obstacles.length
    parkedObstacles({userData:{obstacles}},[[t.x,-t.s,Math.PI/2,.76,0,0]])
    t.parts=obstacles.slice(first)
    for(const p of t.parts)p.kind='traffic'
    const b=[t.x,-t.s,1,1]
    t.bounds.push(b)
    const before=t.parts[0].z
    stepRoad(barriers,{},9)
    assert.ok(t.parts[0].z>before+50)
    assert.ok(Math.abs(b[1]+t.s)<1e-7)
    const pose={x:t.x,s:t.s+9,model:'a380',yaw:0,region}
    assert.equal(contactAt(pose,obstacles).kind,'traffic')
    assert.equal(contactAt({...pose,x:0},obstacles),null)
    const walker={x:t.x,z:-t.s+40}
    stepRoad(barriers,{},8,walker)
    assert.equal(t.phase,'yield')
    assert.ok(t.speed===0&&t.s>-walker.z)
    stepRoad(obstacles,{},3)
    assert.ok(t.speed>0)
  })
}
test('crossing forecast, caution, channel and release follow actual motion',()=>{
  const a=createFlight('takeoff'),{obstacles,t}=setup(a.region)
  Object.assign(a,{x:t.x-92,s:t.s,vx:12,vs:0})
  assert.ok(trafficConflict(a,t))
  stepRoad(obstacles,a,.1)
  assert.equal(alertState(a),'TRAFFIC')
  const d=a.system.instruments
  d.monitor=true
  d.radio[d.source].active=121900
  assert.match(receiveReport(a),/OC21 避让中/)
  a.vx=-12
  stepRoad(obstacles,a,3)
  assert.equal(a.taxiConflict,'')
  assert.match(receiveReport(a),/OC21 滑行/)
  a.grounded=false
  assert.doesNotMatch(receiveReport(a),/OC21/)
})
