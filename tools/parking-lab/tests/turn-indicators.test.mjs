import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {LEFT,RIGHT,BOTH,HALF_FLASH_MS as H,operateSignal,advanceSignals,litSignals,selectedSignals} from '../src/vehicles/turn-indicators.js'
import {driverCars} from '../src/controls/drivers.js'
import {updateWheels} from '../src/vehicles/exterior.js'
import {dmiCluster} from '../src/vehicles/sealdmi-display.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const h=registerHooks({resolve(n,c,next){const r=next(n==='three'?vendor:n,c);if(n==='three'||c.parentURL===vendor)r.format='module';return r}})
const {makeCar}=await import('../src/vehicles/cars.js')
h.deregister()

test('parked flash clock uses monotonic elapsed time; both sides share phase; no per-frame redraw',()=>{
  const s={}
  assert.equal(advanceSignals(s,1000),false)
  assert.equal(operateSignal(s,BOTH,1000),true)
  assert.equal(litSignals(s),BOTH)
  assert.equal(advanceSignals(s,1000+H-1),false)
  assert.equal(advanceSignals(s,1000+H),true);assert.equal(litSignals(s),0)
  assert.equal(advanceSignals(s,1000+H+1),false)
  assert.equal(advanceSignals(s,1000+H*2),true);assert.equal(litSignals(s),BOTH)
  assert.equal(advanceSignals(s,1000+H*10),false)
  assert.equal(advanceSignals(s,1000+H*11),true);assert.equal(litSignals(s),0)
  assert.equal(operateSignal(s,BOTH,1000+H*11+5),true);assert.equal(litSignals(s),0)
  assert.equal(advanceSignals(s,1e8),false)
})
test('a remembered lever is exclusive, while hazards override without altering gear or pedals',()=>{
  const s={gear:'R',braking:true}
  operateSignal(s,LEFT,10);operateSignal(s,BOTH,15)
  const edge=s.indicatorEdge
  operateSignal(s,RIGHT,20);assert.equal(selectedSignals(s),BOTH);assert.equal(s.indicatorEdge,edge)
  operateSignal(s,BOTH,26);assert.equal(litSignals(s),RIGHT)
  operateSignal(s,RIGHT,30);assert.equal(litSignals(s),0)
  assert.equal(s.gear,'R');assert.equal(s.braking,true)
  assert.equal(operateSignal(s,-1,0),false)
  const trip={ego:{signal:-1}}
  assert.equal(litSignals({...s,indicatorBits:BOTH,highway:trip,blink:false}),0)
  assert.equal(litSignals({...s,indicatorBits:BOTH,highway:trip,blink:true}),LEFT)
})
test('all five built-in vehicles keep independent brake/reverse/left/right uniform values without new draws',()=>{
  for(const car of driverCars){
    const model=makeCar(car),u=model.children[0].material.uniforms,n=model.children.length
    for(const gear of ['P','R'])for(const braking of [true,false])for(const bits of [BOTH,RIGHT,LEFT,0]){
      updateWheels(model,{left:0,right:0},{gear,braking,indicatorBits:bits})
      assert.deepEqual(u.signalState.value.toArray(),[+(gear==='R'),+braking])
      assert.deepEqual(u.indicatorState.value.toArray(),[+(!!(bits&LEFT)),+(!!(bits&RIGHT))])
      assert.equal(model.children.length,n)
    }
    model.userData.signal(false,false);assert.deepEqual(u.indicatorState.value.toArray(),[0,0])
  }
})
test('Seal DM-i cluster draws each requested green arrow once and clears both in off-phase',()=>{
  for(const bits of [BOTH,LEFT,RIGHT,0]){
    const arrows=[],g={addColorStop(){}}
    const ctx=new Proxy({createLinearGradient:()=>g,createRadialGradient:()=>g,translate(x,y){if(y===36)arrows.push(x)}},{get:(o,k)=>o[k]??(()=>{})})
    dmiCluster(ctx,{v:0,gear:'P',braking:false,indicatorBits:bits},'0.0','驻停')
    assert.deepEqual(arrows,[...(bits&LEFT?[229]:[]),...(bits&RIGHT?[671]:[])])
  }
})
