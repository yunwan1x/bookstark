// The direct-vision map uses the same cabin trim, glass, gaskets, housings and
// stalks and wheel as the driver render. A car-local bounding volume hierarchy avoids
// walking every triangle for every map cell. Rebuild only for geometry edits.
import {Vector3,Ray,Matrix4} from 'three'
import {trianglesOf,sightTrace} from './sight-index.js'
import {makeCabin} from './cabin3d.js'
import {makeCar} from '../vehicles/cars.js'
import {rearOpening,clearsMirrorMask} from './rear-opening.js'
import {makeMirrors} from '../mirrors/mirror-mesh.js'
import {driverPitch} from './display.js'
import {eyePoint,driverNear} from '../camera/eye-pose.js'
import {instrumentFrames,wheelMount,wheelRotor,wheelColumn,rotorAngle,opaqueSpoke} from './dashboard.js'
import {wheelSkin} from '../controls/wheel-input.js'

const rotors={}
const columns={}

// Nearest visible flat ground along the driver's forward meridian. Use the
// selected eye at neutral gaze, independent of the field of view or a glance
// at a mirror while adjusting the seat. The nose sets a lower bound, but a
// low seat behind the wheel or a raised fender can extend this blind area.
export function frontGroundBlind(car,config){
  const cfg={mirror:[[0,0],[0,0],[0,0]],...config,look:0,headPitch:0}
  const eye=new Vector3().copy(eyePoint(car,cfg))
  const occluded=cabinOcclusion(car,cfg,eye)
  let low=0
  const blocked=d=>occluded.all(eye.x,0,-car.l/2-d)
  // The leading edge of a blade can obscure another band of road beyond
  // a narrow visible strip. Advance only over ground actually covered by
  // the triangle we hit. Check gaps and textured spokes to 5 mm.
  let high=.0001
  while(true){
    const end=occluded.groundEnd(high)
    if(end===null)break
    if(end>=80)return Infinity
    low=end
    high=Math.min(80,low+.005)
  }
  while(high-low>.0001){
    const mid=(high+low)/2
    if(blocked(mid))low=mid
    else high=mid
  }
  return low
}

const cache=new WeakMap()

const shapeKey=car=>[car.w,car.l,car.h,car.suv,car.eye,car.id].join('/')

// Index at rest before the wheel is mounted or the optional alignment
// marker added. Only the vertex data is retained, never the render objects.
export function prepareWheelSight(car,column,rotor){
  columns[+(car.id==='sealdmi')]??=trianglesOf(column)
  rotors[wheelSkin(car)]??=trianglesOf(rotor)
}

// The first forecast crossing the 8 m horizon can happen mid-manoeuvre.
// Reuse the parked mesh in car space before the renderer positions it.
// Exclude the glass tint, driving aids and footwell detail. Movable blades
// are copied at rest to match the moulded ones in the optical model.
export function prepareCabinSight(car,cabin,exterior){
  const bodyKey=shapeKey(car),previous=cache.get(car)
  if(previous?.bodyKey===bodyKey&&previous.shell)return
  const trim=cabin.children[0],count=trim.geometry?.userData.sightCount
  if(!count)return
  const passenger=trianglesOf(cabin.getObjectByName('Passenger backrest'),undefined,true)
  const bonnet=trianglesOf(cabin.getObjectByName('Bonnet'),undefined,true)
  const body=[...trianglesOf(trim,count,true),...passenger,...bonnet,...trianglesOf(instrumentFrames(car).group)]
  cache.set(car,{bodyKey,body,passenger,bonnet,shell:trianglesOf(exterior,undefined,true)})
}

function trees(car,cfg){
  const bodyKey=shapeKey(car)
  let state=cache.get(car)
  if(!state||state.bodyKey!==bodyKey){
    // Independent measurements, flat mode and uncalibrated models have
    // no live renderer to share. Use the same sight geometry on demand.
    const cabin=makeCabin(car)
    cabin.add(instrumentFrames(car).group)
    state={bodyKey,body:trianglesOf(cabin),passenger:trianglesOf(cabin.getObjectByName('Passenger backrest')),
      bonnet:trianglesOf(cabin.getObjectByName('Bonnet'))}
    cache.set(car,state)
  }
  state.mirrors??=makeMirrors(car,[{},{},{}],true)
  const key=[cfg.mirrorBase,cfg.convex,cfg.radius,JSON.stringify(cfg.mirrorFit),...cfg.mirror.flat()].join('/')
  if(state.key!==key){
    state.mirrors.update(cfg)
    state.tree=trianglesOf(state.mirrors.group)
    state.key=key
  }
  return [state.body,state.tree,state.passenger,state.bonnet]
}

