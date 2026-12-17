import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {eyePoint} from '../src/camera/eye-pose.js'
import {driverPitch} from '../src/cockpit/display.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {lookAtMirror,mirrorGeometry,driverCamera,driver,transform}=await import('../src/mirrors/optics.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
const {cabinOcclusion}=await import('../src/cockpit/cabin-occlusion.js')
const {PerspectiveCamera,Raycaster,Vector3:V}=await import('three')
hook.deregister()
const home={x:0,z:0,yaw:0},rad=Math.PI/180
const cfg={...defaultEye(),look:0,headPitch:0,expand:-1,displayAspect:1680/1008,currentGaze:true}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y)

test('actual SU7 door pedestal blocks the previously green ground point in the starting pose',()=>{
  const car=driverCars.find(c=>c.id==='su7')
  const layout=makeLayout(0,car),p=layout.start
  const target=transform(p,new V(-2.8,0,-3))
  const see=makeVision(layout,car,p,cfg)
  assert.equal(see.direct(target.x,target.z,0),false)
  assert.equal(see(target.x,target.z,0),0)
  const center=eyePoint(car,cfg)
  assert.ok(cabinOcclusion(car,cfg,new V().copy(center))(-2.8,0,-3))
})

test('eye midpoint follows a rigid rotation and eye separation survives travel stops',t=>{
  let cases=0
  for(const car of driverCars)for(const height of [-10,0,12])for(const seat of [-14,0,14])for(const side of [-10,0,10]){
    for(const look of [-180,-135,-106,-75,-25,0,45,75,88,135,180])for(const headPitch of [-40,-20,0,20,35])for(const ipd of [50,65,76]){
      const set={...cfg,neck:true,binocular:true,height,seat,side,ipd,look:look*rad,headPitch:headPitch*rad}
      const [l,m,r]=[-1,0,1].map(eyeSide=>driver(car,{...set,eyeSide}))
      near(l.distanceTo(r),ipd/1000)
      near(l.clone().lerp(r,.5).distanceTo(m),0)
      if(!height&&!seat&&!side){
        const yaw=Math.min(135,Math.max(-135,look))
        const torso=(yaw-Math.min(75,Math.max(-75,yaw)))*rad
        const pivot=new V(-.21*car.w,car.eye-.08,.09)
        pivot.add(new V(0,0,-.07).applyAxisAngle(new V(0,1,0),-torso))
        const offset=new V(0,.08,-.10).applyAxisAngle(new V(1,0,0),headPitch*rad)
        offset.applyAxisAngle(new V(0,1,0),-yaw*rad)
        near(pivot.add(offset).distanceTo(m),0)
      }
      for(const eye of [l,r]){
        assert.ok(eye.y<=car.h*.946-.045+1e-10)
        assert.ok(Math.abs(eye.x)<car.w*(.45-.08*(eye.y/car.h-.61)/.35))
        assert.ok(eye.z>car.l*(-.192+.14*(eye.y/car.h-.61)/.35))
      }
      cases++
    }
  }
  t.diagnostic(JSON.stringify({cases}))
})

test('a fixed seat reference preserves camera attitude and changes the bonnet projection',()=>{
  for(const car of driverCars){
    const first={...cfg,seat:0,height:0}
    assert.equal(first.levelPitch,true)
    const second={...first,seat:14,height:10}
    near(driverPitch(car,driver(car,first),first),driverPitch(car,driver(car,second),second))
    const target=new V(-.21*car.w,.56*car.h,-.5*car.l)
    const project=q=>target.clone().project(driverCamera(new PerspectiveCamera(),home,car,q,1.7)).y
    assert.ok(project(first)>project(second)+.02)
    near(project({...first,levelPitch:false}),project({...second,levelPitch:false}))
  }
})

