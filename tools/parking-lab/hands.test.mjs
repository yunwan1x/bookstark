import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from './drivers.js'
import {gripAt,steeringGrip} from './hands-pose.js'
const vendor=new URL('../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {wheelMount,wheelRotor}=await import('./dashboard.js')
const {makeHands}=await import('./hands.js')
hook.deregister()

test('双手镜像换握，始终有一只手抓住轮圈，抓紧时与轮圈同步',()=>{
  for(let angle=-900;angle<=900;angle+=.5){
    const left=gripAt(angle,-1),right=gripAt(angle,1)
    assert.equal(left.open*right.open,0)
    assert.deepEqual(left,gripAt(-angle,1))
    assert.ok(left.open>=0&&left.open<=1)
    assert.ok(left.elevation>=-41&&left.elevation<=65)
    const prev=gripAt(angle-.5,-1)
    assert.ok(Math.abs(left.elevation-prev.elevation)<1.15)
    if(!left.open&&!prev.open)assert.equal(left.elevation-prev.elevation,.5)
  }
})

test('松手时滑过轮圈，重新握持不跳位，回放重采样结果一致',()=>{
  for(const side of [-1,1])for(const start of [540,-220,32,-4]){
    const grip=steeringGrip(side)
    assert.deepEqual(grip(start),grip(start,true,start))
    const mid=start*.5,p=grip(mid,true,start)
    assert.ok(p.open>0)
    assert.deepEqual(p,steeringGrip(side)(mid,true,start))
    if(Math.abs(start)>108){
      assert.equal(grip(mid+6,true,start).elevation,p.elevation)
      assert.deepEqual(grip(mid,true,start),p)
      assert.equal(p.elevation,12)
    }
    assert.equal(grip(mid).elevation,p.elevation)
    assert.equal(grip(mid).elevation,p.elevation)
    assert.deepEqual(grip(0),gripAt(0,side))
  }
})

test('不同车和坐姿下骨骼动画双手与轮圈接触，SkinnedMesh骨架有效，动态手臂不写入静态盲区模型',()=>{
  for(const car of driverCars){
    const mount=wheelMount(car),draw=makeHands(mount,car)
    const meshes=mount.children[0].children
    assert.equal(meshes.length,4)
    for(const m of meshes){
      assert.ok(m.isSkinnedMesh)
      assert.ok(m.skeleton && m.skeleton.bones.length>=4)
      assert.ok(m.geometry.attributes.skinIndex && m.geometry.attributes.skinWeight)
    }
    for(const wheel of [-car.lock,0,56,120,car.lock]){
      draw({wheel},{seat:wheel>0?14:-14,side:10,height:wheel>0?-10:10})
      for(const [i,mesh] of meshes.entries()){
        assert.ok(mesh.visible)
        if(i%2===0){
          // 16-bone hand rig stays anchored on the steering rim (163 mm + release offset)
          assert.equal(mesh.skeleton.bones.length,16)
          const r=Math.hypot(mesh.position.x,mesh.position.y)
          assert.ok(r>=162.99&&r<=172.01)
        }else{
          // 4-bone IK arm/sleeve rig wrist bone meets the hand's wrist anchor exactly in world space!
          assert.equal(mesh.skeleton.bones.length,4)
          mount.updateMatrixWorld(true)
          const handMesh=meshes[i-1]
          const side=i===1?-1:1
          const handWrist=handMesh.localToWorld(handMesh.position.clone().set(side*25,-49,48))
          const armWrist=mesh.skeleton.bones[3].getWorldPosition(handMesh.position.clone())
          assert.ok(handWrist.distanceTo(armWrist)<1e-4)
          // Verify sleeve cylinder vertex normals face strictly OUTWARD (prevent inside-out wrist/cuff!)
          const pos=mesh.geometry.attributes.position, norm=mesh.geometry.attributes.normal
          let outward=0, checked=0
          for(let k=0;k<pos.count;k++){
            const pz=pos.getZ(k)
            if(pz>120&&pz<540){
              checked++
              if(pos.getX(k)*norm.getX(k)+pos.getY(k)*norm.getY(k)>0)outward++
            }
          }
          assert.ok(checked>200&&outward/checked>0.99,`sleeve normals must face outward (${outward}/${checked})`)
        }
        const attrs=mesh.geometry.attributes
        assert.ok(attrs.position.array.every(Number.isFinite)&&attrs.normal.array.every(Number.isFinite))
      }
    }
    draw({wheel:0},{hands:false})
    assert.ok(meshes.every(m=>!m.visible))
    assert.equal(wheelMount(car).children.length,0)
    assert.ok(!wheelRotor().rotor.getObjectByName('Driver hands'))
  }
})