export function cabinOcclusion(car,cfg,eye){
  const near=driverNear(car,eye,cfg)
  const opening=rearOpening(car)
  const pitch=driverPitch(car,eye,cfg)
  const fx=Math.sin(cfg.look)*Math.cos(pitch),fy=-Math.sin(pitch),fz=-Math.cos(cfg.look)*Math.cos(pitch)
  const ray=new Ray(eye.clone()),point=new Vector3()
  let body,mirrors,passenger,bonnet,near2,far2,skip,toColumn,toRotor,shell,columnTree,rotorTree
  const {test,hit}=sightTrace(ray,point)
  function accept(t,face,sideMirror){
    // Identical to the mirrorView discard in the exterior paint shader.
    if(sideMirror&&point.z<-.088*car.l&&point.y>.56*car.h&&Math.abs(point.x)>.40*car.w)return false
    const d2=point.distanceToSquared(ray.origin)
    return d2>=near2&&d2<far2&&(!face||opaqueSpoke(point,t,car))
  }
  function blocked(meshes,sideMirror=false){
    return test(meshes,skip,accept,sideMirror)
  }
  function setRay(x,y,z,glass=-1){
    const a=x-eye.x,b=y-eye.y,c=z-eye.z
    const depth=a*fx+b*fy+c*fz
    if(depth<=near)return false
    far2=a*a+b*b+c*c
    near2=far2*(near/depth)**2
    ray.origin.copy(eye)
    ray.direction.set(a,b,c).normalize()
    skip=glass
    return true
  }
  // The mirror optical solution lies on a mathematical sphere. Exclude only
  // its own tessellated glass from the path to that solution.
  function trim(){
    if(!body)[body,mirrors,passenger,bonnet]=trees(car,cfg)
    return blocked(body)||blocked(mirrors)
  }
  function occluded(x,y,z,glass){
    return setRay(x,y,z,glass)&&trim()
  }
  // The column stays fixed as the rim, hub and textured spokes turn.
  // Keep both trees in local coordinates, transforming the current ray
  // instead. Rotation and translation preserve segment distances.
  function wheel(){
    if(!toColumn){
      const mount=wheelMount(car)
      mount.updateMatrix()
      toColumn=mount.matrix.invert()
      toRotor=new Matrix4().makeRotationZ(-rotorAngle(cfg.wheel??0))
      const seal=car.id==='sealdmi'
      columnTree=columns[+seal]??=trianglesOf(wheelColumn(seal))
      rotorTree=rotors[wheelSkin(car)]??=trianglesOf(wheelRotor(null,car).rotor)
    }
    ray.applyMatrix4(toColumn)
    if(blocked(columnTree))return true
    ray.applyMatrix4(toRotor)
    return blocked(rotorTree)
  }
  // The reflected path starts at the glass and can be behind the eye.
  // Its near clip must not be taken from the driver's forward camera.
  function fromGlass(ax,ay,az,x,y,z){
    if(!body)[body,mirrors,passenger,bonnet]=trees(car,cfg)
    ray.origin.set(ax,ay,az)
    ray.direction.set(x-ax,y-ay,z-az)
    near2=1e-10
    far2=ray.direction.lengthSq()
    ray.direction.normalize()
    skip=-1
  }
  occluded.passenger=(ax,ay,az,x,y,z)=>{
    if(Math.max(ax,x)<=.08*car.w||Math.max(az,z)<=0)return false
    fromGlass(ax,ay,az,x,y,z)
    return blocked(passenger)
  }
  occluded.reflection=(index,ax,ay,az,x,y,z)=>{
    fromGlass(ax,ay,az,x,y,z)
    if(index===1)return !clearsMirrorMask(opening,ax,ay,az,x,y,z)||blocked(body)
    if(!shell){
      const state=cache.get(car)
      shell=state.shell??=trianglesOf(makeCar({...car,noHousing:true}))
    }
    return blocked(shell,true)
  }
  occluded.bonnet=(x,y,z)=>{
    if(z>=-.192*car.l||y>=eye.y)return false
    if(!body)[body,mirrors,passenger,bonnet]=trees(car,cfg)
    return setRay(x,y,z)&&blocked(bonnet)
  }
  // Intersect one opaque triangle with the driver's vertical meridian.
  // The segment from the ray hit to either unclipped endpoint stays
  // inside the triangle. Its perspective projection is continuous.
  occluded.groundEnd=d=>{
    if(!setRay(eye.x,0,-car.l/2-d))return null
    if(!trim())return wheel()?d:null
    const {a,b,c}=hit
    let end=d
    function edge(p,q){
      if((p.x>eye.x)===(q.x>eye.x))return
      const t=(eye.x-p.x)/(q.x-p.x)
      const y=p.y+(q.y-p.y)*t,z=p.z+(q.z-p.z)*t
      if(y<=0||y>=eye.y||z>=eye.z||(z-eye.z)*fz+(y-eye.y)*fy<=near)return
      end=Math.max(end,(eye.z-z)*eye.y/(eye.y-y)-eye.z-car.l/2)
    }
    edge(a,b);edge(b,c);edge(c,a)
    return end
  }
  occluded.wheel=(x,y,z)=>setRay(x,y,z)&&wheel()
  occluded.all=(x,y,z,glass)=>setRay(x,y,z,glass)&&(trim()||wheel())
  return occluded
}
