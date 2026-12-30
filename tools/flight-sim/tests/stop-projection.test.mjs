import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {sampleStop,stopProjection} from '../src/sim/rollout-log.js'

test('short-term braking projection rejects insufficient samples, bounce, turns and acceleration',()=>{
  const a=createFlight('takeoff')
  a.ground.rejected=true
  a.vs=50
  assert.equal(stopProjection(a),null)
  for(let i=0;i<240;i++)sampleStop(a,50+2/120,1/120)
  assert.ok(Math.abs(stopProjection(a)-625)<1e-6)
  for(const values of [{grounded:false},{yaw:.3},{vs:4},{x:34},{ended:'stop'}]){
    const b=structuredClone(a)
    Object.assign(b,values)
    sampleStop(b,50,1/120)
    assert.equal(stopProjection(b),null)
  }
  for(let i=0;i<300;i++)sampleStop(a,50-2/120,1/120)
  assert.equal(stopProjection(a),null)
})

for(const model of ['b748','a380'])test(model+' wet rollout generates a live projection and clears at stop',()=>{
  const a=createFlight('final',{model,auto:true,wet:true})
  let distance=0
  for(let i=0;i<180*120&&!a.ended;i++){
    step(a)
    if(a.touch&&a.vs>35)distance=Math.max(distance,stopProjection(a)??0)
  }
  assert.ok(distance>100&&a.ended==='着陆完成')
  assert.equal(stopProjection(a),null)
})
