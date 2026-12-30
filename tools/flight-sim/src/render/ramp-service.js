import {rampAgent} from './terminal-people.js'
import * as T from 'three'
import {bagCount,beltProgress} from '../sim/baggage-service.js'
import {boxes,group,mesh} from './primitives.js'

const unit=x=>Math.max(0,Math.min(1,x))
const mix=(a,b,u)=>a+(b-a)*u
function cargoDoor(root,mat){
  // Follow the scaled 24-sided body profile. A dark inset gives the
  // impression of depth without cutting every instance of the shared shell.
  const hinge=group(root,187.8,4.56,2.06)
  const parts=[],rim=[]
  for(let i=0;i<6;i++){
    const y=4.46-.2*i
    const z=2.007*Math.sqrt(1-((y-4.788)/2.257)**2)
    rim.push([187.8,y,z+.033,2.31,.208,.08,0x111c29])
    parts.push([0,y-4.56,z-1.95,2.35,.208,.087,0xe6ebef])
    for(const k of [-1,1])rim.push([187.8+k*1.19,y,z+.069,.052,.21,.11,0x788189])
  }
  parts.push([0,-.91,-.171,.4,.091,.041,0x576572])
  rim.push([187.8,3.32,1.67,2.49,.083,.33,0xf1be3c])
  boxes(root,mat,rim)
  boxes(hinge,mat,parts)
  return hinge
}

function loader(root,mat){
  const base=new T.Vector3(194.6,.73,8.12)
  const top=new T.Vector3(187.8,3.35,1.72)
  const axis=top.clone().sub(base),length=axis.length()
  const ramp=group(root,...base.toArray())
  ramp.rotation.order='YXZ'
  ramp.rotation.y=Math.atan2(axis.x,axis.z)
  ramp.rotation.x=-Math.asin(axis.y/length)
  const parts=[[0,-.097,length/2,1.01,.17,length,0x26323b]]
  for(const k of [-1,1])parts.push([k*.54,-.05,length/2,.093,.28,length,0xe4ac28])
  // The repeating belt uses the same travel distance as the case on top.
  const ribs=24,pitch=length/ribs
  const rollers=[]
  for(let i=0;i<=ribs;i++){
    const z=i*pitch
    rollers.push([0,-.101,z,1.132,.139,.139,0x798796])
    for(const k of [-1,1]){
      parts.push([k*.593,-.101,z,.021,.058,.058,0x233744])
      if(i%3===1)parts.push([k*.59,-.033,z,.013,.069,.24,0xfbf5d7])
    }
  }
  boxes(ramp,mat,rollers,new T.CylinderGeometry(.5,.5,1,12).rotateZ(Math.PI/2))
  boxes(ramp,mat,parts)
  const cleats=boxes(ramp,mat,Array.from({length:ribs},(_,i)=>[0,-.012,(i+.5)*pitch,.978,.032,.036,0x64727a]))
  const identity=new T.Quaternion()
  const leg=group(root,0,0,0)
  boxes(leg,mat,[[0,.5,0,.145,1,.145,0x9ba3aa],[0,.085,0,.87,.15,.52,0x323739],
    [0,.19,0,.22,.33,.22,0xf4b42a]])
  const bags=[]
  for(let i=0;i<bagCount;i++){
    const bag=group(root,0,0,0)
    const color=[0xb03726,0x1c536d,0xd58a32,0x563978,0x307c65,0x983555][i]
    boxes(bag,mat,[[0,0,0,.702,.32,.47,color],[0,0,0,.719,.038,.484,0x202730],
      [0,.17,0,.23,.034,.054,0x181d2b],[-.216,0,0,.036,.337,.486,0x424650]])
    bags.push(bag)
  }
  return job=>{
    ramp.visible=job.belt>0
    ramp.scale.z=job.belt
    const phase=beltProgress(job)*ribs
    for(let i=0;i<ribs;i++)cleats.instanceMatrix.array[i*16+14]=((i+1-phase%1)%ribs)*pitch
    cleats.instanceMatrix.needsUpdate=true
    leg.visible=job.belt>.1
    leg.position.lerpVectors(base,top,.57*job.belt)
    leg.scale.y=leg.position.y-.17
    leg.position.y=0
    bags.forEach((bag,i)=>{
      bag.visible=i<job.bags||i===job.bags&&job.stage==='transfer'
      if(!bag.visible)return
      const progress=i<job.bags?1:job.travel
      const along=i<job.bags?1:beltProgress(job),slot=unit((progress-.82)/.18)
      bag.position.lerpVectors(top,base,along)
      bag.position.y+=.175-.052*slot
      bag.position.x+=((i%3)-1)*.824*slot
      bag.position.z+=(i<3?1.22:.58)*slot
      bag.quaternion.copy(ramp.quaternion).slerp(identity,slot)
    })
  }
}

// The same local frame serves both mirrored airports. Positive Z faces
// the service lane, X increases towards the nose.
export function rampService(root,field,dusk){
  const local=group(root,0,0,0)
  local.visible=false
  local.scale.set(field.side,1,-1)
  const mat=new T.MeshStandardMaterial({roughness:.72,emissive:dusk?0x191b22:0})
  let pose
  const door=cargoDoor(local,mat),load=loader(local,mat)
  const wedges=[]
  for(const k of [-1,1]){
    const chock=group(local,191.345+k*.39,0,0)
    boxes(chock,mat,[[0,.079,0,.181,.158,.91,0xffbf10],
      [k*.034,.18,0,.109,.056,.91,0xe69a0a],[0,.084,0,.185,.157,.082,0x1f2529]])
    wedges.push(chock)
  }
  return (eye,sources)=>{
    const t=field.inbound
    local.visible=!!t.service&&Math.hypot(t.x-eye.x,t.s+eye.z,eye.y)<160
    if(!local.visible)return
    local.position.z=-t.bay.s
    const job=t.service
    if(sources&&!pose)pose=rampAgent(local,sources,dusk)
    const u=job.crew,progress=unit(u/8)-unit((u-10)/8)
    pose?.(u,201-9.65*progress,1.28,-Math.PI/2+Math.PI*unit(u-9),progress*9.62,
      unit((u-8)*1.7)*unit((10-u)*1.7))
    wedges[0].visible=job.crew>=8.75
    wedges[1].visible=job.crew>=9.4
    door.rotation.x=-job.door*1.99
    load(job)
  }
}
