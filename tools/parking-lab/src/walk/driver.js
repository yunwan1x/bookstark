import {shoeCoordinates,trainerFinish} from './footwear.js'
import {vestPattern,vestFinish} from './vest.js'
import * as T from 'three'
import {aim,orient} from '../scenes/city/hero-pose.js'
import {rise,clamp} from '../scenes/city/route.js'

const V=T.Vector3,Q=T.Quaternion,turn=new Q(),goal=new V(),pole=new V(),footAxis=new V(1,0,0)
const mix=T.MathUtils.lerp,tau=Math.PI*2
const read=(b,out)=>out.setFromMatrixPosition(b.matrixWorld)

// Use elapsed time, independent of the gait cycle. Lids shut faster
// than they reopen, with an occasional pair of closely spaced blinks.
const blinks=[2.3,6.75,10.2,10.64,15.42,19.37]
export function eyelids(time){
  const t=time%23.6
  for(const start of blinks){
    const u=t-start
    if(u<0)break
    if(u<.225)return rise(0,.075,u)*(1-rise(.098,.225,u))
  }
  return 0
}

function chain(model,a,b,c){
  const upper=model.getObjectByName(a),lower=model.getObjectByName(b),tip=model.getObjectByName(c)
  return {upper,lower,tip,a:lower.position.length(),b:tip.position.length(),rest:read(tip,new V()),footY:read(tip,goal).y,target:new V()}
}

// Each shoe advances relative to the *travelled distance*. During stance the
// shoe moves back exactly as fast as the body moves forward. Swing uses a
// cubic with matching velocities at heel strike and toe off.
function step(leg,u,cycle,motion,d,front,side){
  const {target,rest}=leg
  const flight=clamp((u-.577)/.423),lift=Math.sin(flight*Math.PI)
  const stride=cycle*(.257-u+flight*flight*(3-2*flight))
  const toe=rise(.406,.617,u)*(1-rise(.64,.913,u))
  leg.pitch=motion*(front<0?.65:1)*front*(.68*toe-.205*(1-rise(0,.115,u)+rise(.85,1,u)))
  const roll=(leg.pitch<0?-.069:.209)*Math.sin(leg.pitch)-rest.y*(1-Math.cos(leg.pitch))
  // A side step opens the leading leg and brings the trailing foot
  // alongside it. Shorten the lateral stride so the ankles never cross.
  const spread=d*(.075+.014*lift+.131*Math.abs(side))
  target.set(mix(rest.x,spread+.39*side*stride,motion),
    rest.y+roll+motion*.073*lift,rest.z+motion*front*stride)
}

// Cross the sill one shoe at a time. Define the two planted contacts
// in car space, then invert the turning hips to get each local IK target.
// The first ankle bears weight during the whole rise from the seat.
function placeFoot(leg,d,{u,x,z,yaw,side,seatX,edge,spread,end,sill,tight}){
  const {rest,target}=leg,lead=d===-side
  const over=lead?rise(.101,.389,u):rise(.14,.444-.032*tight,u)
  const step=lead?rise(.626,.809,u):rise(.505,.674,u)
  const at=edge+spread
  const foot=lead?at-Math.min(.161,spread-.227):at-.158
  const tx=mix(mix(side*seatX-d*.127,side*foot,over),side*at-rest.x,step)-x
  const across=lead?over:rise(.196,.441,u)
  const contact=lead?-.103+.049*tight:-.328+.097*tight
  const tz=end+mix(mix(-.692-rest.z,contact,across),.285-rest.z,step)-z
  // Lift before the toe reaches the sill and wait for the heel to
  // clear it before planting the shoe. The second foot lands later.
  const up=lead?rise(.107,.153,u):rise(.169,.253,u)
  const down=lead?rise(.265,.389,u):rise(.349,.483,u)
  const lift=mix(.193,sill+.082,up)*(1-down)+.084*Math.sin(step*Math.PI)
  target.set(-tx*Math.cos(yaw)-tz*Math.sin(yaw),rest.y+lift,tx*Math.sin(yaw)-tz*Math.cos(yaw))
  leg.pitch=.17*Math.sin(step*Math.PI)-.133*Math.sin(over*Math.PI)
  return down
}

