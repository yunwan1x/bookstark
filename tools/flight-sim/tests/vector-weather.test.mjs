import test from 'node:test'
import assert from 'node:assert/strict'
import {launchFlight,restoreSettings,flightLogger,restoreHistory} from '../src/ui/preferences.js'
import {sampleWind,cloudWind,surfaceWind,windVector} from '../src/sim/wind.js'
import {receiveReport,movePanel} from '../src/sim/panel.js'
import {systemRows} from '../src/ui/engine-display.js'
import {createFlight,step} from '../src/sim/flight.js'
import {forces,airColumn,knots} from '../src/sim/aero.js'
import {coolBrakes} from '../src/sim/brake-heat.js'

test('91 signed tailwind survives the plan, launch, radio and practice override',()=>{
  const plan=restoreSettings({wind:'-8'})
  const {a}=launchFlight(plan)
  assert.equal(a.conditions.wind,-8)
  a.system.bus=true
  const d=a.system.instruments
  d.monitor=true
  d.radio[d.source].active=124850
  assert.match(receiveReport(a),/顺风 8 kt/)
  assert.equal(launchFlight(plan,{practice:true}).a.wind,0)
  assert.equal(restoreSettings({wind:-11}).wind,0)
})
test('92 reversing crosswind rotates with both axes and leaves cloud and field independent',()=>{
  const {a}=launchFlight(restoreSettings({id:'final',wind:-5,shear:10,crosswind:-6,crossShear:12}))
  assert.equal(a.conditions.crossShear,12)
  for(const h of [0,150,300]){
    a.h=h
    sampleWind(a)
    assert.ok(Math.abs(a.crosswind*knots-(h/150-1)*6)<1e-6)
    assert.equal(cloudWind(a).x,6/knots)
    assert.equal(surfaceWind(a).cross,-6/knots)
  }
  sampleWind(a,Math.PI/2)
  assert.ok(Math.abs(a.crosswind*knots+5)<1e-6)
  assert.ok(Math.abs(a.wind*knots-6)<1e-6)
})
test('93 plan wind-from wraps north and distinguishes calm from tailwind',()=>{
  assert.equal(windVector(4,0,0).label,'360°/8')
  assert.equal(windVector(0,0,73).label,'CALM')
  assert.equal(windVector(-5,0,73).label,'253°/10')
})
test('94 SYS WIND resolves heading-relative wind, including reversed headings',()=>{
  const {a}=launchFlight(restoreSettings({wind:8,crosswind:4}))
  for(let i=0;i<5;i++)movePanel(a,'sysPage')
  assert.deepEqual(systemRows(a).slice(-2),[['HEAD','8 kt'],['CROSS','L 4 kt']])
  a.yaw=Math.PI
  assert.deepEqual(systemRows(a).slice(-2),[['TAIL','8 kt'],['CROSS','R 4 kt']])
  movePanel(a,'sysPage')
  assert.equal(a.system.instruments.sysPage,0)
})
for(const model of ['b748','a380']){
  test(model+' 95 static side flow and tailwind leave zero forward IAS while retaining side force',()=>{
    const a=createFlight('takeoff',{model,crosswind:5})
    assert.equal(a.air.ias,0)
    assert.equal(a.air.lift,0)
    assert.ok(a.air.fx>0)
    a.crosswind=0
    a.wind=-5
    assert.equal(forces(a).ias,0)
    a.yaw=Math.PI
    assert.ok(forces(a).ias>9)
    a.yaw=0
    a.vs=40
    assert.equal(forces(a).ias,forces({...a,grounded:false}).ias)
  })
  test(model+' 96 thermal equilibrium follows field temperature and gear extension',()=>{
    const a=createFlight('takeoff',{model,isaOffset:-15})
    assert.equal(a.ground.temps[0],airColumn(a).temperature-273.15)
    const temp=gear=>{
      a.gear=gear
      a.ground.temps.fill(200)
      a.ground.coreTemps.fill(200)
      coolBrakes(a,0,10)
      return a.ground.temps[0]
    }
    assert.ok(temp(0)>temp(.5)&&temp(.5)>temp(1))
  })
}

test('weather history preserves vector shear and signed runway wind together',()=>{
  const {a}=launchFlight(restoreSettings({id:'final',wind:-6,crosswind:-4,crossShear:10,shear:9,gust:3}))
  const logs=[]
  for(let i=0;i<200;i++)step(a)
  flightLogger(logs,()=>{})(a)
  const [entry]=restoreHistory(JSON.parse(JSON.stringify(logs)))
  assert.deepEqual(entry.conditions,a.conditions)
  assert.equal(entry.conditions.wind,-6)
  assert.equal(entry.conditions.crossShear,10)
})
for(const model of ['b748','a380'])test(model+' opposite surface winds change ground speed and wet landing distance',t=>{
  const results=[]
  for(const wind of [8,-8]){
    const a=createFlight('final',{model,wind:wind/knots,wet:true,auto:true})
    const speed=a.vs
    for(let i=0;i<180*120&&!a.ended;i++)step(a)
    results.push({wind,speed,stop:a.s,outcome:a.ended})
  }
  t.diagnostic(JSON.stringify(results))
  const [head,tail]=results
  assert.equal(head.outcome,'着陆完成')
  assert.equal(tail.outcome,'着陆完成')
  assert.ok(tail.speed>head.speed&&tail.stop>head.stop)
})
