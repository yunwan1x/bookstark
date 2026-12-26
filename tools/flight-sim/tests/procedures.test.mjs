import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,continueTaxi,secureAircraft,step} from '../src/sim/flight.js'
import {command,setThrottle,setTarget} from '../src/sim/systems.js'
import {annunciations,approaching} from '../src/sim/guidance.js'
import {feet,knots,inducedFactor,atmosphere,calibratedSpeed} from '../src/sim/aero.js'
import {departureCue} from '../src/ui/departure.js'
import {landingReport} from '../src/ui/landing.js'
import {canLeave} from '../src/sim/walk.js'
import {takeoffSpeeds,trucks,wheelRadius,suspension} from '../src/sim/runway.js'
import {rad} from '../src/sim/regions.js'

function run(a,seconds,axes=()=>({})){
  for(let i=0;i<Math.round(seconds*120)&&!a.ended;i++)step(a,axes(a))
  return a
}
const ok=(a,name,value)=>assert.equal(command(a,name,value),'')
const close=(x,y,d)=>assert.ok(Math.abs(x-y)<d,`${x} != ${y}`)
function ready(wet=false){
  const a=createFlight('start',{wet})
  ok(a,'startup')
  run(a,43)
  assert.ok(a.system.rto&&a.system.parking&&a.flaps===20)
  assert.deepEqual(a.system.idle,[1,1,1,1])
  ok(a,'taxi')
  return a
}

