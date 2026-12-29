import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {wheels,wheelRadius} from '../src/sim/runway.js'

for(const model of ['b748','a380'])for(const wet of [false,true]){
  test(model+' '+(wet?'wet':'dry')+' staggered contact, spin-up and rollout',()=>{
    const a=createFlight('final',{model,wet,auto:true}),g=a.ground
    for(let i=0;i<7200&&(!a.touch||a.time-a.touch.time<.18);i++)step(a)
    assert.ok(a.touch&&!a.ended)
    assert.deepEqual(g.contacts.map(Boolean),[false,true,false,true,false])
    const first=g.contacts[1],station=first.s
    assert.ok(first.strength>0&&first.slip>50&&g.scrub>0&&g.impact>0)
    for(let i=0;i<720;i++)step(a)
    assert.ok(first.time<g.contacts[0].time&&g.contacts[0].time<g.contacts[4].time)
    assert.equal(first.s,station)
    assert.ok(a.s-station>200&&g.rumble>0&&g.scrub<.001)
    assert.ok(g.contacts.every(c=>c.duration>0&&c.duration<.4&&c.strength<=1))
    assert.ok(g.contacts[4].time-g.noseTime<=1/120)
  })
}

test('already spinning tyres and normal departure do not emit smoke',()=>{
  const a=createFlight('takeoff'),g=a.ground
  for(let i=0;i<1200;i++)step(a,{power:1})
  assert.ok(g.rumble>0&&g.contacts.every(c=>!c.strength))
  a.grounded=false
  wheels(a,1/120)
  a.grounded=true
  a.vs=70
  a.vx=0
  a.yawRate=0
  g.spin=g.spin.map((_,i)=>70/wheelRadius(i===4,a))
  wheels(a,1/120)
  assert.ok(g.contacts.every(c=>!c.strength)&&!g.scrub)
})
