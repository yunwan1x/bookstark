import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {createTraffic,stepTraffic,bindTrafficShape} from '../src/sim/taxi-traffic.js'
import {lineupPose,trafficCamera,trackedJet,canDrill,runwayOccupant} from '../src/sim/departure-traffic.js'
import {departureWarning} from '../src/sim/runway.js'
import {receiveReport} from '../src/sim/panel.js'
import {onPavement} from '../src/sim/taxiways.js'

function session(id='circuit',options={}){
  const a=createFlight(id,options),list=[],barriers=[]
  const field=createTraffic(a.region,list,barriers)
  const [one,two]=field.queue
  const nose={x:one.x,z:-one.s-6,hx:1,hz:.6,bottom:0,top:2}
  bindTrafficShape(one,[nose],barriers)
  const tick=(seconds,walker)=>{for(let i=0;i<seconds*30;i++)stepTraffic(list,a,1/30,walker)}
  return {a,field,one,two,tick,nose,b:barriers[0]}
}
for(const id of ['circuit','circuitJP']){
  test(id+' B1 centreline is continuous, nose and wheels turn together',()=>{
    const {field,one,tick,nose,b}=session(id)
    const side=field.side,station=77
    let last=lineupPose(side,station,0)
    for(let i=1;i<=2000;i++){
      const p=lineupPose(side,station,i/10)
      assert.ok(Math.hypot(p.x-last.x,p.s-last.s)<.13)
      assert.ok(Math.abs(p.turn-last.turn)<.003)
      last=p
    }
    tick(86)
    assert.equal(one.phase,'entry')
    assert.ok(Math.abs(one.turn-side*Math.PI/2)<1e-6)
    assert.ok(Math.abs(nose.x-one.x-side*6)<1e-6)
    assert.equal(nose.x,b[0])
    assert.ok(Math.abs(b[2]-1)<1e-6)
  })
  for(const wet of [true,false])test(id+' wet='+wet+' successive clearances, liftoff and separation',()=>{
    const {a,field,one,two,tick,nose,b}=session(id,{wet})
    const phases=new Set()
    for(let i=0;i<600;i++){
      tick(1)
      phases.add(one.phase)
      if(one.phase==='lined'){
        assert.ok(Math.abs(one.x)<1e-6&&Math.abs(one.turn)===Math.PI)
        assert.equal(one.speed,0)
        assert.match(departureWarning(a),/OC21/)
      }
      if(one.h>25)assert.ok(!nose.active&&b[0]===Infinity)
      if(!one.clear)assert.ok(two.s>=121)
      if(field.owner===two)assert.ok(one.s>a.region.length+350&&one.h>100)
      if(one.phase==='climb'&&one.h<60)assert.ok(one.s<a.region.length)
    }
    assert.deepEqual([...phases],['taxi','hold','entry','lined','roll','climb','departed'])
    assert.equal(two.phase,'departed')
    assert.equal(two.gear,0)
    assert.equal(trackedJet(a),undefined)
    assert.equal(trafficCamera(a,1),null)
  })
}

