import {registerHooks} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars,defaultEye,driverPreferences,profileFor,restoreDriver} from '../src/controls/drivers.js'
import {humanSettings} from '../src/controls/human-profile.js'
import {copyMirrorFit,fitLimits,mirrorRadius} from '../src/mirrors/mirror-fit.js'
import {changes,driver as markDriver} from '../src/training/landmark.js'
import {mirrorShell} from '../src/physics/footprint.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {mirrorGeometry}=await import('../src/mirrors/optics.js')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
const {setMirrorFit}=await import('../src/mirrors/mirror-editor.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
const {Vector3,Raycaster}=await import('three')
hooks.deregister()
const identity={x:0,yaw:0,z:0}
const sample=[[-2,-1.5,3,1153],[14,-4,-5,0],[2,1.5,-5,1870]]
const copy=()=>structuredClone(sample)
const eye=()=>({...defaultEye(),mirrorFit:copy(),look:0,headPitch:0})

test('车型独立镜片保存，复盘和记点不共享可变数组，旧存档跟随统一半径',()=>{
  const cfg=eye(),p={}
  const cap=humanSettings(cfg),mark=markDriver(cfg)
  const saved=driverPreferences(driverCars[0],cfg,p)
  setMirrorFit(cfg,0,3,1580)
  assert.deepEqual(cap.mirrorFit,sample)
  assert.deepEqual(mark.mirrorFit,sample)
  assert.deepEqual(changes({s:{},driver:mark},{s:{},config:cfg}),['镜面'])
  const prefs=JSON.parse(JSON.stringify(saved))
  const restore=restoreDriver(prefs)
  assert.deepEqual(restore.settings.mirrorFit,sample)
  restore.settings.mirrorFit[2][2]=0
  assert.deepEqual(profileFor(driverCars[0],prefs.profiles).eyes.mirrorFit,sample)
  assert.equal(profileFor(driverCars[1],prefs.profiles).eyes.mirrorFit,null)
  const legacy=restoreDriver({vehicleId:'su7',convex:true,radius:171}).settings
  assert.equal(legacy.mirrorFit,null)
  assert.equal(mirrorRadius(legacy,0),1.71)
  const erroneous={...cfg,mirrorFit:[[30,0,0,1000],[0,0,0,1700],[0,0,0,Infinity]]}
  assert.equal(copyMirrorFit(erroneous),null)
  assert.deepEqual([0,1,2].map(i=>mirrorRadius({...cfg,convex:false},i)),[0,0,0])
  setMirrorFit(cfg,2,-1)
  assert.equal(mirrorRadius(cfg,2),1.2)
  assert.equal(mirrorRadius(cfg,0),1.58)
  setMirrorFit(cfg,0,-1);setMirrorFit(cfg,1,-1)
  assert.equal(cfg.mirrorFit,null)
})

test('各镜安装偏移随车身旋转，角度、曲率、三维镜片和反射判定一致',t=>{
  const v=new Vector3(),ray=new Raycaster()
  let checks=0,reflections=0,picks=0
  for(const car of driverCars){
    const mesh=makeMirrors(car,[{},{},{}])
    for(const cfg of [eye(),{...eye(),convex:false},{...eye(),mirrorFit:[[-3,1.5,-6,1000],[-20,-12,15,0],[3,-1.5,4,2000]]},defaultEye()]){
      mesh.update(cfg)
      mesh.group.updateMatrixWorld(true)
      const see=makeVision({},car,identity,cfg)
      for(const [i,pane] of mesh.glasses.entries()){
        const g=mirrorGeometry(identity,car,cfg,i)
        const row=cfg.mirrorFit?.[i]||[0,0,0,0]
        assert.equal(g.radius,cfg.convex&&i!==1?(row[3]||1200)/1000:0)
        const posed={x:-1.2,z:3.7,yaw:1.25}
        const base=mirrorGeometry(posed,car,{...cfg,mirrorFit:null},i)
        const custom=mirrorGeometry(posed,car,cfg,i)
        const expected=new Vector3(...row).multiplyScalar(.001).applyAxisAngle(new Vector3(0,1,0),-posed.yaw)
        assert.ok(custom.center.clone().sub(base.center).distanceTo(expected)<1e-12)
        assert.deepEqual(custom.n,base.n)
        const {position,uv}=pane.geometry.attributes
        for(let j=0;j<position.count;j++){
          const u=1-uv.getX(j),v0=1-uv.getY(j)
          const target=g.radius?sphereRay(g,g.radius,u,v0).origin:g.center.clone().addScaledVector(g.right,(u-.5)*g.w).addScaledVector(g.up,(.5-v0)*g.h)
          v.fromBufferAttribute(position,j).applyMatrix4(pane.matrixWorld)
          assert.ok(target.distanceTo(v)<2e-8)
          checks++
        }
        for(const u of [.1,.3,.501,.7,.9])for(const vv of [.15,.502,.85]){
          const origin=g.center.clone().addScaledVector(g.right,(u-.5)*g.w).addScaledVector(g.up,(.5-vv)*g.h)
          const beam=g.radius?sphereRay(g,g.radius,u,vv):{origin,ray:origin.clone().sub(g.eye).normalize().reflect(g.n)}
          ray.set(g.eye,beam.origin.clone().sub(g.eye).normalize())
          assert.equal(ray.intersectObject(mesh.group)[0]?.object?.name,pane.name,JSON.stringify({cfg,id:car.id,i,u,vv,first:ray.intersectObject(mesh.group)[0]?.point,aim:beam.origin}))
          picks++
          const p=beam.origin.clone().addScaledVector(beam.ray,2)
          if(i===1||Math.min(Math.abs(beam.origin.x),Math.abs(p.x))<car.w/2+.01)continue
          const hit=see.reflection(i,p.x,p.z,p.y)
          assert.ok(hit&&Math.abs(u-hit.u)<1e-6&&Math.abs(vv-hit.v)<1e-6)
          reflections++
        }
      }
    }
  }
  assert.ok(reflections>80)
  t.diagnostic(JSON.stringify({checks,reflections,picks}))
})

test('两侧镜片和可动密封圈在安装偏移、方向和曲率极限下不超出固定碰撞包络',t=>{
  const p=new Vector3()
  let count=0,maxErr=-Infinity,poses=0
  const control=driverCars[0]
  for(const car of [...driverCars,{...control,w:2.25,h:2.35,l:5.5,eye:2.01},{...control,w:1.4,h:1.1,l:3,eye:.82}]){
    const model=makeMirrors(car,[{},{},{}])
    const shells=[-1,1].map(side=>mirrorShell(car,side))
    for(let k=0;k<8;k++)for(const r of [0,1000,2000])for(const yaw of [-12,0,12])for(const pitch of [-12,0,12]){
      const cfg=eye()
      cfg.convex=!!r
      cfg.mirror=Array(3).fill([yaw,pitch])
      cfg.mirrorFit=[0,1,2].map(i=>fitLimits(i).map(([lo,hi],j)=>j===3?(i===1?0:r):k&(1<<j)?hi:lo))
      model.update(cfg)
      model.group.updateMatrixWorld(true)
      poses++
      model.group.traverse(mesh=>{
        const xyz=mesh.geometry?.attributes.position
        if(!xyz)return
        for(let i=0;i<xyz.count;i++){
          p.fromBufferAttribute(xyz,i).applyMatrix4(mesh.matrixWorld)
          if(Math.abs(p.x)<=car.w/2)continue
          const b=shells[+(p.x>0)]
          const err=Math.max(Math.abs(p.x-b.x)-b.w/2,Math.abs(p.y-b.y)-b.h/2,Math.abs(p.z-b.z)-b.l/2)
          if(err>1e-6)assert.fail(JSON.stringify({p,b,mesh:mesh.name,cfg,car}))
          maxErr=Math.max(maxErr,err)
          count++
        }
      })
    }
  }
  t.diagnostic(JSON.stringify({poses,count,maxErrM:maxErr}))
})
