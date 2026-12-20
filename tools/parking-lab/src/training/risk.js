import {advance,corners} from '../physics/physics.js'
import {forecast,nearest,sweep} from '../physics/motor.js'
import {makeVision} from '../mirrors/visibility.js'
import {parkingBodyPose} from '../physics/parking-drive.js'
export const kinds=['盲区','直接可见','镜中可见','仅后摄可见']
export const warningRange=2.6
export const propNames={0.3:'矮桩',0.8:'锥桶',1.7:'人形模型'}
export function practiceProp(x,z,h,yaw=0){
  const [w,l]=h===.3?[.25,.25]:h===.8?[.42,.42]:[.5,.38]
  return {x,z,yaw,w,l,h,name:propNames[h]}
}
export function setObstacle(layout,prop){
  if((layout.props?.[0]||null)===(prop||null))return
  if(layout.props?.length)layout.obstacles=layout.obstacles.filter(o=>o!==layout.props[0])
  layout.props=prop?[prop]:[]
  if(prop)layout.obstacles=[...layout.obstacles,prop]
}
export function fits(layout,car,state,prop){
  const {x,z,w,l}=prop
  if(Math.abs(x)+Math.hypot(w,l)/2>23||Math.abs(z)+Math.hypot(w,l)/2>9.1)return false
  const obstacles=layout.obstacles.filter(o=>o!==layout.props?.[0])
  if(nearest(prop,{obstacles,includeMirrors:true},prop)<.01)return false
  const single={obstacles:[prop],includeMirrors:true}
  return nearest(state.pose,single,car,null,state.wheel)>.01 && nearest(layout.start,single,car)>.01
}
export function sampleObject(see,p,obstacle){
  // A prop is sampled through its centre. A predicted contact is on the
  // surface: keep the obstacle in the ray test so its far edge stays hidden.
  const h=obstacle.h??3.6,ignore=p===obstacle?obstacle:null
  // The narrow view past a headrest can sit between two proportional
  // samples on a tall wall. Include the horizontal ray at the real seat
  // height, and limit vertical gaps to 18 cm on tall surfaces.
  let best=h>see.eyeHeight?see(p.x,p.z,see.eyeHeight,ignore):0
  function sample(y){
    const hit=see(p.x,p.z,y,ignore)
    if(hit&&(!best||hit<best))best=hit
  }
  for(const t of [.12,.38,.66,.88,1]){
    if(best===1)return best
    sample(h*t)
  }
  if(h>1.8)for(let y=.09;y<h&&best!==1;y+=.18)sample(y)
  return best
}
export function predict(s,layout,car,cfg,options={}){
  const report={}
  const path=forecast(s,layout,car,report,options)
  // Keep the exact 8 m sweep and all visible track points. Outside the
  // live warning range, neither the banner nor the trip log needs rays.
  if(options.liveWarning&&options.field===false&&report.distance>=warningRange)
    return {path,see:null,report:null}
  // Field sampling and a contact report are the only consumers of optical rays.
  const see=options.field!==false||report.obstacle?makeVision(layout,car,parkingBodyPose(s,cfg),{...cfg,wheel:s.wheel}):null
  const out={path,see,report:null}
  if(!report.obstacle||!['R','D'].includes(s.gear))return out
  const kind=sampleObject(see,report.pt,report.obstacle)
  out.report={...report,kind}
  return out
}
export function challenge(layout,car,mode){
  const start=layout.start
  // Both drills reverse. In the exit lesson the demonstration starts
  // forward, so use its first reverse lock to swing toward the aisle.
  const reverse=layout.route.find(step=>step.ds<0)
  const dir=reverse?(reverse.wheel<0?-1:1):(layout.side??1), wheel=mode==='tail'?0:car.lock*dir
  const swing=layout.exit?[.68,.59,.52,.45,.39,.33,.27,.22]:[1.6,1.35,.98,2.1,.78]
  for(const amount of (mode==='tail'?[.22,.29,.4]:swing)){
    const pose=advance(start,car,wheel,-amount)
    const [left,right,rear]=corners({...pose,...car})
    const p=mode==='tail'?{x:rear.x-Math.cos(start.yaw)*.52,z:rear.z-Math.sin(start.yaw)*.52}:dir===1?left:right
    const prop=practiceProp(p.x,p.z,mode==='tail'?.3:.8,start.yaw)
    if(!fits(layout,car,{pose:start,wheel},prop))continue
    // A cone may fit on the ground but a pillar, wall or neighbouring car
    // may be hit first. Verify every drill, including custom vehicle sizes.
    const obstacles=layout.obstacles.filter(o=>o!==layout.props?.[0])
    obstacles.push(prop)
    const set={...layout,obstacles,includeMirrors:true}
    if(sweep(start,set,car,wheel,-amount)?.obstacle!==prop)continue
    return {prop,wheel,gear:'R'}
  }
}
