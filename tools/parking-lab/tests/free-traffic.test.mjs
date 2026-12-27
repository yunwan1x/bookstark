import test from 'node:test'
import assert from 'node:assert/strict'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'
import {createTraffic} from '../src/scenes/free/traffic.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {takeCoach,returnCoach,toggleDoor} from '../src/scenes/free/bus-duty.js'
import {vehicle,flowStep,overlaps} from '../src/scenes/free/traffic-flow.js'
import {buildCrossings,lightTime,outside,inside,motorway,sample,circuit,busStation} from '../src/scenes/free/traffic-path.js'
import {trafficModel} from '../src/scenes/highway/highway-sim.js'
import {fleet} from '../src/vehicles/fleet.js'
import {createState,nearest,shiftGear,step} from '../src/physics/motor.js'

const setup=(express=false,seed=7)=>configureStreets(makeNetwork(express?addExpress:null),seed)
const random=()=>.6

test('free driving follows connected, physically separate lanes in both directions',()=>{
  const net=setup(true),lights=buildCrossings(net)
  for(const roads of [outside,inside,motorway,['school','avenue','-avenue','-school']]){
    for(const reverse of roads[0]==='school'?[false]:[false,true]){
      const route=circuit(net,roads,reverse,lights)
      assert.ok(route)
      if(roads===motorway)assert.ok(route.length>20000&&route.length<30000)
      const types=roads===motorway?['truck','car']:roads===outside?reverse?['car']:['car','bus']:
        roads===inside?['car','cycle']:['cycle']
      for(const type of types){
        const v=vehicle(7,route,42,type,random,+(type==='bus'||type==='truck'))
        for(const leg of route.legs){
          let prev
          for(let d=0;d<leg.road.length;){
            const step=d<19||leg.road.length-d<19?.6:2.9
            const q=sample(v,leg.start+d)
            const b={...v.body,...q}
            assert.ok([q.x,q.y,q.z,q.yaw,q.scale].every(Number.isFinite))
            const hit=net.nearby(q.x,q.z).find(o=>overlaps(o,b,0))
            if(hit)assert.fail([leg.road.id,type,reverse,d,hit.kind,hit.name].join(' '))
            if(prev)assert.ok(Math.hypot(prev.x-q.x,prev.z-q.z)<4.8)
            prev=q;d+=step
          }
          const a=sample(v,leg.end-.01),b=sample(v,leg.next.start+.01)
          assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.12,leg.road.id)
        }
      }
    }
  }
})
test('signal faces protect pedestrians, turning riders and perpendicular traffic',()=>{
  const lights=buildCrossings(setup(true))
  for(let t=0;t<205;t+=.2){
    const active=new Map()
    for(const l of lights){
      lightTime(l,t)
      for(const [lit,road] of [[l.lamp>0,l.side?'side':'main'],[l.ped===1,'walk'],[l.bikeLamp>0,'cycle']]){
        if(!lit)continue
        assert.equal(active.get(l.key)??road,road)
        active.set(l.key,road)
      }
    }
  }
  assert.ok(lights.some(l=>l.road.id==='binToll'))
  assert.ok(lights.some(l=>l.bike))
})

test('vehicles stop behind a red stop bar, then leave the junction after green',()=>{
  const net=setup(),lights=buildCrossings(net),lane=circuit(net,outside,false,lights)
  const school=lane.legs.find(l=>l.road.id==='school')
  const v=vehicle(2,lane,school.local(184),'car',random)
  const schoolLight=lights.find(l=>l.key==='school')
  const bar=schoolLight.stopBars.find(b=>b.dir===1)
  for(let i=0;i<650;i++){
    const t=i/20
    for(const light of lights)lightTime(light,t)
    flowStep([v],[],[],t,.05)
    if(t>8&&t<20){
      const gap=bar.s-v.local-v.l/2
      assert.ok(gap>.70&&gap<1.1)
      assert.equal(v.v,0)
      assert.equal(v.brake,true)
    }
  }
  assert.ok(v.local>290)
})

