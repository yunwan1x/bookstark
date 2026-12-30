import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,scenarios} from '../src/sim/flight.js'
import {command,setThrottle} from '../src/sim/systems.js'
import {jetFor,knots,maxThrust,jet} from '../src/sim/aero.js'
import {a380} from '../src/sim/models.js'
import {trucksFor,axlesFor,boundary,steering,takeoffSpeeds,suspension} from '../src/sim/runway.js'
import {nosePosition,sideOf,stands,routePoint,taxiRoute} from '../src/sim/taxiways.js'
import {rad} from '../src/sim/regions.js'

const wide=(id,options)=>createFlight(id,{...options,model:'a380'})
function run(a,seconds,input={}){
  for(let i=0;i<seconds*120&&!a.ended;i++)step(a,input)
}
test('model-specific mass, inertia, full thrust and fuel accounting stay isolated',()=>{
  for(const id of Object.keys(scenarios)){
    const a=wide(id),b=createFlight(id)
    assert.equal(jetFor(a),a380)
    assert.equal(b.model,'b748')
    assert.equal(b.mass,scenarios[id].mass)
    assert.ok(a.mass>b.mass&&a.mass-a.system.tank.reduce((t,n)=>t+n)===320000)
  }
  assert.equal(createFlight('bay',{model:'bad'}).model,'b748')
  assert.equal(maxThrust(1.225,0,a380),311000)
  assert.equal(maxThrust(1.225,0),296000)
  const a=wide('takeoff'),b=createFlight()
  for(const plane of [a,b]){
    command(plane,'parking')
    setThrottle(plane,1)
    run(plane,10)
  }
  assert.ok(a.air.thrust>b.air.thrust&&a.air.thrust>1200000)
  assert.ok(Math.abs(a.mass-320000-a.system.tank.reduce((t,n)=>t+n))<1e-5)
  assert.ok(a380.yawInertia>jet.yawInertia)
})

test('wing area, clean stall, subsonic speed limit and air starts stay consistent',()=>{
  for(const id of ['city','bay','cruise','inbound','final'])for(const wind of [0,20])for(const crosswind of [-10,0,10]){
    const a=wide(id,{wind:wind/knots,crosswind:crosswind/knots})
    assert.ok(Math.abs(a.air.fh/a.mass-jet.g)<1e-8)
    assert.ok(Math.abs(a.air.lift/a.air.q/a.air.cl-845)<1e-7)
    assert.ok(a.throttle>0&&a.throttle<1&&!a.air.stall)
  }
  const a=wide('cruise')
  command(a,'cmd');command(a,'at')
  run(a,15)
  assert.ok(Math.abs(a.h-9900)<1&&Math.abs(a.air.ias-296)<1)
  const b=wide('cruise')
  run(b,55,{pull:-1})
  assert.equal(b.ended,'超出模拟速度范围')
  assert.ok(b.air.mach>=.98||b.air.ias>430)
  const c=wide('bay')
  command(c,'idle')
  while(!c.air.stall&&c.time<100&&!c.ended)step(c,{pull:c.pitch<18*rad?.35:0})
  assert.ok(c.air.stall&&c.air.alpha>15.5*rad)
  run(c,4,{pull:-1,power:1})
  assert.ok(!c.air.stall&&!c.ended)
})

test('the 22-tyre footprint includes the third body axle and tracks the steered nose',()=>{
  const a=wide('takeoff')
  const count=a=>trucksFor(a).reduce((n,[x])=>n+2*axlesFor(a,x).length,0)
  assert.equal(count(a),22)
  assert.equal(count(createFlight()),18)
  assert.equal(suspension(a).height,5.5)
  for(const sign of [-1,1])for(const margin of [-.01,.01]){
    a.s=295
    a.x=sign*(a.region.width/2-7.26+margin)
    assert.equal(boundary(a,true),margin>0?'偏出跑道接地':'')
    a.x=0
    a.s=a.region.threshold+7.155-margin
    assert.equal(boundary(a,true),margin>0?'接地过早':'')
  }
  a.vs=4
  for(let i=0;i<200;i++)steering(a,{tiller:1},1/120)
  assert.ok(a.ground.steer>1&&a.ground.bodySteer<-.1)
  assert.ok(a.ground.loads[1]>a.ground.loads[0])
})

test('both airports tow and guide the longer nose arm from each stand to the runway',()=>{
  for(const id of ['circuit','circuitJP'])for(const stand of [0,1]){
    const a=wide(id,{stand,wet:true,wind:20/knots,crosswind:(stand?-10:10)/knots})
    const side=sideOf(a.region)
    assert.equal(a.x,side*325)
    const stop=[side*356.395,stands[stand].s]
    assert.deepEqual(nosePosition(a),stop)
    assert.deepEqual(taxiRoute(a,true,4,stand).at(-1),stop)
    assert.equal(command(a,'journey'),'')
    let peak=0,error=0
    for(let i=0;i<330*120&&!a.ended&&a.journey.phase!=='takeoff';i++){
      step(a)
      if(a.ground.tug)peak=Math.max(peak,Math.hypot(a.vs,a.vx))
      if(a.ground.guide&&i%12===0){
        const [x,s]=nosePosition(a),hit=routePoint(a.ground.route,x,s)
        error=Math.max(error,Math.hypot(x-hit.px,s-hit.ps))
      }
    }
    assert.equal(a.journey.phase,'takeoff')
    assert.ok(a.ground.pushed&&peak>2&&peak<2.4&&error<.2)
    assert.ok(Math.abs(a.x)<.6&&Math.abs(a.yaw)<rad)
  }
})

