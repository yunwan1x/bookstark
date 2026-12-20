import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as nodeModule from 'node:module'
import {cars,makeLayout} from '../src/scenes/garage/layout.js'
import {rearPixel} from '../src/camera/camera.js'
import {createState,step} from '../src/physics/motor.js'

const vendor = new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=nodeModule.registerHooks?.({
  resolve(specifier,context,next) {
    const out=next(specifier==='three'?vendor:specifier,context)
    if(specifier==='three'||context.parentURL===vendor)out.format='module'
    return out
  }
})
const {makeVision}=await import('../src/mirrors/visibility.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {Raycaster,Vector3}=await import('three')
const {mirrorGeometry,driver}=await import('../src/mirrors/optics.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
hook?.deregister()

const pose={x:0,z:0,yaw:0},car=cars[0]
const cfg={height:0,side:0,seat:0,look:0,fov:96,convex:true,radius:120,camera:true,mirror:[[0,0],[0,0],[0,0]]}

test('front blind boundary follows independent hood intercept as seat moves',()=>{
  for(const c of cars)for(const height of [-10,0,5,12])for(const seat of [-14,0,14]){
    const v=makeVision({},c,pose,{height,seat})
    const hood=.49*c.h,eye=c.eye+height*.01,reach=c.l/2-.08-seat*.01
    const x=-c.w*.21
    for(const y of [0,.30]){
      const distance=(hood-y)*reach/(eye-hood)
      assert.equal(v(x,-c.l/2-distance+.001,y),0)
      assert.equal(v(x,-c.l/2-distance-.001,y),1)
    }
  }
  const v=makeVision({},car,pose)
  assert.equal(v(0,-5.80,0),0)
  assert.equal(makeVision({},car,pose,{height:5})(0,-5.80,0),1)
  assert.equal(v(0,-3,.30),0)
  assert.equal(v(0,-3,1.7),1)
})

test('a sight line clearing the shoulder of a round post is not hidden by its old square corner',()=>{
  const eye=driver(car,cfg),post={kind:'bollard',w:.28,l:.28,h:1.8,x:eye.x+.16,z:-3.5,yaw:Math.PI/4}
  const visible=o=>makeVision({obstacles:[o]},car,pose,cfg).direct(eye.x,-6,eye.y)
  assert.equal(visible({...post,kind:'wall'}),false)
  assert.equal(visible(post),true)
  assert.equal(visible({...post,x:eye.x+.10}),false)
  assert.equal(visible({...post,x:eye.x+.10,h:.7}),true)
})

test('A pillar parallax, B post, rear pillar and near door sill',()=>{
  const front=makeVision({},car,pose)
  const lean=makeVision({},car,pose,{side:-10})
  assert.equal(front(-3.35,-4,car.eye),0)
  assert.equal(lean(-3.35,-4,car.eye),1)
  const side=makeVision({},car,pose,{look:Math.PI/2})
  assert.equal(front(3,0,car.eye),0)
  assert.equal(side(3,0,car.eye),1)
  assert.equal(side(3,0,.3),0)
  assert.equal(side.direct(3,.8,car.eye),false)
  // Trace the edge of the curved head restraint independently through
  // the actual triangles, including the ray past its rounded corner.
  const cabin=makeCabin(car),eye=driver(car,cfg)
  cabin.updateMatrixWorld(true)
  const active=makeVision({},car,pose,{...cfg,look:Math.PI/2,currentGaze:true,displayAspect:16/9})
  for(const [z,expected] of [[1.45,false],[1.50,false],[1.6,true],[1.8,true]]){
    const toward=new Vector3(3,car.eye,z).sub(eye)
    const ray=new Raycaster(eye,toward.clone().normalize(),.045,toward.length())
    const hit=ray.intersectObject(cabin,true)[0]
    assert.equal(hit?.object.name,expected?undefined:'Passenger backrest')
    assert.equal(side.direct(3,z,car.eye),expected)
    assert.equal(active.direct(3,z,car.eye),expected)
  }
  assert.equal(side.direct(3,3.9,car.eye),false)
  assert.equal(makeVision({},car,pose,{look:Math.PI})(0,5,car.eye),1)
})

test('mirror visibility agrees with independently generated rays inside and outside the aperture',t=>{
  for(const convex of [false,true]){
    let count=0
    for(const c of cars)for(const radius of convex?[100,120,170,200]:[120])for(const i of [0,2]){
      for(const shift of [-1,0,1])for(const yaw of [-12,0,12])for(const pitch of [-12,0,12]){
        const settings={...cfg,convex,radius,height:shift*10,seat:shift*14,side:shift*10,mirror:Array(3).fill([yaw,pitch])}
        const see=makeVision({},c,pose,settings)
        const g=mirrorGeometry(pose,c,settings,i)
        for(const u of [-.02,.01,.2,.45,.5,.7,.99,1.02])for(const v of [-.02,.05,.3,.65,.95,1.02]){
          let origin,ray
          if(convex)({ray,origin}=sphereRay(g,radius/100,u,v))
          else {
            origin=g.center.clone().addScaledVector(g.right,(u-.5)*g.w).addScaledVector(g.up,(.5-v)*g.h)
            ray=origin.clone().sub(g.eye).normalize().reflect(g.n)
          }
          const point=origin.clone().addScaledVector(ray,1.95)
          // The aperture test only uses rays that stay clear of the car body.
          if(Math.abs(point.x)<c.w*.5+.01||Math.abs(origin.x)<c.w*.5+.01||point.x*origin.x<0)continue
          assert.equal(see.mirror(point.x,point.z,point.y)===i,(2*u-1)**4+(2*v-1)**4<=1)
          count++
        }
      }
    }
    assert.ok(count>2000)
    t.diagnostic((convex?'Spherical':'Planar')+' tested rays '+count)
  }
})

test('rear lens footprint agrees with projection; auxiliary monitor is not counted',()=>{
  for(const c of cars){
    const v=makeVision({},c,pose),off=makeVision({},c,pose,{camera:false})
    for(let x=-7;x<=7;x+=.47)for(let z=c.l/2+.05;z<9;z+=.37)for(const y of [0,.3,.8,1.7]){
      const {depth,u,v:row}=rearPixel(c,{x,y,z})
      assert.equal(v.rear(x,z,y),depth>=.045&&depth<=80&&u>=0&&u<=1&&row>=0&&row<=1)
      assert.equal(off.rear(x,z,y),false)
    }
  }
  const v=makeVision({},car,pose)
  assert.equal(v(0,4,0),3)
  assert.equal(makeVision({},car,pose,{camera:false})(0,4,0),0)
  assert.equal(v(0,4,1.1),2)
  assert.equal(v.mirror(0,4,1.1),1)
  assert.equal(v(1.5,4,.8),2)
  assert.ok(v.rear(1.5,4,.8))
})

test('occluders block only the sections they cover, including reflected and rear lens paths',()=>{
  const obstacle={x:0,z:-4,w:1.2,l:.4,h:1.4,yaw:.2}
  const test=makeVision({props:[obstacle]},car,pose)
  assert.equal(test(0,-7,1.2),0)
  assert.equal(test(0,-7,1.7),1)
  assert.equal(test(0,-4,1.2,obstacle),1)
  assert.equal(test(0,-3,1.2),1)
  assert.equal(makeVision({pillars:[{...obstacle,h:undefined}]},car,pose)(0,-7,1.7),0)
  assert.equal(makeVision({parked:[{...car,x:0,z:-5,yaw:.37}]},car,pose)(0,-9,1.2),0)
  const rear={x:0,z:3.5,w:.55,l:.3,h:1.4}
  const blind=makeVision({props:[rear]},car,pose)
  assert.equal(blind(0,5,0),0)
  assert.equal(blind(0,5,1.1),0)
  assert.equal(blind(0,5,1.1,rear),2)
  assert.equal(blind(0,5,0,rear),3)
})

test('view is rigidly attached to vehicle and responds to motion',()=>{
  const layout=makeLayout(0,car)
  const original=makeVision(layout,car,layout.start)
  const yaw=1.735,c=Math.cos(yaw),s=Math.sin(yaw)
  const transform=p=>({...p,x:p.x*c-p.z*s+4,z:p.x*s+p.z*c-6,yaw:yaw+(p.yaw||0)})
  const alternate=makeVision({obstacles:layout.obstacles.map(transform)},car,transform(layout.start))
  for(let x=-4;x<=14;x+=.637)for(let z=-8;z<8;z+=.521)for(const h of [0,.3,.8,1.7]){
    const p=transform({x,z})
    assert.equal(alternate(p.x,p.z,h),original(x,z,h))
  }
  assert.equal(makeVision({},car,pose)(0,-6.5,0),1)
  assert.equal(makeVision({},car,{...pose,z:-1})(0,-6.5,0),0)
})

test('prop hidden below rear field still stops the vehicle',()=>{
  const bar={x:0,z:2.49,w:.55,l:.08,h:.3}
  const layout={start:pose,obstacles:[bar],props:[bar]}
  const vision=makeVision(layout,car,pose)
  assert.equal(vision(0,bar.z,bar.h,bar),0)
  const s=createState(layout,car)
  step(s,layout,car,{gas:true},2)
  assert.ok(s.hit&&s.hold)
  assert.ok(s.pose.z+car.l/2<=bar.z-bar.l/2)
})
