import {test} from 'node:test'
import assert from 'node:assert/strict'
import {heavySpec} from '../src/vehicles/heavy-spec.js'
import {driverCars} from '../src/controls/drivers.js'
import {makeNetwork,floorY} from '../src/scenes/free/network.js'
import {createState,shiftGear,step,nearest} from '../src/physics/motor.js'
import {parkingBodyPose,parkingDrive} from '../src/physics/parking-drive.js'
import {roadProfile} from '../src/physics/road-drive.js'
import {wheelLoad} from '../src/physics/tire-load.js'

const g=9.80665
const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const layout=(grade=0,grip=.9)=>({
  start:{x:0,z:0,yaw:0},freeDrive:true,obstacles:[],grip,
  surface:(x,z)=>({y:-Math.tan(grade)*z,gradeAngle:grade,bankAngle:0,limit:30,kind:'city'})
})
const setup=(l,car,v=0,gear='D')=>({...createState(l,car),gear,v,hold:false})
const drive=(s,l,car,dt,controls)=>step(s,l,car,{creep:true,physicalContact:true,returnMode:2,...controls},dt)
const streets=makeNetwork()
for(const car of driverCars){
  test(car.id+' easing onto the brake retains lift-off deceleration on level roads and slopes',()=>{
    for(const grade of [0,-.026,.026]){
      const l=layout(grade)
      let prior=Infinity
      for(const brake of [0,.01,.025,.05,.1,.25,1]){
        const s=setup(l,car,10)
        drive(s,l,car,1,{brake})
        assert.ok(s.v<10&&s.v<prior,[grade,brake,prior,s.v].join(' '))
        prior=s.v
      }
    }
  })

  test(car.id+' a light accelerator never slows take-up below pedal-free creep',()=>{
    for(const gear of ['D','R'])for(const creep of [false,true]){
      const l=layout(),s=createState(l,car),dir=gear==='D'?1:-1
      shiftGear(s,gear,false,true)
      drive(s,l,car,.18,{gas:.5,creep})
      let velocity=-1,travel=-1
      for(const gas of [0,.05,.12,.25,.5,.75,1]){
        const q=structuredClone(s)
        drive(q,l,car,.55,{gas,creep})
        assert.ok(dir*q.v>velocity,gear+' '+gas+' speed')
        assert.ok(-dir*q.pose.z>travel,gear+' '+gas+' distance')
        velocity=dir*q.v;travel=-dir*q.pose.z
        drive(q,l,car,1,{gas,brake:true,creep})
        assert.ok(q.hold&&!q.v)
        const stopped=q.pose.z
        drive(q,l,car,.5,{creep})
        assert.equal(q.pose.z,stopped)
      }
    }
  })

  test(car.id+' Park interlock, hill hold, forward/reverse, idle creep and brake override',()=>{
    for(const gear of ['D','R'])for(const gradient of [0,.12,-.12]){
      const l=layout(gradient),s=createState(l,car),dir=gear==='D'?1:-1
      assert.equal(s.gear,'P')
      assert.ok(shiftGear(s,gear,false,false))
      drive(s,l,car,1,{gas:true})
      assert.equal(s.v,0)
      assert.equal(shiftGear(s,gear,false,true),undefined)
      drive(s,l,car,1)
      assert.equal(s.v,0)
      drive(s,l,car,1,{gas:.25})
      assert.ok(s.v*dir>0&&s.pose.z*dir<0)
      assert.ok(shiftGear(s,'P',false,true))
      drive(s,l,car,1,{gas:true,brake:true})
      assert.ok(s.hold)
      const pos={...s.pose}
      drive(s,l,car,2)
      assert.deepEqual(s.pose,pos)
      assert.equal(s.v,0)
      if(!gradient){
        drive(s,l,car,.5,{gas:true})
        drive(s,l,car,2)
        close(s.v*dir,parkingDrive(car).creep/3.6)
        drive(s,l,car,2,{creep:false})
        assert.ok(s.hold&&!s.v)
      }
    }
  })

  test(car.id+' creep settles on first arrival without a second pulse in either gear',()=>{
    const idle=parkingDrive(car).creep/3.6,road=roadProfile(car)
    for(const gear of ['D','R'])for(const slope of [0,.06,-.03])for(const hz of [30,45,60,120]){
      const dir=gear==='D'?1:-1,grade=dir*Math.atan(slope)
      const l=layout(grade),s=setup(l,car,0,gear)
      const tick=1/hz
      for(let i=0;i<hz/5;i++)drive(s,l,car,tick,{gas:.6})
      assert.ok(dir*s.v<idle)
      for(let i=0;i<2*hz&&dir*s.v<idle;i++)drive(s,l,car,tick)
      close(s.v,dir*idle)
      for(let i=0;i<hz;i++){
        drive(s,l,car,tick)
        close(s.v,dir*idle)
        close(s.axleThrust,dir*g*Math.sin(grade)+road.aero*idle*idle)
      }
      drive(s,l,car,tick,{brake:true})
      assert.ok(Math.abs(s.v)<idle)
    }
    // On the steep descent even all available lift-off torque cannot
    // balance gravity. Creep must not silently apply a stronger brake.
    for(const dir of [-1,1]){
      const l=layout(-dir*.13),s=setup(l,car,dir*idle,dir===1?'D':'R')
      drive(s,l,car,.25)
      assert.ok(dir*s.v>idle)
    }
  })

  test(car.id+' a light brake tap returns to creep without dropping brake force or latching on a hill',()=>{
    const idle=parkingDrive(car).creep/3.6,p=roadProfile(car)
    for(const dir of [1,-1])for(const slope of [0,.117,-.08])for(const hz of [30,45,60,120]){
      const l=layout(dir*Math.atan(slope)),s=setup(l,car,0,dir>0?'D':'R')
      const tick=1/hz
      for(let i=0;i<2*hz;i++)drive(s,l,car,tick,{gas:i<.4*hz?.5:0})
      close(dir*s.v,idle)
      let last
      for(let i=0;i<hz/5;i++){
        const v=s.v
        drive(s,l,car,tick,{brake:.08})
        last=dir*(s.v-v)*hz
      }
      const v=s.v
      drive(s,l,car,tick,{})
      const first=dir*(s.v-v)*hz
      assert.ok(first>last&&first-last<=(52+p.rise)*tick+.001)
      if(hz===120){
        close(first-last,.5*(52+p.rise)*tick,.001)
        assert.ok(s.releaseDrag>0)
      }
      for(let i=1;i<2*hz;i++){
        drive(s,l,car,tick,{})
        assert.ok(!s.hold&&dir*s.v>0&&dir*s.v<=idle)
      }
      close(dir*s.v,idle)
      close(s.releaseDrag,0)
    }
  })

  test(car.id+' coasting and take-up reach creep with a bounded change in acceleration',()=>{
    const idle=parkingDrive(car).creep/3.6,p=roadProfile(car)
    for(const dir of [1,-1])for(const slope of [0,.06,-.03])for(const coasting of [false,true]){
      const l=layout(dir*Math.atan(slope)),s=setup(l,car,0,dir>0?'D':'R')
      const h=1/120
      drive(s,l,car,coasting?1.2:.2,{gas:coasting?.64:.6})
      const sign=coasting?-1:1
      assert.ok(sign*(idle-dir*s.v)>0)
      let previous,arrived=false
      for(let i=0;i<240;i++){
        const v=dir*s.v
        drive(s,l,car,h)
        const a=(dir*s.v-v)/h
        assert.ok(sign*(idle-dir*s.v)>=0,'crossed creep setpoint')
        // The torque limit governs the last ramp, apart from the small
        // change in aero drag. Include the first tick after arrival.
        if(previous!=null)assert.ok(sign*(previous-a)<=(coasting?p.rise:16)*h+.0001)
        if(arrived){close(a,0);break}
        previous=a
        arrived=dir*s.v===idle
      }
      assert.ok(arrived)
    }
  })

  test(car.id+' lifting a hard brake near creep preserves pressure until it unloads',()=>{
    const idle=parkingDrive(car).creep/3.6,p=roadProfile(car),h=1/120
    // Fixed release times from the last full-braking tick above creep on
    // level ground, uphill, then downhill (the reverse limiter can differ).
    const times={sealdmi:[44,27,158,158],su7:[55,35,163,156],golf:[36,20,146,146]}[car.id]
    for(const dir of [1,-1])for(const [i,slope] of [0,.117,-.14].entries()){
      const l=layout(dir*Math.atan(slope)),s=setup(l,car,0,dir>0?'D':'R')
      for(let k=0;k<204;k++)drive(s,l,car,h,{gas:.76})
      const ticks=times[i===2&&dir<0?3:i]
      let previous
      for(let k=0;k<ticks;k++){
        const v=s.v
        drive(s,l,car,h,{brake:1})
        previous=dir*(s.v-v)/h
      }
      assert.ok(dir*s.v>idle&&dir*s.v<idle+.04)
      for(const exact of [false,true]){
        const q=structuredClone(s)
        if(exact)q.v=dir*idle
        let last=previous,minimum=dir*q.v
        for(let k=0;k<240;k++){
          const v=q.v
          drive(q,l,car,h)
          const a=dir*(q.v-v)/h
          assert.ok(a-last<=(52+p.rise)*h+.001&&last-a<=16*h+.001)
          minimum=Math.min(minimum,dir*q.v)
          last=a
        }
        assert.ok(minimum>0&&minimum<idle&&!q.hold)
        if(slope<0)assert.ok(dir*q.v>idle&&last>0)
        else close(dir*q.v,idle)
      }
    }
  })

  test(car.id+' B2 ramp and landings keep both axles planted through the crest in either direction',()=>{
    for(const dir of [1,-1]){
      const l=layout(),yaw=dir*Math.PI/2
      l.start={x:dir>0?19:101,z:1.85*dir,yaw}
      l.surface=(x,z,yaw,y)=>{
        const n=streets.nearest(x,z,y)
        return {y:n.y,gradeAngle:n.gradeAngle*dir,bankAngle:0,kind:n.road.kind}
      }
      const s=setup(l,car,2.5)
      let dist=0,peak=0,previous=s.pose.gradeAngle
      for(let j=0;j<2000&&dir*(s.pose.x-(dir>0?99:21))<0;j++){
        const before=s.pose
        drive(s,l,car,1/30,s.v<2.35?{gas:.55}:s.v>2.95?{brake:.58}:{})
        dist+=Math.hypot(s.pose.x-before.x,s.pose.y-before.y,s.pose.z-before.z)
        const p=s.pose
        assert.ok(p.gradeAngle*dir>=-1e-7)
        assert.ok(Math.abs(p.gradeAngle-previous)<.0015)
        peak=Math.max(peak,Math.abs(p.gradeAngle))
        for(const axle of [car.rear-car.l/2,car.rear-car.l/2+car.wb]){
          const x=p.x+dir*axle*Math.cos(p.gradeAngle)
          close(p.y+axle*Math.sin(p.gradeAngle),l.surface(x,p.z,p.yaw,p.y).y,.00005)
        }
        const body=parkingBodyPose(s,{view:0})
        close(body.y,p.y)
        close(body.gradeAngle,p.gradeAngle+s.pitchMotion)
        close(body.bankAngle,p.bankAngle+s.rollMotion)
        previous=p.gradeAngle
      }
      assert.ok(peak>.115&&peak<.121)
      assert.ok(dir>0?s.pose.x>=99:s.pose.x<=21)
      close(s.pose.y,dir>0?0:floorY)
      close(-s.roll[2]*wheelLoad(car,true).rolling,dist,.001)
    }
  })

  test(car.id+' no forced speed or steering discontinuity when changing streets, limit, or deck',()=>{
    const l=layout()
    const seen=new Set()
    l.start.y=6
    l.surface=(x,z,yaw,deck)=>{
      const stage=Math.min(6,Math.floor(-z/30))
      seen.add(stage)
      return {kind:['garage','ramp','city','toll','highway','service','alley'][stage],
        y:deck>4?6:0,gradeAngle:0,bankAngle:.02,limit:[10,10,40,20,120,30,15][stage]}
    }
    const s=setup(l,car)
    for(let i=0;i<30*20;i++){
      const v=s.v
      drive(s,l,car,1/30,{gas:true})
      assert.ok(s.v>=v&&s.v-v<.16)
      close(s.pose.y,6)
      close(s.pose.bankAngle,.02)
      assert.equal(s.gear,'D')
    }
    assert.equal(seen.size,7)
    assert.ok(s.v*3.6>120&&s.v*3.6<=160)
    const reverse=setup(l,car,0,'R')
    drive(reverse,l,car,15,{gas:true})
    close(reverse.v,-18/3.6)
  })

  test(car.id+' steering authority, self-centring and shared longitudinal/lateral tyre grip',()=>{
    const l=layout(),park=setup(l,car)
    drive(park,l,car,2,{steering:1,brake:true})
    close(park.wheel,car.lock)
    drive(park,l,car,1)
    close(park.wheel,car.lock)
    for(const sign of [-1,1]){
      const highway=setup(l,car,100/3.6)
      drive(highway,l,car,.6,{steering:sign})
      assert.ok(highway.wheel*sign>5&&highway.wheel*sign<16)
      assert.ok(highway.pose.x*sign>.35&&highway.pose.x*sign<.6)
      assert.ok(highway.lateralLoad*sign>2&&highway.lateralLoad*sign<4)
      let previous=Math.abs(highway.wheel)
      for(let j=0;j<30;j++){
        drive(highway,l,car,1/30)
        assert.ok(Math.abs(highway.wheel)<=previous)
        if(!j)assert.ok(Math.abs(highway.wheel)>.8*previous)
        previous=Math.abs(highway.wheel)
      }
      assert.equal(highway.wheel,0)
    }
    for(const grip of [.9,.55]){
      const l=layout(.026,grip),s=setup(l,car,100/3.6),model=roadProfile(car,grip)
      const straight=structuredClone(s)
      for(let i=0;i<120;i++){
        const v=s.v
        drive(s,l,car,1/120,{target:car.lock,brake:true})
        drive(straight,l,car,1/120,{brake:true})
        const longitudinal=(s.v-v)*120+g*Math.sin(.026)+model.aero*v*v
        assert.ok(Math.hypot(longitudinal,s.lateralLoad)<g*grip*Math.cos(.026)+.001)
      }
      assert.ok(s.pose.x>1&&s.v>straight.v+.2)
      assert.ok(s.rollMotion<.07)
    }
  })

  test(car.id+' braking distance converges at different frame rates and varies with grade and grip',()=>{
    const stops=[]
    for(const [grade,grip] of [[0,.9],[0,.55],[.06,.9],[-.06,.9]]){
      let reference
      for(const hz of [20,30,60,144,240]){
        const l=layout(grade,grip),s=setup(l,car,100/3.6)
        for(let i=0;i<hz*10&&s.v>0;i++)drive(s,l,car,1/hz,{brake:true,gas:true})
        assert.ok(!s.v&&s.hold)
        const length=-s.pose.z/Math.cos(grade)
        reference??=length
        close(length,reference,.01)
      }
      stops.push(reference)
    }
    assert.ok(stops[0]>40&&stops[0]<60)
    assert.ok(stops[1]>stops[0]*1.3&&stops[2]<stops[0]&&stops[3]>stops[0])
  })

  test(car.id+' fresh thin barrier at 120 km/h is swept, with height, impact and reverse recovery',()=>{
    const l=layout(.024),s=setup(l,car,120/3.6)
    l.obstacles.push({name:'闸杆',w:8,l:.02,h:1,x:0,z:-car.l/2-.67,yaw:0})
    let witness
    const t=drive(s,l,car,1/30,{gas:true,onImpact:(object,speed,hit)=>witness??={object,speed,hit}})
    assert.ok(t>.019&&t<.021)
    assert.equal(witness.object,l.obstacles[0])
    assert.ok(witness.speed>33)
    close(witness.hit.pose.y,l.surface(0,-.66).y)
    assert.ok(s.hit&&s.rigid.still&&s.v===0&&nearest(s.pose,l,car)>0)
    close(s.pose.y,l.surface(0,s.pose.z).y)
    close(s.pose.gradeAngle,.024)
    drive(s,l,car,.3,{brake:true})
    assert.equal(shiftGear(s,'R',false,true),undefined)
    drive(s,l,car,1,{gas:true})
    assert.ok(s.v<0&&!s.hit&&s.gap>.45)
  })
}


