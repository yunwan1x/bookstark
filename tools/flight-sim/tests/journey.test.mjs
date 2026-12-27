import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize,secureAircraft} from '../src/sim/flight.js'
import {endCabinService} from '../src/sim/cabin.js'
import {command,setThrottle} from '../src/sim/systems.js'
import {atStand,boundary} from '../src/sim/runway.js'
import {canChangeStand,nosePosition,routePoint,taxiLines,stands,sideOf} from '../src/sim/taxiways.js'
import {canLeave,walkState,walkStep,interact,interiorRoute,floorHeight,upperRise,upperRows,
  firstRows,businessRows,premiumRows,economyRows,seatColumns,upperDoor} from '../src/sim/walk.js'

function advance(a,duration,stop=()=>false,axes={}){
  for(let i=0;i<duration/stepSize&&!a.ended&&!stop();i++)step(a,axes)
  assert.equal(a.ended,'')
}
function walk(a,w,duration,keys={}){
  for(let i=0;i<duration/stepSize;i++)walkStep(w,a,keys,stepSize)
}

test('747-8 cabin layout has two partial-height decks with the upper exit after row 83',()=>{
  assert.equal(upperRows.filter(z=>z<upperDoor).length,3)
  assert.equal(upperRows.length*4,32)
  const count=rows=>rows.reduce((n,z)=>n+seatColumns(z).length*2,0)
  assert.deepEqual([firstRows.length*2+2,businessRows.length*6+upperRows.length*4,
    count(premiumRows),count(economyRows)],[8,80,32,244])
})
test('boarding, both landings and interrupted descent keep the same aircraft',()=>{
  const a=createFlight('circuit'),w=walkState(a,'stairs')
  assert.equal(secureAircraft(a),true)
  interact(w,a);walk(a,w,20)
  assert.equal(w.zone,'cabin')
  interact(w,a);walk(a,w,18)
  assert.equal(w.zone,'internal')
  const h=w.height
  assert.ok(h>floorHeight&&h<floorHeight+upperRise)
  interact(w,a);interact(w,a);walk(a,w,1)
  assert.ok(w.height>h)
  walk(a,w,24)
  assert.equal(w.zone,'upper')
  assert.equal(w.height,floorHeight+upperRise)
  assert.equal(interact(w,a),true)
  command(a,'upperLight',1)
  assert.deepEqual(a.system.cabin.levels,[3,3,3])
  assert.equal(a.system.cabin.upperLight,1)
  w.yaw=0
  walk(a,w,1,{across:1})
  assert.ok(w.x<=.31)
  a.journey.phase='off'
  a.landing={time:180}
  for(const pause of [5,15,25,38,45]){
    const e=walkState(a,'flightdeck')
    interiorRoute(e,false)
    walk(a,e,pause)
    interact(e,a)
    assert.equal(e.auto,null)
    interact(e,a);walk(a,e,60)
    assert.equal(e.zone,'apron')
    assert.equal(a.journey.phase,'done')
    a.journey.phase='off'
  }
  assert.equal(a.time,0)
})

test('tug tracks the painted stand lead-in and respects brake, thrust and door interlocks',()=>{
  const a=createFlight('circuit'),g=a.ground
  assert.match(command(a,'push'),/供电/)
  command(a,'startup')
  advance(a,40)
  assert.equal(command(a,'push'),'')
  advance(a,12)
  assert.ok(g.tug.speed>2&&!a.system.parking&&!canLeave(a))
  assert.match(setThrottle(a,1),/撤离/)
  assert.match(command(a,'reverse'),/撤离/)
  advance(a,7,()=>false,{brake:true,power:1})
  assert.ok(g.tug.paused&&!g.tug.speed&&!a.throttle)
  command(a,'push')
  const route=taxiLines(a.region).at(g.stand-stands.length)
  advance(a,125,()=>{
    const [x,s]=nosePosition(a)
    const p=routePoint(route,x,s)
    assert.ok(Math.hypot(p.px-x,p.ps-s)<.02)
    assert.equal(boundary(a),'')
    return !g.tug
  })
  assert.ok(g.pushed&&a.system.parking&&Math.abs(g.steer)<.001)
  assert.equal(command(a,'taxi'),'')
  advance(a,4)
  step(a,{leftBrake:true})
  assert.ok(!g.guide&&g.brake[0]>g.brake[1]&&g.temps[0]>g.temps[1])
})
test('handwheel has low speed authority, pedals are limited and body trucks counter-steer',()=>{
  const a=createFlight()
  advance(a,2,()=>false,{rudder:1})
  assert.ok(a.ground.steer>0&&a.ground.steer<.13)
  advance(a,2,()=>false,{tiller:1})
  assert.ok(a.ground.steer>1.21&&a.ground.bodySteer<-.15)
  assert.equal(a.yaw,0)
  a.vs=37
  advance(a,.8,()=>false,{tiller:1})
  assert.ok(a.ground.steer<.7&&a.ground.bodySteer===0)
})
test('arming an exit cannot override a subsequent manual brake',()=>{
  const a=createFlight('final',{auto:true})
  advance(a,120,()=>a.touch&&a.vs<15)
  assert.equal(command(a,'exitTaxi'),'')
  assert.ok(a.ground.exitArmed)
  command(a,'brake')
  assert.ok(!a.ground.exitArmed&&a.system.manualBrake)
  step(a,{rudder:.1})
  assert.ok(a.system.manualBrake&&!a.ground.guide&&!a.ground.afterLanding)
  for(let i=0;i<10/stepSize&&!a.ended;i++)step(a)
  assert.equal(a.ended,'着陆完成')
  assert.ok(a.system.parking&&!a.ground.guide)
  assert.ok(Math.hypot(a.vs,a.vx)<.1)
})

