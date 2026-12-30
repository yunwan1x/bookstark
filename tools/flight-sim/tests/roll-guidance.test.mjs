import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {knots} from '../src/sim/aero.js'
import {command} from '../src/sim/systems.js'
import {rolloutMode} from '../src/sim/guidance.js'
import {flightModes} from '../src/ui/instruments.js'
import {describeDisplay} from '../src/ui/explain.js'

function until(a,done){
  for(let i=0;i<180*120&&!a.ended&&!done();i++)step(a)
  assert.ok(done(),a.ended||'timeout')
}
for(const model of ['b748','a380']){
  test(model+' assisted guidance transitions and irreversible takeover',()=>{
    const a=createFlight('final',{model,auto:true,crosswind:10/knots})
    const lat=model==='a380'?2:1,vert=3-lat
    until(a,()=>a.ap.gs)
    assert.equal(flightModes(a).armed[vert],'FLARE')
    until(a,()=>a.ap.flare)
    assert.equal(flightModes(a).active[vert],'FLARE')
    assert.equal(flightModes(a).armed[lat],'ROLLOUT')
    const ga=structuredClone(a)
    command(ga,'ga')
    assert.equal(ga.ap.mode,'GA')
    assert.equal(rolloutMode(ga),'')
    until(a,()=>a.grounded)
    assert.equal(flightModes(a).active[lat],'ROLLOUT')
    assert.match(describeDisplay(a,'fma')[1],/跑道中线/)
    step(a,{brake:true})
    assert.equal(rolloutMode(a),'active')
    for(const key of ['hydPump','disconnect','rudder','rebound','power']){
      const b=structuredClone(a)
      if(key==='rebound'){
        b.grounded=false;b.h=.1
        assert.equal(rolloutMode(b),'armed')
      }
      if(key==='hydPump'||key==='disconnect')command(b,key)
      else if(key==='power'){
        command(b,'gen');command(b,'battery')
        assert.equal(b.system.bus,false)
      }else step(b,{rudder:.1})
      assert.equal(b.ground.rollout,false,key)
      if(key==='hydPump')command(b,key)
      if(key==='power')command(b,'battery')
      for(let i=0;i<120;i++)step(b)
      assert.equal(rolloutMode(b),'',key)
      assert.ok(b.touch.auto)
    }
    until(a,()=>!!a.ended)
    assert.equal(rolloutMode(a),'')
  })
  for(const wet of [false,true])test(model+' mirrored 10 kt crosswind, wet='+wet,t=>{
    const samples=[]
    for(const side of [-1,1]){
      const a=createFlight('final',{model,wet,crosswind:side*10/knots,auto:true})
      until(a,()=>a.touch)
      const record={side,x:a.x,vx:a.vx,yaw:a.yaw,bank:a.touch.bank,peak:Math.abs(a.x)}
      for(let i=0;i<120*100&&!a.ended;i++){
        step(a)
        record.peak=Math.max(record.peak,Math.abs(a.x))
      }
      t.diagnostic(JSON.stringify(record))
      assert.equal(a.ended,'着陆完成')
      assert.ok(record.peak<.5&&Math.abs(record.vx)<.25&&Math.abs(record.yaw)<.005)
      assert.ok(record.bank*side<0&&Math.abs(record.bank)<4)
      samples.push(record.x)
    }
    assert.ok(Math.abs(samples[0]+samples[1])<.01)
  })
  test(model+' wet approach through reversing crosswind and gusts',()=>{
    for(const id of ['final','inbound']){
      const a=createFlight(id,{model,wet:true,auto:true,crosswind:-6/knots,crossShear:12/knots,gust:5/knots})
      until(a,()=>!!a.ended)
      assert.equal(a.ended,'着陆完成')
      assert.ok(Math.abs(a.touch.x)<2)
    }
  })
}
