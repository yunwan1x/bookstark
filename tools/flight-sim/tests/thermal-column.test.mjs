import {navigateRoute,routePhase} from '../src/sim/route.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {baroRate,fieldConditions,airColumn,forces,indicatedHeight,selectedHeight,feet} from '../src/sim/aero.js'
import {createFlight,step} from '../src/sim/flight.js'
import {restoreSettings,launchFlight} from '../src/ui/preferences.js'
import {movePanel} from '../src/sim/panel.js'

for(const model of ['b748','a380']){
  test(model+' field pressure, true altitude and hydrostatic balance',()=>{
    const samples=[]
    for(const isaOffset of [-25,0,25]){
      const a=createFlight('takeoff',{model,isaOffset,qnh:990})
      assert.equal(indicatedHeight(a),a.region.elevation)
      a.vs=75;a.pitch=.08;a.spool.fill(.85)
      samples.push(forces(a))
      a.h=3000
      assert.equal(Math.sign(a.h+a.region.elevation-indicatedHeight(a)),Math.sign(isaOffset))
      for(const std of [false,true]){
        if(std)movePanel(a,'std')
        for(const alt of [3200,35000,40000]){
          a.ap.altitude=alt
          a.h=selectedHeight(a)
          assert.ok(Math.abs(indicatedHeight(a)*feet-alt)<.001)
          const h=a.h+a.region.elevation
          const gradient=airColumn(a,h-0.5).pressure-airColumn(a,h+.5).pressure
          assert.ok(Math.abs(gradient/airColumn(a).density-9.80665)<.01)
        }
      }
    }
    for(const k of ['density','lift','thrust','ias'])assert.ok(samples[0][k]>samples[1][k]&&samples[1][k]>samples[2][k])
    assert.equal(samples[0].pressure,samples[2].pressure)
  })
  test(model+' temperature settings survive launch and cabin relief stays bounded',()=>{
    for(const isaOffset of [-25,25]){
      const config=restoreSettings({isaOffset,model},false)
      assert.equal(launchFlight(config).a.isaOffset,isaOffset)
      assert.equal(launchFlight(config,{practice:true}).a.isaOffset,0)
      const a=createFlight('cruise',{model,isaOffset})
      for(let i=0;i<600;i++)step(a)
      assert.ok(a.system.overhead.delta<=8.801&&a.system.overhead.delta>0)
      assert.ok(a.air.temperature>180&&a.air.temperature<280)
    }
  })
}

test('field report matches actual air mass and preserves negative density altitudes',()=>{
  for(const id of ['takeoff','circuitJP'])for(const qnh of [970,1013,1040]){
    for(const isaOffset of [-25,0,25]){
      const a=createFlight(id,{isaOffset,qnh})
      const report=fieldConditions(a.region,qnh,isaOffset)
      const stdDensity=101325/(287.05*288.15)*(1-.0065*report.densityAltitude/288.15)**4.25588
      assert.ok(Math.abs(stdDensity-a.air.density)<1e-9)
      assert.equal(report.celsius,a.air.temperature-273.15)
      if(qnh===1040&&isaOffset<0)assert.ok(report.densityAltitude<0)
      if(qnh===1013)assert.ok(Math.abs(report.pressureAltitude-a.region.elevation)<1e-6)
    }
  }
})

for(const model of ['b748','a380'])test(model+' pressure rate and managed altitude agree with indicated altitude',()=>{
  for(const isaOffset of [-20,20]){
    const a=createFlight('circuit',{route:true,model,isaOffset,qnh:985})
    a.grounded=false
    a.h=3000
    a.vh=5
    for(const std of [false,true]){
      if(std)movePanel(a,'std')
      const observed=(indicatedHeight(a,a.h+.05)-indicatedHeight(a,a.h-.05))/.02
      assert.ok(Math.abs(observed-baroRate(a))<1e-6)
      a.vh=0
      assert.equal(baroRate(a),0)
      navigateRoute(a,a.journey)
      assert.equal(a.ap.altitude,35000)
      assert.ok(Math.abs(indicatedHeight(a,a.ap.hold)*feet-35000)<.01)
      a.h=a.ap.hold
      assert.equal(routePhase(a),'cruise')
      a.vh=5
    }
  }
})

for(const model of ['b748','a380'])test(model+' entry trim preserves approach IAS, cruise Mach and geometric track',()=>{
  for(const id of ['final','inbound','cruise']){
    const nominal=createFlight(id,{model})
    for(const [qnh,isaOffset] of [[970,25],[1040,-25]]){
      const a=createFlight(id,{model,qnh,isaOffset,wind:4,crosswind:-3})
      const key=id==='cruise'?'mach':'ias'
      assert.ok(Math.abs(a.air[key]-nominal.air[key])<1e-7)
      if(id!=='cruise'){
        assert.ok(Math.abs(a.vx)<1e-9)
        assert.ok(Math.abs(a.vh/a.vs+Math.tan(Math.PI/60))<1e-8)
      }
      const vh=a.vh
      for(let i=0;i<120;i++)step(a)
      assert.ok(!a.ended&&Math.abs(a.vh-vh)<.15)
    }
  }
})
