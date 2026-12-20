import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {clearance as boxGap,corners,curvature} from '../src/physics/physics.js'
import {createState,nearest,rollBy,rollTwist,step,sweep} from '../src/physics/motor.js'
import {incoming,twistPose,twistVelocity} from '../src/physics/contact-response.js'
import {convexGap,obstacleContour,section} from '../src/physics/vehicle-outline.js'
import {parkingSonar,sonarDistance} from '../src/physics/parking-sonar.js'
import {clearance} from '../src/training/measure-math.js'
import {parkingSide} from '../src/ui/collision-warning.js'
import {makeLayout} from '../src/scenes/garage/layout.js'

const near=(x,y,e=1e-8)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y)
const origin={x:0,z:0,yaw:0}
const seal=driverCars.find(c=>c.id==='sealdmi')
const zeros=()=>[0,0,0,0]

test('linear distance scan agrees with exhaustive edge witnesses, including parallel and nearly tangent edges',()=>{
  for(const car of driverCars){
    const body=section(car,origin).outline
    const post=obstacleContour({},{kind:'bollard',x:.12,z:-2.54,w:.24,l:.24}).outline
    const box=corners({...origin,w:.34,l:5})
    for(const other of [body,post,box,[...body,body[0]]]){
      for(let j=0;j<48;j++){
        const yaw=[0,1e-12,-1e-12,Math.PI,Math.PI/2,j*.19][j%6]
        const p={x:j<3?car.w+1e-8:3*Math.cos(j*.17),z:j<3?0:4*Math.sin(j),yaw}
        const a=section(car,p).outline
        const expected=convexGap(a,other,{})
        near(convexGap(a,other),expected,1e-10)
        near(convexGap(other,a),expected,1e-10)
      }
    }
  }
})

test('round alley posts allow a clear diagonal corner, then stop a sweep at the stone surface',()=>{
  const post={x:1.115,z:-2.115,w:.28,l:.28,h:.7,kind:'bollard',name:'石墩'}
  const l={obstacles:[post],decor:[post]}
  const car={w:2,l:4,h:1.6,rear:.8,wb:2.6,track:1.6,tyre:'225',ratio:14,lock:540}
  const state={pose:origin,gear:'D',v:0,wheel:0,gap:nearest(origin,l,car)}
  near(state.gap,Math.hypot(.115,.115)-.14,.0007)
  near(clearance(l,car,state,post,false).distance,state.gap)
  const hit=sweep(origin,l,car,0,.2)
  assert.equal(hit.obstacle,post)
  near(hit.distance,.115-Math.sqrt(.14**2-.115**2),.0012)
  assert.equal(nearest(hit.pose,l,car),0)
  const first=obstacleContour(l,post)
  post.x+=.2
  assert.notEqual(obstacleContour(l,post),first)
  assert.equal(sweep(origin,l,car,0,.5),null)
  const planter=makeLayout(18,seal).decor.find(o=>o.kind==='bollard'&&o.w>.8)
  assert.equal(obstacleContour({},planter),planter)
})

test('kerb range follows first low-body or tyre contact in D and R, including when the bumper already overhangs the kerb',()=>{
  for(const car of driverCars)for(const h of [.16,.18])for(const gear of ['D','R'])for(const yaw of [0,1.27]){
    const sign=gear==='D'?1:-1,pose={x:-4,z:3,yaw}
    const d=(car.l/2+.15)*sign
    const o={kind:'curb',w:8,l:.1,h,x:pose.x+Math.sin(yaw)*d,z:pose.z-Math.cos(yaw)*d,yaw}
    const l={obstacles:[o],walls:[o]}
    const state={pose,gear,wheel:0,v:0,gap:nearest(pose,l,car)}
    const hit=sweep(pose,l,car,0,2*sign)
    near(sonarDistance(state,l,car),hit.distance)
    if(car===seal&&gear==='R'&&h===.16){
      assert.ok(hit.distance>.9)
      const mid=sweep(pose,l,car,0,-.6)
      assert.equal(mid,null)
      state.pose={...pose,x:pose.x-Math.sin(yaw)*.6,z:pose.z+Math.cos(yaw)*.6}
      state.gap=nearest(state.pose,l,car)
      near(sonarDistance(state,l,car),hit.distance-.6)
    }
    state.gear=gear==='D'?'R':'D'
    assert.equal(sonarDistance(state,l,car),Infinity)
  }
})

