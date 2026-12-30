import {Vector3,Euler} from 'three'
import {frontage,onStreet,plots,template} from '../scenes/free/frontage-plan.js'
import {busStation} from '../scenes/free/traffic-path.js'

const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const facades=new WeakMap()

// Collision kerbs are much closer to the car than the shop windows.
// Use the same plots as the streamed street, including absent buildings,
// garden gaps and the setback on the inside of a bend.
function streetFaces(road){
  if(!road?.edge||!onStreet(road))return []
  let list=facades.get(road)
  if(list)return list
  list=[]
  for(const side of [-1,1])plots(road,0,road.length,side,(s,seed)=>{
    const {frame,width,wall}=frontage(road,s,side)
    if(!wall&&template(road,s,side,seed)==='garden')return
    list.push({...frame,w:.3,l:wall?18:width,h:wall?2.4:12})
  })
  if(road.id==='school')list.push({...road.pose(busStation,road.edge(busStation,1)+1.71),w:2.92,l:12.65,h:3})
  facades.set(road,list)
  return list
}

// The perspective helper takes a horizontal FOV. After a large retreat
// towards the roof, check all eight body corners in camera coordinates.
export function fitOrbit(view,p,car,aspect){
  const {eye,aim,up}=view
  const forward=aim.clone().sub(eye),reach=forward.length()
  forward.normalize()
  const right=new Vector3().crossVectors(forward,up).normalize()
  const above=new Vector3().crossVectors(right,forward)
  const centre=new Vector3(p.x,p.y,p.z).sub(eye)
  const pose=new Euler(p.gradeAngle||0,-p.yaw,p.bankAngle||0,'YXZ')
  const corners=[]
  let bottom=0,top=0
  for(const x of [-car.w/2,car.w/2])for(const z of [-car.l/2,car.l/2])for(const y of [0,car.h]){
    const q=new Vector3(x,y,z).applyEuler(pose).add(centre)
    corners.push(q)
    const angle=Math.atan2(q.dot(above),q.dot(forward))
    bottom=Math.min(bottom,angle)
    top=Math.max(top,angle)
  }
  // With the camera tucked between a wall and the rear bumper the near
  // end is much larger. Balance the angular extent, preserving the orbit
  // bearing and the usual look-ahead on an unobstructed road.
  const angle=(bottom+top)*.5*smooth((top-bottom-.58)/.49)
  if(angle){
    forward.multiplyScalar(Math.cos(angle)).addScaledVector(above,Math.sin(angle))
    above.crossVectors(right,forward)
    aim.copy(eye).addScaledVector(forward,reach)
  }
  let extent=0
  for(const q of corners){
    const depth=Math.max(.01,q.dot(forward))
    extent=Math.max(extent,Math.abs(q.dot(right))/depth,Math.abs(q.dot(above))*aspect/depth)
  }
  // Only very long vehicles close to a tunnel wall can require the
  // extreme end of this range. Bound it short of a singular projection.
  view.fov=Math.max(view.fov||0,Math.min(168,360/Math.PI*Math.atan(extent*1.055)))
  return view
}