test('CAS tracks compressibility, and ground effect falls with wing height',()=>{
  close(createFlight('cruise').air.ias,295.745,.02)
  const sea=atmosphere(0)
  close(calibratedSpeed(sea.pressure,.45),sea.sound*.45*knots,.001)
  close(inducedFactor(6.84),.5,.001)
  close(inducedFactor(17.1),.75,.01)
  assert.ok(inducedFactor(68.4)>.93&&inducedFactor(1)<.5)
})
test('cold start requires parking, power, APU air and individual engine starts',()=>{
  const a=createFlight('start'),mass=a.mass
  run(a,30)
  assert.ok(!a.system.bus&&a.mass===mass&&a.s===77&&a.x===-173.5)
  assert.match(command(a,'apu'),/蓄电池/)
  ok(a,'battery')
  assert.match(command(a,'engine',0),/APU/)
  ok(a,'apu')
  run(a,11)
  ok(a,'engine',3)
  run(a,3)
  assert.ok(a.system.idle[3]>0&&a.system.idle[3]<1)
  assert.match(command(a,'engine',2),/上一台/)
  assert.match(command(a,'parking'),/启动/)
  run(a,5)
  assert.deepEqual(a.system.idle,[0,0,0,1])
  assert.ok(a.air.engines[3]>0&&a.air.engines[0]===0&&a.mass<mass)
  ok(a,'feed',3)
  run(a,6)
  assert.equal(a.system.fanIdle[3],0)
  assert.equal(a.air.engines[3],0)
  assert.ok(!a.ended)
})
test('A1 to 07R, takeoff thrust, HOLD, rejected takeoff and taxi after stop',()=>{
  for(const wet of [false,true]){
    const a=ready(wet)
    run(a,68)
    assert.ok(!a.ended&&a.system.parking&&a.system.rto)
    assert.ok(Math.abs(a.x)<.25&&Math.abs(a.yaw)<.5*rad)
    assert.match(command(a,'ga'),/驻车/)
    ok(a,'parking')
    assert.match(command(a,'ga'),/A\/T/)
    ok(a,'at')
    assert.equal(annunciations(a).armed[0],'ARM')
    assert.match(command(a,'ga'),/起飞推力/)
    run(a,6)
    assert.equal(annunciations(a).active[0],'THR REF')
    run(a,16.5)
    assert.equal(annunciations(a).active[0],'HOLD')
    assert.ok(a.air.ias>119)
    ok(a,'idle')
    run(a,.2)
    assert.ok(a.ground.rejected&&a.brake)
    if(wet)ok(a,'reverse')
    run(a,90)
    assert.equal(a.ended,'中断起飞已停稳')
    assert.ok(a.s<2100&&a.system.parking&&!a.system.reversePower)
    continueTaxi(a)
    step(a)
    assert.ok(a.ground.taxi&&!a.ended&&a.system.parking)
    assert.match(departureCue(a,false),/滑行/)
    ok(a,'lineup')
    assert.ok(!a.ground.taxi)
  }
})
test('low-speed rejection calls for manual braking below RTO threshold',()=>{
  const a=createFlight('takeoff',{wind:20/knots})
  ok(a,'rto')
  while(a.air.ias<85&&!a.ended&&a.time<40)step(a,{power:1})
  ok(a,'idle')
  step(a)
  assert.ok(a.ground.rejected&&!a.brake&&!a.system.rto)
  assert.match(departureCue(a,false),/中断起飞/)
  run(a,35,()=>({brake:true}))
  assert.equal(a.ended,'中断起飞已停稳')
})
test('taxi assist yields to pilot controls, including throttle drag and disconnect',()=>{
  const a=run(ready(),9)
  for(const hand of ['turn','rudder','brake','power','idle','lever','manual']){
    const b=structuredClone(a)
    if(hand==='lever')setThrottle(b,.79)
    else if(['idle','manual'].includes(hand))ok(b,hand)
    step(b,{[hand]:1})
    assert.ok(!b.ground.guide,hand)
    if(hand==='lever')close(b.throttle,.79,.001)
    if(hand==='idle')assert.equal(b.throttle,0)
  }
})
test('static friction stops creep and pivoting, steering works while rolling',()=>{
  for(const wet of [true,false]){
    const a=createFlight('takeoff',{wet})
    ok(a,'parking')
    run(a,60,()=>({power:1,turn:1}))
    assert.ok(a.grounded&&a.distance<.01&&Math.abs(a.yaw)<.00001)
    ok(a,'feed',3)
    run(a,20,()=>({power:1}))
    assert.equal(a.distance,0)
    assert.equal(a.yaw,0)
    assert.match(departureCue(a,false),/供油/)
  }
  const a=run(createFlight(),20,()=>({power:1}))
  run(a,1,()=>({rudder:1}))
  assert.ok(a.x>.1&&a.yaw>.01)
})
test('TO/GA captures a low preselection without a second descent or arrival cues',()=>{
  const a=createFlight('takeoff',{wind:20/knots})
  setTarget(a,'altitude',1000)
  ok(a,'at')
  assert.match(command(a,'ga'),/起飞/)
  const {vr}=takeoffSpeeds(a)
  run(a,130,a=>{
    if(a.h>16&&!a.ap.cmd){ok(a,'cmd');ok(a,'gear')}
    if(a.h>0)assert.ok(!approaching(a))
    return {pull:+(a.h<16&&a.air.ias>=vr&&a.pitchTarget<10*rad)}
  })
  assert.ok(!a.ended&&a.gear===0&&a.maxHeight<300)
  close((a.h+a.region.elevation)*feet,1000,4)
  const b=createFlight('takeoff')
  ok(b,'at')
  step(b,{power:1})
  assert.ok(!b.ap.at&&!b.ap.thrust)
  assert.doesNotMatch(departureCue(b,false),/自动油门预位/)
})
test('ALT selection alone cannot leave level flight, APP alone does not take the controls',()=>{
  const a=createFlight('bay')
  const start=a.h
  ok(a,'cmd')
  setTarget(a,'altitude',35000)
  run(a,80)
  close(a.h,start,2)
  assert.ok(!a.air.stall)
  const b=createFlight('final')
  ok(b,'cmd')
  run(b,10)
  assert.ok(b.vh< -3.5&&b.h<140)
  ok(b,'manual')
  ok(b,'hdg')
  assert.equal(annunciations(b).active[1],'HDG')
  ok(b,'fd')
  assert.deepEqual(annunciations(b).active,['','',''])
  assert.match(command(b,'app'),/预位/)
  assert.deepEqual(annunciations(b).armed,['','LOC','G/S'])
  assert.ok(!b.ap.cmd&&!b.ap.at&&!b.system.autobrake)
  step(b)
  assert.deepEqual(annunciations(b).active,['','LOC','G/S'])
  assert.ok(!b.ap.managed)
})
test('go-around returns to speed control after initial thrust with either configuration',()=>{
  for(const clean of [true,false]){
    const a=run(createFlight('final',{auto:true}),35)
    assert.match(command(a,'ga'),/复飞/)
    let peak=0
    run(a,100,a=>{
      if(clean&&a.gearTarget&&a.vh>0){
        ok(a,'gear')
        ok(a,'flaps',10)
      }
      peak=Math.max(peak,a.air.ias)
      return {}
    })
    assert.ok(!a.ended&&!a.touch&&a.h>590&&peak<190)
    close(a.air.ias,178,1)
  }
})
test('wheel footprint, rebound and throttle are independent of the touchdown result',()=>{
  const offset=createFlight('final')
  offset.x=26
  run(offset,65,a=>a.h<15.5?{power:-1,pull:+(a.pitchTarget<4.5*rad)}:{})
  assert.equal(offset.ended,'偏出跑道接地')
  const a=createFlight('final')
  const power=a.throttle
  run(a,48)
  assert.equal(a.throttle,power)
  assert.ok(a.touch&&a.ground.rebounds===1&&!a.system.spoiler)
  assert.match(command(a,'reverse'),/收回/)
  ok(a,'idle')
  run(a,80,()=>({brake:true}))
  assert.equal(a.ended,'着陆完成')
  assert.ok(landingReport(a).stats.some(([,text])=>text==='弹跳'))
  const b=run(createFlight('final',{auto:true}),45)
  ok(b,'manual')
  assert.ok(!b.ground.rollout)
  run(b,3,()=>({power:1}))
  assert.ok(!b.system.autobrake&&!b.system.spoiler&&!b.brake)
})
test('wheel centres remain above the pavement through pitch and bank changes',()=>{
  const a=createFlight()
  for(const pitch of [-1.95,0,5,10])for(const bank of [-7,0,7]){
    a.pitch=pitch*rad;a.bank=bank*rad
    const {height,extension}=suspension(a)
    const clearances=trucks.map(([x,z],i)=>{
      const radius=wheelRadius(!x)
      return height+((radius-5.5-extension[i])*Math.cos(a.bank)-x*Math.sin(a.bank))*Math.cos(a.pitch)-z*Math.sin(a.pitch)-radius
    })
    assert.ok(Math.min(...clearances)>-.001)
    close(Math.min(...clearances),0,.002)
  }
})
test('crosswind correction, reverse stow, safe shutdown and preserved return state',()=>{
  for(const id of ['final','inbound'])for(const crosswind of [-10,10])for(const wind of [0,20]){
    const a=createFlight(id,{wet:true,auto:true,wind:wind/knots,crosswind:crosswind/knots,challenge:true})
    assert.ok(a.yaw*crosswind<0)
    for(let i=0;i<120*100&&!a.touch&&!a.ended;i++)step(a)
    assert.ok(a.touch&&a.touch.auto&&!a.ground.nose)
    assert.ok(Math.abs(a.touch.x)<5)
    ok(a,'reverse')
    let stowedPeak=0,open=false
    run(a,90,a=>{
      if(a.system.reversePower===1)open=true
      if(open&&a.system.reversePower===0)stowedPeak=Math.max(stowedPeak,a.air.thrust)
      return {}
    })
    assert.ok(open&&stowedPeak>0&&stowedPeak<35000)
    assert.equal(a.ended,'着陆完成')
    assert.ok(a.ground.noseTime>a.touch.time&&a.system.parking&&canLeave(a))
    const {mass,flapTarget,s}=a
    assert.ok(secureAircraft(a))
    continueTaxi(a)
    run(a,8)
    assert.ok(a.ground.taxi&&a.system.parking&&a.system.idle.every(n=>!n))
    assert.ok(a.flapTarget===flapTarget&&a.mass===mass&&a.s===s)
  }
})

