import * as T from 'three'
import {clamp,rise} from './route.js'

const {hypot,atan2,cos,sin,acos,PI}=Math
const turn=new T.Quaternion()
const position=bone=>bone.getWorldPosition(new T.Vector3())
// Cache each joint's anatomical axis in its parent's bind space. A pose
// can be evaluated at any distance, irrespective of the previous frame.
function hinge(bone,axis=new T.Vector3(1,0,0)){
  const rest=bone.quaternion.clone()
  axis.applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert())
  return angle=>bone.quaternion.copy(rest).premultiply(turn.setFromAxisAngle(axis,angle))
}
const pitch=(a,b)=>atan2(a.z-b.z,a.y-b.y)
function limb(find,front,offset){
  const [upper,lower,foot]=front?['UpperArm','Forearm','Hand'].map(find):['Thigh','Calf','Foot'].map(find)
  const hip=position(upper),knee=position(lower),ankle=position(foot)
  const a=hypot(knee.y-hip.y,knee.z-hip.z),b=hypot(ankle.y-knee.y,ankle.z-knee.z)
  const u=pitch(hip,knee),l=pitch(knee,ankle),bend=front?1:-1
  const lift=hinge(upper),flex=hinge(lower),level=hinge(foot)
  return (cycle,walk,bob)=>{
    const t=(cycle+offset)%1
    // The planted pad moves backwards by exactly the distance travelled.
    // Flex the wrist or hock on the return arc. Front elbows point back,
    // the knees on the rear legs point forward.
    const swing=rise(.50,1,t),air=sin(PI*clamp(2*t-1))
    const stride=.458*(.25-t+swing)*walk
    const dz=ankle.z-hip.z+stride+(front?0:.047*walk)
    const down=hip.y-ankle.y+bob-.043*air*walk
    const length=clamp(hypot(down,dz),Math.abs(a-b)+.0001,a+b-.0001)
    const aim=atan2(-dz,down)
    const alpha=aim+bend*acos(clamp((a*a+length*length-b*b)/(2*a*length),-1,1))-u
    const beta=aim-bend*acos(clamp((b*b+length*length-a*a)/(2*b*length),-1,1))-l
    lift(alpha);flex(beta-alpha);level(-beta+air*walk*(front?.38:-.27))
  }
}

export function gait(model){
  model.updateMatrixWorld(true)
  const bone=name=>model.getObjectByName(name),hip=bone('Pelvis')
  const height=hip.position.y,legs=[]
  for(const side of ['L_','R_']){
    const find=name=>bone(side+name),time=side==='L_'?0:.5
    legs.push(limb(find,true,time),limb(find,false,time+.5))
  }
  const neck=hinge(bone('Neck1')),throat=hinge(bone('Neck2')),head=hinge(bone('Head'))
  const ears=[hinge(bone('Ear_L')),hinge(bone('EarR'))]
  const tail=['Tail','Tail1','Tail2'].map(k=>hinge(bone(k),new T.Vector3(0,0,1)))
  return (t,distance,walk,sniff)=>{
    const cycle=distance/.458,beat=cos(4*PI*cycle)
    const bob=walk*(-.019-.009*beat)
    hip.position.y=height+bob
    for(const step of legs)step(cycle,walk,bob)
    neck(1.18*sniff+.049*walk*beat)
    throat(.46*sniff)
    head(-.51*sniff+.06*sin(3.7*t))
    for(const [i,ear] of ears.entries())ear(.14*walk*sin(4*PI*cycle+i*.6)-.93*sniff)
    for(const [i,wag] of tail.entries())wag((i?.19:.34)*sin(t*8.1-i*.53))
    model.updateMatrixWorld(true)
  }
}
