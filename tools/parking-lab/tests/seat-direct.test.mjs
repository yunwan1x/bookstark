import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {seatLimits} from '../src/controls/seat-limits.js'
import {feedRect} from '../src/cockpit/display.js'
import {driverCars,defaultEye} from '../src/controls/drivers.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){return next(name==='three'?vendor:name,ctx)}})
const {seatDrag,mirrorDrag}=await import('../src/controls/adjust-seat.js')
const {mirrorGeometry}=await import('../src/mirrors/optics.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
hook.deregister()

const rect={width:922,height:680},pose={x:0,z:0,yaw:0}
test('座椅拖动从当前位置起算，向前升高，并遵守每款车的机械行程',()=>{
  for(const car of driverCars){
    const limits=seatLimits(car)
    const drag=seatDrag({width:280,height:146},limits,{seat:-4,height:0})
    assert.deepEqual(drag(0,0),[-4,0])
    assert.deepEqual(drag(26,-88/(limits.max-limits.min)),[0,1])
    assert.deepEqual(drag(1000,-1000),[14,limits.max])
    assert.deepEqual(drag(-1000,1000),[-14,limits.min])
    assert.deepEqual(drag(0,0),[-4,0])
  }
  assert.deepEqual(seatDrag(rect,{min:0,max:0},{seat:0,height:0})(0,-500),[0,0])
})
test('拒绝在留黑、圆角处起拖，首次进入调节面板沿用按下时的镜面尺寸',()=>{
  const cfg=defaultEye()
  for(const i of [0,1,2]){
    const g=mirrorGeometry(pose,driverCars[0],cfg,i)
    const r=feedRect(i,rect.width/rect.height)
    const at=(x,y,entry)=>mirrorDrag(rect,x,y,i,g,[0,0],entry)
    assert.equal(at(0,0),null)
    assert.equal(at(rect.width*r.x,rect.height*r.y),null)
    assert.equal(at(rect.width/2,0),null)
    assert.equal(at(1170,340),null)
    const drag=at(1170,340,{width:1400,height:680})
    assert.deepEqual(drag(0,0),[0,0])
    assert.deepEqual(drag(1e5,0).slice(0,1),[-12])
    assert.equal(drag(0,1e5)[1],12)
  }
})
// Independently trace the ray through the new glass position under the finger.
function reflected(g,u,v){
  if(g.radius)return sphereRay(g,g.radius,u,v).ray
  return g.center.clone().addScaledVector(g.right,(u-.5)*g.w)
    .addScaledVector(g.up,(.5-v)*g.h).sub(g.eye).normalize().reflect(g.n)
}
test('三面镜的平面和凸面模型中，镜内远景随指尖移动，调整后反射射线误差小于 0.25°',()=>{
  for(const car of driverCars)for(const convex of [false,true])for(const i of [0,1,2]){
    const cfg={...defaultEye(),convex,side:-6,seat:3}
    const r=feedRect(i,rect.width/rect.height)
    const g=mirrorGeometry(pose,car,cfg,i)
    const start=reflected(g,.5,.5)
    const [yaw0,pitch0]=cfg.mirror[i]
    const drag=mirrorDrag(rect,rect.width/2,rect.height/2,i,g,[yaw0,pitch0])
    for(const [u,v] of [[.1,0],[-.1,0],[0,.1],[0,-.1],[.09,-.08]]){
      const dx=u*r.w*rect.width,dy=v*r.h*rect.height
      const [yaw,pitch]=cfg.mirror[i]=drag(dx,dy)
      if(!v)assert.equal(Math.sign(yaw-yaw0),-Math.sign(dx))
      if(!u)assert.equal(Math.sign(pitch-pitch0),Math.sign(dy))
      const after=mirrorGeometry(pose,car,cfg,i)
      const err=start.angleTo(reflected(after,.5+u,.5+v))*180/Math.PI
      assert.ok(err<.25,[car.id,i,convex,u,v,err].join(' '))
    }
  }
})