test('road users yield to the car and the on-foot driver and use the collision solver',()=>{
  const net=setup(),lights=buildCrossings(net),lane=circuit(net,inside,false,lights)
  const alley=lane.legs.find(l=>l.road.id==='hutong')
  const v=vehicle(14,lane,alley.local(114),'car',random)
  const car=fleet[0]
  const walker={...alley.road.pose(132,1.44),w:.6,l:.58,h:1.7,v:0,external:true}
  const player={...alley.road.pose(148,1.44),w:car.w,l:car.l,h:car.h,v:0,external:true}
  for(let i=0;i<400;i++){
    flowStep([v],[],i<180?[walker,player]:[player],i*.05,.05)
    assert.ok(!overlaps(v,player))
    if(i<180)assert.ok(!overlaps(v,walker))
    if(i===178)assert.equal(v.v,0)
  }
  assert.equal(v.v,0)
  assert.ok(v.local>140)
  const layout={obstacles:[v.body],includeMirrors:true}
  assert.ok(nearest(player,layout,car)>.6)
  assert.equal(nearest({...player,x:v.x,z:v.z},layout,car),0)
  assert.equal(trafficModel(v.id).w,v.body.w)
})

test('turning traffic brakes before a stopped vehicle around the estate exit and releases the queue',()=>{
  const net=setup(),lights=buildCrossings(net),route=circuit(net,outside,true,lights)
  const approach=route.legs.find(l=>l.road.id==='village')
  for(const [x,creep] of [[123],[125],[133],[135],[138],[126,true]]){
    const parked={...fleet[0],x,z:1.8,y:0,yaw:Math.PI/2,v:0,external:true}
    const row=[56,74].map((d,i)=>vehicle(57+i,route,approach.end-d,'car',random))
    const first=row[0]
    for(let i=0;i<450;i++){
      const speed=first.v,t=i*.05
      if(creep){
        parked.v=t<9?1:0
        parked.x=x+Math.min(t,9)
      }
      for(const l of lights)lightTime(l,t)
      flowStep(row,[],i<300?[parked]:[],t,.05)
      assert.ok(speed-first.v<.05*7.31,[x,t,speed,first.v].join(' '))
      assert.ok(!overlaps(first,row[1],0))
      if(i<300)assert.ok(!overlaps(first,parked,0))
      if(i===299){
        if(x===123)assert.ok(first.v>4)
        else assert.ok(row.every(v=>v.v<.05))
      }
    }
    assert.ok(row.every(v=>v.v>3&&v.road.id==='home'))
  }
})

test('school crossing walkers keep clear when a turning car inches into their waiting margin',()=>{
  const car=fleet[0],l=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:7})})
  const s=createState(l,car),sim=l.session.traffic
  s.pose=l.net.get('school').pose(223.5,3)
  l.advance(s,0)
  for(let i=0;i<100;i++)l.advance(s,.1)
  const pupil=sim.people.find(o=>o.options.model==='pupil')
  assert.ok(pupil&&pupil.walk===0)
  shiftGear(s,'D',false,true)
  for(let i=0;i<130;i++){
    step(s,l,car,{gas:i<20?.65:0,brake:i>=20,creep:true,steering:-1,physicalContact:true},1/30)
    l.advance(s,1/30)
    assert.ok(!s.hit)
    for(const o of sim.people)assert.ok(!overlaps({...s.pose,...car},o,0),o.id)
  }
  assert.ok(s.pose.yaw<0&&pupil.walk===0&&pupil.progress<2)
})

test('parent and pupil wait for a cyclist stranded on the zebra and resume when it clears',()=>{
  const car=fleet[0],net=setup(),sim=createTraffic(net,7)
  const p=net.get('school').pose(225+.89+car.l*.5+.75,8.4)
  const state={car,vehicle:{pose:p,v:0}}
  sim.update(p,55,state)
  const rider=sim.city.find(v=>v.type==='cycle'&&v.road.id==='school'&&Math.abs(v.local-225)<.05)
  const pupil=sim.people.find(o=>o.options.model==='pupil')
  assert.ok(rider&&rider.v===0&&pupil)
  for(let i=0;i<300;i++){
    if(i===110){
      assert.ok(pupil.walk===0&&pupil.progress>8.4)
      p.z-=35
    }
    sim.update(p,.05,state)
    for(const o of sim.people)assert.ok(!overlaps(o,rider,0),o.id)
  }
  assert.ok(rider.local>255&&pupil.progress<0)
})

