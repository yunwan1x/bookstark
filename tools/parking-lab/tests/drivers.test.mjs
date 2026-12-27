import test from 'node:test'
import assert from 'node:assert/strict'
import {fleet} from '../src/vehicles/fleet.js'
import {cars,scenes,makeLayout} from '../src/scenes/garage/layout.js'
import {driverCars,parkedOnly,baseDriver,defaultEye,driverPreferences,profileFor,restoreDriver} from '../src/controls/drivers.js'
import {courseProblem} from '../src/training/landmark.js'

const prefs={modsOnly:true,creep:false,camera:false,extraTracks:true,assist:false,coach:true}
const eyes={...defaultEye(),height:7,seat:9,side:3,mirror:[[-1,5],[2,3],[.5,-.5]]}
const custom=c=>({...c,custom:true,l:c.l+.02,steeringMap:{left:[[180,12],[c.lock,4.8]],right:[[180,11],[c.lock,4.9]]}})
const roundtrip=x=>JSON.parse(JSON.stringify(x))

test('损坏的车型档案不能把无效车身、转向曲线或座椅位置带进练习',()=>{
  for(const base of driverCars){
    const good=custom(base)
    const badTables=[{left:{},right:[]},{...good.steeringMap,right:[null]},
      {...good.steeringMap,left:[[180,12],[base.lock,0]]},
      {left:[[180,12,3,4],[base.lock,4.8,70,30]],right:[[180,11,4,3],[base.lock,4.9,25,32]]}]
    for(const steeringMap of badTables){
      const saved=roundtrip({vehicleId:base.id,customCar:{...good,steeringMap},seat:500,
        side:-100,radius:-2,mirror:[[1,2],[999,20],[2,-2]]})
      const {car,settings}=restoreDriver(saved)
      assert.equal(car.l,good.l)
      assert.equal(car.steeringMap,undefined)
      assert.ok(Number.isFinite(makeLayout(0,car).start.x))
      assert.deepEqual([settings.seat,settings.side,settings.radius],[0,0,120])
      assert.deepEqual(settings.mirror,[[1,2],[0,0],[2,-2]])
    }
    const partial={name:base.name,id:base.id,custom:true,l:good.l}
    const restored=profileFor(base,{[base.id]:{customCar:partial}})
    assert.equal(restored.car.l,good.l)
    assert.equal(restored.car.wb,base.wb)
    assert.ok(Number.isFinite(makeLayout(0,restored.car).start.x))
    const badPose=restoreDriver({vehicleId:base.id,customCar:{...good,wb:0},seat:7})
    assert.equal(badPose.car,base)
    assert.equal(badPose.settings.seat,7)
    const badOptions={...good,tireLoad:{frontK:'bad'},rearLens:{model:'pinhole'}}
    assert.deepEqual(profileFor(base,{[base.id]:{customCar:badOptions}}).car,good)
  }
})

test('综合训练语音单独记忆，更换车辆不改变，旧版偏好不强制改写',()=>{
  for(const coachVoice of [true,false]){
    const saved=roundtrip(driverPreferences(driverCars[0],{...eyes,coachVoice,coach:!coachVoice},{}))
    for(const car of driverCars){
      const {settings}=restoreDriver({...saved,vehicleId:car.id})
      assert.equal(settings.coachVoice,coachVoice)
      assert.equal(settings.coach,!coachVoice)
    }
  }
  for(const coachVoice of [undefined,'false',0])assert.equal(restoreDriver({coachVoice}).settings.coachVoice,undefined)
})

test('抬头显示的开关跨车型记忆，旧存档保留默认值',()=>{
  for(const hud of [true,false]){
    const saved=roundtrip(driverPreferences(driverCars[0],{...eyes,hud},{}))
    for(const car of driverCars){
      assert.equal(restoreDriver({...saved,vehicleId:car.id}).settings.hud,hud)
    }
  }
  for(const hud of [undefined,'false',0])assert.equal(restoreDriver({hud}).settings.hud,undefined)
})

test('新坐姿保留在分车档，旧零位内镜、旧俯仰策略和镜架设定不自动改变',()=>{
  const fresh=defaultEye()
  assert.deepEqual(restoreDriver().settings,fresh)
  const saved=roundtrip(driverPreferences(driverCars[0],fresh,{}))
  assert.deepEqual(restoreDriver(saved).settings,fresh)
  const old={...fresh,mirror:[[0,0],[0,0],[0,0]],levelPitch:false,mirrorBase:0}
  for(const prefs of [{vehicle:3},{vehicleId:'su7',...old},{vehicleId:'su7',profiles:{su7:{eyes:old}}}]){
    const restored=restoreDriver(roundtrip(prefs))
    assert.deepEqual(restored.settings,old)
    assert.deepEqual(profileFor(driverCars[1],restored.profiles).eyes,fresh)
  }
})

test('三款驾驶车，地库默认保留六款邻车，MOD 筛选保留轩逸',()=>{
  assert.deepEqual(driverCars.map(c=>c.id),['su7','golf','sealdmi'])
  assert.deepEqual(parkedOnly.map(c=>c.id),['b17','et5','m03'])
  for(const driver of driverCars)for(const i of scenes.keys()){
    const ids=mods=>new Set(makeLayout(i,driver,mods).parked.map(c=>c.id))
    if(scenes[i].outdoor){
      for(const id of ids(false))assert.ok(fleet.some(c=>c.id===id))
      for(const id of ids(true))assert.ok(['su7','golf','b17'].includes(id))
    }else{
      assert.deepEqual(ids(false),new Set(fleet.map(c=>c.id)))
      assert.deepEqual(ids(true),new Set(['su7','golf','b17']))
    }
  }
})

