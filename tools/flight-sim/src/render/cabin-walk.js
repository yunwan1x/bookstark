import {indoorAir} from './cabin-air.js'
import * as T from 'three'
import {clamp} from '../sim/aero.js'
import {aisle,cockpitDoorZ,floorHeight,footX,headX,onboardOpen,insideTreads,stairFoot,stairTop,steps,upperRise} from '../sim/walk.js'
import {captain,captainLight} from './captain.js'
import {dispose,group,mesh} from './primitives.js'

const flight=stairFoot-stairTop,treads=insideTreads
const stairHeight=z=>upperRise*clamp((stairFoot-z)/flight,0,1)

// The lens fits behind the pilot's shoulders, including between the
// two seats. Leave space for the near plane in the open door frame.
function open(w,x,z){
  if(w.zone==='upper'){
    if(!w.onboard&&z<(w.wide?-29.09:-29.84))return false
    const door=z-cockpitDoorZ(w.wide)
    if(door<1&&Math.abs(x)<.30&&door>=-2)return true
    if(w.wide&&z>=-29.08&&z<=19.26&&Math.abs(Math.abs(x)-aisle)<.25)return true
  }
  if(w.zone==='cabin'&&Math.abs(Math.abs(x)-aisle)<.235&&z>=-26&&z<=(w.wide?19.99:23.96))return true
  if(Math.abs(x)<=.31&&z>=stairTop-.56&&z<=stairFoot+.79){
    if(w.zone==='internal'||w.zone==='cabin'&&Math.abs(w.x)<=.31&&w.z>=stairFoot)return true
  }
  return onboardOpen(w,x,z)
}

// Trace the boom in the aircraft frame. Centre the lens if the outboard
// shoulder is against a wall, and ease out of tight corners.
function follow(w,eye,limit){
  const dx=-Math.sin(w.yaw),dz=Math.cos(w.yaw)
  let side=.18,length=0
  const count=Math.ceil(limit/.04)
  for(let i=1;i<=count;i++){
    const d=i*limit/count,x=w.x+dx*d,z=w.z+dz*d
    if(!open(w,x,z))break
    while(side>0&&!open(w,x+dz*side,z-dx*side))side=Math.max(0,side-.03)
    length=d
  }
  if(length<.44)return 0
  side=Math.min(side,length*.21)
  const x=w.x+dx*length+dz*side,z=w.z+dz*length-dx*side
  const stairs=w.zone==='internal'||Math.abs(x)<=.31&&z>stairTop-.56&&z<stairFoot+.79
  const floor=stairs?stairHeight(z):w.height-floorHeight
  // Leave room for the near plane at the underside of the luggage bins.
  const belowBins=w.zone==='upper'?!w.wide&&Math.abs(x)>.68:!stairs&&Math.abs(Math.abs(x)-aisle)>.29
  const high=belowBins?1.68:1.84
  eye.set(x,floor+clamp(1.79-Math.sin(w.pitch)*length*.45,1.53,high),z)
  return length
}

// Map the 15 inside treads to the existing alternating shoe contacts.
// Their lower tread is flush with the carpet. Use the middle of the
// airstair rig so its ground and doorway transitions stay outside the run.
export function stairPose(pilot,w,model){
  const n=treads,t=n*(stairFoot-w.z)/flight
  const phase=6+t
  // The inside tread is 17 mm shorter. Keep the descending heel
  // just clear of the riser behind it.
  model.position.z+=.012
  model.position.y=clamp(t-.5,0,n)*upperRise/n
  pilot.pose({...w,zone:'stairs',x:footX+phase*(headX-footX)/steps,
    height:(phase+.5)*floorHeight/steps,facing:Math.PI/2-w.facing})
}

