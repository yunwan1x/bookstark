import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {createState,step} from '../src/physics/motor.js'
import {angles} from '../src/physics/physics.js'
import {dialPoint,startWheelDrag} from '../src/controls/wheel-input.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const T=await import('three')
const {makeSight}=await import('../src/camera/sight.js')
const {wheelMount,wheelRotor,rotorAngle}=await import('../src/cockpit/dashboard.js')
const {observeDriver}=await import('../src/driver/observer.js')
const {driverCamera,lookAtMirror}=await import('../src/mirrors/optics.js')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
hook.deregister()

const rad=Math.PI/180
const at=(a,r=1)=>({x:r*Math.sin(a*rad),y:-r*Math.cos(a*rad)})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const home={x:0,z:0,yaw:0}

test('小圆盘按相对极角转动，可跨过正负 180°、换手、在限位立即反向',()=>{
  const box={left:42,top:16,width:120,height:120}
  const sample=a=>{
    const p=at(a)
    return dialPoint(102+p.x*60,76+p.y*60,box)
  }
  assert.equal(dialPoint(1,2,{...box,height:0}),null)
  for(const sign of [-1,1]){
    const move=startWheelDrag(sample(23),0,540)
    for(let i=1;i<=180;i++)move(sample(23+i*sign))
    assert.equal(move(sample(23+180*sign)),180*sign)
    for(let i=179;i>=0;i--)move(sample(23+i*sign))
    assert.equal(move(sample(23)),0)
    for(let i=0;i<=630;i+=15)near(move(sample(23+i*sign)),sign*Math.min(i,540))
    near(move(sample(23+615*sign)),525*sign)
    const regrab=startWheelDrag(sample(-90),525*sign,540)
    near(regrab(sample(-90)),525*sign)
    near(regrab(sample(-90-90*sign)),435*sign)
  }
})

test('经过轴心、隔空重抓、中心抖动和快速直穿不能触发错误半圈',()=>{
  const move=startWheelDrag(at(0),65,432)
  near(move(at(90,.12)),65)
  near(move(at(180)),65)
  near(move(at(0)),65)
  near(move(at(30)),95)
  near(move(null),95)
  near(move(at(150)),95)
  near(move(at(210)),155)
})

// Exercise the same mount, torus, camera and matrices used in WebGL.
function rig(t,car,mirrors){
  const prior=globalThis.document
  globalThis.document={getElementById:()=>null,querySelectorAll:()=>[]}
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document})
  const cabin=new T.Group(),mount=wheelMount(car),rot=wheelRotor()
  const monitor=[0,1].map(()=>new T.Mesh(new T.PlaneGeometry(.24,.13)))
  mount.add(rot.rotor);cabin.add(mount)
  if(mirrors)cabin.add(mirrors.group)
  const eye=makeSight(cabin,mirrors||{glasses:[]},{...rot,monitor})
  const camera=new T.PerspectiveCamera()
  function draw(w,h,extra={},wheel=0,pose=home){
    const cfg={...defaultEye(),look:0,headPitch:0,...extra}
    cabin.position.set(pose.x,0,pose.z)
    cabin.rotation.y=-pose.yaw
    rot.rotor.rotation.z=rotorAngle(wheel)
    mirrors?.update(cfg)
    cabin.updateMatrixWorld(true)
    driverCamera(camera,pose,car,cfg,w/h)
    if(cfg.station)observeDriver(camera,cabin,car,w/h,cfg.station)
    eye.sync(camera,cfg,cfg.station)
  }
  function project(a,r=1){
    const hand=at(a,r)
    const p=new T.Vector3(.163*hand.x,-.163*hand.y,.022)
      .applyMatrix4(mount.matrixWorld).project(camera)
    return [(1+p.x)/2,(1-p.y)/2]
  }
  return {eye,draw,project}
}

for(const car of driverCars)test(car.name+' · 仪表机位可以拖动实际盘沿，切回主驾后命中位置同步恢复',t=>{
  const {eye,draw,project}=rig(t,car)
  for(const [w,h] of [[812,375],[1366,768],[390,844]]){
    draw(w,h)
    const normal=eye.wheelBounds
    draw(w,h,{station:'hands'})
    const [cx,cy]=project(0,0)
    near(eye.wheelBounds.cx,cx);near(eye.wheelBounds.cy,cy)
    assert(cy<normal.cy)
    const start=eye.wheelPoint(...project(-60))
    const move=startWheelDrag(start,0,car.lock)
    for(let a=-60;a<=65;a+=5){
      const p=project(a)
      assert(eye.wheelHit(...p,w,h))
      near(move(eye.wheelPoint(...p)),a+60)
    }
    draw(w,h)
    near(eye.wheelBounds.cy,normal.cy)
  }
})

