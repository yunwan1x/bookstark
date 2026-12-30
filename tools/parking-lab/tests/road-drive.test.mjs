import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState,step} from '../src/physics/motor.js'
import {parkingDrive} from '../src/physics/parking-drive.js'
import {roadProfile,roadAcceleration} from '../src/physics/road-drive.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {createCity} from '../src/scenes/city/city-sim.js'
import {start,step as drive} from '../src/scenes/city/drive.js'
import {pose} from '../src/scenes/city/route.js'
import {dmiRoadPower} from '../src/vehicles/sealdmi-display.js'

const g=9.80665,yard={start:{x:0,z:0,yaw:0},obstacles:[]}
const close=(actual,expected,tolerance=1e-8)=>
  assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected)

test('parking torque rise matches the analytical launch from 20 to 480 Hz in D and R',()=>{
  for(const car of driverCars)for(const gear of ['D','R']){
    const p=parkingDrive(car),r=p.rise*(gear==='R'?1.2:1)
    // Integrate a(t) = A * min(1, t/r) over the first second.
    const speed=p.gas*(1-r/2),distance=p.gas*(.5-r/2+r*r/6)
    for(const hz of [20,30,60,90,144,240,480]){
      const s={...createState(yard,car),gear}
      for(let i=0;i<hz;i++)step(s,yard,car,{gas:true,realistic:true,physicalContact:true},1/hz)
      close(Math.abs(s.v),speed)
      close(s.pose.z,gear==='R'?distance:-distance,.000012)
    }
  }
})

test('road load increases quadratically, power limits high-speed effort and grade also affects braking',()=>{
  for(const car of driverCars){
    const model=roadProfile(car)
    function steady(v,grade,gas,brake){
      const s={v}
      let acceleration
      for(let i=0;i<60;i++)acceleration=roadAcceleration(s,1/60,grade,gas,brake,model)
      return acceleration
    }
    const coast=v=>steady(v,0,false,false)
    close((coast(20)-coast(30))/(coast(10)-coast(20)),5/3)
    assert.ok(steady(35,0,true,false)<steady(10,0,true,false)-1)
    for(const [gas,brake] of [[true,false],[false,false],[false,true]]){
      close(steady(22,-.05,gas,brake)-steady(22,.05,gas,brake),2*g*Math.sin(.05))
    }
    close(steady(0,-.05,false,false),0)
    close(steady(15,0,true,true),steady(15,0,false,true))
  }
})

test('vehicle take-up and lift differ in both city and highway controls without retained throttle',()=>{
  for(const city of [true,false]){
    const speed={}
    for(const car of driverCars){
      const sim=city?createCity(car):createHighway(car)
      sim.setInput({gas:true})
      sim.tick(2)
      speed[car.id]=sim.ego.v
      sim.setInput({})
      sim.tick(.2)
      assert.ok(sim.ego.v<speed[car.id],car.id)
    }
    assert.ok(speed.golf+.3<speed.sealdmi&&speed.sealdmi+.3<speed.su7)
  }
})

test('brake release and renewed traction integrate independently while rolling',()=>{
  for(const car of driverCars)for(const hz of [30,45,60,120,240]){
    // Freeze the dynamometer speed to isolate the force integral. The
    // transition falls inside a tick, including at the coarsest rate.
    const p=roadProfile(car),v=12,grade=.04
    const drag=g*Math.sin(grade)+p.aero*v*v
    const coast=-p.lift-(p.rolling??.012)*g*Math.cos(grade)
    const start=coast-1.17,release=(coast-start)/52
    const s={v,thrust:start}
    let impulse=0
    for(let i=1;i<=hz/5;i++){
      impulse+=(roadAcceleration(s,1/hz,grade,1,0,p)+drag)/hz
      const t=i/hz,brakeTime=Math.min(release,t)
      close(s.thrust,start+52*brakeTime+p.rise*t)
      close(impulse,coast*t+.5*p.rise*t*t-brakeTime*(coast-start-26*brakeTime))
    }
    // Rest, a reset and brake priority have separate torque semantics.
    const stopped={v:0,thrust:start}
    close(roadAcceleration(stopped,1/120,0,0,1,p),0)
    close(roadAcceleration(stopped,1/120,0,1,0,p),roadAcceleration({v:0},1/120,0,1,0,p))
    close(roadAcceleration({v,thrust:start},1/120,grade,1,1,p),
      roadAcceleration({v,thrust:start},1/120,grade,0,1,p))
  }
})

test('city speed governor blends out the expressway without a one-frame deceleration spike',()=>{
  const q=Object.assign(start(),{s:3970,v:25.5,gas:true,to:1,lane:1,from:1,off:3.6})
  let last=0
  for(let i=0;i<1800&&q.s<4390;i++){
    const prev=q.v
    drive(q)
    const decel=(prev-q.v)*60
    assert.ok(decel>-.0001&&decel<2)
    assert.ok(Math.abs(decel-last)*60<1.1)
    last=decel
  }
  assert.ok(q.s>=4390)
  close(q.v,14.3)
})

