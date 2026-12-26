import * as T from 'three'
import {aim,orient} from '../scenes/city/hero-pose.js'
import {eyelids} from '../walk/driver.js'
import {restraintRig} from './belt.js'

const V=T.Vector3,Q=T.Quaternion

const mix=T.MathUtils.lerp,clamp=T.MathUtils.clamp
const axisX=new V(1,0,0),axisY=new V(0,1,0)
const turn=new Q(),rotation=new Q(),basis=new T.Matrix4()
const a=new V(),hip=new V(),knee=new V(),axis=new V(),out=new V(),normal=new V(),pole=new V()
const read=(bone,out)=>out.setFromMatrixPosition(bone.matrixWorld)

// Keep the original fingers, wrists and sleeves on the character. Rest
// each palm on the outside of its own thigh, independently of the wheel
// angle, switches and camera. The thigh follows seat and pedal travel.
function restArm({arm,leg,d},small){
  const side=-d
  read(leg.upper,hip);read(leg.lower,knee)
  axis.subVectors(knee,hip).normalize()
  // With the seat fully forward, move to the outer side of the thigh
  // instead of letting a knee carry the palm up under the wheel.
  const close=T.MathUtils.smoothstep(-hip.z,.107,.211)
  const level=T.MathUtils.smoothstep(hip.y,.435,.6)
  out.set(side*(.43+.53*close),1,0)
  out.addScaledVector(axis,-axis.dot(out)).normalize()
  const target=arm.target.lerpVectors(hip,knee,(small?.49:.609)-.102*close)
    .addScaledVector(out,(small?.144:.146)+.007*level)
  aim(arm,target,pole.set(side*.69,-1,.48))
  axis.x-=side*(.26-.1*close)
  axis.y-=small?.118:.254
  axis.normalize()
  out.addScaledVector(axis,-out.dot(axis)).normalize()
  normal.copy(out).multiplyScalar(-side)
  axis.negate()
  pole.crossVectors(normal,axis).normalize()
  orient(arm.tip,rotation.setFromRotationMatrix(basis.makeBasis(normal,axis,pole)))
}

// Solve from the forward edge of each tread down to the driver's heel.
// The right shoe lifts free between pedals. The left ankle always has its
// own target, even under braking, because all three cars are automatics.
function foot(leg,s,lap,p,small,sport){
  const {group}=lap,[,,rest,brake,gas]=group.children
  const t=s<0?0:p.foot
  const plate=s<0?a.copy(rest.position):a.lerpVectors(gas.position,brake.position,t)
  const lift=4*t*(1-t)
  const half=s<0?.077:mix(.060,.032,t)
  const sole=small?.083:.092,forward=small?.166:.188
  const y=plate.y+.004+half*Math.sin(.92)
  const pitch=Math.asin(clamp((y-.131)/(forward+.056),.32,.904))+.061*lift
  const z=plate.z+.003-half*Math.cos(.92)
  const ankle=leg.target.set(plate.x+group.position.x,
    y+sole*Math.cos(pitch)-forward*Math.sin(pitch)+lift*.057,
    z+sole*Math.sin(pitch)+forward*Math.cos(pitch)+lift*.049)
  // Fit both trouser legs to the available space under the column.
  // The same sitting dimensions apply through a complete pedal stroke.
  const seat=group.children[1].position
  const rise=seat.y-leg.base,forwardSeat=-.113-seat.z
  const tight=T.MathUtils.smoothstep(rise+.43*forwardSeat,.018,.18)
  const spread=s<0?.293+.107*tight:sport?.302+.193*T.MathUtils.smoothstep(t,0,.40):.26+.235*T.MathUtils.smoothstep(t,.025,.454)
  aim(leg,ankle,pole.set(s*spread,1,-.46))
  rotation.setFromAxisAngle(axisX,pitch)
    .multiply(turn.setFromAxisAngle(axisY,Math.PI+s*(small?-.032:.189)))
  orient(leg.tip,rotation)
}

const usesScreen=name=>name==='screen'||name==='climate'||name==='cool'||name==='warm'

export function seatedDriver(actor,car,lap){
  const {body,model,sides,inside}=actor,small=actor.height<1.7
  const group=new T.Group(),belt=restraintRig(sides)
  group.name='Driver in cabin'
  group.add(model,belt.group)
  const [hips,spine,chest,neck,head]=['hips','spine','chest','neck','head'].map(k=>model.getObjectByName(k))
  const blink=body.morphTargetDictionary?.Blink
  const bind=body.skeleton.bones.map(bone=>({bone,q:bone.quaternion.clone()}))
  for(const {leg} of sides){
    leg.base=.61*car.h-.546
  }
  group.traverse(o=>{if(o.isMesh){o.raycast=()=>{};o.castShadow=false;o.receiveShadow=false}})
  function update(s,cfg,p,view){
    const seat=lap.group.children[1].position
    const x=lap.group.position.x
    const seatY=seat.y+(small?.117:.102)
    const seatZ=seat.z+.041
    // Solve in metres in cabin coordinates, then restore the sprung
    // parent transform once. No per-view or per-pass pose integration.
    group.matrixWorld.identity()
    for(const {bone,q} of bind)bone.quaternion.copy(q)
    const reach=p.reach,screen=usesScreen(p.gesture)
    const window=p.gesture==='window',beltAction=p.gesture==='belt'||p.gesture==='release'
    const across=reach*(screen?.068:window?.035:beltAction?-.015:0)
    const breath=.003*Math.sin(2*p.time)
    const look=p.yaw,twist=look*.21+.065*p.reverse
    const lean=p.lean+.41*Math.max(0,seatZ+.075)+reach*(screen?Math.max(0,.269-.95*Math.max(0,-seatZ-.072)):window?Math.max(0,.31+1.65*(seatZ+.072)):beltAction?.098:0)
    const headTilt=-p.pitch+reach*(screen?.133:window?.36:beltAction?.239:0)
    const side=p.sway+across+.004*Math.cos(1.92*p.time)
    model.position.set(x,0,0);model.rotation.set(0,Math.PI,0)
    hips.position.set(0,seatY+p.bump*.4,-seatZ)
    spine.rotation.set(-.126+lean,-twist*.33,side,'YXZ')
    chest.rotation.set(.015+breath+p.bump+.17*lean,-.67*twist-.51*across,side*.66,'YXZ')
    neck.rotation.set(.103+.18*headTilt,-.198*look,0)
    head.rotation.set(.023+.82*headTilt-.44*lean,-.579*look-.54*across,-.028*look,'YXZ')
    if(blink!==undefined)body.morphTargetInfluences[blink]=eyelids(p.time)
    model.updateMatrixWorld(true)
    for(const {d,leg} of sides)foot(leg,-d,lap,p,small,car.id==='su7')
    belt.update(x,seatY,seatZ,p,chest,small,lean)
    for(const side of sides)restArm(side,small)
    // Retain the existing camera key for saved views and rim hit-testing.
    // The instrument close-up never draws the occupant or the belt.
    model.visible=view!=='hands'
    inside.value=view==='side'||view==='feet'?0:.202**2
    belt.group.visible=view!=='hands'&&view!=='feet'
    group.updateMatrixWorld(true)
  }
  function dispose(){
    group.removeFromParent();model.removeFromParent()
    const parts=new Set()
    group.traverse(o=>{if(o.isMesh){parts.add(o.geometry);parts.add(o.material)}})
    for(const part of parts)part.dispose()
    actor.dispose()
  }
  return {group,update,dispose,actor,belt}
}