test('新坐姿平视和转头看内镜都能透过后风挡看见正后方，调座椅或切换曲率不转动镜架',t=>{
  let views=0
  for(const car of driverCars){
    const cabin=makeCabin(car),mirrors=makeMirrors(car,[{},{},{}])
    const q={...cfg,displayAspect:16/9}
    cabin.add(mirrors.group)
    mirrors.update(q)
    cabin.updateMatrixWorld(true)
    for(const i of [0,1,2]){
      const normal=mirrorGeometry(home,car,q,i).n
      for(const change of [{seat:14,height:-10},{seat:-14,height:12},{convex:false}]){
        near(normal.distanceTo(mirrorGeometry(home,car,{...q,...change},i).n),0)
      }
    }
    for(const focused of [false,true]){
      const set=focused?{...q,...lookAtMirror(car,q,1)}:q
      const cam=driverCamera(new PerspectiveCamera(),home,car,set,set.displayAspect)
      const see=makeVision({},car,home,set)
      const g=mirrorGeometry(home,car,set,1)
      for(const z of [8,15])for(const x of focused?[-1,0,1]:[0]){
        const target=new V(x,car.eye,z)
        const frame=see.reflection(1,x,z,car.eye)
        assert.ok(frame,JSON.stringify({vehicle:car.id,focused,x,z}))
        if(focused&&!x)assert.ok(Math.abs(frame.u-.5)<.06)
        const point=g.center.clone().addScaledVector(g.right,g.w*(frame.u-.5)).addScaledVector(g.up,g.h*(.5-frame.v))
        const projected=point.clone().project(cam)
        assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1)
        const ray=new Raycaster()
        ray.setFromCamera(projected,cam)
        const first=ray.intersectObject(cabin,true)[0]
        assert.equal(first?.object,mirrors.glasses[1])
        // Check the outgoing ray against the rendered rear seats, pillars
        // and trim independently of the analytic rear-aperture calculation.
        const bounce=ray.ray.direction.clone().reflect(g.n)
        assert.ok(bounce.distanceTo(target.clone().sub(point).normalize())<1e-8)
        ray.set(point,bounce)
        ray.near=.0001
        ray.far=target.distanceTo(point)
        assert.equal(ray.intersectObject(cabin,true).length,0)
        views++
      }
    }
  }
  t.diagnostic(JSON.stringify({views}))
})

test('mirror focus solves for a moving final eye and leaves mirror normals unchanged',t=>{
  let samples=0
  for(const car of driverCars)for(const i of [0,1,2])for(const seat of [-14,0,14])for(const height of [-10,0,12])for(const side of [-10,0,10])for(const neckDepth of [6,10,14])for(const neckDrop of [0,8,14])for(const eyeSide of [-1,0,1]){
    const a={...cfg,neck:true,seat,height,side,neckDepth,neckDrop,eyeSide,ipd:76}
    const c={...a,...lookAtMirror(car,a,i)}
    const g=mirrorGeometry(home,car,c,i)
    near(mirrorGeometry(home,car,cfg,i).n.distanceTo(g.n),0)
    const cam=driverCamera(new PerspectiveCamera(),home,car,c,21/9)
    const ndc=g.center.clone().project(cam)
    assert.ok(Math.max(Math.abs(ndc.x),Math.abs(ndc.y),Math.abs(ndc.z))<=1)
    const err=cam.getWorldDirection(new V()).angleTo(g.center.clone().sub(g.eye))/rad
    if(Math.abs(c.headPitch)<19.99*rad)assert.ok(err<1.3)
    samples++
  }
  t.diagnostic(JSON.stringify({samples}))
})

test('binocular map uses only actual left/right views, while single-channel labels follow displayed eye',t=>{
  const car=driverCars[0],a={...cfg,binocular:true,neck:true,look:-35*rad,eyeSide:-1}
  const see=makeVision({},car,home,a)
  const l=makeVision({},car,home,{...a,binocular:false})
  const r=makeVision({},car,home,{...a,eyeSide:1,binocular:false})
  let disagree=0,cases=0
  for(let x=-5;x<5;x+=.21)for(let z=-6;z<6;z+=.23)for(const y of [0,.8,1.7]){
    const u=l(x,z,y),v=r(x,z,y)
    if(u!==v)disagree++
    assert.equal(see(x,z,y),!u?v:!v?u:Math.min(u,v))
    assert.equal(see.direct(x,z,y),l.direct(x,z,y))
    assert.deepEqual(see.reflection(0,x,z,y),l.reflection(0,x,z,y))
    cases++
  }
  assert.ok(disagree>0)
  t.diagnostic(JSON.stringify({cases,disagree}))
})