function shoeContacts(root,model){
  const plane=new T.PlaneGeometry(.26,.47)
  const contacts=model.skeleton.bones.filter(b=>b.name.startsWith('Foot')).map(bone=>{
    const density={value:0},treadBounds={value:new T.Vector4()}
    const patch=mesh(root,plane,new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{density,treadBounds},
      vertexShader:`uniform vec4 treadBounds;
        varying vec2 p; varying float edge;
        void main(){
          p=2.*uv-1.;
          edge=dot(treadBounds.xy,position.xy)+treadBounds.z;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`uniform float density; uniform vec4 treadBounds;
        varying vec2 p; varying float edge;
        void main(){
          if(abs(edge)>treadBounds.w)discard;
          float k=1.-smoothstep(.28,1.,length(p));
          gl_FragColor=vec4(.009,.012,.021,density*k);
        }`
    }))
    return {bone,density,treadBounds,patch}
  })
  const step=flight/treads
  return w=>{
    const angle=model.rotation.y
    for(const {bone,density,treadBounds,patch} of contacts){
      // The contact point is 85 mm below and 81 mm ahead of the ankle.
      const p=patch.position.set(0,-.085,.081).applyMatrix4(bone.matrixWorld)
        .multiplyScalar(model.scale.y).applyQuaternion(model.quaternion).add(model.position)
      let ground=w.height-floorHeight
      if(Math.abs(p.x)<.55&&p.z>=stairTop-step&&p.z<stairFoot+step){
        const index=Math.floor((stairFoot-p.z)/step)
        ground=Math.max(0,index)*upperRise/treads
        // Confine each shadow to the tread directly under that foot.
        treadBounds.value.set(-Math.sin(angle),-Math.cos(angle),p.z-stairFoot+(index+.5)*step,step*.5)
      }else treadBounds.value.set(0,0,0,1)
      density.value=.86*(1-T.MathUtils.smoothstep(p.y-ground,.004,.068))
      patch.visible=density.value>.001
      p.y=ground+.007
      patch.rotation.set(-Math.PI/2,angle,0,'YXZ')
    }
  }
}

// Parked and flying cabins share local geometry, scale and headroom.
// The parent transform applies attitude only once, after collision checks.
export function cabinCamera(){
  const eye=new T.Vector3()
  let previous=0,lastTime=0
  function look(camera,w,cabin){
    const floor=w.height-floorHeight,bob=Math.sin(w.phase*2)*w.blend
    let pitch=w.pitch
    const distance=clamp(w.distance*.62,.85,3.6)
    const limit=previous?Math.min(distance,previous+Math.max(0,w.time-lastTime)*5):distance
    const length=w.first?0:follow(w,eye,limit)
    previous=length
    lastTime=w.time
    if(length){
      const slope=Math.atan2(floor-(eye.y-1.79),length)
      pitch=clamp(.58*w.pitch-.125+slope,-.97,.86)
      eye.y+=bob*.016
    }else eye.set(w.x,floor+1.643+bob*.029,w.z)
    camera.position.copy(eye).applyQuaternion(cabin.quaternion).add(cabin.position)
    camera.rotation.set(pitch,-w.yaw,0,'YXZ')
    camera.quaternion.premultiply(cabin.quaternion)
    camera.fov=(length?71:68)+(camera.aspect<1?12:0)
    return length
  }
  return {look,reset(){previous=0}}
}

export async function createCabinWalk(cabin,a){
  const pilot=await captain(),{model}=pilot
  // Bone textures contain float32 matrices. At intercontinental distances
  // even a hand-sized translation disappears in a world-space palette.
  // Animate in bind space and let Three's model-view matrix place the body.
  const pelvis=model.skeleton.bones[0]
  pelvis.removeFromParent()
  model.bindMode=T.DetachedBindMode
  const root=group(cabin)
  root.name='Onboard captain'
  root.add(model)
  const shade=mesh(root,new T.PlaneGeometry(.94,.79),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){p=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p; void main(){float k=max(0.,1.-dot(p,p));gl_FragColor=vec4(.035,.048,.072,.53*k*k);}'
  }))
  shade.rotation.x=-Math.PI/2
  const contact=shoeContacts(root,model)
  indoorAir(root)
  const light=captainLight(cabin,model)
  const lens=cabinCamera()
  function hide(){
    root.visible=false
    lens.reset()
  }
  hide()
  function frame(camera,w,flight=a){
    const floor=w.height-floorHeight
    root.visible=lens.look(camera,w,cabin)>0
    if(root.visible){
      model.position.set(w.x,floor,w.z)
      model.rotation.y=Math.PI-w.facing
      if(w.zone==='internal')stairPose(pilot,w,model)
      else pilot.pose(w)
      pelvis.updateMatrixWorld(true)
      light(flight,w)
      contact(w)
      shade.visible=w.zone!=='internal'
      shade.position.set(w.x,floor+.016,w.z)
    }
  }
  return {frame,hide,dispose:()=>dispose(root)}
}
