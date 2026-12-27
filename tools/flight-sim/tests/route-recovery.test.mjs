import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {command,setTarget} from '../src/sim/systems.js'
import {canResumeJourney} from '../src/sim/journey.js'
import {initRoute} from '../src/sim/route.js'
import {approaching,headingOf,guidanceHeading,wrap} from '../src/sim/guidance.js'
import {atStand} from '../src/sim/runway.js'
import {jetFor,knots} from '../src/sim/aero.js'

// Reuse the trimmed flight scenarios to exercise failures at a known
// altitude and loading without replaying the three-hour trip per case.
function airborne(id,options={}){
  const a=createFlight(id,options)
  const start=createFlight('circuit',{route:true})
  a.full=true
  a.journey=start.journey
  a.ground.pushed=true
  initRoute(a)
  return a
}
function run(a,seconds,stop=()=>false){
  for(let i=0;i<seconds/stepSize&&!a.ended&&!stop();i++)step(a)
  assert.equal(a.ended,'')
}
const error=a=>Math.abs(wrap(headingOf(a)-guidanceHeading(a)+180)-180)

test('a pilot can rejoin from a different heading and take back direct control again',()=>{
  assert.equal(canResumeJourney(createFlight('circuit',{route:true})),false)
  assert.equal(canResumeJourney(createFlight('cruise')),false)
  const a=airborne('cruise',{direct:true})
  assert.ok(canResumeJourney(a))
  assert.equal(command(a,'journey'),'')
  run(a,100)
  assert.ok(!a.direct&&a.journey.auto&&a.ap.at&&a.ap.cmd&&error(a)<1)
  setTarget(a,'heading',headingOf(a)+40)
  command(a,'hdg')
  run(a,90)
  assert.ok(canResumeJourney(a)&&a.direct)
  const before=structuredClone(a)
  assert.equal(command(a,'journey'),'')
  for(const key of ['time','x','s','yaw','h','vs','vx','vh','mass','route'])assert.deepEqual(a[key],before[key])
  run(a,120)
  assert.ok(a.route.remaining<before.route.remaining&&error(a)<1)
  step(a,{turn:.1})
  assert.ok(a.direct&&!a.ap.cmd&&!a.ap.at&&canResumeJourney(a))
})

test('an empty tank drops journey assistance on the actual starvation tick',()=>{
  const a=airborne('cruise',{direct:true})
  assert.equal(command(a,'journey'),'')
  run(a,2)
  a.mass-=a.system.tank[2]-.0001
  a.system.tank[2]=.0001
  step(a)
  assert.equal(a.system.tank[2],0)
  assert.ok(a.direct&&!a.journey.auto&&!a.ap.at&&!a.ap.cmd)
  assert.match(a.journey.note,/供油/)
  assert.match(command(a,'journey'),/供油/)
  assert.ok(Math.abs(a.mass-jetFor(a).zeroFuel-a.system.tank.reduce((a,b)=>a+b))<.001)
})

test('an unsafe late rejoin leaves the pilot and current guidance in control',()=>{
  for(const abnormal of [{h:9},{x:550},{bank:1},{gearTarget:0}]){
    const a=airborne('final')
    Object.assign(a,abnormal)
    const before=structuredClone(a)
    assert.notEqual(command(a,'journey'),'')
    assert.deepEqual(a.ap,before.ap)
    assert.deepEqual(a.journey,before.journey)
    assert.equal(a.system.autobrake,0)
  }
})

for(const options of [{model:'b748'},{model:'a380',wet:true,wind:20/knots,crosswind:-10/knots}]){
  test(options.model+' missed approach clears the runway, returns to the fix and lands after rejoining',()=>{
    const a=airborne('final',options)
    assert.equal(command(a,'journey'),'')
    run(a,2)
    assert.ok(a.ap.managed&&a.ap.gs&&a.ap.loc)
    assert.match(command(a,'ga'),/复飞/)
    assert.ok(a.missed&&!a.route.joined&&!a.journey.auto)
    assert.match(command(a,'journey'),/复飞/)
    assert.equal(a.ap.vertical,'GA')
    assert.equal(command(a,'direct'),'')
    run(a,150,()=>a.clearedField)
    assert.ok(a.clearedField&&a.s>a.region.length&&a.ap.mode==='DIR'&&a.h>450)
    run(a,700,()=>a.route.joined)
    assert.ok(a.route.joined&&a.route.toFix<4000)
    if(options.model==='b748'){
      const b=structuredClone(a)
      assert.equal(command(b,'journey'),'')
      run(b,350,()=>b.s> -18000&&b.vs>30)
      assert.ok(Math.abs(b.air.ias-160)<2&&b.flaps===30)
      step(b,{turn:.1})
      assert.ok(canResumeJourney(b))
      assert.equal(command(b,'journey'),'')
      run(b,700,()=>!b.journey.auto)
      assert.ok(atStand(b)&&b.journey.phase==='off')
    }
    run(a,400,()=>approaching(a))
    assert.ok(!a.missed&&approaching(a)&&Math.abs(a.x)<10)
    assert.equal(command(a,'journey'),'')
    run(a,700,()=>!a.journey.auto)
    assert.equal(a.journey.phase,'off',a.journey.note)
    assert.ok(atStand(a)&&a.system.parking&&a.landing.auto&&Math.abs(a.landing.x)<6)
  })
}
