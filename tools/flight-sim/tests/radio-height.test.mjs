import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {sampleSurface,radioHeight,scanTerrain,hazardCells} from '../src/sim/radio-height.js'
import {movePanel,alertState} from '../src/sim/panel.js'
import {indicatedHeight} from '../src/sim/aero.js'

for(const model of ['b748','a380']){
  test(model+' radio height uses water, terrain and the runway independently of BARO',()=>{
    const a=createFlight('final',{model,qnh:975})
    sampleSurface(a,()=>-40)
    assert.equal(radioHeight(a),a.h+a.region.elevation)
    movePanel(a,'std')
    assert.ok(indicatedHeight(a)>radioHeight(a)+200)
    a.gear=0
    sampleSurface(a,()=>100)
    assert.equal(radioHeight(a),73)
    assert.equal(alertState(a),'GEAR')
    a.s=350
    sampleSurface(a,()=>100)
    assert.equal(radioHeight(a),a.h)
    assert.notEqual(alertState(a),'GEAR')
  })
  test(model+' aircraft cannot descend under sea level into a submerged DEM',()=>{
    const a=createFlight('final',{model})
    a.h=-a.region.elevation+.01
    a.vh=-3
    step(a,{},()=>-40)
    assert.equal(a.ended,'未到跑道即接地')
    assert.equal(radioHeight(a),0)
  })
}

test('look-ahead follows track, escalates, recovers and ignores runway/sea',()=>{
  const a=createFlight('city')
  Object.assign(a,{h:200,vh:0,vs:100,vx:5,yaw:1,s:0,x:0})
  let samples=0
  const ridge=(x,s)=>{samples++;return s>=750&&x>35?205:0}
  scanTerrain(a,ridge)
  assert.equal(alertState(a),'TERRAIN')
  assert.equal(a.terrainRisk.seconds,7.5)
  const before=samples
  scanTerrain(a,ridge)
  assert.equal(samples,before)
  a.time+=.3;a.s=400;a.x=20
  scanTerrain(a,ridge)
  assert.equal(alertState(a),'PULL UP')
  a.time+=.3;a.vh=15
  scanTerrain(a,ridge)
  assert.equal(a.terrainRisk,null)
  a.time+=.3;a.h=5;a.vh=-2
  scanTerrain(a,(_,s)=>s>0?0:-50)
  assert.equal(a.terrainRisk,null)
})

test('terrain overlay stays world fixed, bounds sampling and clears with the conflict',()=>{
  const a=createFlight('city')
  let count=0
  const hill=x=>{count++;return x<a.x?a.h+50:0}
  hazardCells(a,hill)
  assert.equal(count,0)
  a.terrainRisk={urgent:true}
  hazardCells(a,hill)
  assert.ok(count<=441&&a.hazardMap.cells.length>0)
  const first=a.hazardMap
  a.yaw+=1;a.time+=.3
  hazardCells(a,hill)
  assert.equal(a.hazardMap,first)
  a.system.bus=false
  hazardCells(a,hill)
  assert.equal(a.hazardMap,null)
})
