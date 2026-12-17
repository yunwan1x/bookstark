import test from 'node:test'
import assert from 'node:assert/strict'
import {quickAngle,precisionTurns} from '../src/controls/quick-steer.js'
import {driverCars,adaptiveFov,defaultEye,driverPreferences,restoreDriver} from '../src/controls/drivers.js'

test('精确转向显示的档位均可到达，低于一圈半时保留实际打满角度',()=>{
  for(const limit of [...driverCars.map(c=>c.lock),320,360,640]){
    const turns=precisionTurns(limit)
    const angles=turns.map(([a])=>a)
    assert.equal(new Set(angles).size,angles.length)
    assert.equal(angles.at(-1),0)
    assert.equal(angles.at(-2),Math.min(limit,540))
    for(const angle of angles)assert.equal(quickAngle(angle,1,limit),angle)
  }
  assert.deepEqual(precisionTurns(432),[[180,'半圈'],[360,'1 圈'],[432,'打满 432°'],[0,'回正']])
})

test('快捷角均从零位算起，左右打满取本车实际单侧限位',()=>{
  for(const limit of [...driverCars.map(c=>c.lock),320,640])for(const side of [-1,1]){
    assert.equal(quickAngle('0',side,limit),0)
    assert.equal(quickAngle('lock',side,limit),side*limit)
    for(const n of [180,360,540])assert.equal(quickAngle(String(n),side,limit),Math.min(limit,n)*side)
  }
})
test('视野随设备方向调整，驾驶位可按车固定，不保存人物显示开关',()=>{
  assert.equal(adaptiveFov(844,390),104)
  assert.equal(adaptiveFov(390,844),96)
  const fresh=restoreDriver().settings
  assert.ok(fresh.neck&&fresh.autoFov)
  const profiles={}
  for(const [i,car] of driverCars.entries()){
    const values={...defaultEye(),fov:[96,104,112,100,92][i],autoFov:i===1,legs:false}
    const all=driverPreferences(car,values,profiles)
    assert.equal(Object.hasOwn(restoreDriver(all).settings,'legs'),false)
  }
  for(const [i,car] of driverCars.entries()){
    const {settings}=restoreDriver({profiles,vehicleId:car.id})
    assert.equal(settings.fov,[96,104,112,100,92][i])
    assert.equal(settings.autoFov,i===1)
  }
})
test('旧版 hands/legs 即使为真也不会重新生成人物，座椅标定原样保留',()=>{
  const car=driverCars[0]
  for(const hands of [true,false])for(const legs of [undefined,null,1,'false',false,true]){
    const {settings,profiles}=restoreDriver({vehicleId:car.id,seat:7,hands,legs})
    assert.equal(Object.hasOwn(settings,'legs'),false)
    assert.equal(Object.hasOwn(settings,'hands'),false)
    assert.equal(settings.seat,7)
    const saved=driverPreferences(car,{...settings,hands:true,legs:true},profiles)
    assert.equal(Object.hasOwn(saved,'hands'),false)
    assert.equal(Object.hasOwn(saved,'legs'),false)
    assert.equal(Object.hasOwn(restoreDriver(saved).settings,'legs'),false)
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