test('actual hub contacts stay on bridge crests and across the B2 slope throughout a U-turn',()=>{
  const l=layout()
  l.net=streets
  l.surface=(x,z,yaw,y)=>{
    const info=streets.nearest(x,z,y),a=yaw-info.yaw
    return {kind:info.road.kind,y:info.y,gradeAngle:info.gradeAngle*Math.cos(a),bankAngle:-info.gradeAngle*Math.sin(a)}
  }
  for(const car of [...driverCars,heavySpec('coach'),heavySpec('stake')]){
    const rear=car.l/2-car.rear,rows=car.axles||[rear-car.wb,rear]
    for(const [id,at] of [['home',207.5],['south',1096.5],['bridge',787],['ramp',36]]){
      const road=streets.get(id)
      for(let deg=0;deg<=180;deg+=15){
        l.start=road.pose(at,1.5)
        l.start.yaw+=deg*Math.PI/180
        const state=createState(l,car),p=state.pose
        assert.equal(state.roadHit,undefined)
        const sa=Math.sin(p.gradeAngle),ca=Math.cos(p.gradeAngle)
        const sb=Math.sin(p.bankAngle),cb=Math.cos(p.bankAngle)
        const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw)
        for(const [row,z] of rows.entries())for(let j=0;j<2;j++){
          const x=(j-.5)*(row<(car.steering||1)?car.track:car.rearTrack??car.track)
          const h=state.roadRide?.tyres[2*row+j]||0
          const across=x*cb-h*sb,up=x*sb+h*cb,along=-z*ca-up*sa
          const worldX=p.x+across*cs+along*sn,worldZ=p.z+across*sn-along*cs
          close(p.y+up*ca-z*sa,l.surface(worldX,worldZ,p.yaw,p.y).y,.0001)
        }
      }
    }
  }
})

