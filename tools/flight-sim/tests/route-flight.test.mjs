import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {headingOf,guidanceHeading,wrap} from '../src/sim/guidance.js'
import {feet,knots,jetFor} from '../src/sim/aero.js'
import {atStand} from '../src/sim/runway.js'
import {regions,rad} from '../src/sim/regions.js'
import {inverse,direct,geoToLocal,localToGeo,earthRadius} from '../src/sim/globe.js'
import {flyRoute,approachFix} from '../src/sim/route.js'

const {hk,tokyo}=regions
const gap=(a,b)=>inverse(a.lat,a.lon,b.lat,b.lon).distance
const delta=(a,b)=>Math.abs(wrap(a-b+180)-180)
const trueHeading=a=>a.region.bearing+a.yaw/rad
const windDirection=a=>a.region.bearing+Math.atan2(a.crosswind,-a.wind)/rad
const fuel=a=>a.system.tank.reduce((sum,x)=>sum+x,0)

test('spherical projection is centred on each runway threshold and crosses the date line',()=>{
  for(const r of [hk,tokyo]){
    assert.deepEqual(geoToLocal(r,r.lat,r.lon),{x:0,s:r.threshold})
    for(const [x,s] of [[-325,226],[0,-36000],[1234567,2500000]]){
      const point=localToGeo(r,x,s)
      const local=geoToLocal(r,point.lat,point.lon)
      assert.ok(Math.hypot(local.x-x,local.s-s)<1e-6)
      assert.ok(Math.abs(gap(r,point)-Math.hypot(x,s-r.threshold))<1e-6)
    }
  }
  const path=inverse(0,179,0,-179)
  assert.ok(Math.abs(path.distance-2*rad*earthRadius)<1e-6)
  assert.equal(path.bearing,90)
  assert.ok(gap(direct(0,179,90,path.distance),{lat:0,lon:-179})<1e-6)
  assert.ok(Math.abs(gap(approachFix,tokyo)-36000)<1e-6)
  assert.equal(createFlight('circuit').route,undefined)
  assert.equal(createFlight('circuitJP',{route:true}).route,undefined)
})

test('free flight parallel-transports velocity and nose over a pole and across ±180°',()=>{
  for(const [lat,lon,heading] of [[89.99,10,0],[60,179.99,68],[20,-179.99,245]]){
    const a=createFlight('circuit',{route:true})
    Object.assign(a.route,{lat,lon})
    a.h=10000-hk.elevation
    a.yaw=(heading-hk.bearing)*rad
    a.vx=250*Math.sin(a.yaw)
    a.vs=250*Math.cos(a.yaw)
    for(let n=0;n<100;n++)flyRoute(a,1)
    const expected=direct(lat,lon,heading,25000*earthRadius/(earthRadius+10000))
    assert.ok(gap(a.route,expected)<.001)
    const returning=inverse(expected.lat,expected.lon,lat,lon)
    assert.ok(delta(trueHeading(a),returning.bearing+180)<1e-5)
    assert.ok(Math.abs(Math.hypot(a.vx,a.vs)-250)<1e-8)
  }
})

for(const options of [
  {model:'b748',stand:0},
  {model:'a380',stand:5,wet:true,wind:20/knots,crosswind:-10/knots,direct:true}
])test(options.model+' Hong Kong 07R to Haneda 34L uses uninterrupted 120 Hz flight dynamics',t=>{
  const a=createFlight('circuit',{route:true,...options})
  const r=a.route,j=a.journey
  assert.equal(a.region,hk)
  assert.ok(atStand(a)&&a.cold&&!a.system.bus&&a.system.parking)
  assert.ok(Math.abs(r.total-2904390)<1)
  assert.equal(command(a,'journey'),'')
  let switched=0,cruising=0,takeover=false,glide=false
  const phases=new Set()
  const initial=fuel(a)
  for(let i=0;i<15000/stepSize&&j.auto&&!a.ended;i++){
    const time=a.time,region=a.region,lat=r.lat,lon=r.lon,alt=a.h+region.elevation
    const yaw=trueHeading(a),mag=headingOf(a),wind=windDirection(a),speed=a.air.airspeed
    step(a)
    phases.add(j.phase)
    if(Math.abs(a.time-time-stepSize)>1e-9)assert.fail('discontinuous simulation clock')
    if(gap({lat,lon},r)>2.4)assert.fail('discontinuous geographic position')
    if(Math.abs(a.h+a.region.elevation-alt)>.3)assert.fail('discontinuous altitude')
    if(region!==a.region){
      switched++
      assert.equal(a.region,tokyo)
      assert.ok(r.remaining<120000&&r.remaining>119997)
      assert.ok(delta(yaw,trueHeading(a))<.01&&delta(mag,headingOf(a))<.01)
      if(options.wind)assert.ok(delta(wind,windDirection(a))<1e-6)
      assert.ok(Math.abs(speed-a.air.airspeed)<.05)
    }
    if(i%120===0){
      assert.ok(gap(r,localToGeo(a.region,a.x,a.s))<.001)
      assert.ok(Math.abs(r.remaining-gap(r,tokyo))<.001)
      assert.ok(Math.abs(a.mass-jetFor(a).zeroFuel-fuel(a))<.01)
      assert.equal(a.warning,'')
      if(j.phase==='cruise'&&Math.abs(a.vh)<.5){
        cruising++
        assert.ok(Math.abs((a.h+a.region.elevation)*feet-35000)<30)
        assert.ok(a.air.mach>.81&&a.air.mach<.85)
        assert.ok(a.gear===0&&a.flaps===0)
      }
      if(a.ap.gs&&a.ap.loc&&a.h>25)glide=true
      if(!takeover&&r.remaining<1500000){
        const hand=structuredClone(a)
        step(hand,{turn:.5})
        assert.ok(!hand.journey.auto&&!hand.ap.cmd&&!hand.ap.at)
        assert.equal(hand.direct,!!options.direct)
        assert.equal(command(hand,'direct'),'')
        assert.ok(delta(guidanceHeading(hand),headingOf(hand))<1)
        assert.equal(command(hand,'cmd'),'')
        step(hand)
        assert.equal(hand.ap.mode,'DIR')
        assert.ok(hand.route.remaining<r.remaining)
        takeover=true
      }
    }
  }
  assert.equal(a.ended,'')
  assert.equal(j.phase,'off',j.note)
  assert.equal(switched,1)
  assert.ok(takeover&&glide&&cruising>9000)
  for(const p of ['start','push','taxi','takeoff','climb','cruise','descend','approach','roll','return','off'])
    assert.ok(phases.has(p),p)
  const landing=a.landing
  assert.ok(landing.auto&&landing.assisted&&landing.rate<0&&landing.rate> -2)
  assert.ok(Math.abs(landing.x)<5&&landing.s>200&&landing.s<700&&landing.rollEnd<tokyo.length)
  assert.ok(a.distance>r.total&&a.distance<3000000)
  assert.ok(a.time>12500&&a.time<15000)
  assert.ok(atStand(a)&&a.ground.stand===options.stand&&a.system.parking&&!a.system.bus)
  assert.ok(fuel(a)>8000&&fuel(a)<initial-35000)
  t.diagnostic(JSON.stringify({time:a.time,distance:a.distance,altitude:(a.maxHeight+a.region.elevation)*feet,
    reserve:fuel(a),landing}))
})
