import {pools} from './apron.js'
import * as T from 'three'
import {party,stair,riderPose,shuttle} from '../sim/stand-transfer.js'
import {boxes,group} from './primitives.js'
import {standActor} from './terminal-people.js'
import {standShuttle} from './stand-shuttle.js'
import {boardingStairs} from './boarding-stairs.js'
import {vehicleWheels} from './shuttle-finish.js'

function feet(p,stair){
  const {z,y,step,swing,phase,motion=1}=p
  return [-1,1].map(k=>{
    if(step===undefined)return {z:z+.253*motion*Math.sin(phase)*k,y:y+.067*motion*Math.max(0,k*Math.cos(phase))}
    const moving=(step%2?1:-1)===k
    const index=step+(moving?2*swing-1:0)
    return {z:stair.start+index*stair.run,y:stair.sill-index*stair.sill/stair.count+(moving?.13*Math.sin(swing*Math.PI):0)}
  })
}
export function crowd(parent,mat,dusk){
  const batch=new T.InstancedMesh(new T.SphereGeometry(1,10,7),mat,party*18)
  batch.count=0
  batch.frustumCulled=false
  parent.add(batch)
  const dummy=new T.Object3D(),color=new T.Color()
  let count=0,originX,originZ,yaw,sin,cos
  function part(x,y,z,w,h,d,col,tilt=0){
    const dx=x-originX,dz=z-originZ
    dummy.position.set(originX+dx*cos+dz*sin,y,originZ+dz*cos-dx*sin)
    dummy.rotation.set(tilt,yaw,0,'YXZ')
    dummy.scale.set(w,h,d)
    dummy.updateMatrix()
    batch.setMatrixAt(count,dummy.matrix)
    batch.setColorAt(count++,color.set(col))
  }
  const coats=[0x4b6fa8,0xdc6748,0x1f615d,0x875788,0xd5b05b,0xd6dce8,0x313945]
  const skin=[0xd09b78,0xf2c6a0,0x945b3b,0xc08263]
  let actors
  const near=group(parent),shadows=group(parent)
  pools(shadows,Array.from({length:party},()=>[0,0,1,1]))
  const shade=shadows.children[0]
  shade.frustumCulled=false
  shade.material.opacity=.66
  return (trip,sources,distance)=>{
    near.visible=!!sources&&distance<48
    if(near.visible&&!actors)actors=Array.from({length:party},(_,i)=>standActor(near,sources,i,dusk))
    batch.visible=!near.visible
    shade.count=count=0
    for(let i=0;i<party;i++){
      const pose=riderPose(trip,i)
      if(!pose){
        if(near.visible)actors[i](null)
        continue
      }
      pose.feet=feet(pose,trip.profile??stair)
      const {z,y,phase,motion=1}=pose
      yaw=pose.yaw??0
      sin=Math.sin(yaw);cos=Math.cos(yaw)
      originZ=z
      const x=pose.x??stair.x+.14*Math.sin(i*7)*Math.min(1,Math.max(0,22-z)),tint=coats[i%coats.length],face=skin[i%4]
      if(y<.055&&z<22.57){
        dummy.position.set(x,.019,z)
        dummy.rotation.set(0,0,0)
        dummy.scale.set(.78,1,1.16)
        dummy.updateMatrix()
        shade.setMatrixAt(shade.count++,dummy.matrix)
      }
      if(near.visible){
        actors[i](pose,x,trip.time)
        continue
      }
      originX=x
      const dark=i%3?0x253141:0x504337
      const h=y+.865+motion*.025*Math.cos(2*phase),length=.3+(i%5)*.022
      part(x,h+length,z+.03,.228,length+.11,.167,tint,.12)
      part(x,h+.33,z-.145,.19,.264,.108,dark)
      part(x,h+2*length+.058,z+.091,.116,.146,.125,face,.18)
      part(x,h+2*length+.127,z+.07,.126,.108,.133,i%4===2?0x704637:0x272323)
      for(const k of [-1,1]){
        const stride=motion*Math.sin(phase)*k,b=k*.104
        const foot=pose.feet[k>0?1:0],footZ=foot.z,footY=foot.y+.057
        const dz=footZ-z,dy=h-footY,leg=Math.hypot(dy,dz)
        const bend=Math.sqrt(Math.max(0,.46**2-leg**2/4))
        const kneeZ=(z+footZ)/2+bend*dy/leg,kneeY=(h+footY)/2+bend*dz/leg
        for(const [u,v,r,s] of [[h,z,kneeY,kneeZ],[kneeY,kneeZ,footY,footZ]])
          part(x+b,(u+r)/2,(v+s)/2,.082,.048+Math.hypot(u-r,v-s)/2,.091,dark,Math.atan2(v-s,u-r))
        part(x+b,footY,footZ+.036,.085,.062,.146,0x222125)
        part(x+k*.229,h+.253,z+.06-stride*.117,.067,.318,.074,tint,.39*stride)
        part(x+k*.234,h-.046,z+.06-stride*.228,.054,.082,.055,face)
      }
    }
    shade.instanceMatrix.needsUpdate=true
    batch.count=count
    batch.instanceMatrix.needsUpdate=true
    if(batch.instanceColor)batch.instanceColor.needsUpdate=true
  }
}

export function standTransfer(root,field,dusk){
  const local=group(root,0,0,0)
  local.scale.x=field.side
  local.visible=false
  const mat=new T.MeshStandardMaterial({roughness:.74,emissive:dusk?0x171921:0})
  let bus,stairs
  const door=group(local,stair.x,stair.sill,2.11)
  boxes(local,mat,[[stair.x,4.95,2.05,1.22,1.84,.073,0x172631]])
  boxes(door,mat,[[0,.9,0,1.24,1.81,.07,0xe5eaec],[0,1.28,.04,.26,.29,.052,0x253544],
    [0,.85,.061,.27,.055,.05,0x656c70]])
  const people=local.userData.rampPeople=group(local)
  const passengers=crowd(people,mat,dusk)
  return (eye,sources)=>{
    const t=field.inbound,p=t.transfer
    local.visible=!!p&&Math.hypot(t.x-eye.x,t.s+eye.z,eye.y)<230
    if(!local.visible)return
    local.position.z=-t.s
    if(!stairs){
      const gear=vehicleWheels()
      stairs=boardingStairs(local,mat,gear,dusk,stair,sources)
      bus=standShuttle(local,dusk,gear)
    }
    stairs(p)
    door.position.x=stair.x+1.32*p.door
    door.position.z=2.11+.145*Math.sin(p.door*Math.PI/2)
    const range=Math.hypot(eye.x-field.side*p.bus,eye.z+t.s-shuttle.z,eye.y)
    bus(p,range,sources)
    if(p.time>0)passengers(p,sources,Math.min(range,Math.hypot(eye.x-field.side*stair.x,eye.z+t.s-6,eye.y)))
  }
}
