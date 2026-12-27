import * as T from 'three'
import {batch,upload} from '../city/crowd-batch.js'
import {scooter,bicycle,links,legPose,fitLink,sprocket} from '../city/cycle-pose.js'
import {cycleModel,rollingWheel,lightWheel} from '../city/cycle-models.js'
import {cyclePeople} from '../city/cycle-people.js'
import {cycleFinish,distantFinish} from '../city/cycle-finish.js'
import {sceneUniforms} from '../highway/highway-environment.js'

export function riders(parent,fallback,batches=parent.userData.cityBatches){
  const root=new T.Group(),meshes=[],size=48
  const paint=cycleFinish(),simple=distantFinish(),metal=new T.MeshLambertMaterial({vertexColors:true})
  const trouser=new T.MeshLambertMaterial({color:0x434856}),boot=new T.MeshLambertMaterial({color:0x343234})
  const steel=new T.MeshLambertMaterial({color:0x929895})
  paint.bind(sceneUniforms())
  root.name='非机动车'
  // Frame, wheels and the asynchronously attached rider share the same
  // per-lens visibility set, including the shadows outside the main lens.
  root.userData.cityBatches=batches
  parent.add(root)
  let figures
  function add(label,g,m,n=size){
    const mesh=batch(root,g,m,n,label)
    mesh.castShadow=mesh.receiveShadow=true
    meshes.push(mesh)
    batches?.add(mesh)
    if(g.attributes.coat){
      const attr=new T.InstancedBufferAttribute(new Float32Array(n*4),4)
      g.setAttribute('trafficState',attr.setUsage(T.DynamicDrawUsage))
    }
    return mesh
  }
  const frames=[false,true].map(far=>[
    [bicycle,0x4aa8bf,{shared:true}],[scooter,0xb32e31,{}],[scooter,0x30323b,{delivery:true}]
  ].map(([model,tint,opts])=>add('两轮车',cycleModel(tint,model,{...opts,far}),far?simple:paint.material)))
  const wheels=[false,true].map(far=>[bicycle,scooter].map(model=>
    add('辐条与轮圈',far?lightWheel(model):rollingWheel(model),metal,2*size)))
  const crank=add('脚踏曲柄',new T.CylinderGeometry(.013,.013,sprocket.r,6).translate(0,-sprocket.r/2,0),steel,size*2)
  const pad=add('脚踏板',new T.BoxGeometry(.108,.023,.074),boot,size*2)
  const limb=add('骑行腿部',new T.CylinderGeometry(.084,.055,.44,6).translate(0,-.20,0),trouser,size*4)
  const shoe=add('鞋',new T.SphereGeometry(1,8,4).scale(.067,.071,.137).translate(0,-.04,-.056),boot,size*2)
  const frame=new T.Object3D(),local=new T.Matrix4(),world=new T.Matrix4()
  const pivot=new T.Vector3(),tip=new T.Vector3(),leg=links()
  const put=mesh=>mesh.setMatrixAt(mesh.count++,world.multiplyMatrices(frame.matrix,local))
  return {
    attach(models){figures=cyclePeople(root,models.riders);return root},
    update(list,time,p){
      figures?.begin()
      for(const m of meshes)m.count=0
      for(const rider of list){
        const {x,y,z,yaw,id,v,electric,delivery,travel}=rider
        const range=(x-p.x)**2+(z-p.z)**2
        if(range>137**2)continue
        const far=+(range>38**2),model=electric?scooter:bicycle
        const cycle=frames[far][delivery?2:+electric],rim=wheels[far][+electric]
        const roll=.041*Math.max(0,1-v)-T.MathUtils.clamp(v*v*rider.steerCurve/9.81,-.17,.17)
        frame.position.set(x,y+.011,z);frame.rotation.set(rider.gradeAngle||0,-yaw,roll,'YXZ')
        frame.updateMatrix()
        const state=cycle.geometry.attributes.trafficState
        state.setXYZW(cycle.count,id%48,1,1,1)
        cycle.setMatrixAt(cycle.count++,frame.matrix)
        const phase=travel*1.42
        const posed=figures?.add(id,frame.matrix,model,delivery,time,v,phase)
        if(!posed)fallback.rider(id,frame.matrix,model,delivery,time,v,phase,!far)
        local.makeRotationX(-travel/model.radius)
        for(const axle of [model.front,model.rear]){
          local.setPosition(0,model.radius,axle);put(rim)
        }
        if(posed&&electric)continue
        for(const side of [-1,1]){
          legPose(leg,model,side,phase,v,roll)
          if(!electric){
            pivot.set(side*sprocket.x,sprocket.y,sprocket.z)
            tip.set(pivot.x,leg.pedal.y-.012,leg.pedal.z)
            fitLink(local,pivot,tip,sprocket.r);put(crank)
            local.makeTranslation(leg.pedal.x,leg.pedal.y,leg.pedal.z);put(pad)
          }
          if(posed)continue
          fitLink(local,leg.root,leg.joint,.41);put(limb)
          fitLink(local,leg.joint,leg.end,.41);put(limb)
          local.makeRotationX(leg.pitch).setPosition(leg.end);put(shoe)
        }
      }
      figures?.end()
      for(const m of meshes){
        upload(m)
        const state=m.geometry.attributes.trafficState
        if(m.count&&state){
          state.clearUpdateRanges()
          state.addUpdateRange(0,m.count*state.itemSize)
          state.needsUpdate=true
        }
      }
    },
    dispose(){
      root.removeFromParent()
      figures?.dispose()
      for(const m of meshes){batches?.delete(m);m.dispose();m.geometry.dispose()}
      paint.material.map.dispose()
      for(const m of [paint.material,simple,metal,trouser,boot,steel])m.dispose()
    }
  }
}