// A mast can be cleared by lifting the eye. A covered drive instead has
// to admit both the camera and the entire sight line below its signage.
// Lower the eye early enough to see the far end of the car. Only limit
// sideways travel when the camera arm itself approaches the entrance.
function underPortico(view,p,car,cover){
  const {eye,aim,up}=view
  const s=Math.sin(cover.yaw),c=Math.cos(cover.yaw)
  const along=q=>(q.x-cover.x)*s-(q.z-cover.z)*c
  const m=along(p),end=along(eye),tangent=end-m
  // Distance from the midpoint minus half the arm's projected length.
  // Round its ends so passing through a square side view doesn't flip
  // abruptly between a limit at the camera and one at the car.
  const distance=(Math.abs(m+end)-Math.hypot(tangent,1.6)-cover.length)/2
  const radius=Math.hypot(car.l,car.w)/2
  const gap=Math.min(distance,Math.abs(m)-radius-cover.length/2)
  const lower=smooth((9-gap)/8)
  if(!lower)return 0
  const weight=smooth((6.5-distance)/8.5)
  if(!weight)return lower
  const side=(p.x-cover.x)*c+(p.z-cover.z)*s
  const arm=(eye.x-p.x)*c+(eye.z-p.z)*s
  // Remain inside the raised boom on the outside. On the opposite
  // bearing approach the median along the occupied lane: a sight line
  // across both lanes can run directly through a plate reader.
  const inward=-Math.sign(arm)*side
  const lane=smooth(inward/1.22)
  const room=Math.max(.24,(cover.halfWidth-.41)*(1-lane)+inward)
  const pull=weight*(1-room/Math.hypot(room,arm))
  // Shortening the transverse arm magnifies small changes in bearing.
  const ease=.23*smooth(1-Math.abs(tangent)/3.5)
  eye.x-=(arm*c+tangent*s*ease)*pull
  eye.z-=(arm*s-tangent*c*ease)*pull
  const tuck=smooth(pull*1.7)
  eye.y+=.48*tuck
  aim.lerp(new Vector3(p.x,p.y,p.z).addScaledVector(up,car.h*.55),tuck)
  return lower
}

