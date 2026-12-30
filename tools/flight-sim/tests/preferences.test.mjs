import test from 'node:test'
import assert from 'node:assert/strict'
import {restoreSettings,restoreHistory,weatherNames,flightLogger,launchFlight,planLabels} from '../src/ui/preferences.js'
import {scenarios,createFlight,step,continueTaxi,secureAircraft} from '../src/sim/flight.js'

test('obsolete scene and weather cannot break startup or erase independent settings',()=>{
  const restored=restoreSettings({id:'retired',weather:'cloudy',quality:'1.5',stand:'1',
    lesson:'challenge',view:'tail',audio:false,assist:'false',wind:'20',crosswind:'-10'},true)
  assert.deepEqual(restored,{id:'takeoff',weather:'day',quality:1.5,stand:1,
    lesson:'challenge',view:'tail',audio:false,assist:false,wind:20,crosswind:-10,direct:false,mobile:true})
  assert.ok(weatherNames[restored.weather][0])
})

test('current settings round trip for every flight and invalid options fall back individually',()=>{
  for(const id of Object.keys(scenarios)){
    const settings={id,weather:'night',quality:.75,stand:1,lesson:'auto',view:'terminal',
      audio:true,assist:true,wind:20,crosswind:10,direct:true,mobile:false}
    assert.deepEqual(restoreSettings(settings,true),settings)
  }
  const defaults=restoreSettings(null,false)
  for(const saved of [[],42,'old',{id:['final'],weather:'constructor',wind:-11,crosswind:120,
    quality:0,view:'walk',lesson:'constructor',stand:true,direct:{},audio:null}]){
    assert.deepEqual(restoreSettings(saved,false),defaults)
  }
  const s=restoreSettings({id:'final',crosswind:999},false)
  assert.ok(Number.isFinite(createFlight(s.id,s).air.airspeed))
})

test('history skips invalid records, preserves older summaries, and retains 30 in order',()=>{
  const valid={name:'巡航',date:'今天',seconds:3,distance:'1.0',height:42,result:'结束飞行',details:'详情'}
  const history=restoreHistory([null,{},'bad',valid,{...valid,name:'旧记录',details:undefined},
    {name:'部分记录',date:{},height:{},details:[]},...Array(32).fill(valid)])
  assert.equal(history.length,30)
  assert.deepEqual(history[0],valid)
  assert.deepEqual(history[1],{...valid,name:'旧记录',details:''})
  assert.equal(history[2].height,'—')
  assert.equal(history[2].date,'')
  assert.deepEqual(restoreHistory({}),[])
})

test('continuing taxi or reboarding updates one record, restarting creates another',()=>{
  const logs=[]
  let saves=0
  const log=flightLogger(logs,()=>saves++)
  for(const reboard of [false,true]){
    const a=createFlight('final',{auto:true})
    while(!a.ended&&a.time<120)step(a)
    assert.equal(a.ended,'着陆完成')
    log(a)
    const original={...logs[0]}
    if(reboard)assert.ok(secureAircraft(a))
    continueTaxi(a)
    log(a)
    assert.deepEqual(logs[0],original)
    for(let i=0;i<240;i++)step(a)
    log(a)
    assert.equal(logs[0].seconds,original.seconds+2)
    assert.equal(logs[0].name,original.name)
    assert.equal(logs[0].result,original.result)
    assert.equal(logs[0].details,original.details)
  }
  assert.equal(saves,4)
  assert.equal(logs.length,2)
})

test('airport and runway labels match the actual scenario across airport changes',()=>{
  for(const id of ['final','inbound','circuitJP','circuit','bay','start']){
    const config=restoreSettings({id,weather:'night',stand:1},false)
    const {a,weather}=launchFlight(config)
    const labels=planLabels(scenarios[id])
    assert.equal(labels[0][0],a.region.airport)
    assert.equal(labels[1][0],a.full?a.region.airport:a.region.runway)
    assert.ok(weather==='night'&&a.wet)
    assert.equal(a.ground.stand,1)
  }
})

test('restarting practice after taxi and restarting a walk retain their original modes',()=>{
  const config=restoreSettings({id:'circuitJP',weather:'night',wind:20,direct:true},false)
  const {a}=launchFlight(config,{practice:true})
  for(let i=0;i<120*90&&!a.ended;i++)step(a,a.touch?{brake:true,throttle:0}:{})
  assert.equal(a.ended,'着陆完成')
  continueTaxi(a)
  assert.equal(a.practice,false)
  const again=launchFlight(config,a.launch).a
  assert.ok(again.practice&&again.id==='final'&&!again.wet&&!again.wind&&!again.direct)
  const walk=launchFlight(config,{explore:true}).a
  const restarted=launchFlight(config,walk.launch).a
  assert.ok(restarted.launch.explore&&restarted.cold&&restarted.id==='takeoff')
  assert.equal(config.id,'circuitJP')
})

test('corrupted numeric strings cannot change the weather or introduce negative totals',()=>{
  const config=restoreSettings({wind:'0x10',crosswind:'-9',quality:'.75',weather:'night'},false)
  assert.equal(config.wind,0)
  assert.equal(config.crosswind,-9)
  assert.equal(config.quality,.75)
  const [summary]=restoreHistory([{name:'香港',seconds:-30,distance:'-1',height:'0x50'}])
  assert.deepEqual([summary.seconds,summary.distance,summary.height],['—','—','—'])
})

test('temporary hangar takeoff and restarts preserve the selected route and network preference',()=>{
  const config=restoreSettings({id:'circuit',route:true,routeStart:'manual',onlineTerrain:true},false)
  assert.ok(launchFlight(config).a.route)
  const quick=launchFlight(config,{quickStart:true}).a
  assert.ok(!quick.route&&!quick.full)
  assert.ok(!launchFlight(config,quick.launch).a.route)
  assert.ok(!launchFlight(config,{taxiStart:true}).a.route)
  const resumed=launchFlight(config).a
  assert.equal(resumed.launch.routeStart,'manual')
  assert.equal(resumed.launch.onlineTerrain,true)
  assert.ok(resumed.route&&resumed.full)
  const legacy=restoreSettings({id:'circuitJP',route:true,onlineTerrain:'true'},false)
  assert.ok(!legacy.onlineTerrain&&!launchFlight(legacy).a.route)
})

test('flight history retains the surface report without importing unrelated or invalid fields',()=>{
  const config=restoreSettings({id:'final',weather:'night',qnh:977,wind:10,crosswind:-4,shear:12,isaOffset:-7})
  const logs=[],log=flightLogger(logs,()=>{})
  const a=launchFlight(config).a
  for(let i=0;i<200;i++)step(a)
  log(a)
  const [saved]=restoreHistory(JSON.parse(JSON.stringify(logs)))
  assert.deepEqual(saved.conditions,{weather:'night',qnh:977,wind:10,crosswind:-4,shear:12,isaOffset:-7})
  for(const patch of [{weather:'other'},{qnh:0},{wind:{}},{shear:17},{crosswind:99}]){
    const [legacy]=restoreHistory([{...saved,conditions:{...saved.conditions,...patch}}])
    assert.equal(legacy.name,saved.name)
    assert.equal(legacy.conditions,undefined)
  }
})
