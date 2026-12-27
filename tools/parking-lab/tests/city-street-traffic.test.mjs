import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {createCity} from '../src/scenes/city/city-sim.js'
import {start,step,actorState,pickupDuration} from '../src/scenes/city/drive.js'
import {cycleSignals,opens,lightTime,throughTime,phaseTime,centreLine,cornerLine} from '../src/scenes/city/platoon.js'
import {vehicleStream} from '../src/scenes/city/flow.js'
import {refuge,pose,edge,kerbHeight} from '../src/scenes/city/route.js'
import {fleet} from '../src/vehicles/fleet.js'

test('the pedestrian looks, backs away from a fast approach, then crosses to the refuge',()=>{
  const cross=fast=>{
    const q=Object.assign(start(0,!fast),{s:771,v:fast?15:4.4,gas:fast})
    let backsUp=false,last=actorState(q).person,island=false
    for(let i=0;i<1100&&q.s<817;i++){
      step(q)
      const {person,walk,watch,retreat}=actorState(q)
      assert.ok(Math.abs(person-last)<.028)
      if(retreat>.5&&person>last)backsUp=true
      if(q.starts.pedStep==null)assert.ok(person>edge(refuge.s)+.35)
      if(person===refuge.x&&walk===0&&watch<0)island=true
      if(q.s>=801.5)assert.ok(person<=refuge.x)
      last=person
    }
    assert.equal(backsUp,fast)
    assert.ok(island&&q.s>812)
    if(fast)assert.ok(q.starts.pedStep>q.starts.pedSafe+.37)
    return q.starts.pedStep
  }
  assert.ok(cross(true)>cross(false)+.4)
  assert.equal(actorState(Object.assign(start(2),{s:782})).person,null)
  const pickup=vehicleStream(Object.assign(start(),{s:710})).find(v=>v.schoolPickup)
  assert.ok(pickup.parked&&pickup.brake&&pickup.offset-pickup.w/2>5.46)
  assert.ok(pickup.offset+pickup.w/2<edge(pickup.s)-.3)
})

test('a creeping car can miss the next green, a committed car can still clear the junction',()=>{
  for(const [key,stop] of [['queue',1330],['centre',1826],['home',6014]]){
    const q=start()
    q.starts[key]=10
    q.t=10+lightTime(q,key)+throughTime(q,key)+.1
    q.s=stop-5;q.v=9
    cycleSignals(q)
    assert.ok(opens(q,key))
    q.s=stop-40;q.v=.7
    cycleSignals(q)
    assert.equal(q.rounds[key].n,1)
    assert.ok(!opens(q,key))
  }
})

test('the demonstration pauses to look at the stop sign even after cross traffic clears',()=>{
  const q=start(0,true)
  let seconds=0
  while(q.s<512&&q.t<120){
    step(q)
    if(q.s>506&&q.s<511.6&&!q.v)seconds+=1/60
  }
  assert.ok(seconds>=1.3&&seconds<3)
  assert.ok(q.s>=512&&q.stopped&&!actorState(q).stopWait)
})

test('traffic held at the zebra waits through the next red without rewinding departing cars',()=>{
  for(const [key,line,l] of [['centre',centreLine,7.2],['home',cornerLine,0]]){
    const q=Object.assign(start(),{s:line-42})
    const person={s:line+3.8,l}
    const cars=key==='home'?q.homeCars:q.platoon
    const row=key==='home'?cars:cars.filter(c=>c.lane===2)
    let secondRed=false
    for(let i=0;i<12000;i++){
      const before=new Map(cars.map(c=>[c.id,c.s]))
      const released=q.rounds[key]&&phaseTime(q,key)>2
      step(q,1/60,true,released?null:person)
      for(const c of cars)assert.ok(c.s>=(before.get(c.id)??0),key+' '+c.id)
      if(!released||!opens(q,key)){
        if(released)secondRed=true
        assert.ok(row.every(c=>c.s<=line),key)
      }
      if(secondRed&&row.every(c=>c.s>line))break
    }
    assert.ok(secondRed&&opens(q,key)&&row.every(c=>c.s>line))
  }
})