for(const [id,weather] of [['circuit',{stand:0,direct:true}],['circuitJP',{stand:1,wet:true,wind:10,crosswind:-5}]]){
  test(id+' cold start, circuit and rolling exit preserve fuel, landing and brake history',()=>{
    const a=createFlight(id,weather),g=a.ground,j=a.journey
    const phases=new Set()
    const finalStand=1-weather.stand
    let minExitSpeed=Infinity,peakSpeed=0,peakError=0,locked=false,checked=false
    assert.equal(command(a,'journey'),'')
    for(let i=0;i<120*1630&&!a.ended&&j.auto;i++){
      const last=a.time
      step(a)
      assert.ok(a.time>last)
      phases.add(j.phase)
      if(j.phase==='cruise'&&!checked){
        checked=true
        const b=structuredClone(a)
        assert.match(command(b,'reverse'),/反推/)
        assert.ok(b.journey.auto&&b.ap.cmd&&b.ap.at)
        command(b,'cmd')
        assert.ok(!b.journey.auto&&!b.ap.cmd&&!b.ap.at)
        assert.equal(b.direct,!!weather.direct)
        command(a,'stand')
        assert.equal(g.stand,finalStand)
      }
      if(j.phase==='descend')peakSpeed=Math.max(peakSpeed,a.air.ias)
      if(g.guide&&i%12===0){
        const [x,s]=nosePosition(a)
        const hit=routePoint(g.route,x,s)
        peakError=Math.max(peakError,Math.hypot(x-hit.px,s-hit.ps))
      }
      if(j.phase==='return'&&Math.abs(a.x)<55)minExitSpeed=Math.min(minExitSpeed,Math.hypot(a.vs,a.vx))
      if(j.phase==='return'&&!canChangeStand(a)&&!locked){
        assert.ok(command(a,'stand'))
        assert.equal(g.stand,finalStand)
        locked=true
      }
    }
    for(const phase of ['start','push','taxi','takeoff','climb','cruise','descend','approach','roll','return','off']){
      assert.ok(phases.has(phase),'missing '+phase+' '+a.ended)
    }
    assert.ok(checked&&locked&&peakSpeed<210,'maximum descending speed '+peakSpeed)
    assert.ok(peakError<.8,'nose track error '+peakError)
    assert.ok(minExitSpeed>2&&minExitSpeed<7)
    assert.ok(a.landing?.rate<0&&a.landing.rollEnd>a.landing.s)
    assert.ok(a.time>a.landing.time&&a.mass<285000&&a.distance>60000&&g.temps.every(n=>n>25))
    assert.ok(atStand(a)&&Math.abs(a.s-stands[finalStand].s)<1&&sideOf(a.region)*a.x>324)
    assert.ok(canLeave(a)&&a.system.parking&&a.system.cabin.external&&!a.system.idle.some(Boolean))
    assert.equal(a.ended,'')
    const landing=structuredClone(a.landing),w=walkState(a,'flightdeck')
    interiorRoute(w,false);walk(a,w,70)
    assert.equal(w.zone,'apron')
    assert.equal(j.phase,'done')
    interact(w,a);walk(a,w,24)
    assert.equal(w.zone,'cabin')
    interact(w,a);walk(a,w,46)
    assert.equal(interact(w,a),true)
    endCabinService(a)
    assert.equal(command(a,'startup'),'')
    advance(a,43)
    assert.equal(j.phase,'park')
    assert.ok(a.system.idle.every(t=>t===1))
    command(a,'parking');step(a)
    assert.equal(j.phase,'return')
    assert.deepEqual(a.landing,landing)
  })
}