test('旧存档继续用原索引读写，新增稳定车型标识，校准与坐姿分车保存',()=>{
  for(const [slot,id] of [[3,'su7'],[4,'golf'],[8,'sealdmi']]){
    const c=driverCars.find(c=>c.id===id)
    assert.equal(restoreDriver({vehicle:slot}).car,c)
    const previous={vehicle:slot,...prefs,...eyes,customCar:custom(c)}
    const restored=restoreDriver(roundtrip(previous))
    assert.deepEqual(restored.car,previous.customCar)
    assert.equal(restored.retired,null)
    assert.equal(restored.migrate,true)
    assert.deepEqual(restored.settings,{...prefs,...eyes})
    const save=roundtrip(driverPreferences(restored.car,restored.settings,restored.profiles))
    assert.equal(save.vehicleId,id)
    assert.equal(save.vehicle,slot)
    assert.equal(restoreDriver(save).migrate,false)
    assert.deepEqual(restoreDriver({...save,vehicle:9}).car,previous.customCar)
    const other=driverCars.find(o=>o!==c)
    assert.deepEqual(profileFor(other,save.profiles),{car:other,eyes:defaultEye()})
    const active=profileFor(c,save.profiles)
    active.eyes.mirror[0][0]=3
    assert.deepEqual(save.profiles[id].eyes,eyes)
  }
})

test('旧驾驶车降为邻车后，保留原参数和镜面，自动恢复小米自身的座椅与转向曲线',()=>{
  for(const slot of [0,1,2,5,6,7]){
    const c=[...cars,...fleet][slot],su7=driverCars[0]
    assert.equal(baseDriver(c),undefined)
    assert.equal(restoreDriver({vehicle:slot}).retired,c.name)
    assert.throws(()=>driverPreferences(c,{},{}),/场景/)
    const su7Profile={customCar:custom(su7),eyes:{...defaultEye(),height:-2,seat:-8}}
    const previous={vehicle:slot,...prefs,...eyes,customCar:custom(c),profiles:{su7:su7Profile}}
    const restored=restoreDriver(roundtrip(previous))
    assert.equal(restored.retired,c.name)
    assert.equal(restored.migrate,true)
    assert.deepEqual(restored.car,su7Profile.customCar)
    assert.deepEqual(restored.settings,{...prefs,...su7Profile.eyes})
    const saved=roundtrip(driverPreferences(restored.car,restored.settings,restored.profiles))
    assert.equal(saved.vehicle,3)
    assert.deepEqual(saved.profiles[c.id||c.name],{customCar:previous.customCar,eyes})
    assert.equal(restoreDriver(saved).retired,null)
    assert.match(courseProblem({vehicle:c.name},{}),/暂停试驾/)
  }
})

test('不会因车型名相同而把邻车自填数据当成驾驶车，也不会让旧车座椅值覆盖默认坐姿',()=>{
  const su7=driverCars[0],b17=parkedOnly[0]
  const conflict={...custom(b17),name:su7.name}
  assert.equal(profileFor(su7,{su7:{customCar:conflict}}).car,su7)
  const stale=restoreDriver({vehicle:5,...eyes,customCar:custom(b17)})
  assert.equal(stale.car,su7)
  assert.deepEqual(stale.settings,defaultEye())
  assert.equal(restoreDriver({vehicleId:'m03',vehicle:4}).car,su7)
  assert.equal(restoreDriver({vehicleId:'unavailable'}).car,su7)
})

test('旧版自动保存的引导线和后摄不会复开，新版显式开关分别保留，坐姿不变',()=>{
  const old=restoreDriver({vehicleId:'su7',...eyes,assist:true,camera:true,coach:true})
  assert.equal(old.settings.assist,false)
  assert.equal(old.settings.camera,false)
  assert.equal(old.settings.seat,eyes.seat)
  for(const assist of [false,true])for(const camera of [false,true]){
    const save=driverPreferences(old.car,{...old.settings,assist,camera},old.profiles)
    const current=restoreDriver(roundtrip(save))
    assert.equal(current.settings.assist,assist)
    assert.equal(current.settings.camera,camera)
    assert.deepEqual(current.settings.mirror,eyes.mirror)
  }
})

test('三面镜放大级别单独保存且不改变镜面几何',()=>{
  for(const mirrorSize of [0,1,2]){
    const saved=driverPreferences(driverCars[0],{...eyes,mirrorSize},{})
    const restored=restoreDriver(roundtrip(saved))
    assert.equal(restored.settings.mirrorSize,mirrorSize)
    assert.deepEqual(restored.settings.mirror,eyes.mirror)
    assert.equal(restored.settings.fov,eyes.fov)
    assert.equal(restored.settings.radius,eyes.radius)
  }
  assert.equal(restoreDriver({mirrorSize:9}).settings.mirrorSize,undefined)
})

test('parking response, right mirror dip and zone warning preferences survive a vehicle change',()=>{
  for(const enabled of [false,true]){
    const prefs={...defaultEye(),realistic:enabled,autoDip:!enabled,radarZones:enabled}
    const saved=roundtrip(driverPreferences(driverCars[0],prefs,{}))
    for(const car of driverCars){
      const {settings}=restoreDriver({...saved,vehicleId:car.id})
      for(const key of ['realistic','autoDip','radarZones'])assert.equal(settings[key],prefs[key])
    }
  }
})