// Keep the camera on the requested side of the vehicle. Flipping past a
// post as it crosses the centre line would reverse the apparent motion.
// A feathered tube around the arm anticipates contact before the lens or
// the sight line reaches the box. Sampling at 18 cm or less keeps even
// the narrowest signal mast inside the full-strength core of the tube.
export function clearOrbit(view,p,car,layout,info,bore){
  const {eye,aim,up}=view,road=info?.road
  const roadside=layout.net?.nearby?.(p.x,p.z)||[]
  // A tree alongside a door can cross a bumper even while missing the
  // line to the centre. Keep useful travel along the car, compress the
  // transverse reach first, then test that new bearing against all solids.
  const centre=new Vector3(p.x,p.y,p.z),underTrees=car.h<2.2
  const count=Math.ceil(Math.hypot(eye.x-p.x,eye.z-p.z)/.18)
  let slide=0
  if(underTrees){
    const cs=Math.cos(p.yaw),sn=Math.sin(p.yaw)
    const across=(eye.x-p.x)*cs+(eye.z-p.z)*sn
    for(const o of roadside){
      if(o.name!=='行道树'||Math.abs((o.y??p.y)-p.y)>2.5)continue
      const ox=o.x-p.x,oz=o.z-p.z
      const side=ox*cs+oz*sn,along=Math.abs(oz*cs-ox*sn)
      if(side*across<=0)continue
      const room=Math.max(.85,Math.abs(side)-.44)
      const covered=smooth((car.l/2+4-along)/3.6)*smooth((4-room)/1.6)*smooth((Math.abs(side)-.75)/.8)
      slide=Math.max(slide,covered*(1-room/Math.hypot(across,room)))
    }
    if(slide){
      // Ease the tangent through a square side view. At a short radius
      // even a small change in station otherwise swings the lens rapidly.
      const tangent=(eye.z-p.z)*cs-(eye.x-p.x)*sn
      const ease=.46*(1-smooth(Math.abs(tangent)/3))
      eye.x-=(cs*across-sn*tangent*ease)*slide
      eye.z-=(sn*across+cs*tangent*ease)*slide
      eye.y+=.58*slide
      aim.lerp(centre.clone().addScaledVector(up,car.h*.55),smooth(slide*2))
    }
  }
  const cover=underTrees&&road?.portico
  const sheltered=cover&&underPortico(view,p,car,cover)
  const x=eye.x-p.x,z=eye.z-p.z,span=Math.hypot(x,z)
  if(span<.01)return view
  const dx=x/span,dz=z/span
  const step=span/count
  const ground=p.y
  const base=eye.clone().sub(centre).dot(up),target=car.h*.55
  let shorten=0,lift=0,canopy=0
  function avoid(o){
    const ox=p.x-o.x,oz=p.z-o.z
    if(Math.abs(ox)>span+o.w+o.l+4||Math.abs(oz)>span+o.w+o.l+4)return
    const y=(o.y??ground)-ground
    if(Math.abs(y)>2.5)return
    let h=o.h??3.4
    if(o.kind==='rail'&&road?.id==='ramp'){
      // The collision rail is only the foot of the retaining wall.
      const at=o.x-road.points[0].x
      h=.122+3.468*Math.max(0,Math.min(1,(67-at)/25))
    }
    if(h<1.05)return
    const tree=o.name==='行道树',post=tree||o.kind==='signal'||o.name==='路灯'
    const trunk=tree&&underTrees
    // The trunk is narrow below the fork. Pull in front of it, but
    // never hoist a car camera into the leaf cards as it retracts.
    // Shade trees start branching at 2.34 m, with foliage above 3.54 m.
    if(trunk){
      const t=Math.max(0,Math.min(span,-ox*dx-oz*dz))
      const distance=Math.hypot(ox+t*dx,oz+t*dz)
      canopy=Math.max(canopy,smooth((6.2-distance)/2.4))
    }
    const pad=trunk ? .37+.99*smooth((Math.hypot(ox,oz)-3)/2.5) : tree ? 1.48 : post ? .51 : .27
    const c=Math.cos(o.yaw||0),s=Math.sin(o.yaw||0)
    const u=ox*c+oz*s,v=oz*c-ox*s,du=dx*c+dz*s,dv=dz*c-dx*s
    const halfW=o.w*.5,halfL=o.l*.5
    const slope=post ? .32+Math.abs(du)*(trunk?.76:.63) : .35
    const start=trunk?.18+.28*Math.abs(du):.18
    const taper=trunk?1-.52*slide:1
    const hard=post?1:smooth((h-1.96)/.6)
    for(let i=1;i<=count;i++){
      const t=i*step
      const a=Math.max(0,Math.abs(u+t*du)-halfW)
      const b=Math.max(0,Math.abs(v+t*dv)-halfL)
      const distance=Math.sqrt(a*a+b*b)
      // Close to the pivot the tube is narrow, avoiding needless camera
      // motion beside a parallel parked car or a wall behind the target.
      const width=Math.min(post?4.6:2.35,start+t*slope)*taper
      if(distance>=pad+width)continue
      const weight=smooth((pad+width-distance)/width)
      if(hard){
        shorten=Math.max(shorten,(span-t+.18)*weight*hard)
      }
      if(hard<1){
        // Look over low roofs. Leave parked cars and passing traffic
        // visible, and do not pump the camera for distant low vehicles.
        const rise=target+(y+h+.18-target)/Math.max(.28,t/span)-base
        lift=Math.max(lift,Math.min(3.8,rise)*weight*(1-hard))
      }
    }
  }
  for(const o of layout.obstacles||[])avoid(o)
  // These are intentionally absent from the driver's collision set.
  for(const o of roadside)if(o.walkOnly)avoid(o)
  for(const o of streetFaces(road))avoid(o)
  if(!shorten&&!lift&&!sheltered)return view

  const ratio=Math.max(.04,1-shorten/span)
  const raised=Math.max(lift,(1-ratio)*(car.l*.67+1.9))
  const limit=road?.kind==='garage'?2.76:road?.id==='ramp'?2.86+smooth((info.s-49)/12)*6:12
  const high=Math.min(base+raised,limit,12-(12-4.85)*bore)
  const height=high-Math.max(0,high-3.08)*canopy
  eye.lerp(centre,1-ratio).addScaledVector(up,height-ratio*base)
  if(sheltered){
    const ceiling=cover.signY-cover.signHeight/2-.19
    eye.y-=sheltered*Math.max(0,eye.y-ceiling)
  }
  const mix=smooth(Math.max(1-ratio,lift/span)*2.6)
  aim.lerp(centre.addScaledVector(up,target),mix)
  return view
}
