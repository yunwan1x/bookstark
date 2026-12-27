import {test} from 'node:test'
import assert from 'node:assert/strict'
import {heavySpec} from '../src/vehicles/heavy-spec.js'
import {advance,curvature,angles} from '../src/physics/physics.js'
import {frontTires,rearTires,mirrors,referenceTracks} from '../src/physics/footprint.js'
import {createState,step,shiftGear,nearest,rollBy,rollTwist,sweep} from '../src/physics/motor.js'
import {idleHeavy,changeRange,dieselTorque} from '../src/physics/heavy-drive.js'
import {settleRoad} from '../src/physics/road-contact.js'
import {gateHumps,hump} from '../src/scenes/free/road-features.js'
import {acousticFrame} from '../src/controls/journey-sound.js'

function trial(id,options={},gradeAngle=0){
  const car=heavySpec(id)
  const d={heavy:id,engine:true,air:740,fuel:.6,load:0,passengers:0,front:0,middle:0,
    retarder:0,transmission:1,rpm:600,...options}
  const q={bus:d,car,traffic:{obstacles:[]},air:{},weather:'clear'}
  const l={start:{x:0,z:0,y:0,yaw:0},freeDrive:true,obstacles:[],includeMirrors:true,session:q,
    surface:(x,z)=>({y:-z*Math.tan(gradeAngle),kind:'city',gradeAngle,bankAngle:0})}
  const s=d.state=q.vehicle=createState(l,car)
  const move=(dt,controls={})=>step(s,l,car,{physicalContact:true,...controls},dt)
  const engage=(direction='D')=>assert.equal(shiftGear(s,direction,false,true),undefined)
  return {s,d,l,q,car,engage,move}
}
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' versus '+b)
const full={stake:{load:16},coach:{passengers:45}}
for(const id of ['coach','stake']){
  test(id+' full payload changes launch, fuel demand, steering and braking',()=>{
    const a=trial(id),b=trial(id,full[id])
    const initial=b.d.fuel
    for(const x of [a,b]){
      x.engage();x.move(8,{gas:1})
      assert.ok(x.s.v>4&&x.s.v<17)
      assert.ok(x.d.transmission>1&&x.d.rpm>900)
      assert.ok(x.d.fuel<initial)
    }
    assert.ok(a.s.v>b.s.v)
    assert.equal(b.d.massKg,b.car.tare+b.car.maxPayload)
    for(const x of [a,b]){
      x.s.v=16;x.s.pose.z=0
      x.move(4,{brake:1})
      assert.equal(x.s.v,0)
      assert.ok(x.s.hold&&x.d.brakeTemp>35)
      x.engage('R');x.move(4,{gas:true})
      assert.ok(x.s.v<0&&x.s.v>=-2.5)
    }
    assert.ok(Math.abs(a.s.pose.z)<Math.abs(b.s.pose.z))
    for(const x of [a,b]){
      x.s.v=13;x.s.gear='D';x.s.wheel=160;x.move(.6,{target:160})
      assert.ok(x.s.rollMotion>0)
    }
    assert.ok(b.s.rollMotion>a.s.rollMotion)
  })
  test(id+' torque curve and governor use the whole gearbox, manual selection protects against over-rev',()=>{
    const {d,s,move,engage,car}=trial(id,full[id])
    assert.ok(dieselTorque(id,1450)>dieselTorque(id,650))
    assert.equal(dieselTorque(id,2800),0)
    assert.equal(typeof changeRange(d,1),'string')
    engage()
    const selected=new Set()
    for(let i=0;i<350;i++){
      move(.2,{gas:1});selected.add(d.transmission)
      assert.ok(d.rpm>550&&d.rpm<2400)
    }
    assert.equal(selected.size,car.gears)
    const limit=id==='coach'?100:90
    assert.ok(3.6*s.v>limit-3&&3.6*s.v<=limit)
    d.manual=true
    assert.equal(typeof changeRange(d,1),'string')
    assert.equal(changeRange(d,-1),undefined)
    while(changeRange(d,-1)===undefined){}
    assert.ok(d.transmission>1)
    const n=d.transmission
    move(10,{gas:.1})
    assert.equal(d.transmission,n)
    move(16,{brake:true})
    assert.equal(s.v,0)
    engage('R')
    assert.equal(typeof changeRange(d,-1),'string')
  })
  test(id+' actual pedal strokes use air, the parking brake holds during leaks and walking refills the tank once',()=>{
    const {d,s,engage,move}=trial(id)
    move(.1,{brake:true});assert.equal(d.air,720)
    move(.2,{brake:true});assert.equal(d.air,720)
    move(.02);assert.ok(d.exhaust>0)
    move(.1,{brake:true});assert.equal(d.air,700)
    move(.02);d.air=630
    move(.2)
    const charged=d.air,fuel=d.fuel
    assert.ok(charged>630)
    idleHeavy(d,.2);near(d.air,charged);near(d.fuel,fuel)
    d.walking=true;idleHeavy(d,10)
    assert.ok(d.air>=830&&d.air<=840)
    assert.ok(d.fuel<fuel)
    d.walking=false;d.fault='air';idleHeavy(d,16)
    assert.ok(d.air<480)
    engage();move(1,{gas:true})
    assert.equal(s.v,0)
    d.fault='';idleHeavy(d,40)
    move(1,{gas:true});assert.ok(s.v>0)
    d.air=390;move(2,{gas:true})
    assert.equal(s.v,0)
  })
  test(id+' the engine, doors and boarding interlocks hold, and a damaged tyre restricts road speed',()=>{
    const {d,s,move,engage}=trial(id)
    engage()
    for(const patch of [{fuel:0},{front:1},{middleOpen:true},{walking:true},{luggageOpen:true},
      {operation:{name:'repair'}},{fault:'engine'},{engine:false}]){
      Object.assign(d,{engine:true,fuel:.5,front:0,middleOpen:false,walking:false,luggageOpen:false,operation:null,fault:''},patch)
      move(.5,{gas:true,creep:true})
      assert.equal(s.v,0)
    }
    d.engine=true;d.fault='tyre';move(12,{gas:1})
    assert.ok(s.v>4&&s.v<=5)
  })
  test(id+' failed hill start rolls backwards, full torque pulls forward and brake holds the slope',()=>{
    const {engage,s,move}=trial(id,full[id],.105)
    engage();move(.6,{gas:.15})
    assert.equal(s.v,0)
    move(.5,{gas:.15})
    assert.ok(s.v<0)
    move(.8,{brake:true})
    assert.equal(s.v,0);assert.ok(s.hold)
    move(.4,{});assert.equal(s.v,0)
    move(2,{gas:1});assert.ok(s.v>.65)
  })
  test(id+' retarder slows a descent without service heat and overheated brakes lose stopping power',()=>{
    const sample=(brake,retarder,brakeTemp=30)=>{
      const x=trial(id,{...full[id],retarder,brakeTemp,transmission:heavySpec(id).gears},-.055)
      x.engage();x.s.v=21;x.move(2,{brake})
      return x
    }
    const idle=sample(0,0),retard=sample(0,3)
    assert.ok(retard.s.v<idle.s.v-1)
    assert.ok(retard.d.brakeTemp<=30&&retard.d.air===740)
    const service=sample(.55,0),hot=sample(.55,0,530)
    assert.ok(service.d.brakeTemp>35)
    assert.ok(hot.s.v>service.s.v+1)
    const h=hot.d.brakeTemp
    hot.d.engine=false;idleHeavy(hot.d,60)
    assert.ok(hot.d.brakeTemp<h)
  })
  test(id+' six-cylinder firing frequency follows the crankshaft, valve release and retarder are independently audible',()=>{
    const {d,q,s,move,engage}=trial(id)
    move(.1)
    const idle=acousticFrame(null,q)
    assert.equal(idle.engineHz,d.rpm/20);assert.ok(idle.fires>0)
    engage();move(6,{gas:true});assert.ok(acousticFrame(null,q).engineHz>idle.engineHz)
    move(.1,{brake:true});d.retarder=2;move(.05)
    const a=acousticFrame(null,q)
    assert.ok(a.retarder>0&&a.airBrake>0&&s.v>0&&a.motor===0)
    d.engine=false
    assert.equal(acousticFrame(null,q).fires,0)
  })
  test(id+' real mirror footprint clears low posts and strikes tall ones',()=>{
    const {s,l,car}=trial(id)
    const mirror=mirrors(s.pose,car)[1]
    const post={x:mirror.x,z:mirror.z,w:.03,l:.065,h:1,yaw:0}
    l.obstacles=[post]
    assert.ok(nearest(s.pose,l,car)>.04)
    post.h=3.5
    assert.equal(nearest(s.pose,l,car),0)
  })
  test(id+' turning sweeps the opposite rear corner beyond the straight clearance envelope',()=>{
    const {s,l,car}=trial(id)
    l.obstacles=[{x:-1.48,z:4.85,w:.08,l:.08,h:.7,yaw:0}]
    assert.equal(sweep(s.pose,l,car,0,4),null)
    const hit=sweep(s.pose,l,car,car.lock,4)
    assert.ok(hit.distance>0&&hit.distance<1)
    assert.equal(hit.part,'左后角')
  })
  test(id+' pressure builds over several frames and an undercharged tank lengthens the stop',()=>{
    const sample=air=>{
      const x=trial(id,{...full[id],air,transmission:heavySpec(id).gears})
      x.engage();x.s.v=16
      x.move(.05,{brake:true})
      assert.ok(x.d.chamber>0&&x.d.chamber<.4)
      x.move(6,{brake:true})
      assert.equal(x.s.v,0)
      return -x.s.pose.z
    }
    assert.ok(sample(525)>sample(740)+.6)
  })
}