test('镜面刷新优先级跟随实际注视位置，横竖屏和侧身不误判边缘露出的镜片',t=>{
  const car=driverCars.find(c=>c.id==='sealdmi')
  const {eye,draw}=rig(t,car,makeMirrors(car,[{},{},{}],true))
  for(const [w,h] of [[1280,720],[390,844]])for(const side of [-5,0,8]){
    const cfg={...defaultEye(),fov:112,neck:true,side,seat:-4}
    draw(w,h,cfg)
    assert.equal(eye.centralMirror,-1)
    for(let i=0;i<3;i++){
      const aim=lookAtMirror(car,cfg,i)
      draw(w,h,{...cfg,...aim})
      assert.equal(eye.centralMirror,i)
      draw(w,h,{...cfg,...aim},210,{x:6,z:-2,yaw:1.8})
      assert.equal(eye.centralMirror,i)
    }
  }
})

for(const car of driverCars)test(car.name+' · 可见盘沿按真实盘心和眼点解算，转动、移车及屏外盘心均不产生漂移',t=>{
  const {eye,draw,project}=rig(t,car)
  for(const [w,h] of [[390,844],[844,390],[1600,900]]){
    for(const cfg of [{},{fov:96,neck:false},{seat:-12,side:9,height:-6,look:.22,headPitch:-.21},
      {seat:-4,neck:true,eyeSide:-1,look:-.19,headPitch:-.30,fov:104}]){
      draw(w,h,cfg,202)
      const b=eye.wheelBounds
      assert.ok(b&&b.w>0&&b.h>0)
      if(w===844&&cfg.fov===96)assert.ok(b.cy>1,'盘心应在下边界以外')
      const start=project(-20)
      const move=startWheelDrag(eye.wheelPoint(...start),202,car.lock)
      for(let a=-20;a<=50;a+=5){
        const pose={x:4.5*Math.sin(a*rad),z:1,yaw:(a-20)*rad}
        draw(w,h,cfg,222+a,pose)
        const p=project(a),q=eye.wheelPoint(...p)
        near(q.x,at(a).x);near(q.y,at(a).y)
        near(move(q),222+a)
        if(p.every(v=>v>=0&&v<=1))assert.ok(eye.wheelHit(...p,w,h))
      }
      const centre=project(0,0)
      near(centre[0],b.cx);near(centre[1],b.cy)
    }
  }
  draw(844,390)
  const [x,y]=project(0,.182/.163)
  assert.ok(eye.wheelHit(x,y-12/390,844,390))
  assert.ok(!eye.wheelHit(x,y-35/390,844,390))
  draw(844,390,{look:Math.PI})
  assert.equal(eye.wheelBounds,null)
  assert.equal(eye.wheelPoint(x,y),null)
  assert.equal(eye.wheelHit(x,y,844,390),false)
})

test('角度输入经原车限位和电机速率传递至左右前轮',()=>{
  for(const car of driverCars){
    const layout=makeLayout(7,car)
    const s=createState(layout,car)
    s.gear='P'
    const move=startWheelDrag(at(0),0,car.lock)
    let target
    for(let a=1;a<=600;a++)target=move(at(-a))
    near(target,-car.lock)
    step(s,layout,car,{target},.25)
    near(s.wheel,-90)
    step(s,layout,car,{target},2)
    near(s.wheel,-car.lock)
    const {left,right}=angles(car,s.wheel)
    assert.ok(left<right&&right<0)
    assert.deepEqual(s.pose,layout.start)
  }
})

test('抓住轮盘后另一只手转头，首指在固定投影上继续拖动',t=>{
  const {eye,draw,project}=rig(t,driverCars[0])
  draw(1600,900)
  const fixed=eye.gripPlane(),first=project(0),second=project(33)
  const drag=startWheelDrag(fixed(...first),54,432)
  draw(1600,900,{look:-2,headPitch:.2})
  assert.equal(eye.wheelBounds,null)
  near(drag(fixed(...first)),54)
  near(drag(fixed(...second)),87)
})
