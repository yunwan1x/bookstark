import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {gustField,sampleWind,surfaceWind,cloudWind} from '../src/sim/wind.js'
import {forces,knots} from '../src/sim/aero.js'
import {systemRows} from '../src/ui/engine-display.js'
import {launchFlight,restoreSettings} from '../src/ui/preferences.js'

test('gust field tapers at both ends and does not change field or cloud wind',()=>{
  const a=createFlight('final',{wind:2,shear:3,crosswind:-1,gust:6})
  for(const h of [0,1,150,1000,1500,3000]){
    a.h=h
    sampleWind(a)
    const f=gustField(a)
    assert.deepEqual(surfaceWind(a),{head:2,cross:-1})
    assert.ok(Math.abs(cloudWind(a).z-5)<1e-9)
    if(!h||h>=1500)assert.equal(f.up,0)
    else assert.ok(Math.abs(f.up)>0)
  }
})
test('vertical air velocity changes incidence and lift without teleporting aircraft',()=>{
  const a=createFlight('final'),v=a.vh,base=a.air
  a.gustSample={up:2,gradient:0}
  const f=forces(a)
  assert.ok(f.alpha>base.alpha&&f.lift>base.lift)
  assert.equal(a.vh,v)
})
test('wing gradient agrees with a lateral finite difference at nonzero yaw',()=>{
  const a=createFlight('final',{gust:5})
  a.yaw=.65
  const wing=d=>gustField({...a,x:a.x+d*Math.cos(a.yaw),s:a.s-d*Math.sin(a.yaw)}).up
  assert.ok(Math.abs((wing(.1)-wing(-.1))/.2-gustField(a).gradient)<1e-7)
})
test('air data preserves baseline plan and actual wind, not instantaneous gust in saved field',()=>{
  const c=restoreSettings({id:'final',gust:12,wind:5,crosswind:-2})
  const {a}=launchFlight(c)
  assert.equal(a.conditions.gust,12)
  assert.equal(a.conditions.crosswind,-2)
  a.system.instruments.sysPage=4
  const rows=systemRows(a)
  assert.equal(rows[0][1],Math.round(a.wind*knots)+' kt')
  assert.equal(rows[2][1],a.gustSample.up.toFixed(2)+' m/s')
  assert.equal(launchFlight(c,{practice:true}).a.gust,undefined)
  assert.equal(restoreSettings({gust:99}).gust,undefined)
})
for(const model of ['b748','a380'])test(model+' low altitude gust changes seats, wings and bank then clears before landing',()=>{
  const a=createFlight('final',{model,gust:6,auto:true,wet:true})
  let bank=0,heave=0,bend=0
  for(let i=0;i<120*150&&!a.ended;i++){
    step(a)
    if(a.h>40){
      bank=Math.max(bank,Math.abs(a.bank))
      heave=Math.max(heave,Math.abs(a.seatMotion.heave))
      bend=Math.max(bend,Math.abs(a.wings.tip[0]-a.wings.tip[1]))
    }
  }
  assert.equal(a.ended,'着陆完成')
  assert.ok(bank>.005&&heave>.001&&bend>.001)
  assert.equal(a.gustSample.up,0)
})
