import test from 'node:test'
import assert from 'node:assert/strict'
import {cloudWind,sampleWind} from '../src/sim/wind.js'
import {glassDrift,rainHaze} from '../src/sim/rain.js'
import {rainPaths} from '../src/render/rain.js'
test('upper wind independent of aircraft altitude, rotated into earth axes',()=>{
  const a={region:{bearing:90},windLayer:{head:4,cross:-2,delta:5}}
  for(const h of [0,150,300,850]){
    a.h=h
    sampleWind(a)
    const w=cloudWind(a)
    assert.ok(Math.abs(w.east+9)<1e-6&&Math.abs(w.north-2)<1e-6)
  }
})
test('ground crosswind reverses rain slide and cancels with drift',()=>{
  const a={vx:0,vs:0,yaw:0,crosswind:5,wind:0,air:{q:10}}
  const p=rainPaths()
  p.update(1,10,1,1,glassDrift(a))
  const x=p.beads[0]
  a.crosswind=-5
  assert.ok(p.update(1,10,1,1,glassDrift(a)))
  assert.ok(p.beads[0]<x)
  a.vx=-5
  assert.equal(glassDrift(a),0)
})
test('rain visibility varies continuously through layer without thinning fog',()=>{
  const sample=h=>rainHaze(.0001,{wet:true},h)
  assert.ok(Math.abs(Math.exp(-((sample(0)*4000)**2))-.05)<1e-6)
  assert.ok(sample(0)>sample(2400)&&sample(2400)>sample(3600))
  assert.equal(sample(4000),.0001)
  assert.equal(rainHaze(.001,{wet:true},0),.001)
  assert.equal(rainHaze(.0001,{wet:false},0),.0001)
})