for(const car of driverCars){
  test(car.id+' overspeed from a descent coasts back to governed speed in both gears',()=>{
    const p=roadProfile(car),rolling=(p.rolling??.012)*g
    for(const dir of [1,-1])for(const hz of [30,144]){
      const limit=(dir>0?160:18)/3.6
      const l=layout(-dir*.12),s=setup(l,car,dir*limit,dir>0?'D':'R')
      drive(s,l,car,.5,{gas:1})
      const peak=dir*s.v
      assert.ok(peak>limit+.2)
      const flat=layout()
      s.pose.gradeAngle=0
      drive(s,flat,car,1/120,{gas:1})
      close((peak-dir*s.v)*120,rolling+p.aero*peak*peak)
      close(s.axleThrust,-rolling)
      for(let i=0;i<6*hz;i++){
        const v=dir*s.v
        drive(s,flat,car,1/hz,{gas:1})
        assert.ok(dir*s.v>=limit-1e-10&&dir*s.v<=v+1e-10)
        assert.ok(v-dir*s.v<=(rolling+p.aero*v*v)/hz+1e-10)
      }
      close(dir*s.v,limit)
      close(s.axleThrust,p.aero*limit*limit)
    }
  })

  test(car.id+' reverse governor limits drive torque while preserving downhill forces',()=>{
    for(const gas of [0,1]){
      const grade=.12,l=layout(grade),s=setup(l,car,-5,'R')
      const p=roadProfile(car)
      const drag=p.aero*25,rolling=(p.rolling??.012)*g*Math.cos(grade)
      s.axleThrust=gas?2:-p.lift-rolling
      drive(s,l,car,1/120,{gas})
      close((-s.v-5)*120,g*Math.sin(grade)-rolling-drag-(gas?0:p.lift))
      close(s.axleThrust,-rolling-(gas?0:p.lift))
      drive(s,l,car,1,{gas})
      assert.ok(s.v< -5.3)
      drive(s,l,car,4,{brake:true})
      assert.ok(!s.v&&s.hold)
    }
  })
}

