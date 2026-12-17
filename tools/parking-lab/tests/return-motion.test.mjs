import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars,driverPreferences,restoreDriver} from '../src/controls/drivers.js'
import {step,createState,nearest} from '../src/physics/motor.js'
import {angles,curvature} from '../src/physics/physics.js'

const site={start:{x:0,z:0,yaw:0},obstacles:[],includeMirrors:true}
const [su7]=driverCars
const max=7/3.6
function start(car=su7,gear='D',wheel=180,v=max){
  return {...createState(site,car),gear,wheel,v:gear==='R'?-v:v,hold:!v}
}
const gas={gas:true,returnMode:2}
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
for (const car of driverCars){
  for (const gear of ['D','R'])test(car.id+' '+gear+' gradual, symmetric, bounded return and wheel angles',()=>{
    const s=start(car,gear,car.lock),other=start(car,gear,-car.lock)
    for(let n=0;n<1800&&s.wheel;n++){
      const a=s.wheel,b=angles(car,a)
      step(s,site,car,gas,1/120);step(other,site,car,gas,1/120)
      assert.ok(s.wheel>=0&&s.wheel<a&&a-s.wheel<=3+1e-8)
      const w=angles(car,s.wheel)
      assert.ok(w.left<=b.left&&w.right<=b.right)
      near(s.wheel,-other.wheel);near(s.pose.x,-other.pose.x)
      near(s.pose.yaw,-other.pose.yaw);near(s.pose.z,other.pose.z)
    }
    assert.equal(s.wheel,0)
  })
}

test('release is a function of rolling distance, not frame count or elapsed time',()=>{
  const end=[]
  for(const hz of [10,24,30,60,90,120,144,240]){
    const s=start()
    for(let i=0;i<hz;i++)step(s,site,su7,gas,1/hz)
    const x=max*1.6
    near(s.wheel,180*(1+x)*Math.exp(-x))
    end.push(s.pose)
  }
  for(const p of end)for(const k of ['yaw','x','z'])near(p[k],end[0][k],.00001)
  const c=start(su7,'D',180,2.5/3.6)
  step(c,site,su7,{creep:true,returnMode:2},7/2.5)
  near(c.wheel,180*(1+max*1.6)*Math.exp(-max*1.6))
  const r=start(su7,'R')
  step(r,site,su7,gas,1)
  near(r.wheel,180*(1+max*.48)*Math.exp(-max*.48))
})

test('braking stops the handwheel with the car, grip cancels velocity, manual C still works',()=>{
  const s=start()
  step(s,site,su7,gas,.25)
  const held=s.wheel
  step(s,site,su7,{...gas,held:true},.6)
  assert.equal(s.wheel,held)
  step(s,site,su7,{brake:true,returnMode:2},1)
  const x=1.6*max*max/(2*3.4)
  near(s.wheel,held*(1+x)*Math.exp(-x))
  assert.ok(s.hold&&!s.v&&!s.returnMotion)
  const angle=s.wheel
  for(const gear of ['P','R','N','D']){
    s.gear=gear
    step(s,site,su7,{creep:true,returnMode:2},2)
    assert.equal(s.wheel,angle)
  }
  step(s,site,su7,{center:true,returnMode:2},1)
  assert.equal(s.wheel,0)
})
test('off, reverse excluded, held, precise and unconfigured inputs keep a constant radius',()=>{
  for(const input of [{returnMode:0},{returnMode:1},{returnMode:2,held:true},{returnMode:2,target:180},{}]){
    const s=start(su7,'R')
    step(s,site,su7,{gas:true,...input},1)
    assert.equal(s.wheel,180);near(s.pose.yaw,-curvature(su7,180)*max)
  }
  for(const val of [0,1,2]){
    const data=driverPreferences(su7,{returnMode:val},{})
    assert.equal(restoreDriver(data).settings.returnMode,val)
  }
  for(const val of [null,'2',true,3,-1])assert.equal(restoreDriver({returnMode:val}).settings.returnMode,undefined)
})
test('fast swipe completes inside a frame, then decays on the remaining distance',()=>{
  const s=start(su7,'D',0)
  step(s,site,su7,{...gas,target:45,releaseTarget:true},.275)
  const x=1.6*max*.15
  near(s.wheel,45*(1+x)*Math.exp(-x))
  assert.ok(s.targetReached)
})
test('hands-off motion updates the arc and stops at first contact, without penetrating',()=>{
  const layout={...site,obstacles:[{x:0,z:-3.75,yaw:0,w:12,l:.2,name:'wall'}]}
  const s=start(),fixed=start()
  const elapsed=step(s,layout,su7,gas,1)
  step(fixed,layout,su7,{...gas,held:true},1)
  assert.ok(elapsed>0&&elapsed<1&&s.hit&&!s.v&&s.hold&&!s.returnMotion)
  assert.ok(0<s.wheel&&s.wheel<fixed.wheel&&s.pose.yaw<fixed.pose.yaw)
  const gap=nearest(s.pose,layout,su7,null,s.wheel)
  assert.ok(gap>0&&gap<.00001)
  const x=1.6*max*elapsed
  near(s.wheel,180*(1+x)*Math.exp(-x),.003)
})
