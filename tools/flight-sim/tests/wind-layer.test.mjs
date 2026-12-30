import test from 'node:test'
import assert from 'node:assert/strict'
import {sampleWind,coneProfile} from '../src/sim/wind.js'
import {createFlight,step} from '../src/sim/flight.js'
import {forces,knots} from '../src/sim/aero.js'
import {launchFlight,restoreSettings} from '../src/ui/preferences.js'
import {windData} from '../src/ui/air-map.js'
import {receiveReport} from '../src/sim/panel.js'

test('field wind and upper layer rotate as one across runway axes',()=>{
  const a=createFlight('takeoff',{wind:3,crosswind:-2,shear:6})
  for(const [h,head] of [[0,3],[150,6],[300,9],[9900,9],[0,3]]){
    a.h=h
    sampleWind(a)
    assert.equal(a.wind,head)
    sampleWind(a,Math.PI/2)
    assert.ok(Math.abs(a.wind+2)<1e-8&&Math.abs(a.crosswind+head)<1e-8)
  }
})
for(const model of ['b748','a380']){
  test(model+' wind affects IAS and lift without instant ground acceleration',()=>{
    const a=createFlight('takeoff',{model,wind:4,shear:6})
    a.vs=70
    const f=forces(a)
    a.h=300
    sampleWind(a)
    const g=forces(a)
    assert.equal(a.vs,70)
    assert.ok(g.ias>f.ias&&g.lift>f.lift)
    assert.equal(windData(a).speed,19)
    const d=a.system.instruments
    d.monitor=true;d.source=1;d.radio[1].active=124850
    assert.match(receiveReport(a),/逆风 8 kt/)
  })
  test(model+' descending through shear updates airspeed smoothly',()=>{
    for(const shear of [-7,7]){
      const a=createFlight('final',{model,wind:3,shear,crosswind:2})
      const head=a.wind
      for(let i=0;i<600;i++){
        const previous=a.wind
        step(a)
        assert.ok(!a.ended&&Math.abs(previous-a.wind)<.01)
      }
      assert.ok((head-a.wind)*shear>0)
    }
  })
}
test('legacy plans have uniform wind, training overrides wind gradient',()=>{
  const config=restoreSettings({wind:10,shear:15})
  assert.equal(launchFlight(config).a.windLayer.delta,15/knots)
  assert.equal(launchFlight(config,{practice:true}).a.windLayer,undefined)
  assert.equal(launchFlight(restoreSettings({shear:16})).a.windLayer,undefined)
})

test('wind cone follows the surface even during climb, with fixed fabric length',()=>{
  for(const [wind,crosswind] of [[0,0],[0,5],[-4,-3],[9,0]]){
    const a=createFlight('cruise',{wind,crosswind,shear:5})
    const {yaw,rings}=coneProfile(a)
    assert.equal(yaw,Math.atan2(crosswind,wind))
    for(let i=1;i<rings.length;i++){
      const p=rings[i],q=rings[i-1]
      assert.ok(Math.abs(Math.hypot(p.y-q.y,p.z-q.z)-.15)<1e-9)
    }
    if(wind===9)assert.equal(rings.at(-1).y,0)
    if(!wind&&!crosswind)assert.ok(rings.at(-1).y< -3)
  }
})
