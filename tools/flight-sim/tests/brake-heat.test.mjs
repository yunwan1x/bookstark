import {friction,wetGrip} from '../src/sim/runway.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {heatBrakes,coolBrakes,brakeEfficiency} from '../src/sim/brake-heat.js'
import {alertState} from '../src/sim/panel.js'

for(const model of ['b748','a380']){
  test(model+' brake work divides between the stack and the delayed indicator',()=>{
    const a=createFlight('takeoff',{model}),g=a.ground
    const initial=g.temps[0]
    heatBrakes(g,0,360e6)
    assert.ok(Math.abs(.75*g.coreTemps[0]+.25*g.temps[0]-initial-100)<1e-8)
    const sensor=g.temps[0],core=g.coreTemps[0]
    for(let i=0;i<1200;i++)step(a,{brake:true})
    assert.ok(g.temps[0]>sensor&&g.coreTemps[0]<core)
    assert.equal(g.temps[1],initial)
    assert.ok(.75*g.coreTemps[0]+.25*g.temps[0]<initial+100)
  })
  test(model+' hot warning hysteresis and loss of mechanical effectiveness',()=>{
    const a=createFlight('takeoff',{model}),g=a.ground
    assert.ok(brakeEfficiency(620)<brakeEfficiency(420))
    for(const [t,warn] of [[470,false],[490,true],[455,true],[440,false]]){
      g.temps[1]=g.coreTemps[1]=t
      coolBrakes(a,0,.01)
      assert.equal(alertState(a)==='BRK HOT',warn)
    }
  })
}

test('partial stopping step converts only the brake share of kinetic energy',()=>{
  const a=createFlight('takeoff')
  const initial=a.ground.temps[0]
  a.vs=.5
  a.ground.brake=[1,1]
  friction(a,1)
  assert.equal(a.vs,0)
  const g=a.ground
  const heat=2*3.6e6*(.75*g.coreTemps[0]+.25*g.temps[0]-initial)
  const expected=.5*a.mass*.5**2*.385/(.385+.016)
  assert.ok(Math.abs(heat-expected)<.001)
})
test('wet film progressively reduces braking and lateral authority',()=>{
  assert.equal(wetGrip(8),1)
  assert.ok(wetGrip(35)>wetGrip(65))
  assert.ok(Math.abs(wetGrip(90)-.94)<1e-9)
  const run=(wet,vx)=>{
    const a=createFlight('takeoff',{wet})
    a.vs=75;a.vx=vx;a.ground.brake=[1,1]
    friction(a,.1)
    return a
  }
  assert.ok(run(true,0).vs>run(false,0).vs)
  assert.ok(run(true,5).vx>run(false,5).vx)
})
