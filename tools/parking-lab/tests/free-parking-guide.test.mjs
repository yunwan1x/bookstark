import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState,shiftGear} from '../src/physics/motor.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {bayClearance,parkingHint,garageHint} from '../src/scenes/free/parking-guide.js'
import {signalHint,stopPaint} from '../src/scenes/free/street-events.js'
import {lightTime} from '../src/scenes/free/traffic-path.js'
import {parkingZones} from '../src/physics/parking-zones.js'
import {parkingSonar} from '../src/physics/parking-sonar.js'
import {takeCoach,returnCoach} from '../src/scenes/free/bus-duty.js'
import {routeTo} from '../src/scenes/free/navigation.js'

const car=driverCars[0],layout=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:7})})
const {net,session}=layout
const spaces=net.bays.filter(s=>s.reserved)
const goal=slot=>net.places.find(p=>p.roadId===slot.road.id)
const near=p=>net.nearest(p.x,p.z,p.y)
const shift=(p,x,z,a=0)=>({...p,x:p.x+x*Math.cos(p.yaw)+z*Math.sin(p.yaw),
  z:p.z+x*Math.sin(p.yaw)-z*Math.cos(p.yaw),yaw:p.yaw+a})

test('五处预留空位与地图标记重合，三个地面停车场都沿当前方向驶出',()=>{
  assert.equal(spaces.length,5)
  for(const slot of spaces){
    const p=goal(slot),r=slot.road
    assert.equal(slot.busy,false)
    assert.equal(p.bay,slot.key)
    assert.equal(p.s,slot.s)
    assert.ok(Math.hypot(p.x-slot.x,p.z-slot.z)<1e-5)
    assert.equal(near(p).road,r)
    if(!r.lot)continue
    assert.equal(slot.number,12)
    for(const side of [-1,1]){
      const q=r.pose(p.s-33*side,side*1.6)
      const rt=routeTo(net,near(q),q.yaw+(side<0?Math.PI:0),p)
      assert.equal(rt.path[0].b,slot.s)
      const leave=routeTo(net,near(p),q.yaw+(side<0?Math.PI:0),net.places.find(t=>t.key==='base'))
      assert.equal(leave.path[0].sign,side)
    }
  }
})
test('正向和倒向都按车身四角判入位，压线、半入位和大角度斜停不能误报',()=>{
  for(const c of driverCars)for(const slot of spaces)for(const a of [0,Math.PI]){
    const query=(x,z,yaw=0)=>bayClearance(slot,shift(slot,x,z,a+yaw),c)
    const side=(slot.w-c.w)/2-.055,end=(slot.l-c.l)/2-.055
    assert.ok(query(0,0).inside)
    for(const sign of [-1,1]){
      assert.ok(query(sign*(side-.001),sign*(end-.001)).inside)
      assert.ok(!query(sign*(side+.001),0).inside)
      assert.ok(!query(0,sign*(end+.001)).inside)
      assert.ok(!query(0,0,sign*Math.PI/7).inside)
    }
  }
})
test('实车提示从驶入方向切换到驾驶员选中的车位，直到静止并挂 P',()=>{
  const slot=spaces.find(s=>s.road.id==='mallLot'),r=slot.road
  const v=createState(layout,car)
  v.pose=r.pose(slot.s-30,1.7)
  layout.advance(v,0)
  layout.navigate(goal(slot))
  assert.match(parkingHint(session),/右前方 30 米 · A1 · 12 号位/)
  function show(p,v0=0,gear='R'){
    v.pose=p;v.v=v0;v.gear=gear;layout.advance(v,.04)
    return parkingHint(session)
  }
  assert.match(show(shift(slot,0,0,.38)),/未对齐/)
  assert.match(show(shift(slot,0,1)),/超出/)
  assert.match(show(shift(slot,.6,0)),/侧面越线/)
  assert.match(show(shift(slot,0,0),-.5),/已入线/)
  assert.match(show(shift(slot,0,0)),/挂 P/)
  assert.match(show(shift(slot,0,0),0,'P'),/12 号位 · 已停妥/)
  const open=r.parking.find(k=>!k.busy&&k!==slot)
  assert.match(show(shift(open,0,0),0,'P'),new RegExp(open.number+' 号位 · 已停妥'))
  assert.equal(parkingHint({...session,bus:{}}),'')
})
test('按前保险杠到线边测距，只提示当前车道朝向的实际红黄信号',()=>{
  for(const dir of [-1,1]){
    const l=session.traffic.lights.find(l=>l.key==='schoolSide'&&l.road.id==='school'&&l.stopBars[0].dir===dir)
    const bar=l.stopBars[0]
    for(const c of driverCars){
      function hint(d,gear='D',side=1){
        const p=l.road.pose(bar.s-dir*(c.l/2+.18+d),dir*side*1.85)
        if(dir<0)p.yaw+=Math.PI
        return signalHint({traffic:session.traffic,info:near(p),vehicle:{pose:p,v:0,gear},car:c})
      }
      lightTime(l,l.greenEnd+4-l.phase)
      assert.match(hint(1.2),/红灯 · 距线 1.2 米/)
      assert.match(hint(-.13),/压线/)
      assert.equal(hint(-3),'')
      assert.equal(hint(2,'R'),'')
      assert.equal(hint(2,'D',-1),'')
      lightTime(l,l.greenEnd+1-l.phase)
      assert.match(hint(.2),/黄灯/)
      lightTime(l,1-l.phase)
      assert.equal(hint(.2),'')
    }
  }
})