export function driverActor(model,vest=false){
  const body=model.getObjectByName('DriverMesh'),hips=model.getObjectByName('hips')
  const spine=model.getObjectByName('spine'),chest=model.getObjectByName('chest')
  const neck=model.getObjectByName('neck'),head=model.getObjectByName('head')
  const base=hips.position.clone()
  model.updateMatrixWorld(true)
  const height=base.y<.88?1.667:1.776
  const cycle=height*.735
  const blink=body.morphTargetDictionary?.Blink
  const sides=['R','L'].map((s,i)=>({d:i*2-1,
    leg:chain(model,'thigh'+s,'knee'+s,'foot'+s),
    arm:chain(model,'upper'+s,'elbow'+s,'wrist'+s)
  }))
  // Two-bone IK aligns an axis while preserving twist. Reusing last
  // frame's roll would accumulate twist on each closed gait cycle.
  const bind=sides.flatMap(({leg,arm})=>[leg.upper,leg.lower,leg.tip,arm.upper,arm.lower,arm.tip])
    .map(bone=>({bone,q:bone.quaternion.clone()}))
  // The first-person lens sits inside the head. Trim only the small
  // near field in the colour pass. Keep a complete shadow caster and
  // the same fitted trousers, hands and shoes when looking down.
  const inside={value:0}
  const cloth=vest?vestPattern(body,base.y<.88):null
  body.material.customProgramCacheKey=()=>(vest?'driver-vest':'driver')+height
  body.material.onBeforeCompile=shader=>{
    if(vest)vestFinish(shader)
    trainerFinish(shader)
    shader.uniforms.walkNear=inside
    shader.fragmentShader='uniform float walkNear;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif(dot(vViewPosition,vViewPosition)<walkNear)discard;')
  }
  body.frustumCulled=false
  body.castShadow=body.receiveShadow=true
  // Estimate contact with a sparse set of sole vertices, including the
  // outside edges of the toe box, instead of skinning the whole mesh on CPU.
  const cells=new Map(),footwear=shoeCoordinates(body,height<1.7)
  for(let i=0;i<body.geometry.attributes.position.count;i++){
    body.getVertexPosition(i,goal)
    cloth?.(i,goal)
    footwear(i,goal)
    if(goal.y>.044)continue
    const k=Math.floor(goal.x/.042)*100+Math.floor(goal.z/.036)
    if(!cells.has(k)||cells.get(k).y>goal.y)cells.set(k,{i,y:goal.y,leg:sides[goal.x<0?0:1].leg})
  }
  const samples=[...cells.values()]
  function pose({time:t=0,travel=0,motion=0,front=1,strafe=0,look=0,sit=0,seat=.53,lounge=0,duck=0,kneel=0,lean=0,reach=null,stance=null,carry=null},ground){
    if(blink!==undefined)body.morphTargetInfluences[blink]=eyelids(t)
    // Solve in the unscaled +Z bind frame. The scene parent is the identity.
    model.position.set(0,0,0)
    model.rotation.set(0,0,0)
    for(const {bone,q} of bind)bone.quaternion.copy(q)
    const u=travel/cycle%1,phase=tau*u
    const across=Math.sin(phase)*motion,twist=Math.cos(phase)*motion*front
    const breath=Math.sin(t*2.06)*(1-motion),scan=Math.sin(.79*t)*(1-motion)
    hips.position.set(.026*across+.005*scan,base.y-.004-.007*motion,base.z)
    hips.rotation.set(0,-.094*twist,.037*across-.009*scan,'YXZ')
    spine.rotation.set(.019+.061*motion+.008*breath+.68*duck,-hips.rotation.y*.86,-.024*across+lean)
    chest.rotation.set(.01*breath+.23*duck,.105*twist+.125*look+.719*lean+.025*scan,-.029*across,'YXZ')
    neck.rotation.set(-.033*motion+.09*duck,.12*look,0)
    head.rotation.set(-.015-.04*motion+.018*Math.sin(t*1.9),.67*look+.083*scan,-.02*scan,'YXZ')
    // Read each footprint independently. A step can leave the supporting
    // shoe on the road while the other is already on the sidewalk.
    for(const {d,leg} of sides){
      step(leg,(u+(d<0?.5:0))%1,cycle,motion,d,front,strafe)
      const {target}=leg
      // The leading shoe is already weight-bearing while the driver
      // is seated. Follow each shoe's own landing phase over a kerb.
      let contact=sit?0:1
      if(stance)contact=placeFoot(leg,d,stance)
      else if(sit){
        target.x=mix(target.x,.127*d,sit)
        target.z+=(lounge?Math.min(lounge,.537):.456)*sit
        if(!lounge)target.y+=.123*sit
      }
      leg.ground=ground&&contact?contact*clamp(ground(target.x,target.z+.064),-.24,.24):0
      target.y+=leg.ground
    }
    hips.position.y+=(sides[0].leg.ground+sides[1].leg.ground)*.5
    const limit=hips.position.y
    model.updateMatrixWorld(true)
    for(const {leg} of sides){
      const {target}=leg
      // Limit pelvis height to the length of the weight-bearing leg.
      const hip=read(leg.upper,goal)
      const reachY=Math.sqrt(Math.max(0,(leg.a+leg.b-.002)**2-(hip.x-target.x)**2-(hip.z-target.z)**2))
      hips.position.y=Math.min(hips.position.y,limit+target.y+reachY-hip.y)
    }
    hips.position.y=mix(hips.position.y,seat,sit)-.36*kneel
    hips.position.z-=.132*kneel
    hips.updateMatrixWorld(true)
    // In a small gap angle both knees aft, and tuck the free elbow
    // in towards the body as it passes the B-pillar.
    const gap=stance?.tight||0
    const knees=gap?stance.side*gap*rise(.271,.377,stance.u)*(1-rise(.528,.696,stance.u)):0
    const elbow=gap?gap*rise(.32,.433,stance.u)*(1-rise(.49,.64,stance.u)):0
    for(const {d,leg,arm} of sides){
      aim(leg,leg.target,pole.set((.073+.15*sit)*d-knees*.57,2.48*sit,1))
      orient(leg.tip,turn.setFromAxisAngle(footAxis,leg.pitch))
      const hand=arm.target,shoulder=read(arm.upper,goal)
      const swing=d*motion*Math.cos(phase-.185)*(front+.18*Math.abs(strafe))
      hand.set(arm.rest.x+d*(.007*breath+.008+.012*motion)+hips.position.x,
        shoulder.y-(arm.a+arm.b)+.019+.027*swing*swing-.015*swing+.006*breath,
        arm.rest.z+.007*scan-.178*swing+.021*motion)
      if(lounge)hand.lerp(goal.set(.142*d,hips.position.y+.124,.158),sit)
      else if(sit||duck)hand.lerp(goal.set(.18*d,hips.position.y+.167,.299-.149*gap),clamp(sit+duck*.47))
      const pick=reach?.d===d?reach:carry?.d===d?carry:null
      const grip=pick?.weight||0
      if(grip)hand.lerp(pick,grip)
      const tuck=d===stance?.side?0:elbow
      hand.z+=.248*tuck
      // Ease into extension. A hard stop at full reach would snap
      // the elbow straight when the door swings away from the seat.
      if(grip){
        const from=read(arm.upper,goal),length=from.distanceTo(hand)
        const limit=arm.a+arm.b,slack=.058*Math.sqrt(grip)
        if(length>limit-slack)hand.lerp(from,1-(limit-slack*Math.exp((limit-length)/slack-1))/length)
      }
      aim(arm,hand,pole.set((.19-1.32*tuck)*d,-.57,-1))
      orient(arm.tip,turn.setFromAxisAngle(footAxis,.28*swing-.046-.84*sit+(pick?.pitch??-.206)*grip))
    }
    let min=Infinity
    for(const {i,leg} of samples)min=Math.min(min,body.getVertexPosition(i,goal).y-leg.ground)
    return -(1-clamp(sit*3))*min
  }
  // Keep the GLB's original root transform. Its authored pelvis scale is
  // different from a skeleton re-created from the inverse bind matrices.
  const torso=[hips,spine,chest,neck,head].map(bone=>({bone,q:bone.quaternion.clone()}))
  function seated(){
    model.visible=true
    model.position.set(0,0,0);model.quaternion.identity()
    hips.position.copy(base)
    for(const {bone,q} of [...bind,...torso])bone.quaternion.copy(q)
    model.updateMatrixWorld(true)
    inside.value=0
    // Release the walk index and shader before cutting out the relaxed
    // hands. Keep the decoded textures, geometry data and skeleton.
    body.geometry.dispose()
    body.material.needsUpdate=true
  }
  return {model,body,height,cycle,pose,sides,inside,seated}
}