test('reloading into traffic keeps both the parked car and the walking driver clear',()=>{
  const net=setup(true),sim=createTraffic(net,7)
  const target=sim.highways[0].find(v=>v.type==='truck')
  const car=fleet[0]
  const {x,y,z,yaw,road}=target
  const pose={x,y,z,yaw,road}
  const walker=road.pose(target.local+9,target.offset)
  const state={car,vehicle:{pose,v:0},walker}
  sim.update(walker,0,state)
  assert.ok(!sim.highways[0].includes(target))
  for(let i=0;i<110;i++){
    sim.update(walker,.05,state)
    for(const o of sim.obstacles){
      assert.ok(!overlaps(o,{...pose,...car},0))
      assert.ok(!overlaps(o,{...walker,w:.59,l:.59,h:1.79},0))
    }
  }
})

test('passenger traffic integrates buses, taxi stops, articulated riders and protected school walkers',()=>{
  const net=setup(true),sim=createTraffic(net,7)
  const bus=sim.city.find(v=>v.type==='bus'&&v.routeNumber===12),taxi=sim.city.find(v=>v.taxi)
  const school=net.get('school')
  assert.ok(sim.city.some(v=>v.type==='cycle'&&v.delivery))
  assert.ok(sim.city.some(v=>v.type==='cycle'&&!v.electric))
  assert.ok(sim.highways.every(row=>row.some(v=>v.type==='truck')))
  assert.equal(trafficModel(taxi.id).id,'b17')
  const p=school.pose(busStation,3.25)
  let departure=false,dwell=0,pickup=false,boarding=false,alighting=false,sat=false
  for(let i=0;i<400;i++){
    sim.update(p,.05)
    if(bus.door>.85){
      assert.equal(bus.v,0)
      assert.ok(Math.abs(bus.local-busStation)<.05)
      assert.ok(sim.obstacles.includes(bus.body))
      dwell++
    }
    if(bus.local>busStation+5&&bus.v>1&&bus.door===0)departure=true
    if(taxi.rearDoor>.8&&taxi.v===0)pickup=true
    if(sim.people.some(o=>o.id===8101&&o.onBoard))boarding=true
    if(sim.people.some(o=>o.id===8104&&o.walk>.5&&!o.onBoard))alighting=true
    if(sim.people.some(o=>o.id===8103&&o.options.sit>.6))sat=true
  }
  assert.ok(dwell>80&&departure&&boarding&&alighting&&sat&&pickup)
  const morning=createTraffic(setup(),7)
  morning.update(school.pose(208,4.1),7.8)
  const pupil=morning.people.find(v=>v.options.model==='pupil')
  assert.ok(pupil.options.bag&&pupil.walk>.9&&morning.obstacles.includes(pupil))
  assert.ok(morning.lights.find(l=>l.key==='school').ped===1)
})

test('the driven coach admits passengers through its actual doors and lets them walk away after the interlock',()=>{
  for(const close of [false,true]){
    const car=fleet[0],layout=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:24})})
    const personal=createState(layout,car)
    layout.advance(personal,0)
    const coach=takeCoach(layout,personal),{bus,traffic}=layout.session
    // At the edge of the permitted stop the nominal door centres would
    // put a passenger in a solid panel instead of the opening.
    if(close)coach.pose=layout.net.get('school').pose(busStation+.72,6.15)
    layout.advance(coach,0)
    assert.ok(bus.atStop)
    toggleDoor(bus,'front')
    for(let i=0;i<24;i++)layout.advance(coach,.05)
    assert.ok(!traffic.people.some(o=>o.id===8104||o.onBoard))
    toggleDoor(bus,'middle')
    const inside=new Set()
    let previous,servedZ,closed=false
    for(let i=0;i<190;i++){
      layout.advance(coach,.05)
      if(bus.served&&close&&!closed){
        toggleDoor(bus,'front');toggleDoor(bus,'middle')
        closed=true
      }
      for(const o of traffic.people){
        if(![8101,8102,8104].includes(o.id))continue
        const along=coach.pose.z-o.z,side=o.x-coach.pose.x
        if(side<1.3){
          assert.ok(Math.abs(along-(o.id===8104?-.865:4.555))<.1)
          assert.ok(o.onBoard&&!traffic.obstacles.includes(o))
          if(side<.6&&o.y>.45)inside.add(o.id)
        }
        if(o.id===8104){
          if(previous)assert.ok(Math.hypot(o.x-previous.x,o.z-previous.z)<.09)
          previous={x:o.x,z:o.z}
          if(bus.served)servedZ??=o.z
        }
      }
    }
    assert.deepEqual(inside,new Set([8101,8102,8104]))
    assert.ok(previous.z>servedZ+3)
    const walker=traffic.people.find(o=>o.id===8104)
    assert.equal(walker.walk,0)
    assert.ok(traffic.obstacles.includes(walker))
  }
})

