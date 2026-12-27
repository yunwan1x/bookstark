import assert from 'node:assert/strict'
import test from 'node:test'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {knots} from '../src/sim/aero.js'
import {linkAt,noseArm,sideOf} from '../src/sim/taxiways.js'
import {describeControl} from '../src/ui/explain.js'
import {cues} from '../src/ui/landing.js'
import {command} from '../src/sim/systems.js'
import {seatBelts,servicePower} from '../src/sim/cabin.js'

function run(a,seconds,axes={}){
  for(let i=0;i<Math.round(seconds/stepSize);i++)step(a,axes)
  assert.equal(a.ended,'')
}
const ok=(a,action,value)=>assert.equal(command(a,action,value),'')

test('fuel restoration cannot energise a dead bus through a stopped engine',()=>{
  const a=createFlight('start'),s=a.system
  ok(a,'startup');run(a,43)
  ok(a,'battery')
  for(let i=0;i<4;i++)ok(a,'feed',i)
  run(a,8)
  assert.equal(s.bus,false)
  assert.deepEqual(s.fanIdle,[0,0,0,0])
  ok(a,'feed',0)
  assert.equal(s.bus,false)
  run(a,3)
  assert.equal(a.air.engines[0],0)
  assert.equal(s.idle[0],0)
  ok(a,'battery');ok(a,'apu');run(a,11)
  ok(a,'engine',0);run(a,7)
  assert.deepEqual(s.idle,[1,0,0,0])
})

test('manual and assisted restart after shutdown release cabin ground power',()=>{
  for(const manual of [false,true]){
    const a=createFlight('circuit'),s=a.system
    a.ground.afterLanding=true
    ok(a,'shutdown')
    assert.equal(a.journey.phase,'off')
    assert.ok(s.cabin.external)
    if(manual){
      ok(a,'battery');ok(a,'apu');run(a,11)
      ok(a,'engine',0);run(a,7)
      ok(a,'apu');run(a,6)
    }else{
      ok(a,'startup');run(a,43)
    }
    assert.equal(a.journey.phase,'park')
    assert.equal(s.cabin.external,false)
    assert.ok(a.ground.afterLanding)
    ok(a,'parking')
    assert.equal(seatBelts(a),true)
    ok(a,'gen');ok(a,'battery')
    assert.equal(servicePower(a),false)
  }
})

test('taxi assist relinquishes its thrust on disconnect, manual braking or system loss',()=>{
  const a=createFlight('start')
  ok(a,'startup');run(a,43)
  ok(a,'taxi');run(a,6)
  assert.ok(a.ground.guide&&a.throttle>.25)
  for(const action of ['taxi','disconnect','brake','hydPump','feed','pedal','tiller']){
    const b=structuredClone(a)
    if(action==='pedal')step(b,{leftBrake:true})
    else if(action==='tiller')step(b,{tiller:-1})
    else{command(b,action,1);step(b)}
    assert.equal(b.ground.guide,false,action)
    assert.equal(b.throttle,0,action)
    assert.deepEqual(b.system.levers,[0,0,0,0],action)
  }
  step(a,{throttle:.63})
  assert.equal(a.throttle,.63)
  assert.equal(a.ground.guide,false)
})

test('tug hooks up at the actual nose position even when parked at an angle',()=>{
  for(const id of ['circuit','circuitJP']){
    const a=createFlight(id)
    ok(a,'startup');run(a,40)
    ok(a,'parking');run(a,3,{turn:1,power:1})
    ok(a,'idle');run(a,3,{brake:true});ok(a,'parking')
    assert.ok(Math.abs(Math.cos(a.yaw))>.02)
    ok(a,'push')
    let peak=0
    for(let i=0;i<120*135&&a.ground.tug;i++){
      step(a)
      peak=Math.max(peak,Math.hypot(a.vx,a.vs))
    }
    assert.ok(peak<2.5,'Peak tow speed '+peak)
    assert.ok(a.ground.pushed&&a.system.parking)
    ok(a,'taxi')
  }
})

test('pilot takeover during tow leaves the tug in charge until detached, then waits at idle',()=>{
  const a=createFlight('circuit')
  ok(a,'journey');run(a,45)
  assert.ok(a.journey.auto&&a.ground.tug.speed>0)
  step(a,{turn:1})
  assert.ok(!a.journey.auto&&a.ground.tug)
  run(a,115)
  assert.ok(!a.ground.tug&&a.ground.pushed&&!a.ground.guide)
  assert.ok(a.system.parking&&a.throttle===0)
})

test('takeoff automation yields to braking and cannot advance against the parking brake',()=>{
  const held=createFlight()
  ok(held,'brake');ok(held,'at')
  assert.match(command(held,'ga'),/制动|刹车/)
  assert.notEqual(held.ap.mode,'TO')
  for(const action of ['parking','brake','pedal']){
    const a=createFlight()
    ok(a,'at')
    assert.match(command(a,'ga'),/起飞推力/)
    run(a,.5)
    if(action==='pedal')step(a,{brake:true})
    else ok(a,action)
    run(a,4)
    assert.equal(a.ap.at,false,action)
    assert.equal(a.throttle,0,action)
    assert.equal(a.vs,0,action)
  }
})

