import * as T from 'three'
import {clamp} from './route.js'

// Both sets of clips face +Z. The joint names, local axes and bone lengths
// differ, so solve targets in unscaled character space, never in road space.
const V=T.Vector3,Q=T.Quaternion
const origin=new V(),goal=new V(),pole=new V(),axis=new V(),elbow=new V()
const current=new V(),wanted=new V(),turn=new Q(),parent=new Q(),absolute=new Q()
const read=(bone,out)=>out.setFromMatrixPosition(bone.matrixWorld)
const rotation=(bone,out)=>out.setFromRotationMatrix(bone.matrixWorld).normalize()
export function orient(bone,q){
  rotation(bone.parent,parent).invert()
  bone.quaternion.multiplyQuaternions(parent,q)
  bone.updateMatrixWorld(true)
}
export function pointAt(bone,end,target){
  read(bone,origin)
  read(end,current).sub(origin).normalize()
  wanted.subVectors(target,origin).normalize()
  turn.setFromUnitVectors(current,wanted)
  orient(bone,rotation(bone,absolute).premultiply(turn))
}
// Intersect the two spheres centred on the shoulder/hip and wrist/ankle.
// The pole picks which way the resulting elbow or knee points.
function reach(chain,weight){
  const {upper,lower,tip,a,b}=chain
  read(upper,origin)
  if(weight<1)goal.lerp(read(tip,current),1-weight)
  axis.subVectors(goal,origin)
  const distance=clamp(axis.length(),Math.abs(a-b)+.0001,a+b-.0001)
  axis.normalize()
  const along=(a*a-b*b+distance*distance)/(2*distance)
  pole.addScaledVector(axis,-axis.dot(pole)).normalize()
  elbow.copy(origin).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  pointAt(upper,lower,elbow)
  pointAt(lower,tip,goal)
}

export function aim(chain,target,elbowDirection){
  goal.copy(target)
  pole.copy(elbowDirection)
  reach(chain,1)
}

function chain(upper,lower,tip){
  read(tip,origin)
  return {upper,lower,tip,a:lower.position.length(),b:tip.position.length(),
    rest:rotation(tip,new Q()),footY:origin.y,footX:origin.x}
}
export function joints(model){
  const bone=name=>model.getObjectByName(name)
  const rocket=!!bone('mixamorigHips')
  const get=(a,b)=>bone(rocket?'mixamorig'+a:b)
  const hips=get('Hips','hips'),head=get('Head','head'),neck=get('Neck','neck')
  const chest=get('Spine2','chest'),spine=get('Spine1','spine1')
  const sides=['Right','Left'].map((side,i)=>{
    const find=(a,b)=>get(side+a,b+'_'+side[0])
    const leg=chain(find('UpLeg','thigh'),find('Leg','calf'),find('Foot','foot'))
    leg.toeRest=leg.tip.children[0].quaternion.clone()
    const arm=chain(find('Arm','upperarm'),find('ForeArm','forearm'),find('Hand','hand'))
    // Both hands point down the local X axis on Rocketbox and Y on tevy.
    const finger=find('HandMiddle1','middle_01')
    const index=find('HandIndex1','index_01')
    const up=finger.position.clone().normalize()
    const across=index.position.clone().addScaledVector(up,-index.position.dot(up)).normalize()
    arm.palm=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(across,up,new V().crossVectors(across,up))).invert()
    arm.fingers=['Index','Middle','Ring','Pinky'].map(name=>find('Hand'+name+'1',name.toLowerCase()+'_01'))
    return {leg,arm,d:i*2-1}
  })
  return {hips,head,neck,chest,spine,sides,rocket}
}

const tilt=new Q(),euler=new T.Euler(),phoneQ=new Q(),phoneCenter=new V(),grip=new V()
export function rotate(bone,pitch,yaw=0){
  tilt.setFromEuler(euler.set(pitch,yaw,0,'YXZ'))
  orient(bone,rotation(bone,absolute).premultiply(tilt))
}
function seated(j,sit,height,plantFeet){
  const {hips,spine,sides}=j
  hips.position.y+=(height+(j.rocket?.103:.142)-hips.position.y)*sit
  hips.position.z*=1-sit
  hips.updateMatrixWorld(true)
  rotate(spine,.085*sit+.42*Math.sin(sit*Math.PI))
  for(const {leg,d} of sides){
    const {tip,footY,rest}=leg
    // The actor's road origin moves forward by .30 m when rising. Keep
    // shoes on the ground instead of blending in a suspended sitting pose.
    read(tip,goal)
    // Rising passengers bear their weight on both feet. Use this rig's
    // standing stance instead of pulling both shoes inward on extension.
    goal.x+=((plantFeet?leg.footX:d*.115)-goal.x)*sit
    goal.z+=.311*sit
    goal.y+=(footY-goal.y)*sit
    pole.set(.074*d,0,1)
    rotation(tip,tilt).slerp(rest,sit)
    reach(leg,1)
    orient(tip,tilt)
  }
}

