import assert from 'node:assert/strict'
import test from 'node:test'
import {createFlight,step} from '../src/sim/flight.js'
import {masterLamps,panelInfo,movePanel,alertState,stepPanel,receiveReport,timerText,tuning} from '../src/sim/panel.js'
import {tipFor} from '../src/ui/deck-tips.js'
import {baroAltitude,systemRows,engineGauge} from '../src/ui/instruments.js'

test('dual VHF channels keep integer kHz and local receive context',()=>{
  const a=createFlight(),d=a.system.instruments
  assert.equal(tuning(d.radio[1].active),'124.850')
  assert.match(movePanel(a,'monitor'),/07R/)
  assert.match(movePanel(a,'source'),/侧风/)
  movePanel(a,'radio2MHz',-13)
  movePanel(a,'radio2KHz',-5)
  assert.equal(d.radio[1].standby,136975)
  movePanel(a,'radio2KHz')
  assert.equal(d.radio[1].standby,118000)
  assert.match(movePanel(a,'radio2Swap'),/静噪/)
  movePanel(a,'squelch')
  assert.match(receiveReport(a),/空频/)
  assert.equal(d.radio[0].standby,123450)
  assert.match(movePanel(a,'handset'),/内话/)
  a.system.cabin.calls[1]=true
  assert.match(receiveReport(a),/呼叫/)
  assert.match(movePanel(a,'handset'),/关闭/)
})

for(const model of ['b748','a380']){
  test(model+' altimeter, navigation range, system and engine readings stay coupled',()=>{
    const a=createFlight('bay',{model}),d=a.system.instruments
    const initial=baroAltitude(a),elevation=a.h
    movePanel(a,'baro',4)
    assert.ok(Math.abs(baroAltitude(a)-initial-98.5395)<.01)
    assert.equal(a.h,elevation)
    movePanel(a,'std')
    assert.equal(baroAltitude(a),initial)
    movePanel(a,'nd',-1)
    movePanel(a,'range',-1)
    assert.match(panelInfo(a,'range')[2],/40 NM/)
    assert.match(panelInfo(a,'nd')[2],/着陆/)
    movePanel(a,'nd')
    assert.equal(d.nd,0)
    const pages=new Set()
    for(let i=0;i<4;i++){
      pages.add(systemRows(a)[0][0])
      assert.equal(systemRows(a).length,6)
      movePanel(a,'sysPage')
    }
    assert.equal(pages.size,3) // overview and the wheel page both begin with GEAR
    const first=engineGauge(a,0)
    movePanel(a,'n1Page')
    assert.deepEqual(engineGauge(a,0),first)
    assert.equal(d.n1Page,1)
  })

  test(model+' powered controls, lamp test, caution acknowledgement and timekeeping',()=>{
    const a=createFlight('takeoff',{model}),s=a.system,d=s.instruments
    movePanel(a,'warning')
    assert.equal(alertState(a),'TEST')
    movePanel(a,'clock')
    for(let i=0;i<360;i++)step(a)
    assert.equal(alertState(a),'')
    assert.ok(Math.abs(d.chronometer-3)<.001)
    assert.equal(timerText(122),'02:02')
    s.hydPump=false
    assert.equal(alertState(a),'HYD')
    movePanel(a,'warning')
    assert.equal(d.acknowledged,'HYD')
    s.hydPump=true
    stepPanel(a,.1)
    assert.equal(d.acknowledged,'')
    s.bus=false
    const {glassClimate:before,...frozen}=structuredClone(d)
    for(const key of ['radio1Swap','monitor','clock','reset','baro','dome','check','wiperR','sysPage'])
      assert.match(movePanel(a,key),/断开/)
    stepPanel(a,.1)
    const {glassClimate:after,...unpowered}=d
    assert.deepEqual(unpowered,frozen)
    assert.notEqual(after.edge,before.edge)
    s.bus=true
    movePanel(a,'reset')
    assert.equal(d.chronometer,0)
  })
}

