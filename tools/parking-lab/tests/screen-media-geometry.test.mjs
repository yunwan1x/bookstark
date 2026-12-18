import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {bindCockpitInput} from '../src/controls/cockpit-input.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(n,c,next){const r=next(n==='three'?vendor:n,c);if(n==='three'||c.parentURL===vendor)r.format='module';return r}})
const T=await import('three'),{focusForMedia}=await import('../src/camera/media-focus.js')
const {driverCamera}=await import('../src/mirrors/optics.js'),{screenMount}=await import('../src/cockpit/monitor.js')
const {surfaceUV}=await import('../src/cockpit/media-screen.js')
hook.deregister()
const car=driverCars.find(c=>c.id==='sealdmi'),m=screenMount(car)
const pose={x:0,z:0,yaw:0},orientation=new T.Quaternion().setFromEuler(new T.Euler(m.tilt,m.yaw,0,'YXZ'))
const screen=(u,v)=>new T.Vector3((u-.5)*m.width,(.5-v)*m.height,.00138).applyQuaternion(orientation).add(new T.Vector3(m.x,m.y,m.z))
test('same stock physical head unit fills a small viewport without altering the driving position or display geometry',()=>{
  const base={...defaultEye(),fov:96,look:.5,headPitch:-.2,view:0,expand:-1}
  assert.equal(focusForMedia(car,base,390,240),base)
  const cfg={...base,cockpitMedia:{phase:'empty'}},saved=structuredClone(cfg)
  assert.equal(focusForMedia(car,cfg,1536,900),cfg)
  for(const [w,h] of [[390,240],[390,844],[812,374]]){
    const f=focusForMedia(car,cfg,w,h),c=driverCamera(new T.PerspectiveCamera(),pose,car,f,w/h)
    const corners=[screen(0,0),screen(0,1),screen(1,0),screen(1,1)].map(p=>p.project(c))
    const spanX=(Math.max(...corners.map(p=>p.x))-Math.min(...corners.map(p=>p.x)))*w/2
    const spanY=(Math.max(...corners.map(p=>p.y))-Math.min(...corners.map(p=>p.y)))*h/2
    assert.ok(corners.every(p=>Math.abs(p.x)<.905&&Math.abs(p.y)<.845))
    // In wide landscape the vertical field, not the screen's width, is limiting.
    assert.ok(spanX>Math.min(w*.56,h*.89)&&spanY>Math.min(h*.72,185),'actual on-screen pixels '+spanX.toFixed(1)+'×'+spanY.toFixed(1))
  }
  assert.deepEqual(cfg,saved)
})
test('captured real-plane volume gesture uses the actual inclined screen UV including its extended edges',()=>{
  const face=new T.Mesh(new T.PlaneGeometry(m.width,m.height));face.position.copy(screen(.5,.5));face.quaternion.copy(orientation);face.updateMatrixWorld(true)
  const cfg={...defaultEye(),look:0,headPitch:0,fov:104},c=driverCamera(new T.PerspectiveCamera(),pose,car,cfg,1.4)
  for(const [u,v] of [[.1,.42],[.8,.77],[-.3,.59],[1.2,.59]]){
    const ray=new T.Ray(c.position,screen(u,v).sub(c.position).normalize()),uv=surfaceUV(ray,face)
    assert.ok(Math.abs(uv.u-u)<1e-7&&Math.abs(uv.v-v)<1e-7)
  }
  face.visible=false;assert.equal(surfaceUV(new T.Ray(),face),null)
})
test('only the touch captured on the screen slider mutates volume; release/cancel never becomes an underlying camera drag',()=>{
  const events={},calls=[],held=new Set()
  const world={addEventListener:(k,f)=>events[k]=f,getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
    setPointerCapture:i=>held.add(i),hasPointerCapture:i=>held.has(i),releasePointerCapture:i=>held.delete(i)}
  const fire=(type,i,x)=>events[type]({type,pointerId:i,clientX:x,clientY:50,button:0,preventDefault(){},stopImmediatePropagation(){}})
  bindCockpitInput({world,available:()=>true,pick:()=>({id:'screenVolume',u:.2}),mediaPoint:u=>({u}),command:(...a)=>calls.push(a)})
  fire('pointerdown',8,20);fire('pointermove',3,47);fire('pointermove',8,82);fire('pointercancel',8,100);fire('pointermove',8,96)
  assert.deepEqual(calls,[['screenVolume',.2],['screenVolume',.82]]);assert.equal(held.size,0)
})
