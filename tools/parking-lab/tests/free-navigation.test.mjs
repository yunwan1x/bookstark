import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState} from '../src/physics/motor.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {takeCoach,returnCoach,handbackHint,toggleDoor} from '../src/scenes/free/bus-duty.js'
import {coachItineraries,itineraries,garageStop,previewRoute,routeTo} from '../src/scenes/free/navigation.js'

const car=driverCars[0]
const start=()=>freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:24})})
const net=start().net
const goal=key=>net.places.find(p=>p.key===key)
const near=pose=>net.nearest(pose.x,pose.z,pose.y)

test('map handback hints match the passenger and door interlocks without skipping them',()=>{
  const l=start(),personal=createState(l,car),q=l.session
  l.advance(personal,0)
  const s=takeCoach(l,personal),d=q.bus
  const tick=n=>{for(let i=0;i<n;i++)l.advance(s,.1)}
  const blocked=pattern=>{
    assert.match(handbackHint(d),pattern)
    assert.equal(returnCoach(q),handbackHint(d))
    assert.equal(q.bus,d)
  }
  l.advance(s,0)
  s.gear='D';blocked(/停稳.*P/)
  s.gear='P'
  toggleDoor(d,'front');blocked(/K.*前门/)
  toggleDoor(d,'middle');tick(10)
  blocked(/上下客/)
  tick(50);blocked(/K.*L/)
  toggleDoor(d,'front');blocked(/L.*中门/)
  toggleDoor(d,'middle');blocked(/关稳/)
  tick(9)
  assert.equal(handbackHint(d),undefined)
  assert.equal(returnCoach(q),personal)
})

test('refresh during bus duty restores each private car with its own multi-stop navigation',()=>{
  const records=new Map()
  const store={getItem:k=>records.get(k)||JSON.stringify({seed:24}),setItem:(k,v)=>records.set(k,v)}
  const select=(l,trip)=>{
    const [first,...rest]=trip.split(' ').map(key=>l.net.places.find(p=>p.key===key))
    l.navigate(first,rest)
  }
  for(const [i,c] of driverCars.entries()){
    const l=freeLayout(c,false,[],store),personal=createState(l,c)
    l.advance(personal,0)
    select(l,itineraries[i%itineraries.length][1])
    const bus=takeCoach(l,personal)
    l.advance(bus,0)
    select(l,coachItineraries[1][1])
    assert.ok(l.session.bus&&l.session.route)
    assert.ok(l.persist())
  }
  assert.equal(records.size,driverCars.length)
  for(const [i,c] of driverCars.entries()){
    const l=freeLayout(c,false,[],store),q=l.session
    l.advance(createState(l,c),0)
    assert.ok(q.restored&&!q.bus&&q.route,c.id)
    assert.equal([q.destination,...q.remaining].map(p=>p.key).join(' '),itineraries[i%itineraries.length][1],c.id)
  }
})

test('coach trips leave the stop forwards and return to its boarding side without a mid-road reversal',()=>{
  const stop=goal('bus')
  const variants=new Set()
  for(const [label,keys] of coachItineraries){
    const trip=previewRoute(net,near(stop),stop.yaw,keys.split(' ').map(goal),true)
    assert.ok(trip,label)
    variants.add(trip.path.map(e=>e.road.id).filter((id,i,a)=>a[i-1]!==id).join(' '))
    assert.equal(trip.path[0].sign,1,label)
    for(const [i,e] of trip.path.entries()){
      assert.ok(!['garage','ramp'].includes(e.road.id))
      const prev=trip.path[i-1]
      if(prev?.road===e.road)assert.equal(e.sign,prev.sign,label+' at '+e.road.id)
    }
    const last=trip.path.at(-1)
    assert.equal(last.road.id,'school')
    assert.equal(last.sign,1)
    assert.equal(last.b,stop.s)
  }
  assert.equal(variants.size,coachItineraries.length)
})

test('coach navigation connects to and from each map destination outside the B2 entrance',()=>{
  const stop=goal('bus')
  for(const p of net.places.filter(p=>!garageStop(p))){
    const outbound=routeTo(net,near(stop),stop.yaw,p,true)
    const inbound=routeTo(net,near(p),p.yaw,stop,true)
    assert.ok(outbound&&inbound,p.key)
    assert.equal(inbound.path.at(-1).sign,1,p.key)
    assert.ok([...outbound.path,...inbound.path].every(e=>!['garage','ramp'].includes(e.road.id)),p.key)
  }
})

test('a coach opposite the platform gets a return route and can serve passengers at its endpoint',()=>{
  const l=start(),s=createState(l,car),q=l.session
  l.advance(s,0)
  const bus=takeCoach(l,s)
  const road=l.net.get('school'),stop=goal('bus')
  bus.pose=road.pose(stop.s,-5.6)
  bus.pose.yaw+=Math.PI
  l.advance(bus,0)
  l.navigate(stop)
  assert.ok(!q.bus.atStop&&!q.route.close)
  assert.equal(q.route.path[0].sign,-1)
  assert.equal(q.route.path.at(-1).sign,1)
  l.advance(bus,.3)
  assert.ok(!q.route.close)
  const last=q.route.path.at(-1)
  bus.pose=road.pose(last.b,stop.offset)
  l.advance(bus,.3)
  assert.ok(q.bus.atStop&&q.route.close)
  l.advance(returnCoach(q),0)
  l.navigate(goal('base'))
  assert.equal(q.route.path.at(-1).road.id,'garage')
})