// Additional foot travel is relative to the planted pose. Compute it
// after sole alignment so a lifted foot cannot push the pelvis down.
export function stepOver(j,shoes,scale){
  for(const {leg,d} of j.sides){
    read(leg.tip,goal)
    goal.y+=(shoes.road+(d<0?shoes.right:shoes.left))/scale
    pole.set(.074*d,0,1)
    rotation(leg.tip,tilt)
    reach(leg,1)
    orient(leg.tip,tilt)
  }
}

// The support foot stays fixed on one side until the other reaches
// the opposite surface. Replay the same transfer in reverse to alight.
const ankle=[new V(),new V()]
const ease=t=>T.MathUtils.smoothstep(t,0,1)
export function boardStep(j,step,scale,dy){
  const {distance,lift,inner,outer,transfer,direction}=step
  const weight=ease((transfer+.81-distance)/.32)*ease((distance-inner+.54)/.32)
  const shift=Math.abs(distance-transfer)
  const roll=direction<0?.67*ease((distance-inner-.08)/.44)*ease((transfer+.48-distance)/.37):0
  let drop=(direction>0?.085:.021)*ease(1-shift/.34)
  for(let i=0;i<2;i++){
    const {leg}=j.sides[i]
    const inside=i===0
    const travel=inside?distance-transfer:transfer-distance
    // When the driver stops very close, clear the lip vertically first.
    const delay=direction>0?Math.max(0,1.54-outer)*.37:0
    const sweep=ease(inside?travel/.64:(travel-delay)/(transfer-inner+.24-delay))
    const at=inside?inner+(outer+.33-inner)*sweep:outer-(outer-inner+.32)*sweep
    const raised=inside?1-ease((travel-.27)/.36):ease(travel/(.255-delay*.5))
    const level=.364*raised+.083*Math.sin(Math.PI*sweep)
    const target=ankle[i].set(leg.footX,leg.footY+(level-lift+.003)/scale-dy,
      direction*(distance-at)/scale)
    // The rear heel rises on descent. Pivot round the ball of the shoe
    // so that the knee clears the sill while its toes still bear weight.
    if(inside&&roll){
      target.z+=.188*(1-Math.cos(roll))+.062*Math.sin(roll)
      target.y+=.188*Math.sin(roll)-.062*(1-Math.cos(roll))
    }
    // The shorter passenger must bend a little further at the hips.
    // Keep the bones at their native lengths on both rigs.
    read(leg.upper,origin)
    const reach2=(leg.a+leg.b-.002)**2-(origin.x-target.x)**2-(origin.z-target.z)**2
    drop=Math.max(drop,origin.y-target.y-Math.sqrt(Math.max(0,reach2)))
  }
  j.hips.position.y-=Math.min(.14,drop)*weight
  j.hips.updateMatrixWorld(true)
  rotate(j.spine,.137*ease(1-shift/.57)*weight)
  for(let i=0;i<2;i++){
    const {leg,d}=j.sides[i]
    goal.copy(ankle[i])
    pole.set(.074*d,0,1)
    rotation(leg.tip,tilt).slerp(leg.rest,weight)
    reach(leg,weight)
    leg.tip.children[0].quaternion.slerp(leg.toeRest,weight)
    orient(leg.tip,tilt)
    if(i===0&&roll)rotate(leg.tip,roll*weight)
  }
  return weight
}