test('runway incursion cancels the low-speed roll and preserves occupancy',()=>{
  const {a,tick,one,two}=session()
  tick(119)
  assert.equal(one.phase,'roll')
  a.x=0
  a.s=820
  tick(.1)
  assert.equal(one.phase,'reject')
  assert.equal(a.taxiConflict,one.id)
  tick(60)
  assert.equal(one.phase,'stopped')
  assert.equal(one.speed,0)
  assert.equal(two.phase,'hold')
  a.system.bus=true
  const d=a.system.instruments
  d.monitor=true
  d.radio[d.source].active=121900
  assert.match(receiveReport(a),/OC21 跑道占用/)
})
test('walker on B1 pauses entry and release remains interlocked until clear',()=>{
  const {tick,one,a}=session()
  tick(70)
  const crossing={x:94,z:-76}
  tick(20,crossing)
  assert.equal(one.speed,0)
  assert.equal(a.taxiConflict,'OC21')
  tick(50)
  assert.ok(['roll','lined'].includes(one.phase))
})
test('low inbound traffic and automated ground departure retain priority',()=>{
  for(const change of [{grounded:false,h:120,s:-2400,x:0,vs:75},{journey:{auto:true}},{x:0}]){
    const {tick,one,a}=session()
    Object.assign(a,change)
    tick(150)
    assert.equal(one.phase,'hold')
  }
})
test('headwind changes air-relative rotation and hot thin air lengthens run',()=>{
  function rotation(options){
    const {one,tick}=session('circuit',options)
    for(let i=0;i<200*30&&!one.h;i++)tick(1/30)
    assert.ok(one.h>0)
    return one.s
  }
  assert.ok(rotation({wind:8})<rotation({wind:0}))
  assert.ok(rotation({isaOffset:25,qnh:970})>rotation({isaOffset:-25,qnh:1040}))
})
test('clearance is revoked before starting and held for a fresh clearance interval',()=>{
  const {a,one,tick}=session()
  tick(110)
  assert.equal(one.phase,'lined')
  a.x=0
  tick(6)
  assert.equal(one.phase,'lined')
  a.x=-325
  tick(3)
  assert.equal(one.phase,'lined')
  tick(2)
  assert.equal(one.phase,'roll')
  assert.ok(one.spool>.13&&one.spool<.7)
  const initial=one.spool
  tick(5)
  assert.ok(one.spool>initial)
})
test('late runway incursion keeps a committed departure rolling and retains the warning',()=>{
  const {one,tick,a}=session()
  tick(138)
  assert.ok(one.speed>55)
  a.x=0
  tick(1)
  assert.equal(one.phase,'roll')
  assert.equal(a.taxiConflict,one.id)
})

for(const id of ['circuit','circuitJP'])for(const wet of [false,true]){
  test(id+' wet='+wet+' rejected departure vacates on pavement and rejoins behind the second jet',()=>{
    const {a,one,two,tick,field,nose,b}=session(id,{wet})
    one.drill=true
    a.system.bus=true
    const d=a.system.instruments
    d.monitor=true
    d.radio[d.source].active=121900
    let stopped=0,exiting=false
    for(let i=0;i<350*30;i++){
      const {x,s,phase}=one
      tick(1/30)
      if(one.phase==='stopped')stopped++
      if(phase==='vacating'||one.phase==='vacating')assert.ok(Math.hypot(one.x-x,one.s-s)<.4)
      if(one.phase==='vacating'){
        if(!exiting)assert.match(receiveReport(a),wet?/OC21 脱离跑道 B3/:/OC21 脱离跑道 B2/)
        exiting=true
        assert.equal(runwayOccupant(a),one)
        assert.equal(two.phase,'hold')
        assert.equal(nose.x,b[0])
        for(const arm of [6,23])assert.ok(onPavement(a.region,
          one.x+arm*Math.sin(one.turn),one.s+arm*Math.cos(one.turn)))
      }
      if(exiting&&one.phase==='taxi')break
    }
    assert.ok(stopped>=239&&exiting)
    assert.equal(one.drill,false)
    assert.equal(field.queue[0],one)
    assert.equal(trackedJet(a),two)
    assert.equal(a.taxiTraffic[0],two)
    assert.equal(runwayOccupant(a),undefined)
    tick(11)
    assert.equal(two.phase,'entry')
    tick(420)
    assert.ok(one.h>0)
  })
}
test('a fresh obstruction resets inspection and pedestrians can halt the exit',()=>{
  const {a,one,tick}=session()
  one.drill=true
  tick(141)
  assert.equal(one.phase,'stopped')
  tick(8,{x:0,z:-800})
  tick(6)
  assert.equal(one.phase,'stopped')
  tick(5)
  assert.equal(one.phase,'vacating')
  tick(7,{x:90,z:-one.exit.station})
  assert.equal(one.speed,0)
  assert.equal(a.taxiConflict,one.id)
  tick(3)
  assert.ok(one.speed>0)
})
test('cancelled drill stays cancelled and the control locks at trigger speed',()=>{
  const {one,tick}=session()
  assert.ok(canDrill(one))
  one.drill=true
  tick(111)
  one.drill=false
  tick(20)
  assert.equal(one.phase,'roll')
  assert.equal(canDrill(one),false)
})