test('accelerated cabin intersections agree with a separate full Three.js Raycaster',t=>{
  const car=driverCars[0],cabin=makeCabin(car),mirrors=makeMirrors(car,[{},{},{}])
  cabin.add(mirrors.group)
  let rays=0,blocked=0
  const ray=new Raycaster()
  for(const [yaw,lens,eyeSide,tilt=0] of [[0,true,0],[-47,true,-1],[55,false,1],[140,true,1],[-135,true,-1,35],[135,false,1,-40],[0,true,1,-40]]){
    const set={...cfg,neck:true,look:yaw*rad,headPitch:tilt*rad,convex:lens,eyeSide,mirror:[[7,4],[0,0],[-6,-7]]}
    mirrors.update(set)
    cabin.updateMatrixWorld(true)
    const cam=driverCamera(new PerspectiveCamera(),home,car,set,cfg.displayAspect)
    const check=cabinOcclusion(car,set,driver(car,set))
    for(let i=0;i<15;i++)for(let j=0;j<9;j++){
      ray.setFromCamera({x:(i+.49)/7.5-1,y:(j+.52)/4.5-1},cam)
      ray.near=cam.near/ray.ray.direction.dot(cam.getWorldDirection(new V()))
      ray.far=6
      const pt=ray.ray.at(ray.far,new V())
      const hit=ray.intersectObject(cabin,true).some(h=>h.object.visible)
      assert.equal(check(pt.x,pt.y,pt.z),hit)
      rays++;if(hit)blocked++
    }
  }
  assert.ok(blocked>0&&blocked<rays)
  t.diagnostic(JSON.stringify({rays,blocked}))
})

test('interior mirror rays after the glass meet the same passenger seat as the rendered view',t=>{
  let rays=0,totalBlocked=0
  for(const car of driverCars){
    const cabin=makeCabin(car),seat=cabin.getObjectByName('Passenger backrest')
    cabin.updateMatrixWorld(true)
    let blocked=0,clear=0
    for(const yaw of [0,6,12]){
      const set={...cfg,look:0,neck:false,side:-10,expand:1,mirror:[[0,0],[yaw,-3],[0,0]]}
      const mirror=mirrorGeometry(home,car,set,1)
      const hit=cabinOcclusion(car,set,mirror.eye),see=makeVision({},car,home,set)
      for(let col=1;col<20;col++)for(let row=1;row<10;row++){
        const u=col/20,v=row/10
        if((2*u-1)**4+(2*v-1)**4>1)continue
        const origin=mirror.center.clone().addScaledVector(mirror.right,(u-.5)*mirror.w).addScaledVector(mirror.up,(.5-v)*mirror.h)
        const outgoing=origin.clone().sub(mirror.eye).normalize().reflect(mirror.n)
        const target=origin.clone().addScaledVector(outgoing,4)
        const ray=new Raycaster(origin,outgoing,0,4)
        const expected=ray.intersectObject(seat).length>0
        assert.equal(hit.passenger(origin.x,origin.y,origin.z,target.x,target.y,target.z),expected)
        if(expected){
          assert.equal(see.reflection(1,target.x,target.z,target.y),null)
          blocked++
        }else if(see.reflection(1,target.x,target.z,target.y))clear++
        rays++
      }
    }
    assert.ok(blocked>0&&clear>0,car.id)
    totalBlocked+=blocked
  }
  t.diagnostic(JSON.stringify({rays,totalBlocked}))
})
