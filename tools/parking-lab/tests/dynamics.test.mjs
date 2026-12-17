import test from 'node:test'
import assert from 'node:assert/strict'
import {fleet} from '../src/vehicles/fleet.js'
import {curvature} from '../src/physics/physics.js'
import {createState,step,sweep} from '../src/physics/motor.js'
import {driveClock} from '../src/controls/driving-input.js'

const rates=[30,60,90,120,144,240]
const metrics={grazes:0,nearMiss:0,interceptions:0,maxTangentStopErrorM:0,maxTangentPreviewErrorM:0}
const creep=2.5/3.6

test('sub-frame pedal and steering taps integrate only while active',()=>{
  const car=fleet[0],layout={start:{x:0,z:0,yaw:0},obstacles:[]}
  // At 5 Hz the accelerator, brake and steering press/release pairs all
  // occur within a single frame. Compare with the same inputs at 240 Hz.
  for(const gear of ['R','D'])for(const hz of [5,...rates]){
    const s={...createState(layout,car),gear},input={creep:true}
    const advance=driveClock(dt=>step(s,layout,car,input,dt))
    const events=[[15,'gas',true],[35,'steering',1],[75,'steering',0],
      [95,'gas',false],[125,'brake',true],[145,'brake',false]]
    for(let frame=0;frame<=hz/5;frame++)events.push([frame*1000/hz])
    events.push([200])
    for(const [ms,key,value] of events.sort((a,b)=>a[0]-b[0])){
      advance(ms)
      if(key)input[key]=value
    }
    const speed=1.35*.080+.9*(.030+.055)-3.4*.020
    assert.ok(Math.abs(s.v-(gear==='R'?-speed:speed))<1e-10)
    assert.ok(Math.abs(s.wheel-360*.040)<1e-10)
    assert.ok(!s.hold)
  }
})

test('stale animation frames never rewind input timing, suspended frames stay bounded',()=>{
  const spans=[],advance=driveClock(dt=>spans.push(dt))
  for(const time of [250,275,250,275,NaN,300,60000])advance(time)
  assert.deepEqual(spans,[.025,.025,.28])
})

// Independent reference for SU7 in reverse. Integrate rear axle X and yaw
// at 10 kHz and project the outermost tyre corner onto the garage X axis.
// Uses the tyre chord through a 30 cm high post, and no application solver.
function tyrePeak(car) {
  let x=0,yaw=0,peak=0
  const half=Math.sqrt(car.tireRadius**2-(car.tireRadius-.3)**2)
  const dt=.0001,ds=-creep*dt
  const curvatureAt=t=>Math.tan(2*Math.PI*t/car.ratio)/car.wb
  for(let i=1;i<=7500;i++){
    const dyaw=ds*curvatureAt((i-.5)*dt)
    x+=ds*Math.sin(yaw+dyaw/2)
    yaw+=dyaw
    const k=curvatureAt(i*dt)
    const turn=yaw+Math.atan(car.wb*k/(1-car.track*k/2))
    const hub=x+car.wb*Math.sin(yaw)+car.track/2*Math.cos(yaw)
    peak=Math.max(peak,hub+.1225*Math.cos(turn)+half*Math.sin(turn))
  }
  return peak
}

for(const side of [-1,1])test('SU7 reverse steering past a low post, side '+side,()=>{
  const car=fleet[0],peak=tyrePeak(car)
  assert.ok(Math.abs(peak-1.013216519)<1e-7)
  for(const margin of [.0003,-.0003])for(const hz of rates){
    const obstacle={x:side*(peak+.125+margin),z:-1.513141,w:.25,l:.25,h:.3,name:'矮桩'}
    const layout={start:{x:0,z:0,yaw:0},obstacles:[obstacle],includeMirrors:true}
    const s={...createState(layout,car),v:-creep,hold:false}
    for(let i=0;i<hz*.75&&!s.hit;i++)step(s,layout,car,{creep:true,steering:side},1/hz)
    if(margin>0){
      assert.ok(!s.hit&&s.v===-creep)
      metrics.nearMiss++
    }else{
      assert.ok(s.hit&&s.hold&&s.v===0&&s.gap>0&&s.gap<1e-6)
      assert.equal(s.contact.part,side>0?'右前轮':'左前轮')
      assert.ok(Math.abs(side*s.wheel-155.72)<.06)
      const stopped={...s.pose}
      step(s,layout,car,{brake:true,gas:true,center:true},1)
      assert.ok(s.hold&&s.v===0&&s.wheel===0&&!s.hit)
      assert.deepEqual(s.pose,stopped)
      assert.ok(s.gap>.01)
      metrics.interceptions++
    }
  }
})