test('转角存档按真实车轮恢复，初始间隙与读取时的前轮截面一致',async()=>{
  const {nearest}=await import('../src/physics/motor.js')
  const c=driverCars.find(c=>c.id==='su7')
  const pose={x:731.5125,z:-1371.6536427265023,yaw:4.772388980384689,y:0}
  const saved={seed:7,survey:2,pose,wheel:-432}
  const l=freeLayout(c,false,[],{getItem:()=>JSON.stringify(saved)})
  assert.ok(l.session.restored)
  const v=createState(l,c)
  assert.equal(v.wheel,-432)
  assert.equal(v.pose.x,pose.x)
  assert.equal(v.pose.z,pose.z)
  assert.equal(nearest(v.pose,l,c),0)
  assert.ok(v.gap>.06)
  assert.equal(nearest(v.pose,l,c,null,v.wheel),v.gap)
})

test('收费站单向出口的左、中、右都能看见全幅红灯停车线，导流区没有虚构距离',()=>{
  const lights=session.traffic.lights
  for(const l of lights){
    for(const bar of l.stopBars){
      const {head,spans}=stopPaint(l.road,bar,l.width)
      assert.ok(spans.some(([a,b])=>head>a&&head<b),l.road.id)
    }
  }
  for(const [id,key,time,offsets,closed] of [
    ['binToll','hubEast',0,[-1.6,0,1.6]],['school','jade',16,[-1.875],-5.625],['south','hubEast',16,[5.625],1.875]
  ]){
    const light=lights.find(l=>l.key===key&&l.road.id===id),bar=light.stopBars[0]
    const {road,width}=light,{dir}=bar
    if(id==='binToll')assert.deepEqual(stopPaint(road,bar,width),{head:0,spans:[[-3.4,3.4]]})
    lightTime(light,time)
    const show=x=>{
      const p=road.pose(bar.s-dir*5,x)
      if(dir<0)p.yaw+=Math.PI
      return signalHint({info:near(p),traffic:{lights},vehicle:{pose:p,v:0,gear:'D'},car})
    }
    for(const offset of offsets)assert.equal(show(offset),'红灯 · 距线 2.3 米')
    if(closed!=null)assert.equal(show(closed),'红灯 · 注意导流区')
  }
})

test('回库看 026 四角和停稳状态，车心靠近但越线不能报到位',()=>{
  for(const c of driverCars){
    const show=(dx,yaw=0,gear='P',v=0,home=true)=>{
      const vehicle={pose:{x:dx,z:6.15,yaw},v,gear}
      return garageHint({vehicle,car:c,destination:home?{key:'base'}:null},layout.target)
    }
    assert.match(show(0),/已回到 026/)
    assert.match(show(0,Math.PI),/已回到 026/)
    assert.match(show(.74),/未完全入线/)
    assert.match(show(0,.48),/未完全入线/)
    assert.match(show(0,0,'R'),/停稳挂 P/)
    assert.doesNotMatch(show(0,0,'P',.11),/已回到/)
    assert.match(show(0,0,'P',0,false),/挂 D/)
    assert.match(show(0,Math.PI,"P",0,false),/R 挂倒挡/)
    assert.match(show(0,Math.PI,"R",-.1,false),/倒车出位/)
  }
})