test('ground speed continues to count toward RTO while throttles retard through 80 kt',()=>{
  const a=createFlight()
  ok(a,'rto');ok(a,'at')
  assert.match(command(a,'ga'),/起飞推力/)
  while(a.vs*knots<73&&!a.ended&&a.time<30)step(a)
  for(let i=0;i<480&&!a.ground.rejected;i++)step(a,{power:-1})
  assert.ok(a.ground.rejected&&a.vs*knots>80)
  assert.ok(a.ground.peak>=80&&a.system.rto&&a.system.braking)
})
test('selecting an airborne mode cannot freeze TO thrust during the ground roll',()=>{
  const a=createFlight()
  ok(a,'at');command(a,'ga');run(a,1)
  for(const key of ['hdg','alt','vs']){
    assert.match(command(a,key),/滑跑/)
    assert.equal(a.ap.mode,'TO')
  }
  run(a,19)
  assert.equal(a.throttle,1)
  assert.equal(a.ap.thrust,'HOLD')
})

test('steering or differential braking takes directional control during rollout',()=>{
  const a=createFlight('final',{auto:true})
  while(!a.ended&&a.vs>28&&a.time<100)step(a)
  assert.ok(a.ground.rollout&&a.touch&&a.grounded)
  for(const key of ['tiller','leftBrake','rightBrake','throttle']){
    const b=structuredClone(a)
    step(b,{[key]:.6})
    assert.equal(b.ground.rollout,false,key)
  }
})

test('below auto-stow speed the simulator cannot accept an ineffective reverse command',()=>{
  const a=createFlight('final',{auto:true})
  while(!a.ended&&a.vs>10&&a.time<100)step(a)
  assert.ok(a.touch&&a.grounded&&!a.ended)
  assert.doesNotMatch(cues(a,false),/反推/)
  assert.equal(describeControl(a,'reverse')[2],'低速锁定')
  assert.match(command(a,'reverse'),/低速|速度/)
  assert.equal(a.system.reverse,false)
})

test('a sustained climb after touchdown ends rollout even below half throttle',()=>{
  const a=createFlight('final',{auto:true})
  while(!a.touch&&!a.ended&&a.time<90)step(a)
  assert.ok(a.touch&&a.ground.rollout)
  run(a,6,{throttle:.48,pull:1});run(a,12)
  assert.ok(a.h>100&&a.vh>0&&!a.grounded)
  assert.ok(!a.touch&&a.missed&&!a.ground.rollout&&!a.ground.exitArmed)
  assert.equal(a.system.autobrake,0)
})

test('a small runway correction does not consume the landing report',()=>{
  const a=createFlight('final',{auto:true})
  while(!a.ended&&a.vs>14&&a.time<100)step(a)
  const touch=a.touch,station=a.s
  step(a,{turn:1})
  assert.equal(a.touch,touch)
  assert.ok(!a.ground.rollout&&!a.ground.afterLanding)
  for(let i=0;i<1200&&!a.ended;i++)step(a,{brake:true})
  assert.equal(a.ended,'着陆完成')
  assert.ok(a.system.parking&&a.s>station+20)
})

test('turning onto a paved exit transfers the real touchdown record to taxi',()=>{
  for(const scene of ['inbound','final']){
    const a=createFlight(scene,{auto:true})
    while(!a.ended&&a.vs>14&&a.time<120)step(a)
    assert.ok(a.touch&&a.ground.nose)
    const side=sideOf(a.region),yaw=.55*side,touch=a.touch
    a.x=side*(a.region.width/2-.7)-noseArm*Math.sin(yaw)
    a.s=linkAt(a.region,2,side)-noseArm*Math.cos(yaw)
    a.yaw=yaw
    a.vs=6*Math.cos(yaw);a.vx=6*Math.sin(yaw)
    step(a,{turn:side})
    assert.ok(a.ground.afterLanding&&!a.touch)
    assert.equal(a.ground.exit,2)
    assert.deepEqual(a.landing,{...touch,rollEnd:a.landing.rollEnd})
  }
})

test('hooking up after a full turn cannot create an angular velocity spike',()=>{
  const a=createFlight('circuit')
  ok(a,'startup');run(a,43)
  a.yaw+=2*Math.PI
  ok(a,'push')
  for(let i=0;i<8/stepSize;i++){
    step(a)
    assert.ok(Math.abs(a.yawRate)<.05)
  }
})

test('manual crosswind rollout prompts braking and steering after takeover',()=>{
  for(const crosswind of [-10,10]){
    const a=createFlight('final',{auto:true,crosswind:crosswind/knots,wet:true})
    while(!a.ended&&a.vs>42&&a.time<95)step(a)
    assert.ok(a.ground.rollout&&a.touch)
    assert.doesNotMatch(cues(a,false),/Q \/ E/)
    step(a,{rudder:.1})
    assert.match(cues(a,false),/Q \/ E/)
    assert.match(cues(a,true),/左右键/)
  }
})
