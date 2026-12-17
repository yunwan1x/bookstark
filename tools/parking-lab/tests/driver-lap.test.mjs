import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Vector3}=await import('three')
const {makeDriverLap}=await import('../src/cockpit/driver-lap.js')
const {wheelMount}=await import('../src/cockpit/dashboard.js')
hooks.deregister()

test('驾驶座跟随座椅滑轨，腿部与轮圈保留间隙，隐藏腿部后保留座垫和踏板',t=>{
  let clearance=Infinity,poses=0
  for(const car of driverCars){
    const {group,update}=makeDriverLap(car)
    const legs=group.getObjectByName('Driver legs'),seat=group.getObjectByName('Driver cushion')
    const mount=wheelMount(car)
    mount.updateMatrixWorld(true)
    const toWheel=mount.matrixWorld.clone().invert()
    const point=new Vector3()
    for(const braking of [false,true])for(const height of [-10,0,12])for(const travel of [-14,0,14]){
      const cfg={seat:travel,height}
      update({braking},cfg)
      assert.equal(legs.visible,true)
      assert.ok(Math.abs(seat.position.z+.113+travel/100)<1e-9)
      group.updateMatrixWorld(true)
      const {position}=legs.geometry.attributes
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(legs.matrixWorld).applyMatrix4(toWheel)
        const d=Math.hypot(Math.hypot(point.x,point.y)-.163,point.z)-.022
        clearance=Math.min(clearance,d)
      }
      const before=legs.geometry
      update({braking},{...cfg,look:1.7,side:8})
      assert.equal(legs.geometry,before)
      poses++
    }
    const brake=group.getObjectByName('Brake pedal'),gas=group.getObjectByName('Accelerator pedal')
    update({},{legs:false})
    assert.equal(legs.visible,false)
    assert.equal(group.getObjectByName('Driver waist').visible,false)
    const rest=[brake.position.z,gas.position.z]
    for(const s of [{gas:true},{braking:true}]){
      update(s,{legs:false})
      assert.ok(!legs.visible&&seat.visible&&brake.visible&&gas.visible)
      assert.equal(brake.position.z<rest[0],!!s.braking)
      assert.equal(gas.position.z<rest[1],!!s.gas)
    }
    update({braking:true},{legs:true})
    assert.equal(legs.visible,true)
    assert.equal(group.getObjectByName('Driver waist').visible,true)
  }
  assert.ok(clearance>.02)
  t.diagnostic(JSON.stringify({poses,clearance}))
})

test('左脚搭搁脚板，右脚换踏板，制动优先且鞋底不穿过防滑条所在平面',()=>{
  for(const car of driverCars){
    const {group,update}=makeDriverLap(car)
    const brake=group.getObjectByName('Brake pedal'),gas=group.getObjectByName('Accelerator pedal')
    const z=[brake.position.z,gas.position.z]
    for(const s of [{},{gas:true},{gas:true,braking:true},{braking:true},{}]){
      update(s,{legs:true})
      assert.equal(brake.position.z<z[0],!!s.braking)
      assert.equal(gas.position.z<z[1],!!s.gas&&!s.braking)
      const {position,fabric}=group.getObjectByName('Driver legs').geometry.attributes
      for(const [side,plate,w,l] of [[0,group.getObjectByName('Footrest'),.087,.177],
        [1,s.braking?brake:gas,s.braking?.105:.052,s.braking?.074:.138]]){
        plate.updateMatrix()
        const inv=plate.matrix.clone().invert()
        let gap=Infinity,heel=Infinity
        for(let i=side*position.count/2;i<(side+1)*position.count/2;i++){
          if(fabric.getX(i))continue
          const point=new Vector3().fromBufferAttribute(position,i)
          heel=Math.min(heel,point.y)
          point.applyMatrix4(inv)
          if(Math.abs(point.x)<w/2&&Math.abs(point.z)<l/2)gap=Math.min(gap,point.y-.0035)
        }
        assert.ok(Math.abs(heel-.13)<1e-6)
        assert.ok(Math.abs(gap)<1e-6)
      }
    }
  }
})