function checkStreet(q){
  const cars=vehicleStream(q)
  const resident=cars.find(v=>v.resident),taxi=cars.find(v=>v.taxi)
  if(resident){
    if(q.starts.residentJoin==null){
      assert.ok(resident.offset-resident.l/2>edge(5850)+.42)
      assert.equal(resident.signal,1)
    }else{
      assert.ok(q.s-resident.s>=7.67)
      assert.ok(Math.abs(q.tail-resident.s)>=7.67)
    }
  }
  if(!taxi)return
  const angle=taxi.yaw-pose(taxi.s).yaw,c=Math.cos(angle),d=Math.sin(angle)
  for(const i of [-1,1])for(const j of [-1,1]){
    const s=taxi.s+i*c*taxi.l/2-j*d*taxi.w/2
    const x=taxi.offset+i*d*taxi.l/2+j*c*taxi.w/2
    assert.ok(x<=edge(s)-.32,'taxi clearance at '+taxi.s)
  }
  if(taxi.s>6193&&taxi.s<6239)assert.equal(taxi.signal,1)
  if(taxi.parked)assert.ok(taxi.v===0&&taxi.brake&&taxi.offset>3.5)
  if(q.starts.taxiLeave!=null){
    assert.ok(q.starts.taxiLeave-q.starts.taxiStop>=13)
    if(taxi.s<6261)assert.equal(taxi.signal,-1)
    assert.ok(Math.min(q.resident.s,q.tail,q.s)-taxi.s>=7.67)
  }
}

test('the resident yields to short gaps and the taxi returns behind the entire traffic stream',()=>{
  const joined=new Set()
  for(const seed of [0,31]){
    const q=start(seed,true)
    let observed=false,stop=false,left=false
    for(let i=0;i<51000&&!q.finish;i++){
      step(q)
      if(q.s<5750||i%6)continue
      checkStreet(q)
      if(q.starts.residentLook!=null&&q.starts.residentJoin==null&&q.resident.v===0)observed=true
      if(q.starts.taxiStop!=null&&q.starts.taxiLeave==null)stop=true
      if(q.starts.taxiLeave!=null&&q.homeCars.at(-1).s>6262)left=true
    }
    joined.add(q.resident.aheadOfTail)
    assert.ok(q.finish&&observed&&stop&&left)
    assert.ok(q.parked>=pickupDuration(q)&&q.parked>=3.8)
  }
  assert.deepEqual(joined,new Set([true,false]))
  assert.ok(pickupDuration({s:6388})>10)
})

test('retry restores a moving resident and a parked taxi without retaining later decisions',()=>{
  const sim=createCity(fleet[0])
  const visit=to=>{
    sim.setMode('auto')
    while(sim.city.s<to&&sim.time<880)sim.tick(.5)
    assert.ok(sim.city.s>=to)
  }
  const snapshot=()=>[sim.city.resident,sim.city.homeCars.at(-1),sim.city.starts]
  for(const [position,after] of [[5900,5885],[6314,6350]]){
    visit(after)
    sim.retry({s:position})
    const saved=structuredClone(snapshot())
    if(position===5900)assert.ok(saved[0].v>0&&saved[2].residentJoin==null)
    else assert.ok(saved[2].taxiStop!=null&&saved[2].taxiLeave==null)
    visit(after)
    sim.retry({s:position})
    assert.deepEqual(snapshot(),saved)
  }
})