test('manual pitch trim, lateral stability and return to attitude assistance',()=>{
  const a=createFlight('bay',{direct:true})
  const trim=a.trim
  run(a,1,()=>({turn:1}))
  run(a,7)
  assert.ok(a.bank>9*rad&&a.bank<15*rad&&Math.abs(a.rollRate)<.01)
  assert.equal(a.system.aileron,0)
  run(a,2,()=>({trim:1}))
  close(a.trim-trim,2.5*rad,.0001)
  run(a,4)
  assert.ok(a.vh>0)
  assert.match(command(a,'control'),/姿态辅助/)
  run(a,10)
  assert.ok(Math.abs(a.bank)<rad)
  const b=createFlight('takeoff',{direct:true})
  run(b,40,a=>({power:1,pull:+(a.air.ias>=155&&a.pitch<7*rad&&a.h<1)}))
  assert.ok(!b.grounded&&b.h>50&&!b.air.stall&&!b.ended)
})
test('manual and assisted CMD engagement use the same low-altitude interlock',()=>{
  const a=createFlight('final',{auto:true})
  while(a.h>14.8&&a.time<55)step(a)
  assert.ok(a.h>14)
  ok(a,'manual')
  assert.match(command(a,'cmd'),/高度不足/)
  assert.match(command(a,'assist'),/高度不足/)
  assert.ok(!a.ap.cmd&&!a.ap.at)
})

test('APP above the glide path keeps the descent while waiting for G/S capture',()=>{
  const a=run(createFlight('final'),1,()=>({pull:1}))
  run(a,8)
  ok(a,'cmd')
  ok(a,'at')
  run(a,2)
  const before=a.ap.cmdPitch
  assert.match(command(a,'app'),/预位/)
  step(a)
  assert.deepEqual(annunciations(a).active,['SPD','LOC','FPA'])
  assert.equal(annunciations(a).armed[2],'G/S')
  close(a.ap.cmdPitch,before,.1)
  run(a,8)
  assert.ok(a.ap.gs&&a.vh<0)
})
test('a brief push recovers while sustained overload stops outside model bounds',()=>{
  const a=createFlight('cruise',{direct:true})
  run(a,2,()=>({pull:-1}))
  run(a,30)
  assert.ok(!a.ended&&a.overloadTime===0&&Number.isFinite(a.pitch))
  const b=createFlight('cruise',{direct:true})
  run(b,60,()=>({pull:-1}))
  assert.equal(b.ended,'持续过载')
  assert.ok(Math.abs(b.pitch)<Math.PI/2&&b.time<10)
})
