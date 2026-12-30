import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {createState,nearest,shiftGear,step,sweep} from '../src/physics/motor.js'
import {advance,clearance,corners} from '../src/physics/physics.js'
import {zoneReading} from '../src/physics/parking-zones.js'
import {sonarDistance} from '../src/physics/parking-sonar.js'
import {heavySpec} from '../src/vehicles/heavy-spec.js'
import {wheelLoad} from '../src/physics/tire-load.js'
import {drawStop} from '../src/scenes/free/wheel-stop.js'

const load=(car,save)=>freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:7,survey:2,...save})})
const layout=load(driverCars[0]),lots=layout.net.bays.filter(b=>b.road.lot)
const reserved=lots.filter(b=>b.reserved)
const pose=(b,sign)=>({x:b.x,y:b.y,z:b.z,yaw:b.yaw+(sign>0?Math.PI:0)})

test('the stop crown sets first contact, with inset bolts and reflectors on both slopes',()=>{
  for(const {stop} of reserved){
    const faces=[]
    const c=Math.cos(stop.yaw),s=Math.sin(stop.yaw)
    const local=([x,y,z])=>[c*(x-stop.x)+s*(z-stop.z),y-stop.y,c*(z-stop.z)-s*(x-stop.x)]
    drawStop({quad:(id,a,b,c,d)=>faces.push({id,pts:[a,b,c,d].map(local)})},stop)
    const points=faces.flatMap(f=>f.pts)
    const metal=faces.filter(f=>f.id==='metal').flatMap(f=>f.pts)
    assert.ok(metal.length&&metal.every(([,y])=>y<stop.h-.004))
    for(const end of [-1,1]){
      assert.ok(faces.some(f=>f.id==='foil'&&f.pts.every(([,y,z])=>y<stop.h&&end*z>stop.l/2)))
      assert.ok(points.some(([,y,z])=>Math.abs(y)<1e-6&&end*z>stop.l/2))
      for(const car of driverCars)for(const rear of [true,false]){
        const {r,hub}=wheelLoad(car,rear)
        const chord=y=>Math.sqrt(r*r-(hub-y)**2)
        const limit=stop.l/2+chord(stop.h)
        // The chord derivative decreases towards the top of the stop.
        // Keeping the entire mesh below its tangent excludes earlier
        // contact even between the ends of a sloping face.
        const slope=(hub-stop.h)/chord(stop.h)
        const reach=points.map(([,y,z])=>end*z+chord(stop.h)+(y-stop.h)*slope)
        assert.ok(Math.abs(Math.max(...reach)-limit)<1e-6)
      }
    }
  }
})

test('every off-street bay has one rubber stop, clear of pedestrians, parked tyres and the aisle',()=>{
  assert.deepEqual(reserved.map(b=>b.road.id).sort(),['homesLot','mallLot','parkLot'])
  assert.equal(lots.length,169)
  for(const b of layout.net.bays){
    if(!b.road.lot){assert.equal(b.stop,undefined);continue}
    assert.ok(layout.contacts(b,[]).includes(b.stop))
    assert.ok(!layout.contacts(b,[],true).includes(b.stop))
    assert.ok(nearest(b.car,layout,b.car,null,0,[b.stop])>0,b.key)
    for(const pt of corners(b.stop)){
      const depth=(pt.z-b.z)*Math.cos(b.yaw)-(pt.x-b.x)*Math.sin(b.yaw)
      assert.ok(depth>1.8&&depth<1.93)
    }
  }
})

test('all 1,014 centred approaches seat on their own stop before the kerb or neighbours',()=>{
  for(const b of lots){
    const obstacles=layout.contacts(b,[]).filter(o=>o!==b.car)
    const street={...layout,obstacles},others=obstacles.filter(o=>o!==b.stop)
    for(const car of driverCars)for(const sign of [1,-1]){
      const hit=sweep(pose(b,sign),street,car,0,sign)
      assert.ok(hit?.obstacle===b.stop&&hit.distance>.02,b.key)
      assert.ok(nearest(hit.pose,street,car,null,0,others)>.03,b.key)
    }
  }
})

for(const car of driverCars)for(const sign of [1,-1]){
  const gear=sign>0?'D':'R',axle=sign>0?'前轮':'后轮'
  test(car.id+' '+gear+' parks on its tyres, holds, then pulls away at all three lots',()=>{
    for(const b of reserved){
      const centre=pose(b,sign),start=advance(centre,car,0,-.35*sign)
      layout.contacts(centre)
      assert.equal(clearance({...centre,w:car.w,l:car.l},b.stop),0)
      assert.ok(nearest(centre,layout,car)>.02)
      const hit=sweep(start,layout,car,0,sign)
      assert.equal(hit.obstacle,b.stop)
      assert.ok(hit.part.endsWith(axle))
      assert.ok(hit.distance>.37&&hit.distance<.66)
      assert.ok(car.l/2+hit.distance-.35<b.l/2-.12)
      const s=createState({...layout,start},car)
      shiftGear(s,gear,false,true)
      s.hold=false
      assert.ok(Math.abs(sonarDistance(s,layout,car)-hit.distance)<1e-6)
      const sounds=[],input={creep:true,physicalContact:true,onImpact:(...args)=>sounds.push(args)}
      for(let i=0;i<48;i++){
        step(s,layout,car,input,.05)
        assert.ok(!s.hit&&!s.rigid)
      }
      assert.equal(s.v,0)
      assert.ok(s.hold&&s.gap>0&&s.gap<1e-5)
      assert.equal(sounds.length,1)
      assert.equal(sounds[0][0],b.stop)
      assert.equal(sounds[0][2],undefined)
      assert.equal(zoneReading(s,layout,car).label,axle+'限位器')
      const seated=s.pose
      for(let i=0;i<5;i++)step(s,layout,car,{...input,gas:.08},.05)
      assert.ok(Math.hypot(s.pose.x-seated.x,s.pose.z-seated.z)<1e-5)
      assert.equal(shiftGear(s,sign>0?'R':'D',false,true),undefined)
      assert.ok(!zoneReading(s,layout,car)?.label.includes('限位器'))
      for(let i=0;i<18;i++)step(s,layout,car,{...input,gas:.15},.05)
      assert.ok(s.v*sign<-.4&&s.gap>.06&&!s.hit)
    }
  })
}

