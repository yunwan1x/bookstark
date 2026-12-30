import assert from 'node:assert/strict'
import test from 'node:test'
import {atmosphere,forces,pressureHeight,indicatedHeight,selectedHeight,feet} from '../src/sim/aero.js'
import {createFlight,step} from '../src/sim/flight.js'
import {movePanel} from '../src/sim/panel.js'
import {takeoff} from '../src/sim/guidance.js'
import {restoreSettings,launchFlight} from '../src/ui/preferences.js'

test('pressure inversion covers both sides of the tropopause',()=>{
  for(const qnh of [970,1013,1040])for(const h of [0,173,9500,11000,11100,13000]){
    assert.ok(Math.abs(pressureHeight(atmosphere(h,qnh).pressure,qnh)-h)<1e-6)
  }
})
test('legacy and damaged pressure settings preserve standard conditions',()=>{
  for(const qnh of [null,'bad',NaN,1041,940,1007.25,undefined]){
    const config=restoreSettings({qnh},false)
    assert.equal(launchFlight(config).a.qnh,1013)
  }
  const config=restoreSettings({qnh:'980'},false)
  assert.equal(launchFlight(config).a.qnh,980)
  assert.equal(launchFlight(config,{practice:true}).a.qnh,1013)
})
for(const model of ['b748','a380']){
  test(model+' field pressure drives lift, thrust and CAS while the knob changes only the reference',()=>{
    const samples=[980,1013,1040].map(qnh=>{
      const a=createFlight('takeoff',{qnh,model})
      a.vs=75;a.pitch=.08;a.spool.fill(.85)
      const f=forces(a)
      assert.equal(indicatedHeight(a),a.region.elevation)
      movePanel(a,'std')
      assert.deepEqual(forces(a),f)
      assert.equal(a.h,0)
      assert.equal(Math.sign(indicatedHeight(a)-a.region.elevation),Math.sign(1013-qnh))
      a.ap.altitude=600
      if(qnh===980)assert.equal(takeoff(a),'预选高度过低')
      a.ap.altitude=4200
      a.h=selectedHeight(a)
      assert.ok(Math.abs(indicatedHeight(a)*feet-4200)<.01)
      return f
    })
    for(const key of ['pressure','density','ias','lift','drag','thrust'])assert.ok(samples[0][key]<samples[1][key]&&samples[1][key]<samples[2][key],key)
  })
  test(model+' trim and cabin pressure stay finite at both ends of the selector',()=>{
    for(const qnh of [970,1040]){
      const a=createFlight('cruise',{model,qnh})
      for(let i=0;i<600;i++)step(a)
      assert.ok(!a.ended&&Math.abs(a.vh)<2)
      assert.ok(a.system.overhead.delta<=8.801)
      movePanel(a,'std')
      assert.equal(a.system.instruments.baro,qnh)
    }
  })
}
