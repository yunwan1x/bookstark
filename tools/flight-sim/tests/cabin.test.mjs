import assert from 'node:assert/strict'
import test from 'node:test'
import {createFlight,secureAircraft,step} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {cabinStep,emergencyOn,emergencyStatus,endCabinService,seatBelts,servicePower} from '../src/sim/cabin.js'
import {departureCue} from '../src/ui/departure.js'
import {describeControl,describeDisplay} from '../src/ui/explain.js'

test('automatic, on and off belt modes depend on service power and actual configuration',()=>{
  const a=createFlight('cruise'),c=a.system.cabin
  assert.equal(seatBelts(a),false)
  command(a,'belts')
  assert.equal(seatBelts(a),true)
  assert.equal(c.chime,1)
  command(a,'belts')
  assert.equal(seatBelts(a),false)
  command(a,'belts')
  a.flaps=10
  assert.equal(seatBelts(a),true)
  const b=createFlight()
  assert.ok(seatBelts(b))
  command(b,'parking')
  assert.ok(!seatBelts(b))
  command(b,'belts')
  assert.ok(seatBelts(b))
  command(b,'gen')
  command(b,'battery')
  assert.ok(!seatBelts(b)&&!servicePower(b))
})

test('crew can light an evacuation route independently, even with flight deck OFF',()=>{
  const a=createFlight('start')
  assert.ok(!emergencyOn(a))
  command(a,'emergency')
  assert.ok(emergencyOn(a))
  command(a,'emergency')
  assert.ok(!emergencyOn(a))
  command(a,'crewEmergency')
  assert.ok(emergencyOn(a))
  assert.match(emergencyStatus(a),/乘务接通/)
  cabinStep(a,601)
  assert.ok(!emergencyOn(a))
  assert.match(describeControl(a,'crewEmergency')[2],/耗尽/)
  command(a,'battery')
  assert.ok(emergencyOn(a))
  command(a,'crewEmergency')
  assert.ok(!emergencyOn(a))
})

test('armed emergency lights use backup on bus loss and clear with power restoration',()=>{
  const a=createFlight(),c=a.system.cabin
  command(a,'call',3)
  command(a,'pa')
  command(a,'battery')
  assert.ok(!emergencyOn(a)&&servicePower(a))
  command(a,'gen')
  assert.ok(emergencyOn(a)&&!servicePower(a))
  assert.equal(c.remaining,0)
  assert.ok(!c.calls.some(Boolean))
  assert.match(command(a,'lighting',1),/电源/)
  assert.match(command(a,'call',1),/电源/)
  cabinStep(a,11)
  assert.equal(c.backup,589)
  command(a,'battery')
  assert.ok(!emergencyOn(a))
})

test('service power is separate from avionics and intentionally disconnected on reboarding',()=>{
  const a=createFlight('start')
  assert.ok(secureAircraft(a))
  assert.ok(servicePower(a)&&!a.system.bus&&!seatBelts(a))
  command(a,'lighting',4)
  endCabinService(a)
  assert.ok(!emergencyOn(a)&&!servicePower(a))
  command(a,'battery')
  assert.ok(servicePower(a))
  assert.deepEqual(a.system.cabin.levels,[3,0,3])
})

test('all-stations call, per-zone acknowledgement and light settings stay independent',()=>{
  const a=createFlight(),c=a.system.cabin
  command(a,'call',3)
  command(a,'ack',0)
  command(a,'ack',2)
  assert.deepEqual(c.calls,[false,true,false])
  assert.match(describeControl(a,'call:3')[2],/1\/3/)
  command(a,'lighting',5)
  command(a,'lighting',10)
  assert.deepEqual(c.levels,[3,1,2])
  for(const [code,value] of [['call',-1],['ack',3],['lighting',12],['lighting',.5],['pa',99]])assert.ok(command(a,code,value))
  assert.deepEqual(c.levels,[3,1,2])
  assert.deepEqual(c.calls,[false,true,false])
  command(a,'ack',1)
  assert.ok(!c.calls.some(Boolean))
})

test('automatic PA follows phase, cancels a landing message on go-around, and stops at flight end',()=>{
  const a=createFlight('final'),c=a.system.cabin
  command(a,'pa')
  assert.equal(c.message,2)
  command(a,'ga')
  step(a,{})
  assert.equal(c.message,-1)
  command(a,'pa')
  assert.equal(c.message,4)
  cabinStep(a,12)
  assert.equal(c.message,-1)
  const b=createFlight()
  command(b,'parking')
  command(b,'pa')
  assert.equal(b.system.cabin.message,0)
  b.ground.afterLanding=true
  command(b,'pa')
  assert.equal(b.system.cabin.message,3)
  b.ended='着陆完成'
  const snapshot=structuredClone(b.system.cabin)
  command(b,'pa',1)
  command(b,'belts')
  assert.deepEqual(b.system.cabin,snapshot)
})

test('Chinese explanations cover controls and displays without issuing flight commands',()=>{
  const a=createFlight('final'),snapshot=structuredClone(a.system)
  for(const code of [
    'fd','at','cmd','app','hdg','direct','alt','vs','ga','manual','disconnect','battery','gen','hydPump','landing','nav','beacon',
    'linked','spoilers','flaps','reverse','autobrake','gear','brake','yoke','belts','emergency','crewEmergency','pa',
    'apu','startup','taxi','lineup','rto','parking','idle',
    ...['speed','altitude','heading','vs','brightness'].map(v=>'dial:'+v),
    ...['RTE','PERF','PROG','CLR','EXEC','L1','L2','DIR',...'0123456789'].map(v=>'fmc:'+v),
    ...['feed','power','engine','call','pa'].flatMap(k=>[0,1,2,3].map(i=>k+':'+i)),
    ...[0,1,2].map(i=>'ack:'+i),...Array.from({length:12},(_,i)=>'lighting:'+i)
  ]){
    const [name,description,value]=describeControl(a,code)
    assert.match(name,/[一-龥]/,code)
    assert.ok(description.length>3,code)
    assert.doesNotMatch(name+description+value,/NaN|undefined/,code)
  }
  for(const id of ['pfd','fma','ias','glide','course','altitude','rate','nd','status','cdu','engines','n1-0','system-5','progress']){
    assert.match(describeDisplay(a,id)[0],/[一-龥]/,id)
  }
  assert.deepEqual(a.system,snapshot)
  command(a,'assist')
  assert.match(describeControl(a,'app')[1],/断开/)
  assert.match(describeControl(a,'at')[1],/断开/)
  command(a,'feed',3)
  assert.match(describeControl(a,'engine:3')[2],/供油中断/)
  assert.match(describeDisplay(a,'n1-3')[2],/关车余转 · [0-9.]+%/)
  const b=createFlight()
  command(b,'feed',3)
  assert.match(departureCue(b),/供油中断/)
  b.ground.rollout=true
  assert.equal(describeControl(b,'disconnect')[2],'可接管')
  command(b,'disconnect')
  assert.equal(b.ground.rollout,false)
})
