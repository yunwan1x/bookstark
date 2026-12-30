import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {saturationPressure,dewPoint} from '../src/sim/glass-climate.js'
import {panelInfo,movePanel,stepPanel} from '../src/sim/panel.js'
import {stepGlass} from '../src/sim/rain.js'
import {command} from '../src/sim/systems.js'
import {tipFor} from '../src/ui/deck-tips.js'

const near=(a,b,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b)
const glass=a=>a.system.instruments.glassClimate
function run(a,seconds){
  for(let i=0;i<Math.round(seconds*120);i++)stepPanel(a,1/120)
  return glass(a)
}

test('vapour pressure in hPa, water dew point in °C and finite dry limit',()=>{
  near(saturationPressure(0),6.112)
  near(saturationPressure(20),23.33,.02)
  near(dewPoint(saturationPressure(20)*.5),9.26,.02)
  for(let t=-40;t<=55;t+=.25)near(dewPoint(saturationPressure(t)),t)
  assert.ok(Number.isFinite(dewPoint(0)))
})

for(const model of ['b748','a380']){
  test(model+' rain is outside immediately, the cold perimeter crosses dew point first',()=>{
    const a=createFlight('takeoff',{wet:true,model})
    const g=run(a,3),d=a.system.instruments
    assert.equal(d.rainFilm,1)
    assert.equal(d.mist,0)
    assert.ok(g.edge>g.dew&&g.pane>g.edge)
    near(g.dew,17.835,.01)
    near(g.humidity,.821,.001)
    run(a,42)
    assert.ok(g.edge<g.dew&&g.dew<g.pane)
    near(g.fogEdge,.045,.004)
    movePanel(a,'wiperL',3)
    run(a,75)
    near(d.mist,.746,.005)
    assert.equal(g.fogCentre,0)
    assert.ok(a.system.wiperDrive.motors[0].lastSweep>0)
    assert.equal(d.rainFilm,1)
    const previous=structuredClone(d)
    stepGlass(a,0)
    assert.deepEqual(d,previous)
  })
  test(model+' powered ventilation clears the perimeter faster than recirculation, without wiping the outside',()=>{
    const a=createFlight('takeoff',{wet:true,model})
    run(a,120)
    const s=a.system
    const b=structuredClone(a)
    b.system.overhead.packs.fill(false)
    for(const v of [a,b])movePanel(v,'defog')
    const g=run(a,1)
    assert.ok(g.flow>.8&&g.flow<1&&g.fogEdge>.6)
    run(a,11)
    const other=run(b,12)
    assert.ok(!b.system.overhead.active.some(Boolean))
    assert.ok(g.fogEdge<.03&&other.fogEdge>g.fogEdge*4)
    assert.equal(s.instruments.rainFilm,1)
    assert.match(tipFor(a,'aux:defog')[1],/湿度.*露点/)
    assert.match(tipFor(a,'aux:defog')[2],/风量 100%/)
  })
  test(model+' heat modulates, stored heat dissipates on a dead bus, a retained switch resumes',()=>{
    const a=createFlight('takeoff',{wet:true,model})
    const g=run(a,120),d=a.system.instruments
    movePanel(a,'windowHeat')
    assert.equal(g.heat,0)
    run(a,6)
    assert.ok(g.heat>.94&&d.mist>.5&&g.edge>g.dew)
    run(a,24)
    assert.ok(d.mist<.005&&g.pane>24)
    run(a,240)
    assert.ok(g.pane>30&&g.pane<34&&g.heat>.1&&g.heat<.6)
    const edge=g.edge
    command(a,'gen')
    command(a,'battery')
    assert.equal(a.system.bus,false)
    assert.match(panelInfo(a,'windowHeat')[1],/中央.*边缘/)
    assert.match(panelInfo(a,'windowHeat')[2],/断开.*加热 0%/)
    assert.match(movePanel(a,'windowHeat'),/断开/)
    run(a,3)
    assert.ok(g.heat<.12&&Math.abs(g.edge-edge)<1.2&&d.windowHeat)
    assert.ok(d.mist<.01)
    run(a,120)
    assert.ok(g.edge<edge-5&&g.heat<.001)
    const cooled=g.pane
    command(a,'battery')
    run(a,30)
    assert.ok(a.system.bus&&g.pane>cooled&&g.heat>.1)
  })
  test(model+' cruise is conditioned with heat selected, cold start and dry ramp are distinct',()=>{
    const a=createFlight('cruise',{model,wet:true})
    const g=run(a,300)
    assert.ok(a.system.instruments.windowHeat)
    assert.ok(g.humidity>.1&&g.humidity<.2&&g.pane>18&&g.edge>0)
    assert.equal(g.fogCentre+g.fogEdge,0)
    movePanel(a,'windowHeat')
    run(a,180)
    assert.ok(g.edge<g.dew&&g.fogEdge>.75&&g.fogCentre===0)
    movePanel(a,'windowHeat')
    run(a,180)
    assert.ok(g.edge>0&&g.fogEdge<.001)
    const b=createFlight('start',{model,wet:true})
    assert.ok(!b.system.bus&&!b.system.instruments.windowHeat)
    assert.ok(run(b,1).pane<15)
    const c=createFlight('takeoff',{model})
    for(let i=0;i<240;i++)step(c,{brake:true})
    run(c,240)
    assert.equal(c.system.instruments.mist,0)
  })
}

test('legacy scalar moisture seeds both zones once and JSON resume retains the exact thermal history',()=>{
  const a=createFlight('takeoff',{wet:true})
  const d=a.system.instruments
  delete d.defog
  d.mist=.59
  stepGlass(a,.01)
  near(glass(a).fogEdge,.59,.005)
  near(glass(a).fogCentre,.59,.005)
  const b=JSON.parse(JSON.stringify(a))
  stepGlass(a,125)
  stepGlass(b,125)
  assert.deepEqual(glass(a),glass(b))
  assert.ok(Object.values(glass(a)).every(Number.isFinite))
  assert.notEqual(glass(a).fogEdge,glass(a).fogCentre)
})

test('sub-stepped replay follows 120 Hz across the onset and clearing of visible condensation',()=>{
  const a=createFlight('takeoff',{wet:true}),b=structuredClone(a)
  for(const [t,vent] of [[48,false],[87,false],[6,true],[21,true]]){
    for(const v of [a,b])v.system.instruments.defog=vent
    stepGlass(a,t)
    for(let i=0;i<t*120;i++)stepGlass(b,1/120)
    for(const key of ['mix','humidity','dew','heat','flow'])near(glass(a)[key],glass(b)[key])
    for(const key of ['pane','edge','fogCentre','fogEdge'])near(glass(a)[key],glass(b)[key],.03)
  }
})