test('读档按实际轮廓腾位，老街、小区和公园的临近参照车保留',()=>{
  const restore=({x,y,z,yaw})=>freeLayout(car,false,[],{
    getItem:()=>JSON.stringify({seed:7,survey:2,pose:{x,y,z,yaw}})})
  const initial=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:7})}).net
  const changed=q=>q.net.bays.filter((b,i)=>b.busy!==initial.bays[i].busy).map(b=>b.key)
  for(const id of ['shops','homesLot','parkLot']){
    const b=spaces.find(s=>s.road.id===id)
    const q=restore(id==='shops'?b.road.pose(b.s-4,1.7):b)
    assert.equal(q.session.restored,true)
    assert.deepEqual(changed(q),[])
    if(id==='shops')assert.ok(q.net.bays.find(s=>s.key==='shops-1-8').busy)
  }
  // Traffic can re-occupy an originally empty bay before the next load.
  const busy=initial.bays.find(b=>b.road.id==='parkLot'&&b.number===11)
  assert.equal(busy.busy,true)
  const q=restore(busy)
  assert.equal(q.session.restored,true)
  assert.deepEqual(changed(q),[busy.key])
})

test('导航老街时停入另一处可用路侧车位，报告实际入位并保留预留目的地',()=>{
  const spot=net.bays.find(b=>b.key==='shops-1-5')
  const reserved=spaces.find(b=>b.road===spot.road),destination=goal(reserved)
  assert.ok(!spot.busy&&!spot.reserved)
  const vehicle={pose:spot,gear:'P',v:0}
  assert.match(parkingHint({info:near(spot),vehicle,car,destination}),/路侧车位 · 已停妥/)
  assert.equal(destination.bay,reserved.key)
})

test('驶离 026 后通道内按路线直行，未设目的地时也不再指向右侧车位',()=>{
  const destination=goal(spaces.find(b=>b.road.id==='shops'))
  for(const x of [5,17,22]){
    const pose={x,z:1.45,y:layout.start.y,yaw:Math.PI/2}
    const vehicle={pose,gear:'D',v:1},route=routeTo(net,near(pose),pose.yaw,destination)
    assert.match(route.label,/直行/)
    assert.equal(garageHint({vehicle,car,destination,route},layout.target),route.label)
    assert.match(garageHint({vehicle,car},layout.target),/直行/)
  }
})

test('弯道路侧位按两端标线的实际方向判定前后越线，倒向停车结果一致',()=>{
  const bay=net.bays.find(b=>b.key==='village-1-1')
  const c=driverCars.find(v=>v.id==='su7')
  // With straight end lines there would be 7 cm left at the bumper.
  // At this point the inside of the curve shortens the space substantially.
  for(const direction of [1,-1])for(const heading of [0,Math.PI]){
    const p=shift(bay,0,direction*((bay.l-c.l)/2-.07),heading)
    const mark=bay.road.pose(bay.s+direction*bay.l/2,(bay.road.width+bay.w)/2)
    const corners=[]
    for(const u of [-c.w/2,c.w/2])for(const v of [-c.l/2,c.l/2]){
      const corner=shift(p,u,v)
      const d=(corner.x-mark.x)*Math.sin(mark.yaw)-(corner.z-mark.z)*Math.cos(mark.yaw)
      corners.push(d*direction)
    }
    const beyond=Math.max(...corners)
    assert.ok(beyond>.3)
    const result=bayClearance(bay,p,c)
    assert.ok(!result.inside&&Math.abs(result.end+beyond+.055)<1e-7)
    const open={...bay,busy:false}
    const info={road:{parking:[open]}}
    assert.match(parkingHint({info,car:c,vehicle:{pose:p,gear:'P',v:0}}),/车身超出/)
    assert.ok(bayClearance(bay,shift(bay,0,0,heading),c).inside)
  }
})

test('自动驻车不执行动力步时，后方出库车和前方行人仍会触发雷达，走远后消除提示',()=>{
  const c=driverCars.find(v=>v.id==='su7')
  for(const gear of ['D','R']){
    const l=freeLayout(c,false,[],{getItem:()=>JSON.stringify({seed:7})})
    const v=createState(l,c),front=gear==='D'
    const {from}=l.session.traffic.lot
    v.pose=front?l.net.get('school').pose(225-c.l/2-1.5,1.85):from.road.pose(from.s+16,1.25)
    l.advance(v,0)
    shiftGear(v,gear,false,true)
    const zones=parkingZones(),sonar=parkingSonar()
    assert.equal(zones(v,l,c),null)
    assert.equal(sonar(v,l,c),Infinity)
    for(let i=1;i<=(front?180:240);i++){
      l.advance(v,.05)
      assert.ok(v.hold&&!v.v)
      const hit=zones(v,l,c)
      if(hit)assert.equal(hit.distance,sonar(v,l,c))
    }
    const reading=zones(v,l,c)
    assert.equal(reading.label,front?'前方':'后方')
    assert.ok(Math.abs(reading.distance-(front?.666:1.12))<.015)
    if(front){
      for(let i=0;i<130;i++)l.advance(v,.05)
      assert.equal(zones(v,l,c),null)
      assert.equal(sonar(v,l,c),Infinity)
    }
  }
})
