import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {lookAtMirror,mirrorGeometry,driverCamera}=await import('../src/mirrors/optics.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
const {PerspectiveCamera,Raycaster,Vector3}=await import('three')
const {gaugeText}=await import('../src/cockpit/dashboard.js')
hook.deregister()
const home={x:0,z:0,yaw:0}
const initial={...defaultEye(),look:0,headPitch:0,displayAspect:1680/1008,currentGaze:true}
test('4.3 右转 47° 消失缺陷复现，镜心在车窗内且实物先于车外物体命中',()=>{
  const car=driverCars[0],cfg={...initial,neck:false,fov:96,look:47*Math.PI/180,displayAspect:1235/1008}
  const pane=mirrorGeometry(home,car,cfg,2),cam=driverCamera(new PerspectiveCamera(),home,car,cfg,cfg.displayAspect)
  const ndc=pane.center.clone().project(cam)
  // The fixed neutral elevation still contributes cos(47°)^4 at this angle.
  assert.ok(Math.abs((ndc.x+1)*617.5-868.641)<.02&&Math.abs((1-ndc.y)*504-498.351)<.02)
  const mirrors=makeMirrors(car,[{},{},{}]),cabin=makeCabin(car)
  cabin.add(mirrors.group)
  cabin.updateMatrixWorld(true)
  const ray=new Raycaster()
  ray.setFromCamera(ndc,cam)
  assert.equal(ray.intersectObject(cabin)[0].object,mirrors.glasses[2])
})
test('从驾驶位透过后视镜实体的视线不可计作直视',()=>{
  for(const car of driverCars)for(const i of [0,1,2]){
    const g=mirrorGeometry(home,car,initial,i)
    const dir=g.center.clone().sub(g.eye)
    const p=g.eye.clone().addScaledVector(dir,i===1?5:2.14)
    const v=makeVision({},car,home,{...initial,...lookAtMirror(car,initial,i)})
    assert.equal(v.direct(p.x,p.z,p.y),false)
  }
  for(const [i,x] of [[0,-1.7010936],[2,2.6380613]]){
    const car=driverCars[0],cfg={...initial,...lookAtMirror(car,initial,i)}
    assert.equal(makeVision({},car,home,cfg).direct(x,-1.1047007,.8),false)
  }
})
test('场景和盲区图按当前视场裁切镜面，镜面反射使用转头后的眼点',()=>{
  for(const car of driverCars)for(const i of [0,2])for(const neck of [true,false]){
    const config={...initial,neck}
    const focused={...config,...lookAtMirror(car,config,i)}
    const g=mirrorGeometry(home,car,focused,i)
    const neutral=mirrorGeometry(home,car,config,i)
    assert.equal(g.eye.distanceTo(neutral.eye)>.01,neck)
    const {origin,ray}=sphereRay(g,1.2,.5,.5)
    const p=origin.addScaledVector(ray,3.1),a=[p.x,p.z,p.y]
    const mirror=makeVision({},car,home,focused).reflection(i,...a)
    assert.ok(mirror&&Math.hypot(mirror.u-.5,mirror.v-.5)<1e-6)
    const away={...focused,...lookAtMirror(car,config,2-i)}
    assert.equal(makeVision({},car,home,away).reflection(i,...a),null)
    const zoomed=makeVision({},car,home,{...focused,expand:i})
    assert.equal(zoomed.rear(0,5,0),false)
    assert.equal(zoomed.direct(0,-8,car.eye),false)
  }
})
test('后视镜之外的后摄画面仅在视野里可见，转身看车尾不计入',()=>{
  for(const car of driverCars){
    const cfg={...initial,look:Math.PI}
    assert.equal(makeVision({},car,home,cfg).rear(0,5,0),false)
    assert.equal(makeVision({},car,home,{...cfg,expand:3}).rear(0,5,0),true)
  }
})
test('无辅助练习、观察题和测量页不从仪表泄漏答案',()=>{
  const st={gap:.28,gear:'R',hold:true}
  for(const cfg of [{coach:false},{coach:true,quiz:true},{coach:true,measure:{}},{coach:true,exam:true,unassisted:true}]){
    assert.doesNotMatch(gaugeText(st,cfg),/28|cm/)
  }
  assert.match(gaugeText(st,{coach:true}),/28 cm/)
})
