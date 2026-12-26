import * as T from 'three'
import {clone} from '../../../vendor-local/examples/jsm/utils/SkeletonUtils.js'
import {edge,pose,rise,clamp} from './route.js'
import {gait} from './dog-gait.js'
import {contact} from './hero-gear.js'

const {sin,cos,PI}=Math
const up=new T.Vector3(0,1,0),forward=new T.Vector3(0,0,1)
const grip=new T.Vector3(),neck=new T.Vector3(),collarTop=new T.Vector3(),direction=new T.Vector3()
const prev=new T.Vector3(),next=new T.Vector3(),centre=new T.Vector3(),span=new T.Vector3()
const matrix=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3()

// One short stretch of uninterrupted pavement. Use a rounded turnaround
// beyond the walker instead of reversing the animal's feet in place.
export function promenade(time){
  const lap=(time+30)%40,leg=lap%20,reverse=lap>=20
  const u=clamp(leg,0,16.5),distance=u<.5?u*u:u<16?u-.25:16-(16.5-u)**2
  const walk=rise(0,.5,leg)-rise(16,16.5,leg)
  const sniff=rise(16.43,16.9,leg)-rise(17.24,17.7,leg)
  const turn=rise(17.64,20,leg)
  const yaw=PI*(Number(reverse)-turn)
  const s=296.8+(reverse?16-distance:distance)
  const x=edge(s)+2.49
  const ahead=.52+.12*walk+.103*sniff
  const lateral=.739+.043*walk*sin(1.72*time)
  const dogS=s+ahead*cos(yaw)-lateral*sin(yaw)
  const dogX=x+ahead*sin(yaw)+lateral*cos(yaw)
  const phase=distance+(reverse?16:0)
  const arc=PI*.84
  return {s,x,yaw,walk,phase,sniff,dogS,dogX,
    dogYaw:yaw+.29*sniff+.07*sin(3*time)-.695*sin(turn*PI),
    dogWalk:walk+sin(turn*PI),
    dogPhase:phase+arc*(turn+Number(reverse))}
}
function strap(mesh,start,end){
  const sag=clamp(1.31-start.distanceTo(end),.06,.37)*.62
  prev.copy(start)
  for(let i=0;i<mesh.count;i++){
    const t=(i+1)/mesh.count
    next.copy(start).lerp(end,t)
    next.y-=4*t*(1-t)*sag
    centre.addVectors(prev,next).multiplyScalar(.5)
    span.subVectors(next,prev)
    scale.set(1,span.length()+.004,1)
    rotation.setFromUnitVectors(up,span.normalize())
    mesh.setMatrixAt(i,matrix.compose(centre,rotation,scale))
    prev.copy(next)
  }
  mesh.instanceMatrix.needsUpdate=true
}

export function dogWalk(scene,asset){
  if(!asset)return
  const root=new T.Group(),body=new T.Group(),model=clone(asset.scene)
  root.name='牵犬散步'
  body.add(model);root.add(body)
  const move=gait(model),bone=k=>model.getObjectByName(k)
  const n1=bone('Neck1'),n2=bone('Neck2')
  const paws=['L_Toe0','L_Finger0','R_Toe0','R_Finger0'].map(bone)
  const harness=new T.MeshLambertMaterial({color:0xb32416})
  const collar=new T.Mesh(new T.TorusGeometry(.093,.014,5,18),harness)
  const leash=new T.InstancedMesh(new T.CylinderGeometry(.006,.006,1,5,1,true),harness,9)
  leash.boundingSphere=new T.Sphere(new T.Vector3(0,.65,0),1.57)
  const shade=new T.MeshBasicMaterial({color:0x13181e,transparent:true,depthWrite:false,vertexColors:true})
  const shadow=new T.InstancedMesh(contact(),shade,5)
  shadow.boundingSphere=new T.Sphere(new T.Vector3(),.82)
  const materials=new Set()
  model.traverse(o=>{
    if(!o.isSkinnedMesh)return
    o.boundingSphere=new T.Sphere(new T.Vector3(0,.32,0),.788)
    o.castShadow=o.receiveShadow=true
    o.material=new T.MeshLambertMaterial({map:o.material.map,emissive:0x0d0c0b})
    materials.add(o.material)
  })
  body.add(collar,shadow)
  root.add(leash)
  scene.add(root)
  root.visible=false
  let current
  const lead=new T.Vector3()
  return {
    begin(q,crowd){
      current=null;root.visible=false
      if(q.s<211||q.s>390)return
      const p=promenade(q.t)
      lead.set(NaN,0,0)
      crowd.add(9461,p.s,p.x,.156,p.yaw,q.t,p.walk,false,-.36-.26*p.sniff,null,
        {model:'visitor',lead,nod:.16+.32*p.sniff,phase:p.phase,priority:9})
      current=p
    },
    end(q){
      if(!current||!Number.isFinite(lead.x))return
      const {dogS,dogX,dogYaw,dogPhase,dogWalk,sniff}=current
      const p=pose(dogS,dogX,.158)
      root.position.set(p.x,p.y,p.z)
      root.visible=true
      body.rotation.y=PI-p.yaw-dogYaw
      // Bones and lead are solved before the world's camera-origin shift.
      body.matrixWorld.identity()
      move(q.t,dogPhase,dogWalk,sniff)
      neck.setFromMatrixPosition(n1.matrixWorld)
      direction.setFromMatrixPosition(n2.matrixWorld).sub(neck)
      collar.position.copy(neck).addScaledVector(direction,.56)
      direction.normalize()
      collar.quaternion.setFromUnitVectors(forward,direction)
      collarTop.set(0,direction.z,-direction.y).multiplyScalar(.099)
        .add(collar.position).applyQuaternion(body.quaternion)
      strap(leash,grip.subVectors(lead,root.position),collarTop)
      shadow.setMatrixAt(0,matrix.makeScale(.69,1,.97).setPosition(0,.002,0))
      for(let i=0;i<4;i++){
        centre.setFromMatrixPosition(paws[i].matrixWorld)
        const k=clamp(1.3-19*centre.y,.12,1)
        shadow.setMatrixAt(i+1,matrix.makeScale(.16*k,1,.19*k).setPosition(centre.x,.0025,centre.z))
      }
      shadow.instanceMatrix.needsUpdate=true
    },
    dispose(){
      root.removeFromParent()
      model.traverse(o=>o.skeleton?.dispose())
      for(const mat of materials)mat.dispose()
      for(const o of [shadow,collar,leash])o.geometry.dispose()
      harness.dispose();shade.dispose();shadow.dispose();leash.dispose()
    }
  }
}
