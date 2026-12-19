import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const T=await import('three')
const {makePaneQuery,monitorFreshness}=await import('../src/camera/screen-consumers.js')
const {glassView}=await import('../src/camera/windscreen-view.js')
const {screenMount,screenPanes}=await import('../src/cockpit/monitor.js')
const {driverCamera}=await import('../src/mirrors/optics.js')
const {driverCars,defaultEye}=await import('../src/controls/drivers.js')
const {defaultRearLens}=await import('../src/camera/camera.js')
const {makeRearFeed}=await import('../src/mirrors/rear-feed.js')
hook.deregister()

test('eye and virtual windscreen are distinct pane consumers across the real car mounts',t=>{
  globalThis.document??={createElement:()=>({getContext:()=>({})})}
  const query=makePaneQuery(),camera=new T.PerspectiveCamera(),p={x:3,yaw:.37,z:-2}
  let separate=0,reflectionOnly=0,none=0,seen=0
  for(const car of driverCars){
    const cabin=new T.Group(),glass=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial({uniforms:{dashView:{value:null}}}))
    glass.name='Laminated front glass';cabin.add(glass)
    const {x,y,z,tilt,yaw,width,videoHeight}=screenMount(car)
    const mount=new T.Group();mount.position.set(x,y,z);mount.rotation.set(tilt,yaw,0,'YXZ');cabin.add(mount)
    const panels=screenPanes(car).map(([,widthPx,u])=>{
      const mesh=new T.Mesh(new T.PlaneGeometry(width*widthPx/864-.001,videoHeight))
      mesh.position.set(width*u/864,0,.001);mount.add(mesh);return mesh
    })
    cabin.position.set(p.x,0,p.z);cabin.rotation.y=-p.yaw;cabin.updateMatrixWorld(true)
    const glassConsumer=glassView(cabin,car)
    for(const ratio of [576/380,390/844])for(const pitch of [-.15,0,.16])for(let yaw=-96;yaw<=96;yaw+=1.5){
      const cfg={...defaultEye(),view:0,expand:-1,camera:true,look:yaw*Math.PI/180,headPitch:pitch}
      const cam=driverCamera(camera,p,car,cfg,ratio),virtual=glassConsumer.reflectionEye(cam,cfg)
      const direct=query(panels,cam,576,380),reflected=query(panels,virtual,416,416)
      seen++
      if((direct|reflected)===1||(direct|reflected)===2)separate++
      if(reflected&~direct)reflectionOnly++
      if(!(direct|reflected))none++
      // Check an independent set of actual surface samples against both clip
      // volumes. No sampled visible point may ever be culled.
      for(const [i,mesh] of panels.entries())for(const [eye,mask] of [[cam,direct],[virtual,reflected]]){
        if(!eye||(mask&(1<<i)))continue
        const {width:w,height:h}=mesh.geometry.parameters
        for(const a of [-.49,0,.49])for(const b of [-.49,0,.49]){
          const q=new T.Vector3(w*a,h*b,0).applyMatrix4(mesh.matrixWorld).project(eye)
          assert.ok(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))>1)
        }
      }
    }
    glassConsumer.dispose()
  }
  assert.ok(separate>0&&reflectionOnly>0&&none>0);t.diagnostic(JSON.stringify({seen,separate,reflectionOnly,none}))
})

test('reflection-only return refreshes exactly once; continued legacy direct-view cadence and cull/re-entry',()=>{
  const c=monitorFreshness()
  assert.equal(c.demand(3,0,true),3);c.drawn(0);c.drawn(1)
  assert.equal(c.demand(2,0,true),2)
  assert.equal(c.demand(0,1,false),1);c.drawn(0)
  assert.equal(c.demand(0,1,false),0)
  assert.equal(c.demand(2,1,true),3)
  c.clear();assert.equal(c.demand(0,3,false),3)
})
test('only enlarged fisheye storage is evicted, once; returning camera paints all five faces in the same draw',()=>{
  const r={setRenderTarget(){},clear(){},render(){}}
  const car={...driverCars[0],rearLens:defaultRearLens(driverCars[0],'fisheye')},pose={x:0,z:0,yaw:0}
  const draw=makeRearFeed(r),rt=new T.WebGLRenderTarget(1200,660)
  let cube,n=0,disposals=0
  function paint(eye,buf,body,traces,overlay,side,face){
    assert.equal(face,n++%5);cube=buf
  }
  draw(pose,car,rt,true,paint)
  assert.equal(n,5);assert.equal(cube.width,960)
  cube.addEventListener('dispose',()=>disposals++)
  draw.releaseExpanded(600);draw.releaseExpanded(600)
  assert.equal(cube.width,480);assert.equal(disposals,1)
  rt.setSize(600,330);draw(pose,car,rt,true,paint)
  assert.equal(n,10);assert.equal(cube.width,480)
  draw.releaseExpanded(600);assert.equal(disposals,1)
})
