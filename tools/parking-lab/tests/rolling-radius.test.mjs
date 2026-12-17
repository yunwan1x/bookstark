import test from 'node:test'
import assert from 'node:assert/strict'
import {wheelLoad,checkLoad} from '../src/physics/tire-load.js'
import {driverCars} from '../src/controls/drivers.js'
import {createState,step} from '../src/physics/motor.js'

const load={frontKg:1100,rearKg:950,frontK:200,rearK:220}
const layout={start:{x:0,z:0,yaw:0},obstacles:[]}
function run(car,gear,wheel){
  const state=createState(layout,car)
  state.gear=gear
  step(state,layout,car,{gas:true,target:wheel},1.6)
  return state
}
for(const car of driverCars) {
  test(car.id+' · 静载估算按轴生效，实测覆盖本轴且轨迹保持一致',()=>{
    for(const measured of [{},{frontCirc:Math.round(6200*car.tireRadius)},{rearCirc:Math.round(6000*car.tireRadius)}]){
      const c={...car,tireLoad:{...load,...measured}}
      checkLoad(c)
      for(const rear of [false,true]){
        const data=wheelLoad(c,rear),circ=rear?measured.rearCirc:measured.frontCirc
        const expected=circ?circ/(2*Math.PI*1000):(data.hub+2*car.tireRadius)/3
        assert.ok(Math.abs(data.rolling-expected)<1e-12)
        assert.equal(wheelLoad(car,rear).rolling,car.tireRadius)
      }
      for(const gear of ['R','D'])for(const wheel of [-car.lock,0,car.lock]){
        const a=run(car,gear,wheel),b=run(c,gear,wheel)
        assert.deepEqual(b.pose,a.pose)
        for(let i=0;i<4;i++)assert.ok(Math.abs(b.roll[i]*wheelLoad(c,i>1).rolling-a.roll[i]*car.tireRadius)<1e-10)
      }
    }
  })
}