test('the truck steers both leading axles, tracks twelve tyre patches and turns each hub on the swept arc',()=>{
  const {s,car,l}=trial('stake')
  const wheel=car.lock,k=curvature(car,wheel),front=frontTires(s.pose,car,wheel),rear=rearTires(s.pose,car)
  assert.equal(front.length,4);assert.equal(rear.length,8)
  assert.equal(referenceTracks([s.pose],car).length,14)
  for(const [i,b] of front.entries()){
    near(b.z,car.axles[i>>1])
    near(b.yaw,Math.atan2(k*(car.l/2-car.rear-b.z),1-k*b.x))
  }
  assert.ok(angles(car,wheel,1).left<angles(car,wheel).left)
  assert.equal(angles(car,wheel,2).right,0)
  const roll=rollBy(s.roll.slice(),car,wheel,2.5)
  assert.equal(roll.length,8)
  assert.ok(roll.every(Number.isFinite))
  assert.ok(roll[0]<roll[1]&&roll[0]<roll[2]&&roll[2]<roll[4]&&roll[4]===roll[6])
  const twist=rollTwist(s.roll.slice(),car,wheel,s.pose,{vx:k*(car.l/2-car.rear),vz:-1,omega:k},2.5)
  roll.forEach((n,i)=>near(n,twist[i]))
  const p=advance(s.pose,car,wheel,1)
  assert.ok(p.x>0&&p.yaw>0)
  for(const z of [-2.25,2.25,3.6]){
    const o={x:1,z,w:.12,l:.08,yaw:0,h:z===2.25?.16:.12,kind:z===2.25?'curb':'kerb'}
    l.obstacles=[o]
    assert.equal(nearest(s.pose,l,car),0)
    o.z-=.69
    assert.ok(nearest(s.pose,l,car)>.04)
    const hit=sweep(s.pose,l,car,0,2)
    assert.ok(hit&&hit.distance<.4)
  }
})

test('all four loaded axles excite the suspension separately, including a wheel crossing in reverse',()=>{
  const {car}=trial('stake'),{s,x}=gateHumps[0]
  const road={id:'ramp',pose:(m,x=0)=>({x,z:-m,yaw:0})}
  for(let i=0;i<car.axles.length;i++){
    const p=s+car.axles[i],state={pose:road.pose(p,x)}
    settleRoad(state,car,{s:p,road},0,-3)
    assert.equal(state.roadRide.mask,1<<i)
    assert.equal(state.roadRide.tyres.length,8)
    near(state.roadRide.tyres[2*i],hump.height)
    near(state.roadRide.tyres[2*i+1],hump.height)
    assert.ok(Number.isFinite(state.roadRide.heave))
    assert.equal(state.roadKind,'hump')
  }
})
