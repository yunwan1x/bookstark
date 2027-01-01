import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driveFrame} from '../src/controls/drive-sound.js'
import {journeySound} from '../src/controls/journey-sound.js'
import {driverCars,driverPreferences,restoreDriver} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {createState,step} from '../src/physics/motor.js'

const hybrid=driverCars.find(c=>c.id==='sealdmi')
test('B2 起步和轻刹使用泊车模型的驱动力，倒车低速有胎声，停稳无摩擦声',()=>{
  const layout=makeLayout(0,hybrid),s=createState(layout,hybrid)
  assert.equal(s.gear,'R')
  assert.equal(driveFrame(hybrid,s).contact,0)
  const input={realistic:true,creep:true,gas:.4}
  step(s,layout,hybrid,input,.45)
  assert.ok(s.v<0&&s.v>-.6&&s.traction>0)
  const slow=driveFrame(hybrid,s,{gas:.4})
  assert.ok(slow.contact>.5&&slow.reverse&&slow.motor>0&&slow.throttle>0)
  assert.equal(slow.fires,0)
  assert.equal(slow.brake,0)
  const forward=driveFrame(hybrid,{...s,gear:'D',v:-s.v})
  assert.ok(!forward.reverse&&forward.contact===slow.contact&&forward.motorHz<slow.motorHz)
  step(s,layout,hybrid,{...input,gas:0,brake:.4},.03)
  const braking=driveFrame(hybrid,s,{braking:.4})
  assert.ok(braking.brake>0&&braking.brake<=.4&&braking.throttle<slow.throttle)
  step(s,layout,hybrid,{...input,gas:0,brake:1},.8)
  const stopped=driveFrame(hybrid,s,{braking:1})
  assert.equal(stopped.speed+stopped.brake+stopped.contact+stopped.motor,0)
})

test('松油、换车和驶离低速区改变声音，后溜时不误响倒挡传动声',()=>{
  const s={gear:'D',v:1.3}
  const ev={id:'su7'},petrol={id:'golf'}
  const lifted=driveFrame(ev,s),powered=driveFrame(ev,s,{gas:1})
  assert.ok(powered.motor>lifted.motor)
  assert.equal(powered.fires,0)
  assert.notEqual(powered.motorHz,driveFrame(hybrid,s).motorHz)
  const fuel=driveFrame(petrol,s,{gas:1})
  assert.ok(fuel.fires>0&&fuel.engineHz>driveFrame(petrol,s).engineHz)
  assert.equal(fuel.motor,0)
  assert.equal(driveFrame(ev,{...s,v:-.4}).reverse,false)
  assert.equal(driveFrame(ev,{...s,v:11}).contact,0)
  assert.ok(driveFrame(ev,{...s,v:11}).roll>lifted.roll)
})

test('行车音量、静音与雷达独立保存，切场景保留音量，旧设置仍使用运行时默认值',async()=>{
  const cfg={roadVolume:60,warningVolume:0},saved=[]
  const sound=journeySound({warm:async()=>true},assert.fail,cfg,()=>saved.push(driverPreferences(hybrid,cfg,{})))
  assert.equal(sound.on,true)
  sound.levelTo(.37)
  sound.release()
  assert.equal(sound.level,.37)
  await sound.toggle()
  assert.equal(sound.on,false)
  await sound.toggle()
  assert.equal(sound.level,.37)
  assert.deepEqual(saved.map(p=>restoreDriver(p).settings.roadVolume),[37,0,37])
  assert.ok(saved.every(p=>restoreDriver(p).settings.warningVolume===0))
  assert.equal(restoreDriver({warningVolume:60}).settings.roadVolume,undefined)
  assert.equal(restoreDriver({roadVolume:'0'}).settings.roadVolume,undefined)
  assert.equal(restoreDriver({roadVolume:-5}).settings.roadVolume,0)
  assert.equal(restoreDriver({roadVolume:135}).settings.roadVolume,100)
})

test('未操作或车辆未动时不建音源，失效的解锁结果不能关闭下一场景的声音',async()=>{
  let finish
  const sound=journeySound({ready:false,get context(){assert.fail('unexpected audio graph')},
    warm:()=>new Promise(resolve=>finish=resolve)},assert.fail,{roadVolume:0})
  const waiting=sound.toggle()
  sound.parking({v:0},hybrid,{},false,false)
  sound.parking({v:1},hybrid,{},false,false)
  sound.release()
  finish(false)
  await waiting
  assert.equal(sound.on,true)
})
