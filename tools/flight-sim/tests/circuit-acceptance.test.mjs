import test from 'node:test'
import assert from 'node:assert/strict'
import {launchFlight} from '../src/ui/preferences.js'
import {step,stepSize,secureAircraft} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {canLeave,walkState,walkStep,interact,interiorRoute} from '../src/sim/walk.js'
import {endCabinService} from '../src/sim/cabin.js'
import {stands,sideOf,apronX,nosePosition,noseArm} from '../src/sim/taxiways.js'
import {airFrame} from '../src/ui/air-map.js'

function walkRoute(w,a){
  for(let i=0;i<90/stepSize&&w.auto;i++)walkStep(w,a,{},stepSize)
  assert.equal(w.auto,null)
}

function replay(t,id,stand,crosswind,pilot){
  const {a}=launchFlight({id,stand,weather:'night',wind:20,crosswind})
  const {journey:j,ground:g,system:s}=a
  assert.ok(a.wet&&secureAircraft(a))
  assert.equal(g.stand,stand)
  const w=walkState(a,'stairs')
  interact(w,a);walkRoute(w,a)
  assert.equal(w.zone,'cabin')
  interact(w,a);walkRoute(w,a)
  assert.equal(w.zone,'upper')
  assert.equal(interact(w,a),true)
  endCabinService(a)
  assert.equal(command(a,'journey'),'')
  const ranges=[],tow=new Set(),phases=new Set(),destination=1-stand
  let switched=false,reverse=0
  for(let i=0;i<1800/stepSize&&!a.ended&&j.phase!=='off';i++){
    step(a,pilot?.(a))
    phases.add(j.phase)
    if(g.tug)tow.add(g.tug.phase)
    if(!a.grounded&&i%60===0){
      const {range}=airFrame(a)
      if(ranges.at(-1)!==range)ranges.push(range)
    }
    if(j.phase==='cruise'&&!switched){
      assert.equal(command(a,'stand'),'返回机位 '+stands[destination].id)
      switched=true
    }
    if(s.reversePower>0){
      assert.ok(a.touch&&a.grounded)
      reverse+=stepSize
    }
  }
  assert.equal(a.ended,'')
  assert.deepEqual([...tow],['connect','tow','clear'])
  assert.deepEqual(ranges,[10,20,10,6,3])
  for(const phase of ['start','push','taxi','takeoff','climb','cruise','descend','approach','roll','return','off'])
    assert.ok(phases.has(phase),phase+' missing at '+a.time+' '+j.note)
  assert.ok(switched&&reverse>1&&!s.reversePower&&g.exit>0)
  assert.equal(g.stand,destination)
  const [x,z]=nosePosition(a)
  const error=Math.hypot(x-sideOf(a.region)*(apronX+noseArm),z-stands[destination].s)
  assert.ok(error<1)
  const l=a.landing
  assert.ok(l.auto&&l.rate>-3.25&&Math.abs(l.x)<3)
  assert.equal(Math.sign(l.x),Math.sign(crosswind))
  assert.ok(canLeave(a)&&s.parking&&!s.idle.some(Boolean)&&s.cabin.external)
  const exit=walkState(a,'flightdeck')
  interiorRoute(exit,false);walkRoute(exit,a)
  assert.equal(exit.zone,'apron')
  assert.equal(j.phase,'done')
  t.diagnostic(JSON.stringify({id,crosswind,rate:l.rate,ias:l.speed,offset:l.x,threshold:l.s-a.region.threshold,reverse,exit:g.exit+1,error,elapsed:a.time}))
}

test('Hong Kong wet circuit P1 to P2',t=>replay(t,'circuit',0,10))
test('Haneda wet circuit P2 to P1',t=>replay(t,'circuitJP',1,-10))

test('pilot takeover, separate landing assist, reverse, exit guidance and manual shutdown',t=>{
  let takeover=null,restored=false,armed=false,parked=false
  replay(t,'circuit',0,10,a=>{
    const {journey:j,ground:g,ap:p,system:s}=a
    if(takeover===null){
      if(p.managed&&p.gs&&a.h<300){
        takeover=a.time
        return {turn:.15}
      }
      return
    }
    assert.ok(!j.auto)
    if(!restored){
      assert.ok(!p.cmd&&!p.at&&!p.managed)
      if(a.time-takeover>=5){
        assert.match(command(a,'journey'),/出发机位/)
        assert.match(command(a,'assist'),/已接通/)
        assert.ok(p.cmd&&p.at&&p.managed)
        restored=true
      }
    }
    if(a.touch&&!armed){
      assert.equal(command(a,'reverse'),'')
      assert.equal(command(a,'exitTaxi'),'')
      assert.ok(g.exitArmed)
      armed=true
    }
    if(s.reverse&&a.vs<29)assert.equal(command(a,'reverse'),'')
    if(j.phase==='park'){
      assert.ok(s.parking&&!g.guide)
      assert.equal(command(a,'shutdown'),'')
      parked=true
    }
  })
  assert.ok(restored&&armed&&parked)
})