test('when stopped steering into an obstacle, report the knuckle at the touch angle',()=>{
  const car=driverCars.find(c=>c.id==='su7')
  const o={x:1.15,z:-1.82,w:.25,l:.25,h:.3,name:'矮桩'}
  const l={start:origin,obstacles:[o]},s={...createState(l,car),gear:'P'}
  let hit
  for(let i=0;i<90&&!hit;i++)step(s,l,car,{physicalContact:true,steering:1,onSteerTouch:(o,v,h)=>hit=h},1/60)
  assert.equal(hit.part,'右前轮')
  near(boxGap(hit.a,o),0,1e-9)
  assert.ok(s.gap>0)
})

test('a low block between the rear wheels reaches the underside, not the right door',()=>{
  for(const h of [.16,.18]){
    const block={x:0,z:seal.l/2+.15,w:.2,l:.1,h,kind:'curb'},l={obstacles:[block],walls:[block]}
    const s={pose:origin,gear:'R',wheel:0,gap:0,v:0}
    const hit=sweep(s.pose,l,seal,0,-1.4),ruler=clearance(l,seal,s,block)
    assert.equal(hit.part,'后部底盘')
    assert.equal(parkingSide(hit.part),'rear')
    assert.equal(ruler.part,hit.part)
    near(hit.distance,ruler.distance)
    near(hit.distance,sonarDistance(s,l,seal))
  }
})

test('a stationary steering change can expose a different tyre chord to a kerb',()=>{
  const state={pose:origin,gear:'D',wheel:0,gap:0,v:0}
  const o={x:.82,z:-(seal.l/2+.25),w:.04,l:.1,h:.16,kind:'curb'}
  const l={obstacles:[o]},read=parkingSonar()
  const start=read(state,l,seal)
  state.wheel=seal.lock
  const end=read(state,l,seal)
  assert.ok(Number.isFinite(end)&&Math.abs(start-end)>.02)
  near(end,sonarDistance(state,l,seal))
})

test('rigid twist velocity matches the swept pose derivative and wheel roll converges to no-slip steering',()=>{
  const pose={x:-.87,z:2.12,yaw:1.21},t=.127
  for(const car of driverCars)for(const wheel of [-car.lock,0,car.lock])for(const speed of [-1.7,1.3]){
    const v=incoming(pose,car,curvature(car,wheel),speed),u=twistVelocity(v,t)
    const a=twistPose(pose,v,t-1e-5),b=twistPose(pose,v,t+1e-5)
    near(u.vx,(b.x-a.x)/2e-5)
    near(u.vz,(b.z-a.z)/2e-5)
    const expected=rollBy(zeros(),car,wheel,t*speed)
    rollTwist(zeros(),car,wheel,pose,v,t).forEach((q,i)=>near(q,expected[i]))
  }
  const pivot=rollTwist(zeros(),seal,0,origin,{vx:0,vz:0,omega:.7},.1)
  assert.ok(pivot[0]<0&&pivot[2]<0)
  near(pivot[0],-pivot[1]);near(pivot[2],-pivot[3])
  const slide=rollTwist(zeros(),seal,seal.lock,origin,{vx:.4,vz:0,omega:0},.1)
  assert.ok(slide[0]<0&&slide[1]<0)
  assert.deepEqual(slide.slice(2),[0,0])
})

test('coming to rest under brake on the last contact step latches hold before creep can resume',()=>{
  const l={start:origin,obstacles:[]},s=createState(l,seal)
  Object.assign(s,{gear:'D',hold:false,v:.01,rigid:{vx:0,vz:-.01,omega:0,sign:1,still:false}})
  step(s,l,seal,{brake:true,physicalContact:true,creep:true},1/120)
  assert.equal(s.rigid,undefined)
  assert.ok(s.hold)
  step(s,l,seal,{physicalContact:true,creep:true},.5)
  assert.equal(s.v,0)
})

test('distance hint never reorders witness ties, skips edited objects or hides the final substep',()=>{
  const a={w:2,l:.2,x:0,z:-4},b={...a,z:-3},layout={obstacles:[a,b],start:origin}
  const s=createState(layout,seal)
  a.z=b.z
  const report={}
  near(nearest(origin,layout,seal,report),s.gap)
  assert.equal(report.obstacle,a)
  layout.obstacles.pop()
  a.z=-5
  s.gear='D'
  step(s,layout,seal,{gas:true,steering:1,physicalContact:true},.28)
  near(s.gap,nearest(s.pose,layout,seal,{},s.wheel))
  assert.ok(s.gap>2)
})