test('side controls are independent, powered, bounded, and carry Chinese hints',()=>{
  const a=createFlight('takeoff',{model:'a380',wet:true}),d=a.system.instruments
  for(const key of ['shoulder','foot','read','map','vent','wiper']){
    const other=d[key+'R']
    movePanel(a,key+'L',key==='wiper'?3:80)
    assert.equal(d[key+'R'],other)
    assert.equal(d[key+'L'],key==='wiper'?3:1)
    assert.match(tipFor(a,'rot:'+key+'L')[0],/机长/)
  }
  for(const key of ['dimPfd','dimNd','dimSys','dimStandby','backlight','overhead']){
    movePanel(a,key,-80)
    assert.equal(d[key],.15)
    movePanel(a,key,100)
    assert.equal(d[key],1.25)
  }
  for(let i=0;i<360;i++)stepPanel(a,1/60)
  assert.equal(d.mist,0)
  assert.ok(d.tempL>d.tempR)
  for(let i=0;i<114*60;i++)stepPanel(a,1/60)
  assert.ok(d.mist>.7&&d.glassClimate.fogCentre===0)
  movePanel(a,'defog')
  for(let i=0;i<720;i++)stepPanel(a,1/60)
  assert.ok(d.mist<.1)
  movePanel(a,'trayR')
  assert.ok(d.trayR&&!d.trayL)
  a.vs=.6
  stepPanel(a,1/60)
  assert.ok(!d.trayR)
  assert.match(movePanel(a,'trayR'),/停稳/)
})

for(const model of ['b748','a380'])test(model+' pitch trim interlocks, limits and independent light switches',()=>{
  const a=createFlight('takeoff',{model}),s=a.system,d=s.instruments
  a.direct=false
  const ref=a.trim
  assert.match(movePanel(a,'trim',1),/手动配平/)
  a.direct=true
  a.ap.cmd=true
  assert.match(movePanel(a,'trim',1),/手动配平/)
  assert.equal(a.trim,ref)
  a.ap.cmd=false
  movePanel(a,'trim',1)
  assert.equal(a.trim,ref+Math.PI/1800)
  movePanel(a,'trim',500)
  assert.equal(a.trim,Math.PI/15)
  movePanel(a,'trim',-500)
  assert.equal(a.trim,-Math.PI/30)
  movePanel(a,'taskLampL')
  assert.deepEqual([d.readL,d.readR],[.8,0])
  movePanel(a,'readR',7)
  movePanel(a,'taskLampL')
  assert.deepEqual([d.readL,d.readR],[0,.35])
  s.bus=false
  assert.match(movePanel(a,'taskLampR'),/断开/)
  assert.equal(d.readR,.35)
})

for(const model of ['b748','a380'])test(model+' QNH 1013, STD and pressure preselection are independent',()=>{
  const a=createFlight('final',{model}),d=a.system.instruments
  const initial=baroAltitude(a)
  assert.equal(d.std,false)
  assert.match(panelInfo(a,'std')[2],/QNH 1013/)
  movePanel(a,'baro',-14)
  movePanel(a,'std')
  assert.equal(d.preset,999)
  movePanel(a,'baro',4)
  assert.equal(baroAltitude(a),initial)
  assert.match(panelInfo(a,'baro')[2],/1003/)
  movePanel(a,'std')
  assert.equal(d.baro,1003)
  movePanel(a,'baro',10)
  assert.equal(d.std,false)
  assert.equal(createFlight('cruise',{model}).system.instruments.std,true)
  assert.match(movePanel(a,'monitor'),/QNH 1013/)
})

test('master warning and caution lamps separate priorities, escalation and lamp test',()=>{
  const a=createFlight('final')
  movePanel(a,'warning')
  assert.deepEqual(masterLamps(a),{message:'TEST',red:true,amber:true})
  a.terrainRisk={urgent:true}
  assert.deepEqual(masterLamps(a),{message:'PULL UP',red:true,amber:false})
  movePanel(a,'warning')
  assert.deepEqual(masterLamps(a),{message:'PULL UP',red:false,amber:false})
  a.terrainRisk.urgent=false
  stepPanel(a,.01)
  assert.deepEqual(masterLamps(a),{message:'TERRAIN',red:false,amber:true})
  a.system.bus=false
  assert.deepEqual(masterLamps(a),{message:'',red:false,amber:false})
})
