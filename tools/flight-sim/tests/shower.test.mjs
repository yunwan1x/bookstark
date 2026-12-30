import test from 'node:test'
import assert from 'node:assert/strict'
import {showerState} from '../src/render/shower.js'
import {createFlight,secureAircraft} from '../src/sim/flight.js'
import {walkState,walkStep} from '../src/sim/walk.js'
import {startTurn} from '../src/sim/player-turn.js'

test('low ceiling advects horizontally and fades before the camera crosses the base',()=>{
  const flow={x:-3,z:7}
  assert.deepEqual(showerState(15,flow,0),{x:-45,z:105,opacity:1})
  assert.equal(showerState(15,flow,1010).opacity,.5)
  assert.equal(showerState(15,flow,1200).opacity,0)
  assert.equal(showerState(15,flow,9200).opacity,0)
})

test('rain clock holds on pause and resumes without losing earlier service time',()=>{
  const a=createFlight('circuit',{weather:'night'})
  secureAircraft(a)
  const w=walkState(a,'flightdeck')
  const t=w.turn=startTurn(a)
  walkStep(w,a,{},.5)
  assert.ok(Math.abs(w.showerElapsed-.5)<1e-8)
  t.paused=true
  const frozen=w.showerElapsed
  walkStep(w,a,{},.5)
  assert.equal(w.showerElapsed,frozen)
  w.turn=null
  walkStep(w,a,{},.25)
  assert.ok(Math.abs(w.showerElapsed+w.time-.75)<1e-8)
  w.turn=t
  t.paused=false
  walkStep(w,a,{},.25)
  assert.ok(Math.abs(w.showerElapsed+w.time-1)<1e-8)
})
