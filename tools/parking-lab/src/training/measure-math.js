// Coordinates in metres, +Y up. Pose yaw is the clockwise angle from -Z.
// These are model landmarks and envelope clearances, not scanned surfaces.
import {eyePoint} from '../camera/eye-pose.js'
import {paintedBays} from '../scenes/garage/bay-paint.js'
import {wheelLoad} from '../physics/tire-load.js'
import {corners,clearance as planGap} from '../physics/physics.js'
import {frontTires,rearTires,mirrorShell,mirrors} from '../physics/footprint.js'
import {section,isKerb,builtObstacle,convexGap,obstacleContour} from '../physics/vehicle-outline.js'

export function metric(points) {
  let distance=0,horizontal=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    const run=Math.hypot(b.x-a.x,b.z-a.z)
    horizontal+=run
    distance+=Math.hypot(run,b.y-a.y)
  }
  return {distance,horizontal,rise:points.length?points.at(-1).y-points[0].y:0}
}

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const height=o=>o.h??3.6 // floor to top of concrete pillars and walls in garage.js
const cornerLabels=['左前角','右前角','右后角','左后角']

// The two parking rows run along X. Intersect the actual concrete faces
// with the mouth of the bay. On an open side the limit is the centre
// of the painted line, independent of the neighbouring vehicle.
export function entranceSpan(layout) {
  if(!['double','single','wall','protruding'].includes(layout.kind))return null
  const bay=layout.target,z=bay.z-layout.side*bay.l/2
  const points=[-1,1].map(sign=>({x:bay.x+sign*bay.w/2,y:0,z,label:'白线中心'}))
  for(const o of [...(layout.pillars||[]),...(layout.walls||[])]){
    if(Math.abs(o.z-z)>o.l/2+1e-8)continue
    const sign=Math.sign(o.x-bay.x),p=points[sign>0?1:0]
    const face=o.x-sign*o.w/2
    if(sign*(face-p.x)>1e-8)continue
    p.x=face
    p.label=layout.walls?.includes(o)?'侧墙':'柱面'
  }
  const labels=points.map(p=>p.label).filter(l=>l!=='白线中心')
  if(!labels.length)return null
  const detail=labels.length===2?'两侧柱面之间':labels[0]+'至对侧白线中心'
  return {points,detail,distance:metric(points).distance}
}

export function landmarks(layout,car,s,cfg={}) {
  const points=[]
  function add(object,kind,label,{x,z},y){
    points.push({x,y,z,label,kind,object})
  }
  function vehicle(v,p,own) {
    const c=Math.cos(p.yaw||0),u=Math.sin(p.yaw||0)
    const prefix=own?'':'邻车'
    function local(kind,label,x,y,z) {
      add(v,kind,prefix+label,{x:p.x+x*c-z*u,z:p.z+x*u+z*c},y)
    }
    // The nominal bumper rectangle is a reference at half body height.
    corners({...p,w:v.w,l:v.l}).forEach((q,i)=>
      add(v,'corner',prefix+cornerLabels[i],q,v.h/2))
    local('roof','车顶',0,v.h,0)
    for(const side of [-1,1]){
      const label=side<0?'左':'右'
      const shell=mirrorShell(v,side)
      local('mirror',label+'后视镜',shell.x+side*shell.w/2,shell.y,shell.z)
      if(v.wb&&v.track){
        local('wheel',label+'前轮心',side*v.track/2,wheelLoad(v).hub,v.l/2-v.rear-v.wb)
        local('wheel',label+'后轮心',side*(v.rearTrack??v.track)/2,wheelLoad(v,true).hub,v.l/2-v.rear)
      }
    }
    // Match the eye used by optics.driver without importing the renderer.
    if(own&&Number.isFinite(v.eye)){
      const eye=eyePoint(v,cfg)
      local('eye','驾驶员眼点',eye.x,eye.y,eye.z)
    }
  }
  vehicle(car,s.pose,true)
  for(const [i,bay] of paintedBays(layout).entries()){
    // The 9 cm paint is centred on these axes. Width is centre-to-centre.
    for(const p of corners(bay))add(layout.bays[i],'bay',bay.id+' 车位线角点',p,0)
  }
  for(const o of layout.parked||[])vehicle(o,o,false)
  for(const o of layout.pillars||[])for(const p of corners(o)){
    add(o,'pillar','柱脚',p,0)
    add(o,'pillar','柱顶',p,height(o))
  }
  for(const o of layout.obstacles||[]){
    if(o===s.prop||o.wb||layout.props?.includes(o)||layout.parked?.includes(o)||layout.pillars?.includes(o))continue
    if(layout.walls?.includes(o)){
      // Both sides of an interior partition are in the garage.
      for(const p of corners(o)){
        add(o,'wall','侧墙脚',p,0)
        add(o,'wall','侧墙顶',p,height(o))
      }
      continue
    }
    // A perimeter wall's exterior corners are outside the room.
    const across=o.w>o.l
    const x=across?o.x:o.x-Math.sign(o.x)*o.w/2
    const z=across?o.z-Math.sign(o.z)*o.l/2:o.z
    for(const sign of [-1,1]){
      const p={x:x+(across?sign*o.w/2:0),z:z+(across?0:sign*o.l/2)}
      add(o,'wall','墙角',p,0)
      add(o,'wall','墙顶',p,height(o))
    }
  }
  for(const o of new Set([...(layout.props||[]),s.prop])){
    if(!o)continue
    add(o,'prop',(o.name||'障碍物')+'顶部',o,height(o))
    add(o,'prop',(o.name||'障碍物')+'底部',o,0)
  }
  return points
}

