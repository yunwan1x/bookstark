import test from 'node:test'
import assert from 'node:assert/strict'
import {quickAngle} from './quick-steer.js'
import {driverCars,adaptiveFov,defaultEye,driverPreferences,restoreDriver} from './drivers.js'

test('快捷角均从零位算起，左右打满取本车实际单侧限位',()=>{
  for(const limit of [...driverCars.map(c=>c.lock),320,640])for(const side of [-1,1]){
    assert.equal(quickAngle('0',side,limit),0)
    assert.equal(quickAngle('lock',side,limit),side*limit)
    for(const n of [180,360,540])assert.equal(quickAngle(String(n),side,limit),Math.min(limit,n)*side)
  }
})
test('视野随设备方向调整，驾驶位可按车固定，手部显示单独存储',()=>{
  assert.equal(adaptiveFov(844,390),104)
  assert.equal(adaptiveFov(390,844),96)
  const fresh=restoreDriver().settings
  assert.ok(fresh.neck&&fresh.autoFov)
  const profiles={}
  for(const [i,car] of driverCars.entries()){
    const values={...defaultEye(),fov:[96,104,112,100][i],autoFov:i===1,hands:false}
    const all=driverPreferences(car,values,profiles)
    assert.equal(restoreDriver(all).settings.hands,false)
  }
  for(const [i,car] of driverCars.entries()){
    const {settings}=restoreDriver({profiles,vehicleId:car.id})
    assert.equal(settings.fov,[96,104,112,100][i])
    assert.equal(settings.autoFov,i===1)
  }
})
test('旧版标定视角保留原值和颈轴模式，旧存档无有效视场时才走默认',()=>{
  for(const c of driverCars){
    for(const fov of [75,96,101,112]){
      const eye=restoreDriver({vehicleId:c.id,fov,neck:false}).settings
      assert.equal(eye.fov,fov)
      assert.equal(eye.autoFov,false)
      assert.equal(eye.neck,false)
    }
    const {settings}=restoreDriver({vehicleId:c.id,fov:200})
    assert.equal(settings.autoFov,true)
  }
})