{
  const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
  const hooks=registerHooks({resolve(id,ctx,next){
    const result=next(id==='three'?vendor:id,ctx)
    if(id==='three'||ctx.parentURL===vendor)result.format='module'
    return result
  }})
  const T=await import('three')
  const {taxiSign}=await import('../src/scenes/city/taxi-sign.js')
  const {streetLot}=await import('../src/scenes/city/building-plan.js')
  const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
  const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
  const {taxiDoor}=await import('../src/scenes/city/taxi-door.js')
  const {unpack}=await import('../src/vehicles/mod-mesh.js')
  hooks.deregister()
  test('only the four separate B17 door pieces rotate and the shared vehicle mesh stays intact',()=>{
    const body=new T.Group(),stock=unpack(fleet.find(c=>c.id==='b17'))
    const before=stock.attributes.position.array.slice()
    body.add(new T.Mesh(stock))
    const door=taxiDoor(body),active=body.children[0].geometry
    const {position:p,surface}=active.attributes
    door.update(1.055)
    const count=new Map(),moved=new Set()
    for(let i=0;i<p.count;i++){
      if(p.getX(i)===before[3*i])continue
      moved.add(i)
      const kind=surface.getX(i)
      count.set(kind,(count.get(kind)||0)+1)
      assert.ok(p.getY(i)>.25&&p.getY(i)<1.43)
    }
    assert.deepEqual(Object.fromEntries(count),{1:375,2:39,7:214})
    for(let i=0;i<active.index.count;i+=3){
      const n=[0,1,2].filter(k=>moved.has(active.index.getX(i+k))).length
      assert.ok(n===0||n===3)
    }
    assert.deepEqual(stock.attributes.position.array,before)
    door.update(0)
    assert.deepEqual(p.array,before)
    door.dispose()
    assert.equal(body.children.length,1)
    assert.equal(body.children[0].geometry,stock)
    stock.dispose()
  })
  test('a passing driver can still see the complete open rear door in the mirror',t=>{
    const traffic=makeHighwayTraffic()
    t.after(()=>traffic.userData.dispose())
    const q=Object.assign(start(),{s:6274,t:28})
    q.starts.taxiStop=25
    const cab=q.homeCars.at(-1)
    Object.assign(cab,{s:6240,offset:3.51,v:0})
    const draw=()=>{
      const taxi=vehicleStream(q).find(v=>v.taxi)
      traffic.userData.update({city:q,ego:pose(q.s),time:q.t,traffic:[taxi]})
      return taxi
    }
    assert.ok(draw().rearDoor>1)
    const trim=traffic.getObjectByName('Taxi door lining')
    assert.ok(trim.visible&&trim.rotation.y>1)
    q.t=30
    assert.ok(draw().fare)
    assert.equal(trim.visible,false)
    q.s=6302
    assert.equal(draw().rearDoor,0)
    assert.equal(traffic.getObjectByName('Taxi door lining'),undefined)
  })
  test('front and rear wheels meet the driveway while the player slows to watch the merge',t=>{
    const bytes=readFileSync(new URL('../mods/golf.bin',import.meta.url))
    registerMesh('golf',Uint8Array.from(bytes).buffer)
    const traffic=makeHighwayTraffic(),q=Object.assign(start(0,true),{s:5775,v:10,tail:5560})
    t.after(()=>traffic.userData.dispose())
    const base=pose(5850),cos=Math.cos(base.yaw),sin=Math.sin(base.yaw)
    const apron=streetLot(5850,1).setback+.13-.72
    const car=fleet.find(c=>c.id==='golf')
    let climb=0,passed=false
    for(let frame=0;frame<1080;frame++){
      if(q.s>5858){q.auto=false;q.brake=true}
      step(q)
      const v=vehicleStream(q).find(v=>v.resident)
      if(!frame){
        assert.equal(v.crossing,false)
        assert.ok(v.detailRange>Math.hypot(v.s-q.s,v.offset-q.off)+6)
      }
      if(v.crossing)continue
      traffic.userData.update({city:q,ego:pose(q.s),time:q.t,traffic:[v]})
      const body=traffic.getObjectByName('Highway car 600')
      body.updateMatrixWorld(true)
      if(!v.wheelOffsets)passed=true
      else climb=Math.max(climb,...v.wheelOffsets)
      for(const name of ['left','right','rearLeft','rearRight']){
        const contact=body.userData[name].position.clone()
        contact.y-=car.tireRadius
        contact.applyMatrix4(body.matrixWorld)
        const dx=contact.x-base.x,dz=contact.z-base.z
        const x=cos*dx+sin*dz,s=5850+sin*dx-cos*dz
        const road=pose(s).y
        const ground=x>apron?Math.max(base.y+.16,x<7.64?road+.154:0):
          road+(x<=edge(s)?0:kerbHeight(x-edge(s)))
        assert.ok(Math.abs(contact.y-ground)<.019,'wheel '+name+' at '+s)
      }
      if(passed)break
    }
    assert.ok(climb>.025&&passed)
  })
  test('one taxi sign follows the body through a camera origin shift and rewind',t=>{
    const parent=new T.Group(),draw=taxiSign(parent)
    globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
    t.after(()=>{delete globalThis.document})
    const sim={origin:{x:30,y:3,z:150},traffic:[]}
    draw(sim)
    assert.equal(parent.children.length,0)
    sim.traffic=[{taxi:true,x:1,y:2,z:3,gradeAngle:.07,yaw:.38,bankAngle:.02}]
    draw(sim)
    const sign=parent.children[0]
    assert.deepEqual(sign.position.toArray(),[31,5,153])
    assert.equal(sign.rotation.y,-.38)
    assert.ok(sign.geometry.index.count<400)
    sim.origin.x=510
    draw(sim)
    assert.equal(sign.position.x,511)
    draw({...sim,traffic:[]})
    assert.equal(sign.visible,false)
    draw(sim)
    assert.equal(sign.visible,true)
    assert.equal(parent.children.length,1)
    draw.dispose();assert.equal(parent.children.length,0)
  })
}