// Project the vertices of both rectangles. For parallel, equally close faces
// return the midpoint of the set of minimizing pairs, not an arbitrary end.
function planPair(a,b) {
  if(a.outline||b.outline){
    const pair=[{},{}]
    convexGap(a.outline||corners(a),b.outline||corners(b),null,pair)
    return pair
  }
  const aa=corners(a),bb=corners(b)
  let gap=Infinity,points,count=0
  function vertices(src,dst,reverse){
    const c=Math.cos(dst.yaw||0),s=Math.sin(dst.yaw||0)
    for(const p of src){
      const dx=p.x-dst.x,dz=p.z-dst.z
      const x=clamp(dx*c+dz*s,-dst.w/2,dst.w/2)
      const z=clamp(dz*c-dx*s,-dst.l/2,dst.l/2)
      const q={x:dst.x+x*c-z*s,z:dst.z+x*s+z*c}
      const d=Math.hypot(p.x-q.x,p.z-q.z)
      if(d>gap+1e-11)continue
      const pair=reverse?[q,p]:[p,q]
      if(d<gap-1e-11){gap=d;points=pair;count=1}
      else{
        count++
        points=points.map((r,i)=>({x:r.x+(pair[i].x-r.x)/count,z:r.z+(pair[i].z-r.z)/count}))
      }
    }
  }
  vertices(aa,b,false)
  vertices(bb,a,true)
  // Crossed edges can overlap with no vertex inside either rectangle.
  if(gap>1e-11&&planGap(a,b)===0){
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const p=aa[i],q=bb[j],r=aa[(i+1)%4],t=bb[(j+1)%4]
      const dx=r.x-p.x,dz=r.z-p.z,ex=t.x-q.x,ez=t.z-q.z
      const det=dx*ez-dz*ex
      if(!det)continue
      const u=((q.x-p.x)*ez-(q.z-p.z)*ex)/det
      const v=((q.x-p.x)*dz-(q.z-p.z)*dx)/det
      if(u>=0&&u<=1&&v>=0&&v<=1){
        const pt={x:p.x+dx*u,z:p.z+dz*u}
        return [pt,{...pt}]
      }
    }
  }
  if(gap<=1e-11)return [points[0],{...points[0]}]
  return points
}

function slab(o){
  const h=height(o),bottom=o.y==null?0:o.y-h/2
  return {...o,bottom,top:bottom+h}
}
function boxPair(a,b){
  const lo=Math.max(a.bottom,b.bottom),hi=Math.min(a.top,b.top)
  const y=(lo+hi)/2
  const [p,q]=planPair(a,b)
  return [{...p,y:clamp(y,a.bottom,a.top)},{...q,y:clamp(y,b.bottom,b.top)}]
}

