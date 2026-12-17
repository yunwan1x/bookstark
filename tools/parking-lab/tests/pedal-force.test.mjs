import test from 'node:test'
import assert from 'node:assert/strict'
import {practicePedals,pedalPercent} from '../src/controls/pedal-force.js'
import {driverCars,restoreDriver,driverPreferences} from '../src/controls/drivers.js'

test('current down state gates all force, full pedal stays boolean-compatible and brake overrides throttle',()=>{
  for(const g of [25,50,99,100])for(const b of [25,60,100])for(const gasDown of [false,true])for(const brakeDown of [false,true]){
    const {braking,gas}=practicePedals({gasPercent:g,brakePercent:b},gasDown,brakeDown)
    assert.equal(braking,brakeDown?(b===100?true:b/100):false)
    assert.equal(gas,gasDown&&!brakeDown?(g===100?true:g/100):false)
  }
})
test('old, invalid and absent presets default to full; explicit trainer settings persist independently',()=>{
  for(const bad of [undefined,null,'25',true,0,24,101,NaN,Infinity,49.4]){
    assert.equal(pedalPercent(bad),100)
    const {settings}=restoreDriver({gasPercent:bad,brakePercent:bad})
    assert.equal(settings.gasPercent,100);assert.equal(settings.brakePercent,100)
  }
  for(const car of driverCars){
    const result=restoreDriver(driverPreferences(car,{...restoreDriver().settings,gasPercent:25,brakePercent:60},{}))
    assert.equal(result.settings.gasPercent,25);assert.equal(result.settings.brakePercent,60)
  }
})

test('missing pedal fields remain absent across old preference round-trips; a single saved field stays independent',()=>{
  for(const car of driverCars)for(const cfg of [{},{brakePercent:25},{gasPercent:50}]){
    const saved=driverPreferences(car,cfg,{})
    const {settings}=restoreDriver(JSON.parse(JSON.stringify(saved)))
    for(const key of ['gasPercent','brakePercent']){
      assert.equal(Object.hasOwn(saved,key),Object.hasOwn(cfg,key))
      assert.equal(Object.hasOwn(settings,key),Object.hasOwn(cfg,key))
    }
    assert.equal(practicePedals(settings,true,false).gas,cfg.gasPercent ? cfg.gasPercent/100 : true)
    assert.equal(practicePedals(settings,false,true).braking,cfg.brakePercent ? cfg.brakePercent/100 : true)
  }
})
