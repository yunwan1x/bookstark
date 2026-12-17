import {test} from 'node:test'
import assert from 'node:assert/strict'
import {thumbRate,lookStep,lookBetween} from '../src/controls/free-look.js'
import {eyePoint,clampPitch} from '../src/camera/eye-pose.js'
import {driverCars,defaultEye} from '../src/controls/drivers.js'

const rad=Math.PI/180
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-11,x+' vs '+y)
const front={look:0,headPitch:0}

test('摇杆中心无漂移，斜向和过量输入都不会超过满行程角速度',()=>{
  for(const [x,y] of [[0,0],[.09,.03],[-.06,.08]])assert.deepEqual(thumbRate(x,y),{x:0,y:0})
  assert.ok(thumbRate(.2,0).x>0&&thumbRate(.2,0).x<.1)
  near(thumbRate(3,-4).x,.6);near(thumbRate(3,-4).y,-.8)
  for(const x of [-3,-.7,.3,1])for(const y of [-2,-.8,0,.5,1]){
    const r=thumbRate(x,y)
    assert.ok(Math.hypot(r.x,r.y)<=1+1e-12)
    near(x*r.y-y*r.x,0)
  }
})
test('摇杆速度不依赖刷新率，松手保持肩后方向，低头与抬头采用统一限位',()=>{
  const rate=thumbRate(.7,-.51),goal=lookStep(front,rate,.5)
  for(const hz of [24,30,60,90,120,144]){
    let pose=front
    for(let f=0;f<hz/2;f++)pose=lookStep(pose,rate,1/hz)
    near(pose.look,goal.look);near(pose.headPitch,goal.headPitch)
  }
  for(const sign of [-1,1]){
    const pose=lookStep(front,thumbRate(sign,sign),5)
    near(pose.look,sign*Math.PI)
    near(pose.headPitch,(sign<0?35:-40)*rad)
    assert.deepEqual(lookStep(pose,thumbRate(0,0),1),pose)
  }
  for(const v of [NaN,undefined,Infinity])assert.equal(clampPitch(v),0)
})
test('快捷视角先经过前方再看另一侧，不越过头枕，长按返回原姿态',()=>{
  const left={look:-135*rad,headPitch:0},right={look:135*rad,headPitch:0}
  assert.deepEqual(lookBetween(left,right,.5),front)
  const start={look:-.183,headPitch:-.086}
  assert.deepEqual(lookBetween(start,right,-.5),start)
  assert.deepEqual(lookBetween(right,start,1.3),start)
  for(let i=0;i<=100;i++){
    const a=lookBetween(start,right,i/100),b=lookBetween(right,start,1-i/100)
    near(a.look,b.look);near(a.headPitch,b.headPitch)
    assert.ok(a.look>=start.look&&a.look<=right.look&&a.headPitch<=0)
  }
})
test('绕颈与躯干在 75° 连续过渡，到 135° 眼点停止，历史固定眼点仍可用',()=>{
  for(const car of driverCars)for(const sign of [-1,1]){
    const eye=(a,neck=true)=>eyePoint(car,{...defaultEye(),neck,look:sign*a*rad,headPitch:-.23})
    const a=eye(75),b=eye(75+1e-7),c=eye(135)
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-8)
    assert.ok(c.z>a.z+.1)
    assert.deepEqual(c,eye(180))
    assert.deepEqual(eye(0,false),eye(180,false))
  }
})