test('motorway carriageways and toll ramps warn about the wrong direction without directing a U-turn',()=>{
  for(const [id,key] of [['G3','highway'],['G40south','base'],['leave','base'],['merge','service'],
    ['returnRamp','base'],['qingToll','service'],['binToll','base']]){
    const r=net.get(id),p=r.pose(id==='G3'?goal(key).s:r.length*.5,r.oneWay?0:6.15)
    for(const coach of [false,true]){
      const a=routeTo(net,near(p),p.yaw+Math.PI,goal(coach&&key==='base'?'bus':key),coach)
      assert.ok(a&&!a.close,id)
      assert.match(a.label,/逆向/,id)
      assert.doesNotMatch(a.label,/掉头/,id)
      const b=routeTo(net,near(p),p.yaw,goal(coach&&key==='base'?'bus':key),coach)
      assert.ok(b&&!b.label.includes('逆向'),id)
    }
  }
})

test('the opposite carriageway cannot reach a marker through the central barrier',()=>{
  for(const key of ['highway','far']){
    const marker=goal(key),road=net.get(marker.roadId)
    for(const ds of [0,90]){
      const p=road.pose(marker.s+ds,-2.4)
      assert.ok(!routeTo(net,near(p),p.yaw+Math.PI,marker),key)
    }
    const right=road.pose(marker.s,2.4)
    assert.ok(routeTo(net,near(right),right.yaw,marker).close)
  }
})

test('a missed eastbound exit still routes forward to the next ramp, then around the loop',()=>{
  for(const id of ['G40south','G3south']){
    const main=net.get(id),{end,branch}=main.taper
    for(const ds of [-3,3]){
      const p=main.pose(end+ds,6.15)
      const route=routeTo(net,near(p),p.yaw,goal('base'))
      assert.ok(route&&!route.behind)
      assert.equal(route.path[1].road.id,ds<0?branch.id:id==='G40south'?'returnRamp':'G3')
      assert.equal(route.path.at(-1).road.id,'garage')
    }
  }
})

test('directions inside each exit taper announce the branch now rather than at the end of the merge',()=>{
  for(const [id,key] of [['G3park','service'],['G40bay','emergency'],['G40south','base'],['G3south','base']]){
    const r=net.get(id)
    for(const s of [2,r.taper.end*.5,r.taper.end-3]){
      const p=r.pose(s,6.15)
      const route=routeTo(net,near(p),p.yaw,goal(key))
      assert.equal(route.label,'靠右驶出 · '+r.taper.branch.name,id)
    }
  }
})

test('a car already turning into a side street is guided along that street while the axle is still in the junction',()=>{
  for(const id of ['mews','mall','campus','depot','forecourt','parkLot','mallLot','homesLot']){
    const r=net.get(id),target=goal(id)
    for(const s of [1.8,6,15]){
      const p=r.pose(s,r.oneWay?1.2:1.55),info=near(p)
      const route=routeTo(net,info,p.yaw,target)
      assert.ok(route&&!route.behind,id)
      assert.deepEqual(route.path.map(e=>e.road.id),[id],id)
      assert.ok(Math.abs(route.total-(target.s-s))<.1,id)
    }
  }
  const main=net.get('arcade'),cross=main.crossings[0]
  const missed=main.pose(cross.s+1.55,0)
  const loop=routeTo(net,near(missed),missed.yaw,goal('mews'))
  assert.deepEqual(loop.path.map(e=>e.road.id),['arcade','hutong','arcade','mews'])
})

test('one-way streets never mark a wrong-way approach as arrived or advise a U-turn',()=>{
  for(const id of ['arcade','forecourt']){
    const r=net.get(id),target=goal(id)
    for(const ds of [-20,-5,0,7,22]){
      const p=r.pose(target.s+ds,0)
      const route=routeTo(net,near(p),p.yaw+Math.PI,target)
      assert.ok(route&&!route.close,id)
      assert.match(route.label,/逆向/)
      assert.ok(route.path.every(e=>!e.road.oneWay||e.sign===1))
    }
  }
})

test('passing a waypoint at the same station but out of range keeps it active until arrival',()=>{
  const l=start(),v=createState(l,car),q=l.session
  const site=l.net.express.sites.find(x=>x.key==='service')
  l.advance(v,0)
  const opposite=(id,s,offset)=>{
    const p=l.net.get(id).pose(s,offset)
    p.yaw+=Math.PI
    return p
  }
  for(const [key,pose] of [
    ['school',opposite('school',goal('school').s+9.5,-5.6)],
    ['service',site.world(24,0)],['fuel',site.world(32,90)],
    ['arcade',opposite('arcade',goal('arcade').s,0)],
    ['far',opposite('G40south',goal('far').s,-6.15)]
  ]){
    v.pose=pose
    l.advance(v,.3)
    l.navigate(goal(key),[goal('bridge'),goal('base')])
    l.advance(v,.3)
    assert.equal(q.destination.key,key)
    assert.ok(!q.route?.close)
    assert.deepEqual(q.remaining.map(p=>p.key),['bridge','base'])
    v.pose=goal(key)
    l.advance(v,.3)
    assert.equal(q.destination.key,'bridge')
    assert.deepEqual(q.remaining.map(p=>p.key),['base'])
    assert.ok(q.route)
  }
})
