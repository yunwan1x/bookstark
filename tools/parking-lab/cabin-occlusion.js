// The direct-vision map uses the same cabin trim, glass, gaskets, housings and
// stalks and wheel as the driver render. A car-local bounding volume hierarchy avoids
// walking every triangle for every map cell. Rebuild only for geometry edits.
import {Box3,Vector3,Ray,Matrix4,DoubleSide,BackSide} from 'three'
import {makeCabin} from './cabin3d.js'
import {makeMirrors} from './mirror-mesh.js'
import {driverPitch} from './display.js'
import {wheelMount,wheelRotor,wheelColumn,rotorAngle,opaqueSpoke} from './dashboard.js'

let rotorTree,columnTree

const cache=new WeakMap()

function build(triangles) {
  const box=new Box3()
  for(const {a,b,c} of triangles)box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
  if(triangles.length<=8)return {box,triangles}
  const extent=box.getSize(new Vector3())
  const axis=extent.x>extent.y&&extent.x>extent.z?'x':extent.y>extent.z?'y':'z'
  const split=(box.min[axis]+box.max[axis])*1.5
  let l=[],r=[]
  for(const t of triangles)(t.a[axis]+t.b[axis]+t.c[axis]<split?l:r).push(t)
  if(!l.length||!r.length){
    const mid=triangles.length>>1
    l=triangles.slice(0,mid)
    r=triangles.slice(mid)
  }
  return {box,left:build(l),right:build(r)}
}

function trianglesOf(root){
  root.updateMatrixWorld(true)
  const triangles=[]
  root.traverseVisible(obj=>{
    if(!obj.isMesh)return
    const {geometry,material}=obj,position=geometry.attributes.position,index=geometry.index
    const vertices=Array.from({length:position.count},(_,i)=>
      new Vector3().fromBufferAttribute(position,i).applyMatrix4(obj.matrixWorld))
    const vertex=i=>vertices[index?index.getX(i):i]
    const cull=material.side!==DoubleSide,back=material.side===BackSide
    const pane=obj.userData.mirror,face=obj.userData.wheelFace
    for(let i=0;i<(index?.count??position.count);i+=3){
      triangles.push({a:vertex(i+(back?2:0)),b:vertex(i+1),c:vertex(i+(back?0:2)),cull,pane,face})
    }
  })
  return build(triangles)
}

function trees(car,cfg){
  const bodyKey=[car.w,car.l,car.h,car.suv,car.eye,car.id].join('/')
  let state=cache.get(car)
  if(!state||state.bodyKey!==bodyKey){
    const cabin=makeCabin(car)
    state={bodyKey,body:trianglesOf(cabin),passenger:trianglesOf(cabin.getObjectByName('Passenger backrest')),
      mirrors:makeMirrors(car,[{},{},{}])}
    cache.set(car,state)
  }
  const key=[cfg.mirrorBase,cfg.convex,cfg.radius,JSON.stringify(cfg.mirrorFit),...cfg.mirror.flat()].join('/')
  if(state.key!==key){
    state.mirrors.update(cfg)
    state.tree=trianglesOf(state.mirrors.group)
    state.key=key
  }
  return [state.body,state.tree,state.passenger]
}

export function cabinOcclusion(car,cfg,eye){
  const pitch=driverPitch(car,eye,cfg)
  const fx=Math.sin(cfg.look)*Math.cos(pitch),fy=-Math.sin(pitch),fz=-Math.cos(cfg.look)*Math.cos(pitch)
  const ray=new Ray(eye.clone()),point=new Vector3()
  let body,mirrors,passenger,near2,far2,skip,toColumn,toRotor
  function blocked(node){
    if(!ray.intersectBox(node.box,point))return false
    if(!node.triangles)return blocked(node.left)||blocked(node.right)
    for(const t of node.triangles){
      if(t.pane===skip||!ray.intersectTriangle(t.a,t.b,t.c,t.cull,point))continue
      const d2=point.distanceToSquared(ray.origin)
      if(d2>=near2&&d2<far2&&(!t.face||opaqueSpoke(point.x,point.y)))return true
    }
    return false
  }
  function setRay(x,y,z,glass=-1){
    const a=x-eye.x,b=y-eye.y,c=z-eye.z
    const depth=a*fx+b*fy+c*fz
    if(depth<=.045)return false
    far2=a*a+b*b+c*c
    near2=far2*(.045/depth)**2
    ray.origin.copy(eye)
    ray.direction.set(a,b,c).normalize()
    skip=glass
    return true
  }
  // The mirror optical solution lies on a mathematical sphere. Exclude only
  // its own tessellated glass from the path to that solution.
  function trim(){
    if(!body)[body,mirrors,passenger]=trees(car,cfg)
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
      columnTree??=trianglesOf(wheelColumn())
      rotorTree??=trianglesOf(wheelRotor().rotor)
    }
    ray.applyMatrix4(toColumn)
    if(blocked(columnTree))return true
    ray.applyMatrix4(toRotor)
    return blocked(rotorTree)
  }
  // The reflected path starts at the glass and can be behind the eye.
  // Its near clip must not be taken from the driver's forward camera.
  occluded.passenger=(ax,ay,az,x,y,z)=>{
    if(Math.max(ax,x)<=.08*car.w||Math.max(az,z)<=0)return false
    if(!body)[body,mirrors,passenger]=trees(car,cfg)
    ray.origin.set(ax,ay,az)
    ray.direction.set(x-ax,y-ay,z-az)
    near2=1e-12
    far2=ray.direction.lengthSq()
    ray.direction.normalize()
    skip=-1
    return blocked(passenger)
  }
  occluded.wheel=(x,y,z)=>setRay(x,y,z)&&wheel()
  occluded.all=(x,y,z,glass)=>setRay(x,y,z,glass)&&(trim()||wheel())
  return occluded
}