test('轻擦护墙时制动力连续建立，前进和倒车都可刹停，停止后不积攒牵引力',()=>{
  for(const car of driverCars)for(const gear of ['D','R'])for(const hz of [30,60,144,240]){
    const dir=gear==='D'?1:-1
    const l=layout()
    l.includeMirrors=true
    l.start.yaw=dir*.003
    const s=setup(l,car,dir>0?10:-5,gear)
    const wall={w:.1,x:car.w/2+.4,yaw:0,l:500,z:0,h:2}
    l.obstacles.push(wall)
    wall.x-=nearest(s.pose,l,car)-.001
    for(let i=0;i<hz*.2;i++)drive(s,l,car,1/hz,{gas:1})
    const before=s.pose
    assert.ok(s.rigid&&!s.rigid.still&&s.gap>0)
    for(let i=0;i<hz*3;i++)drive(s,l,car,1/hz,{brake:1})
    assert.equal(s.v,0)
    assert.ok(s.hold&&s.gap>0)
    const distance=Math.abs(before.z-s.pose.z)
    assert.ok(distance<(dir>0?9:3),car.id+' '+gear+' '+hz+' Hz '+distance)
    assert.equal(s.axleThrust,0)
    assert.equal(shiftGear(s,dir>0?'R':'D',false,true),undefined)
  }
})

test('正抵墙体踩住油门时不积蓄牵引力，清空障碍后从零开始起步',()=>{
  for(const car of driverCars)for(const dir of [1,-1]){
    const l=layout()
    const s=setup(l,car,dir*1.5,dir>0?'D':'R')
    l.obstacles.push({w:40,x:0,yaw:0,l:.05,z:-dir*(car.l/2+.3),h:2})
    for(let i=0;i<60;i++)drive(s,l,car,1/30,{gas:1})
    assert.ok(s.rigid.still)
    assert.equal(s.axleThrust,0)
    assert.equal(s.v,0)
    l.obstacles.length=0
    drive(s,l,car,1/30,{gas:1})
    assert.ok(s.v*dir>0&&s.v*dir<.03)
  }
})
