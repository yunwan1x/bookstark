import test from 'node:test'
import assert from 'node:assert/strict'
import * as modules from 'node:module'
import {createFlight} from '../src/sim/flight.js'
import {cabinWalkState,cockpitDoorZ,upperRise,floorHeight,placeAt,stairFoot,stairTop,walkStep,aisle} from '../src/sim/walk.js'

// Exercise the actual compressed pilot geometry and skinning rig. Only
// image decoding needs a browser. No build or GL context is required.
test('airborne first person, chase camera, detached pilot and disposal',
  {skip:!modules.registerHooks&&'requires Node 22.15+ module hooks'},async t=>{
  const hooks=modules.registerHooks({resolve(id,ctx,next){
    if(id==='three')return {url:new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href,shortCircuit:true}
    if(id.endsWith('.webp'))return {url:'data:text/javascript,export default 0',shortCircuit:true}
    return next(id,ctx)
  },load(url,ctx,next){
    if(url.endsWith('/people.bin'))return {format:'module',shortCircuit:true,
      source:"import {readFileSync} from 'node:fs'; export default readFileSync(new URL(import.meta.url))"}
    return next(url,ctx)
  }})
  t.after(()=>hooks.deregister())
  const T=await import('three')
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const {createCabinWalk}=await import('../src/render/cabin-walk.js')
  const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' differs from '+y)
  for(const model of ['b748','a380']){
    const a=createFlight('cruise',{model}),w=cabinWalkState(a)
    const cabin=new T.Group(),camera=new T.PerspectiveCamera(68,16/9,.058,440000)
    const motion=await createCabinWalk(cabin,a)
    const actor=cabin.children[0],body=actor.children.find(m=>m.isSkinnedMesh)
    const eye=()=>{
      motion.frame(camera,w,a)
      cabin.updateMatrixWorld(true)
      body.skeleton.update()
      return cabin.worldToLocal(camera.position.clone())
    }
    const move=()=>{
      cabin.rotation.set(.135,-2.11,.49,'YXZ')
      cabin.position.set(2573951.99,11525.12,-1908099.473)
    }
    const door=cockpitDoorZ(w.wide)
    move()
    const first=eye()
    assert.equal(actor.visible,false)
    close(first.y,upperRise+1.643)
    close(first.z,w.z)
    close(first.x,w.x)
    const dir=camera.getWorldDirection(new T.Vector3()).applyQuaternion(cabin.quaternion.clone().invert())
    close(dir.z,Math.cos(w.pitch))
    close(dir.y,Math.sin(w.pitch))
    w.first=false
    const third=eye()
    assert.ok(actor.visible)
    assert.ok(third.z>=door-2&&third.z<=w.z-.8)
    assert.ok(Math.abs(third.x)>.1&&Math.abs(third.x)<.3)
    assert.ok(third.y<upperRise+1.91&&third.y>upperRise+1.4)
    const bones=body.skeleton.boneMatrices.slice()
    assert.ok(bones.every(v=>Number.isFinite(v)&&Math.abs(v)<3))
    cabin.position.set(0,0,0)
    cabin.quaternion.identity()
    close(eye().distanceTo(third),0)
    assert.deepEqual(body.skeleton.boneMatrices,bones)
    for(let j=0;j<85;j++){
      walkStep(w,a,{ahead:1},1/60)
      const p=eye()
      assert.ok(actor.visible&&Math.abs(p.x)<.3&&p.z>=door-2)
    }
    assert.ok(w.z>door)
    assert.notDeepEqual(body.skeleton.boneMatrices,bones)
    move()
    placeAt(a,w,'landing')
    const soles=[],point=new T.Vector3()
    const position=body.geometry.attributes.position
    for(let j=0;j<position.count;j++)if(position.getY(j)<.09)soles.push(j)
    assert.ok(soles.length>0)
    for(const up of [true,false]){
      if(!up)w.facing=w.yaw=Math.PI
      for(let i=0;i<410;i++){
        walkStep(w,a,{ahead:1},1/60)
        const p=eye()
        assert.ok(Math.abs(p.x)<.32)
        const level=z=>Math.max(0,Math.min(1,(stairFoot-z)/(stairFoot-stairTop)))
        const y=upperRise*level(p.z)
        assert.ok(p.y-y>1.47&&p.y-y<1.90,'eye height '+(p.y-y))
        if(w.zone!=='internal')continue
        assert.ok(actor.visible,'lost third person in stairwell '+w.z)
        assert.ok(body.position.y>=0&&body.position.y<=upperRise)
        let lowest=Infinity
        for(const j of soles){
          body.getVertexPosition(j,point).applyMatrix4(body.matrix)
          const tread=Math.floor(15*level(point.z))*upperRise/15
          lowest=Math.min(lowest,point.y-tread)
        }
        assert.ok(lowest>-.02&&lowest<.11,'shoe clearance '+lowest+' at '+w.z)
      }
      assert.equal(w.zone,up?'upper':'cabin')
    }
    placeAt(a,w,'cabin')
    w.z=4
    w.x=-aisle
    w.yaw=Math.PI/2
    const blocked=eye()
    assert.equal(actor.visible,false)
    close(blocked.x,w.x)
    close(blocked.y,w.height-floorHeight+1.643)
    w.yaw=Math.PI
    const aft=eye()
    assert.ok(actor.visible&&Math.abs(aft.x-w.x)<.24&&aft.z<w.z-2)
    motion.hide()
    assert.equal(actor.visible,false)
    let released=false
    body.geometry.addEventListener('dispose',()=>released=true)
    motion.dispose()
    assert.equal(cabin.children.length,0)
    assert.equal(released,true)
  }
})