// The original Phone clip is an ear-level call. Reading a dispatch uses
// the same arm lengths but both hands meet a screen in front of the chest.
function hands(j,sit,phone,prop,t,steering,carrying){
  const {chest,hips,sides}=j
  const chestY=read(chest,phoneCenter).y
  phoneCenter.x+=carrying?.123:-.034
  phoneCenter.y=chestY+.018+.009*Math.sin(2.7*t)
  phoneCenter.z+=.362
  phoneQ.setFromEuler(euler.set(.56+.033*Math.sin(2.3*t),-.05,.036))
  for(const {arm,d} of sides){
    const {tip}=arm
    if(sit){
      if(steering!=null){
        const a=clamp(steering*6,-.63,.63)*d
        // The coach wheel is tilted 26 degrees towards the windscreen.
        grip.set(d*.198*Math.cos(a),.783+.089*Math.sin(a),.424+.177*Math.sin(a))
        goal.copy(grip).add(current.set(d*.033,.026,-.079))
      }
      else read(hips,goal).add(current.set(d*.134,j.rocket?.119:.066,.225))
      pole.set(.41*d,-1,-.39)
      reach(arm,sit)
      if(steering!=null){
        // Palm to rim, fingers around its outer edge. This is only used
        // on the visible coach operator, never in the driver's own view.
        const middle=arm.fingers[1]
        goal.copy(grip).add(current.set(.018*d,.016,.002))
        pointAt(tip,middle,goal)
        for(const finger of arm.fingers){
          const end=finger.children[0]
          read(finger,goal).add(current.set(-d*.013,-.036,.028))
          pointAt(finger,end,goal)
        }
      }
    }
    if(phone&&(!carrying||d>0)){
      grip.set(carrying?.029:d*.062,-.093,.009).applyQuaternion(phoneQ)
      goal.copy(phoneCenter).add(grip)
      pole.set(.43*d,-1,-.24)
      reach(arm,phone)
      tilt.setFromEuler(euler.set(.15,1.52,d*.21,'ZXY'))
      tilt.premultiply(phoneQ).multiply(arm.palm)
      orient(tip,rotation(tip,absolute).slerp(tilt,phone))
      for(let i=0;i<arm.fingers.length;i++){
        const joint=arm.fingers[i],end=joint.children[0]
        read(joint,origin)
        current.set(-d*.78,.53,.71-.27*i).applyQuaternion(phoneQ)
        goal.copy(origin).addScaledVector(current,end.position.length())
        goal.lerp(read(end,current),1-phone)
        pointAt(joint,end,goal)
      }
      if(carrying||d<0){
        // Hold the handset at the moving wrist even halfway through a
        // transition, before the hand has reached the reading position.
        prop.position.copy(read(tip,current)).sub(grip)
        prop.quaternion.copy(phoneQ)
      }
    }
  }
}
const carry=new Q(Math.SQRT1_2,0,Math.SQRT1_2,0)
function pickup(j,prop,meal,lead=false){
  const {arm}=j.sides[0],wrist=arm.tip
  const lift=Math.sin(meal*Math.PI),weight=clamp(meal*3.3)
  const swing=read(wrist,current).z
  goal.set(-.346+.107*lift,read(arm.upper,origin).y-.458+.209*lift,
    .063+.39*swing+.296*lift)
  if(lead)goal.set(-.326,.966+.026*swing,.234)
  pole.set(-.63,-1,-.44)
  reach(arm,weight)
  tilt.copy(carry).multiply(arm.palm)
  orient(wrist,rotation(wrist,absolute).slerp(tilt,weight))
  for(const finger of arm.fingers){
    const mid=finger.children[0],end=mid.children[0]
    goal.copy(read(finger,origin)).add(current.set(.035,-.006,0)).lerp(read(mid,current),1-weight)
    pointAt(finger,mid,goal)
    goal.copy(read(mid,origin)).add(current.set(.003,.02,0)).lerp(read(end,current),1-weight)
    pointAt(mid,end,goal)
  }
  if(lead)return
  prop.position.copy(read(wrist,current)).add(grip.set(.017,-.079,.005))
  prop.rotation.x=-.31*swing
}
export function adjustPose(j,phoneProp,mealProp,sit,height,phone,meal,glance,t,options){
  if(sit)seated(j,sit,height,options.plantFeet)
  if(phone||sit)hands(j,sit,phone,phoneProp,t,options.steering,meal>0)
  if(meal||options.lead)pickup(j,mealProp,options.lead?1:meal,!!options.lead)
  if(options.duck){
    rotate(j.spine,options.duck)
    rotate(j.head,-options.duck*.36)
  }
  if(options.handle){
    const {x,y,z,weight}=options.handle
    const {arm}=j.sides[0]
    const middle=arm.fingers[1].children[0]
    const span=read(middle,goal).distanceTo(read(arm.tip,current))
    grip.set(x,y,z)
    goal.subVectors(read(arm.upper,current),grip).setLength(span).add(grip)
    pole.set(-.44,-1,-.42)
    reach(arm,weight)
    goal.copy(grip).lerp(read(middle,current),1-weight)
    pointAt(arm.tip,middle,goal)
  }
  // Rocketbox shoulders are parented to the neck, so turn only its head.
  if(phone&&!j.rocket)rotate(j.neck,.28*phone)
  if(phone||glance||options.nod)rotate(j.head,(j.rocket?.55:.27)*phone+(options.nod||0),
    clamp(glance,-.89,.89)*(1-phone)+(meal?.18:.05)*phone)
}