for(const car of fleet)test(car.id+' outside corner tangent to a wall, both locks',()=>{
  for(const sign of [-1,1]){
    const wheel=car.lock*sign,R=Math.abs(1/curvature(car,wheel))
    const front=car.l-car.rear,offset=R+car.w/2
    const radius=Math.hypot(offset,front),distance=R*Math.atan2(offset,front)
    const wall={x:0,z:-radius-.1,w:46,l:.2}
    const start={x:0,z:car.rear-car.l/2,yaw:0}
    const layout={start,obstacles:[wall],includeMirrors:true}
    const preview=sweep(start,layout,car,wheel,8)
    assert.equal(preview.part,sign>0?'左前角':'右前角')
    const err=Math.abs(preview.distance-distance)
    assert.ok(err<2e-7)
    metrics.maxTangentPreviewErrorM=Math.max(metrics.maxTangentPreviewErrorM,err)
    for(const hz of rates){
      const s={...createState(layout,car),gear:'D',wheel}
      for(let i=0;i<hz*3&&!s.hit;i++)step(s,layout,car,{gas:true},1/hz)
      assert.ok(s.hit&&s.hold&&s.v===0&&s.gap>0&&s.gap<1e-8)
      const retreat=distance-R*Math.abs(s.pose.yaw)
      assert.ok(retreat>0&&retreat<.00005)
      metrics.maxTangentStopErrorM=Math.max(metrics.maxTangentStopErrorM,retreat)
      s.gear='R'
      step(s,layout,car,{gas:true},.25)
      assert.ok(!s.hit&&s.gap>1e-5)
      metrics.grazes++
    }
    wall.z-=.000001
    assert.equal(sweep(start,layout,car,wheel,8),null)
  }
})

test('braking to zero mid-turn retains only the actual moving section',()=>{
  const car=fleet[0], layout={start:{x:0,z:0,yaw:0},obstacles:[]}
  for(const dir of [-1,1]){
    const s={...createState(layout,car),gear:dir<0?'R':'D',v:dir*.01,hold:false,wheel:3}
    const t=.01/3.4,ds=dir*.01*t/2
    step(s,layout,car,{gas:true,brake:true,center:true},1/60)
    assert.ok(s.hold&&s.v===0&&s.wheel===0)
    assert.ok(Math.abs(s.pose.yaw-ds*curvature(car,3-180*t))<1e-15)
  }
})
test.after(()=>console.log('Joint steering / tangency',JSON.stringify(metrics)))

test('first contact time within frame, acceleration, cruise, braking and stationary steering',()=>{
  const car=fleet[0],start={x:0,z:0,yaw:0},distance=.095
  for(const hz of [...rates,5])for(const dir of [-1,1]){
    const wall={x:0,z:-dir*(car.l/2+distance+.1),w:20,l:.2}
    const layout={start,obstacles:[wall]}
    for(const [v,input,time] of [
      [0,{gas:true},Math.sqrt(2*distance/1.35)],
      [creep,{creep:true},distance/creep],
      [1,{gas:true,brake:true},(1-Math.sqrt(1-2*3.4*distance))/3.4]
    ]){
      const s={...createState(layout,car),gear:dir<0?'R':'D',hold:false,v:dir*v}
      for(let frame=0;frame<hz&&!s.hit;frame++){
        const elapsed=step(s,layout,car,input,1/hz)
        if(!s.hit)assert.equal(elapsed,undefined)
        else assert.ok(Math.abs(frame/hz+elapsed-time)<1e-10)
      }
      assert.ok(s.hit&&s.hold&&s.v===0)
    }
    const half=Math.sqrt(car.tireRadius**2-(car.tireRadius-.3)**2)
    const protrusion=1.15-.125-car.track/2
    const angle=Math.asin(protrusion/Math.hypot(half,.1225))-Math.atan2(.1225,half)
    const k=Math.tan(angle)/(car.wb+Math.tan(angle)*car.track/2)
    const time=Math.atan(k*car.wb)*car.ratio/(2*Math.PI)
    layout.obstacles=[{x:dir*1.15,z:-1.82,w:.25,l:.25,h:.3}]
    for(const gear of ['P','N','R','D']){
      const s={...createState(layout,car),gear}
      for(let frame=0;frame<hz&&!s.hit;frame++){
        const elapsed=step(s,layout,car,{steering:dir},1/hz)
        if(!s.hit)assert.equal(elapsed,undefined)
        else assert.ok(Math.abs(frame/hz+elapsed-time)<1e-10)
      }
      assert.ok(s.hit&&s.hold&&s.v===0)
    }
  }
})