test('scheduled coach handover preserves the queue, boarding and completed service through re-entry',()=>{
  for(const hold of [.15,2.25,6.9,7.6]){
    const car=fleet[0],l=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:7})})
    const personal=createState(l,car),q=l.session,sim=q.traffic
    personal.pose=l.net.get('school').pose(busStation,3.25)
    l.advance(personal,0)
    const model=sim.city.find(v=>v.id===11)
    for(let i=0;i<470&&model.hold<hold-1e-5;i++)l.advance(personal,.05)
    assert.ok(Math.abs(model.hold-hold)<.01)
    const passengers=()=>sim.people.filter(o=>o.id>=8101).map(o=>o.id)
    const before=passengers(),door=model.door
    const coach=takeCoach(l,personal,model)
    l.advance(coach,0)
    assert.deepEqual(passengers(),before)
    if(hold>6){
      assert.ok(q.bus.served)
      if(door){
        l.advance(coach,.05)
        assert.ok(model.door<door)
        for(let i=0;i<20;i++)l.advance(coach,.05)
      }
      assert.equal(returnCoach(q),personal)
      l.advance(personal,.05)
      assert.equal(takeCoach(l,personal),coach)
      l.advance(coach,0)
    }
    if(!q.bus.frontOpen){
      toggleDoor(q.bus,'front')
      toggleDoor(q.bus,'middle')
    }
    const inside=new Set()
    let previous
    for(let i=0;i<125;i++){
      l.advance(coach,.05)
      for(const o of sim.people){
        if(o.onBoard)inside.add(o.id)
        if(o.id===8104){
          if(previous)assert.ok(Math.hypot(previous.x-o.x,previous.z-o.z)<.09)
          previous={x:o.x,z:o.z}
        }
      }
    }
    assert.ok(q.bus.served&&previous)
    assert.deepEqual(inside,new Set(hold<6?[8101,8102,8104]:[]))
  }
})

test('overtaking uses a clear lane and indicates before lateral travel',()=>{
  const net=setup(true)
  const route=circuit(net,motorway,false,[])
  const passing=vehicle(5,route,500,'car',random,1)
  const truck=vehicle(6,route,568,'truck',random,1)
  truck.cruise=19;truck.v=19
  const blocked=vehicle(21,route,493,'car',random,0)
  const row=[passing,truck]
  for(let i=0;i<20;i++){
    flowStep([],[[...row,blocked]],[],i*.05,.05)
    assert.equal(passing.lane,1)
  }
  let blinkAt
  for(let i=0;i<255;i++){
    flowStep([],[row],[],1+i*.05,.05)
    if(passing.signal===-1&&blinkAt===undefined)blinkAt=i
    if(passing.lane<.999)assert.ok(i-blinkAt>=21)
    assert.ok(!overlaps(passing,truck))
  }
  assert.equal(passing.lane,0)
  assert.ok(passing.travel>180)
  assert.ok(passing.s>truck.s+10)
  for(let i=255;i<430;i++){
    flowStep([],[row],[],1+i*.05,.05)
    if(passing.signal===1)assert.ok(passing.s>truck.s+30)
    assert.ok(!overlaps(passing,truck))
  }
  assert.equal(passing.lane,1)
})

test('local traffic search finds leaders and pedestrians across cell boundaries in the original order',()=>{
  const net=setup(true),route=circuit(net,outside,false,buildCrossings(net))
  const actors=(s,n)=>Array.from({length:n},(_,i)=>vehicle(i+3,route,s+(i<2?i*7:500+i*13),'car',random))
  function advance(s,count){
    const row=actors(s,count),first=row[0]
    const people=[{...row[1].body,external:true,v:0}]
    if(count>2)for(let i=1;i<30;i++)people.push({...people[0],x:-4500+i*4})
    flowStep(row,[],people,0,.03)
    return [first.aim,first.v,first.s,first.brake,first.near.map(o=>o.id)]
  }
  let cases=0
  for(let s=90;s<1100;s+=3){
    const [a,b]=actors(s,2)
    if(![82,192].some(d=>Math.floor(a.z/d)!==Math.floor(b.z/d)))continue
    const expected=advance(s,2)
    assert.equal(expected.at(-1).length,2)
    assert.deepEqual(advance(s,37),expected)
    cases++
  }
  assert.ok(cases>5)
})