test('a hard square strike reports the tyre and stops without a spurious yaw impulse',()=>{
  const b=reserved[0],car=driverCars[0],start=pose(b,-1)
  layout.contacts(start)
  const s=createState({...layout,start},car),hits=[]
  Object.assign(s,{gear:'R',hold:false,v:-3})
  step(s,layout,car,{physicalContact:true,onImpact:(o,v,hit)=>hits.push({o,v,hit})},.05)
  assert.equal(hits[0].o,b.stop)
  assert.ok(hits[0].v>2.9&&hits[0].hit.part.endsWith('后轮'))
  assert.ok(s.hit&&s.rigid?.still&&s.gap>0)
  assert.ok(Math.abs(s.pose.yaw-start.yaw)<1e-8)
})

test('older saves with tyres inside rubber move only far enough to release them',()=>{
  const b=reserved[0],car=driverCars[0],p=pose(b,-1)
  for(const d of [0,-.18]){
    const old={...advance(p,car,0,d),y:b.y}
    const l=load(car,{pose:old,wheel:127})
    assert.ok(l.session.restored)
    assert.equal(l.session.wheel,127)
    assert.equal(l.start.yaw,old.yaw)
    if(!d)assert.deepEqual(l.start,old)
    else{
      assert.ok(nearest(old,l,car,null,127)===0)
      assert.ok(Math.abs(nearest(l.start,l,car,null,127)-.015)<1e-6)
      assert.ok(Math.hypot(l.start.x-p.x,l.start.z-p.z)<.06)
    }
  }
})

test('the high-floor coach and four-axle truck clear the rubber until an actual tyre arrives',()=>{
  for(const id of ['coach','stake']){
    const car=heavySpec(id),p={x:0,y:0,z:0,yaw:0}
    const stop={...reserved[0].stop,x:car.track/2,yaw:0,z:-car.l/2}
    const l={obstacles:[stop]}
    assert.ok(nearest(p,l,car)>0)
    const hit=sweep(p,l,car,0,car.front)
    assert.ok(hit.part.endsWith('前轮')&&hit.distance>0)
  }
})

test('前轮靠停后同时给油和打方向能退出，转向受限时仍检查完整倒车路径',()=>{
  const b=reserved.find(b=>b.road.id==='mallLot')
  for(const car of driverCars)for(const steering of [-1,1])for(const rubber of [false,true]){
    const start=pose(b,1)
    const street={...layout,start,obstacles:layout.contacts(b,[]).map(o=>o!==b.stop||rubber?o:
      {...o,kind:'kerb',h:.12,w:2.39})}
    const s=createState(street,car),input={creep:true,physicalContact:true}
    shiftGear(s,'D',false,true);s.hold=false
    for(let i=0;i<60;i++)step(s,street,car,input,1/30)
    assert.ok(!s.v&&s.gap>0&&s.gap<1e-5)
    const parked=s.pose
    assert.equal(shiftGear(s,'R',false,true),undefined)
    for(let i=0;i<60;i++){
      step(s,street,car,{...input,gas:1,steering},1/60)
      assert.ok(!s.hit&&s.gap>0&&nearest(s.pose,street,car,null,s.wheel)>0)
    }
    const away=(parked.x-s.pose.x)*Math.sin(parked.yaw)-(parked.z-s.pose.z)*Math.cos(parked.yaw)
    assert.ok(away>.48&&away<.7&&s.v< -1&&s.wheel*steering>230,car.id+' '+away)
  }
})

test('前轮从橡胶止挡器脱开时不能漏过正后方突然出现的障碍',()=>{
  const car=driverCars[0]
  const low={x:0,z:-2,yaw:0,w:1.86,l:.116,h:.107,kind:'wheelStop'}
  const street={freeDrive:true,start:{x:0,z:0,y:0,yaw:0},obstacles:[low]}
  const s=createState(street,car),input={creep:true,physicalContact:true}
  shiftGear(s,'D',false,true);s.hold=false
  step(s,street,car,input,2)
  assert.ok(s.hold&&s.gap<1e-5)
  const z=s.pose.z
  // A tiny gap makes the second obstacle reachable during a constrained
  // steering step. Use the actual swept bumper profile to locate the wall.
  const wall={kind:'wall',x:0,yaw:0,z:z+car.l/2+.21,l:.2,w:4,h:2}
  street.obstacles.push(wall)
  const d=sweep(s.pose,street,car,0,-.5)
  assert.equal(d.obstacle,wall)
  wall.z-=d.distance-.0005
  shiftGear(s,'R',false,true)
  const hits=[]
  step(s,street,car,{...input,steering:1,gas:1,onImpact:o=>hits.push(o)},.15)
  assert.ok(s.hit&&s.gap>0&&s.pose.z>z&&s.pose.z<z+.00051)
  assert.ok(hits.includes(wall))
})
