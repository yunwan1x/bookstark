import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,secureAircraft,step} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {playerStair,secured,startTurn,stepTurn,loaderPose,turnCamera,turnViews,trainOffset,inset} from '../src/sim/player-turn.js'
import {footX,floorHeight,walkState,walkStep} from '../src/sim/walk.js'

for(const [model,id] of [['b748','circuit'],['a380','circuitJP']]){
  test(model+' actual assisted circuit, shutdown, load transfer and disembarkation at the selected stand',()=>{
    const a=createFlight(id,{model})
    assert.equal(command(a,'journey'),'')
    for(let i=0;i<1630*120&&a.journey.auto&&!a.ended;i++)step(a)
    assert.equal(a.journey.phase,'off')
    assert.ok(a.ground.afterLanding&&a.landing)
    assert.ok(secureAircraft(a))
    const original=[a.model,a.x,a.s,a.yaw,a.time,a.ground.stand,a.landing]
    const w=walkState(a,'flightdeck')
    const t=w.turn=startTurn(a)
    assert.ok(t)
    const states=new Set()
    for(let i=0;i<175*30;i++){
      walkStep(w,a,{},1/30)
      const load=loaderPose(t)
      if(load.cargo>0&&load.cargo<1)assert.ok(load.height===1&&load.door===1&&load.pads===1)
      if(load.handoff>0)assert.equal(load.height,0)
      if(load.train>0)assert.equal(load.handoff,1)
      if(t.transfer){
        const p=t.transfer
        states.add(p.stage)
        assert.ok(t.service.chocked&&load.door===0)
        if(p.door>0)assert.ok(!p.offset&&p.jacks===1)
        if(p.stage==='walk')assert.equal(p.door,1)
      }
    }
    assert.deepEqual([...states],['dock','bus','open','walk','close','withdraw','leave','done'])
    assert.equal(t.transfer.boarded,12)
    assert.equal(t.transfer.jacks,0)
    assert.deepEqual([a.model,a.x,a.s,a.yaw,a.time,a.ground.stand,a.landing],original)
  })
}
test('stand, brake, engine and beacon interlocks freeze a live lift, including pause',()=>{
  const a=createFlight('circuit')
  secureAircraft(a)
  const t=startTurn(a)
  stepTurn(a,t,24)
  const before=loaderPose(t)
  for(const [object,key,value] of [[a,'x',0],[a,'vs',.4],[a.spool,0,.4],[a.system,'beacon',true],[a.system,'parking',false],[t,'paused',true]]){
    const previous=object[key]
    object[key]=value
    if(object!==t)assert.ok(!secured(a)&&!startTurn(a))
    stepTurn(a,t,1)
    assert.deepEqual(loaderPose(t),before)
    object[key]=previous
  }
  stepTurn(a,t,1)
  assert.ok(loaderPose(t).height>before.height)
  assert.equal(playerStair.sill,floorHeight)
  assert.ok(Math.abs(playerStair.start+playerStair.run*playerStair.count+inset+footX)<1e-7)
  for(let i=0;i<turnViews.length;i++){
    t.angle=i
    const view=turnCamera(a,t,390/844)
    a.x+=.75
    assert.ok(Math.abs(turnCamera(a,t,390/844).x-view.x-.75)<1e-8)
    a.x-=.75
  }
})

test('tractor camera follows reversing, loading and departure on rotated stands',()=>{
  const a={yaw:.73,x:43,s:-35}
  for(const aspect of [390/844,16/9]){
    const sample=seconds=>turnCamera(a,{angle:6,seconds},aspect)
    const dock=sample(39)
    assert.equal(Math.abs(trainOffset({seconds:39})),0)
    assert.deepEqual(sample(52),dock)
    for(const [seconds,distance] of [[20,18],[29.5,9],[57,9],[62,18]]){
      const view=sample(seconds)
      assert.ok(Math.abs(view.x-dock.x-distance*Math.sin(a.yaw))<1e-8)
      assert.ok(Math.abs(view.s-dock.s-distance*Math.cos(a.yaw))<1e-8)
      assert.ok(Math.abs(view.range-dock.range)<1e-8)
    }
  }
})
