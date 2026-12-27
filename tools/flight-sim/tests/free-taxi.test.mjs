import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize,secureAircraft} from '../src/sim/flight.js'
import {command,setThrottle} from '../src/sim/systems.js'
import {atStand,boundary} from '../src/sim/runway.js'
import {contactAt} from '../src/sim/ground-contact.js'
import {canLeave} from '../src/sim/walk.js'
import {sideOf,lane,stands,apronX,nosePosition,radius} from '../src/sim/taxiways.js'
import {launchFlight,restoreSettings} from '../src/ui/preferences.js'
import {groundNotice} from '../src/ui/departure.js'

function travel(a,seconds,inputs={},solids,stop=()=>false){
  for(let n=0;n<seconds/stepSize&&!stop();n++)step(a,inputs,undefined,solids)
  assert.equal(a.ended,'')
}
const box=(x,s,more={})=>({kind:'building',x,z:-s,hx:1,hz:1,bottom:0,top:18,angle:0,...more})
function ready(id,model,options={}){
  const a=createFlight(id,{model,...options,taxiStart:true})
  assert.equal(command(a,'parking'),'')
  return a
}
for(const id of ['circuit','circuitJP'])for(const model of ['b748','a380']){
  const name=id+' '+model
  test(name+' quick taxi starts warm on the selected stand lead-out',()=>{
    for(const [stand,spot] of stands.entries()){
      const config=restoreSettings({id,stand:String(stand)},false)
      const {a}=launchFlight({...config,model},{taxiStart:true})
      const [x,s]=nosePosition(a)
      assert.equal(a.ground.stand,stand)
      assert.ok(a.launch.taxiStart&&a.grounded&&a.ground.pushed&&a.ground.taxi&&a.system.parking&&a.system.idle.every(Boolean))
      assert.ok(!a.journey.auto&&!a.ground.guide)
      assert.ok(Math.abs(x-sideOf(a.region)*lane)<.001&&Math.abs(s-spot.s-radius)<.001)
      assert.equal(command(a,'parking'),'')
      travel(a,8,{throttle:.28})
      assert.ok(a.s<s+(model==='a380'?31.395:27)-1)
    }
  })
  test(name+' taxi over the grass to a second taxiway then turn and stop',()=>{
    const a=ready(id,model),side=sideOf(a.region)
    Object.assign(a,{x:0,yaw:side*Math.PI/2,s:273})
    let partial=false,soft=false,paved=false
    for(let i=0;i<60/stepSize&&a.x*side<149;i++){
      step(a,{throttle:Math.hypot(a.vs,a.vx)>7?.26:.48})
      assert.equal(a.ended,'')
      if(a.ground.soft>.005&&a.ground.soft<.95)partial=true
      if(a.ground.soft>.95){soft=true;assert.match(groundNotice(a),/草地/)}
      if(soft&&a.ground.soft===0)paved=true
    }
    assert.ok(partial&&soft&&paved)
    travel(a,1.6,{tiller:side*.5})
    assert.ok(Math.abs(Math.cos(a.yaw))>.03)
    travel(a,8,{throttle:0,brake:true})
    assert.equal(command(a,'parking'),'')
    assert.ok(canLeave(a)&&secureAircraft(a))
    assert.equal(command(a,'startup'),'')
    travel(a,45)
    assert.ok(a.system.idle.every(Boolean))
  })
  test(name+' stops at an obstacle and can back out on the last curved track',()=>{
    const a=ready(id,model),s=a.s
    const solids=[box(a.x,s-88,{hx:19,hz:.25,angle:.07})]
    travel(a,2,{throttle:.37,turn:.4},solids)
    travel(a,30,{throttle:.28},solids,()=>a.ground.strike)
    assert.ok(a.ground.strike&&a.system.parking)
    assert.equal(a.throttle,0)
    assert.equal(Math.hypot(a.vx,a.vs),0)
    assert.match(groundNotice(a),/接触建筑/)
    travel(a,.6,{throttle:.39},solids)
    a.system.linked=false
    travel(a,.5,{power:1},solids)
    assert.equal(a.throttle,0)
    assert.ok(a.system.levers.every(n=>n===0))
    a.system.linked=true
    assert.ok(contactAt(a,solids).gap>0)
    const stop=a.s,clock=a.time
    assert.equal(command(a,'rewind'),'')
    assert.equal(canLeave(a),false)
    assert.ok(command(a,'parking')&&setThrottle(a,1))
    travel(a,6,{},solids)
    assert.ok(!a.ground.rewind&&!a.ground.strike&&a.s>stop+29&&a.time>clock+5&&a.system.parking)
    assert.ok(command(a,'parking')==='')
    travel(a,5,{throttle:.24,turn:-.4},solids)
    assert.ok(a.vs<0&&!a.ground.strike)
  })
  test(name+' manual parking at unplanned stand P5, shutdown, relight and push again',()=>{
    const a=ready(id,model),side=sideOf(a.region)
    Object.assign(a,{s:stands[4].s,x:side*apronX,yaw:side*Math.PI/2})
    a.ground.afterLanding=true
    assert.equal(command(a,'parking'),'')
    step(a)
    assert.ok(atStand(a)&&a.ground.stand===4)
    assert.equal(command(a,'shutdown'),'')
    assert.ok(canLeave(a))
    assert.equal(command(a,'startup'),'')
    travel(a,45)
    assert.equal(command(a,'push'),'')
    travel(a,139)
    assert.ok(!a.ground.tug&&!a.ground.afterLanding&&a.ground.pushed&&a.system.parking)
    assert.ok(Math.abs(a.x-side*lane)<.01)
  })
}
test('low objects clear the outer wing but not a nacelle and the two spans are distinct',()=>{
  const a=createFlight('takeoff',{model:'a380'})
  const mast=box(38,a.s-16,{kind:'mast',hx:.5,hz:.5})
  assert.equal(contactAt(a,[mast],0).part,'右翼尖')
  assert.equal(contactAt({...a,model:'b748'},[mast],0),null)
  assert.equal(contactAt(a,[{...mast,top:3}],0),null)
  assert.equal(contactAt(a,[box(-14.8,a.s+6,{top:2})],0).part,'左发动机')
  assert.equal(contactAt(a,[{...mast,active:false}],0),null)
})
test('unpaved rolling resistance and wet grass lower speed without ending the session',()=>{
  const compare=(x,wet)=>{
    const a=createFlight('takeoff',{wet})
    a.x=x;a.vs=9
    travel(a,4)
    return a.vs
  }
  assert.ok(compare(0,false)>compare(61,false))
  assert.ok(compare(61,false)>compare(61,true))
})
test('the airfield edge stops the wheels and permits a short recovery with brake override',()=>{
  const a=ready('circuit','b748')
  a.x=0;a.s=-50
  travel(a,25,{throttle:.55},undefined,()=>a.ground.strike)
  assert.equal(a.ground.strike.kind,'edge')
  assert.equal(a.ended,'')
  assert.equal(command(a,'rewind'),'')
  travel(a,.5)
  const s=a.s
  step(a,{brake:true})
  assert.equal(a.s,s)
  assert.ok(a.system.parking&&!a.ground.rewind)
  assert.equal(boundary(a,false,true),'')
})

test('main apron beyond P6 has concrete traction at both airports',()=>{
  for(const id of ['circuit','circuitJP']){
    const a=ready(id,'a380')
    Object.assign(a,{x:sideOf(a.region)*210,s:1200,yaw:0,vs:4})
    travel(a,3)
    assert.equal(a.ground.soft,0)
    assert.ok(a.s>1210)
    assert.doesNotMatch(groundNotice(a),/草地/)
  }
})
test('a slow landing rollout straight past the far end still counts as an overrun',()=>{
  for(const model of ['b748','a380']){
    const a=createFlight('takeoff',{model})
    Object.assign(a,{touch:{},vs:8,x:0,yaw:0,s:a.region.length-33})
    for(let i=0;i<2/stepSize&&!a.ended;i++)step(a)
    assert.equal(a.ended,'冲出跑道末端')
    assert.ok(!a.ground.afterLanding&&a.touch)
  }
})