test('a departing lead cannot mask the stop line or late merge hold until the last tick',()=>{
  for(const auto of [false,true]){
    const q=Object.assign(start(0,auto),{gas:!auto})
    let stopped=false,held=false
    for(let i=0;i<22000&&q.s<1710;i++){
      const previous=q.v
      drive(q)
      const braking=(previous-q.v)*60
      assert.ok(braking<=(auto?3.2:7)+1e-6,'abrupt braking at '+q.s)
      if(!q.v&&q.s>506&&q.s<=511.6)stopped=true
      if(!q.v&&q.s>1684&&q.s<=1685)held=true
    }
    assert.ok(stopped&&q.stopped&&q.s>=1710)
    if(!auto)assert.ok(held)
  }
})

test('following the right-turning truck on the exit does not trigger a velocity jump',()=>{
  const q=Object.assign(start(8),{gas:true})
  let samples=0
  for(let i=0;i<40000&&q.s<4500;i++){
    const previous=q.v
    q.slope=pose(q.s).pitch
    drive(q)
    if(q.s>=4460&&q.s<4474){
      samples++
      assert.ok((previous-q.v)*60<=7.000001,'braking spike at '+q.s)
    }
  }
  assert.ok(q.s>=4500&&samples>60)
})

test('school hump meets both tyre contact planes and tilts with the wheelbase',()=>{
  for(const car of driverCars){
    const sim=createCity(car),e=sim.ego,q=sim.city
    q.s=e.s=742;q.v=e.v=5
    sim.setMode('auto')
    const rear=car.l/2-car.rear
    let previous,deflection=0
    for(let i=0;i<400&&q.s<760;i++){
      sim.tick(1/60)
      for(const z of [-rear,car.wb-rear]){
        const station=e.s+z*Math.cos(e.gradeAngle)
        const hubBase=sim.origin.y+e.y+z*Math.sin(e.gradeAngle)
        close(hubBase,pose(station).y,.0001)
      }
      if(previous!==undefined)assert.ok(Math.abs(previous-e.gradeAngle)<.003)
      previous=e.gradeAngle
      deflection=Math.max(deflection,Math.abs(e.y))
    }
    assert.ok(q.s>=760&&deflection>.025&&deflection<.04)
  }
})

test('the city DM-i cluster receives grade-corrected power during acceleration and braking',()=>{
  const sim=createCity(driverCars.find(c=>c.id==='sealdmi'))
  const power=()=>dmiRoadPower({v:sim.ego.v,highway:sim})
  sim.setInput({gas:true})
  sim.tick(2)
  assert.ok(power()>30)
  sim.setInput({brake:true})
  sim.tick(.3)
  assert.ok(power()<-20)
  sim.tick(2)
  assert.equal(power(),0)
})

for(const car of driverCars){
  test(car.id+' rim reaches either rack stop under braking at rest, without rotating the car',()=>{
    for(const sign of [-1,1])for(const sim of [createCity(car),createHighway(car)]){
      const e=sim.ego
      sim.setInput({brake:true})
      sim.tick(4)
      const {s,yaw,offset}=e
      sim.setInput({brake:true,angle:sign*car.lock})
      sim.tick(2)
      close(e.wheel,sign*car.lock)
      close(e.s,s)
      close(e.yaw,yaw)
      close(e.offset,offset)
    }
  })
  test(car.id+' highway braking distance converges across display rates and increases with reduced grip',()=>{
    const stops=[]
    for(const grip of [.9,.55]){
      let reference
      for(const hz of [30,60,144]){
        const sim=createHighway(car,{grip}),e=sim.ego
        sim.setInput({gas:true,brake:true})
        for(let i=0;i<hz*7&&e.v>1e-6;i++)sim.tick(1/hz)
        close(e.v,0,1e-6)
        assert.equal(sim.contactCount,0)
        reference??=e.travel
        close(e.travel,reference,.01)
      }
      stops.push(reference)
    }
    assert.ok(stops[0]>40&&stops[0]<60)
    assert.ok(stops[1]>stops[0]*1.3)
  })
  test(car.id+' simultaneous braking and steering share grip, retaining steering authority',()=>{
    for(const grip of [.9,.55]){
      const profile=roadProfile(car,grip)
      const sample=(turn,brake)=>{
        const sim=createHighway(car,{grip}),e=sim.ego
        sim.setInput({angle:turn?car.lock:0,brake})
        for(let i=0;i<55;i++){
          const {gradeAngle,bankAngle,v}=e
          sim.tick(1/60)
          const longitudinal=e.a+g*Math.sin(gradeAngle)+profile.aero*v*v
          const available=grip*g*Math.cos(gradeAngle)*Math.cos(bankAngle)
          assert.ok(Math.hypot(longitudinal,e.lateralLoad)<=available+.001)
        }
        assert.equal(sim.contactCount,0)
        return e
      }
      const both=sample(true,true)
      assert.ok(both.offset>.4&&both.offset<sample(true,false).offset)
      assert.ok(both.v>sample(false,true).v+.1)
    }
  })
}