test('A380 rotation speeds scale with wing loading and RTO stops on wet and dry strips',t=>{
  assert.equal(takeoffSpeeds(createFlight()).vr,155)
  for(const wet of [false,true])for(const wind of [0,20]){
    const a=wide('takeoff',{wet,wind:wind/knots})
    const initial=a.ground.temps[0]
    command(a,'rto');command(a,'at')
    assert.match(command(a,'ga'),/起飞推力/)
    const v=takeoffSpeeds(a)
    assert.deepEqual(v,{v1:wet?135:141,vr:149,v2:159})
    while(a.air.ias<v.v1&&!a.ended&&a.time<50)step(a)
    const b=structuredClone(a)
    command(a,'idle')
    run(a,150)
    assert.equal(a.ended,'中断起飞已停稳')
    const rise=a.ground.temps[0]-initial
    t.diagnostic(JSON.stringify({wet,wind,stop:a.s,initial,rise}))
    assert.ok(a.s<2300)
    assert.ok(rise>66)
    while(b.h<305&&!b.ended&&b.time<110){
      if(b.h>16&&!b.ap.cmd){command(b,'gear');command(b,'cmd')}
      step(b,{pull:+(b.h<16&&b.pitchTarget<.174&&b.air.ias>=v.vr)})
    }
    assert.ok(b.h>=305&&b.vh>0&&!b.ended&&!b.air.stall&&b.gear===0)
  }
})

test('wet A380 approaches, low go-arounds, manual flare and manual trim',()=>{
  for(const id of ['final','inbound']){
    for(const crosswind of [-10,10])for(const wind of [0,20]){
      const a=wide(id,{crosswind:crosswind/knots,wind:wind/knots,auto:true,wet:true})
      while(a.h>14&&a.time<100&&!a.ended)step(a)
      const b=structuredClone(a)
      run(a,100)
      assert.equal(a.ended,'着陆完成')
      assert.ok(a.touch.auto&&Math.abs(a.touch.x)<3&&a.touch.rate> -2&&!a.ground.rebounds)
      assert.match(command(b,'ga'),/已接通/)
      run(b,110)
      assert.ok(!b.touch&&!b.ended&&b.h>590&&Math.abs(b.air.ias-178)<1)
    }
    const c=wide(id,{wet:true,wind:20/knots})
    while(c.time<140&&!c.ended)step(c,c.touch?{brake:true}:c.h<15.5?{power:-1,pull:+(c.pitchTarget<4.5*rad)}:{})
    assert.equal(c.ended,'着陆完成')
    assert.ok(!c.touch.auto&&c.touch.rate> -2)
    const d=wide(id,{direct:true})
    run(d,10)
    const trim=d.trim
    run(d,1,{turn:.5,trim:1})
    assert.ok(d.bank>0&&Math.abs((d.trim-trim)/rad-1.25)<1e-6)
  }
})

test('only A380 inner engines reverse, reducing wet stopping distance and brake work',()=>{
  for(const id of ['final','inbound'])for(const model of ['a380','b748']){
    const a=createFlight(id,{model,auto:true,wet:true})
    while(!a.touch&&a.time<100&&!a.ended)step(a)
    const b=structuredClone(a)
    assert.equal(command(a,'reverse'),'')
    run(a,4)
    assert.deepEqual(a.air.engines.map(n=>n<0),model==='a380'?[false,true,true,false]:[true,true,true,true])
    if(model==='a380')assert.ok(a.spool[0]<.03&&a.spool[3]<.03)
    run(a,100)
    run(b,100)
    assert.equal(a.ended,'着陆完成')
    assert.equal(b.ended,a.ended)
    assert.ok(!a.system.reversePower&&a.s<b.s-180&&a.ground.temps[0]<b.ground.temps[0])
  }
})

test('A380 wet circuits with 20 kt headwind and 10 kt crosswind return to changed stands',()=>{
  for(const [id,crosswind,stand] of [['circuit',10,0],['circuitJP',-10,1]]){
    const a=wide(id,{wind:20/knots,crosswind:crosswind/knots,wet:true,stand})
    command(a,'journey')
    let touch,reverse=false
    for(let i=0;i<1900*120&&!a.ended&&a.journey.auto;i++){
      step(a)
      if(a.journey.phase==='cruise'&&a.ground.stand===stand)command(a,'stand')
      touch??=a.touch
      if(a.air.engines[1]<0)reverse=true
    }
    const [x,s]=nosePosition(a)
    const error=Math.hypot(x-sideOf(a.region)*356.395,s-stands[1-stand].s)
    console.log(id,a.ended,a.journey.phase,touch?.rate,touch?.x,error)
    assert.equal(a.ended,'')
    assert.equal(a.journey.phase,'off')
    assert.ok(touch.auto&&reverse&&touch.rate> -2&&Math.abs(touch.x)<3)
    assert.ok(a.system.parking&&a.system.idle.every(n=>n===0)&&error<1)
  }
})