// For a front tyre the widest section is at hub height. When the obstacle
// ends below the hub (or starts above), the true minimum can be diagonal.
// Minimize squared distance over the cylinder's horizontal sections. This
// function is convex because the two solids are convex.
function tyrePair(wheel,b,hub){
  const r=wheel.l/2,target=clamp(hub,b.bottom,b.top)
  const section=y=>({...wheel,l:2*Math.sqrt(Math.max(0,r*r-(y-hub)**2)),bottom:y,top:y})
  if(target===hub)return boxPair(section(hub),b)
  let lo=Math.min(hub,clamp(target,0,hub+r)),hi=Math.max(hub,clamp(target,0,hub+r))
  function sq(y){
    const gap=planGap(section(y),b)
    return gap*gap+(y-target)**2
  }
  // Keep an exact intersection at the top or bottom of the obstacle.
  if(target>=0&&target<=hub+r&&sq(target)===0)return boxPair(section(target),b)
  for(let i=0;i<48;i++){
    const lower=(2*lo+hi)/3,upper=(lo+2*hi)/3
    if(sq(lower)<sq(upper))hi=upper
    else lo=lower
  }
  return boxPair(section((lo+hi)/2),b)
}

function bodyPart(p,pose,car){
  const c=Math.cos(pose.yaw||0),s=Math.sin(pose.yaw||0)
  const x=(p.x-pose.x)*c+(p.z-pose.z)*s,z=(p.z-pose.z)*c-(p.x-pose.x)*s
  const side=x<0?'左':'右'
  if(Math.abs(z)<car.l*.36)return side+'侧车身'
  if(Math.abs(x)<car.w*.28)return z<0?'车头':'车尾'
  return side+(z<0?'前角':'后角')
}

// Use the same body section as the collision solver. At a kerb include
// both axles, since the upper body can pass above its top edge.
// When enabled, include the housings on BOTH cars. This is static spatial
// distance; the motor's horizontal impact warning tests overlapping heights.
export function clearance(layout,car,s,object,includeMirrors=true) {
  const pose=s.pose
  const own=[slab({...pose,w:car.w,l:car.l,h:car.h})]
  if(includeMirrors)own.push(...mirrors(pose,car).map(slab))
  const tyres=s.wheel&&car.wb?frontTires(pose,car,s.wheel):[]
  const targets=object?[object]:new Set([...(layout.obstacles||[]),s.prop])
  let best=null
  for(const o of targets){
    // A pick can also be the floor, a fixture, the player or a bay axis.
    if(!o||o===car||o===pose||layout.bays?.includes(o)||
      ![o.x,o.z,o.w,o.l].every(Number.isFinite)||o.w<=0||o.l<=0)continue
    const parked=layout.parked?.includes(o)||!!o.wb
    const targetName=parked?'邻车':layout.pillars?.includes(o)?'立柱':o.name||'墙面'
    const boxes=[slab(obstacleContour(layout,o))]
    const low=isKerb(o)
    const envelope=builtObstacle(layout,o)&&section(car,pose,low?Math.round(o.h*1000):'body')
    if(parked&&includeMirrors)boxes.push(...mirrors(o).map(slab))
    for(const b of boxes){
      function consider(a,isTyre,rear=false){
        if(best&&planGap(a,b)>=best.distance)return
        const points=isTyre?tyrePair(a,b,wheelLoad(car,rear).hub):boxPair(a,b)
        const {distance}=metric(points)
        if(!best||distance<best.distance)best={object:o,points,distance,
          part:a.part||bodyPart(points[0],pose,car),name:b.part?targetName+b.part:targetName}
      }
      consider(envelope?{...own[0],outline:envelope.outline,top:low?o.h:own[0].top}:own[0],false)
      for(let i=1;i<own.length;i++)consider(own[i],false)
      if(envelope&&low){
        for(const t of rearTires(pose,car))consider(t,true,true)
        for(const t of frontTires(pose,car,s.wheel||0))consider(t,true)
      }else for(const t of tyres)consider(t,true)
    }
  }
  return best
}
