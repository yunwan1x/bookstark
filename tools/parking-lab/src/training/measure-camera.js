import * as T from 'three'
import {mirrorShell} from '../physics/footprint.js'
import {paintedBays} from '../scenes/garage/bay-paint.js'

const rad=Math.PI/180
const clamp=(a,lo,hi)=>Math.max(lo,Math.min(hi,a))
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)

// The survey camera is independent from the five driving feeds. Keep its near
// plane out of solid bodies when zooming through them. Above the wall tops the
// garage is a cutaway, so orbiting past a wall still allows a view into it.
function liftEye(eye,pose,car,layout){
  function clear(p,w,l,top){
    if(eye.y>top+.14)return
    const x=eye.x-p.x,z=eye.z-p.z,c=Math.cos(p.yaw||0),s=Math.sin(p.yaw||0)
    const d=Math.max(Math.abs(x*c+z*s)-w/2,Math.abs(z*c-x*s)-l/2)
    if(d<.4)eye.y=Math.max(eye.y,(top+.14)*clamp((.4-d)/.3,0,1))
  }
  clear(pose,car.w+.28,car.l,car.h)
  for(const p of layout.obstacles)clear(p,p.w+(p.wb ? .28 : 0),p.l,p.h??3.6)
  const edge=Math.min(23-Math.abs(eye.x),9.1-Math.abs(eye.z))
  eye.y=Math.max(eye.y,.1,3.74*clamp((.4-edge)/.3,0,1))
}

// Return the original simulation object, never a copy or a rendering id.
// The garage batches columns by finish, so a batch is not one obstacle.
function buildingSurface(point,layout,mesh){
  const {x,y,z}=point
  if(mesh.geometry.type==='PlaneGeometry'&&!mesh.isInstancedMesh&&mesh.position.y===0){
    const bay=paintedBays(layout).find(b=>{
      const c=Math.cos(b.yaw),s=Math.sin(b.yaw)
      const a=Math.abs((x-b.x)*c+(z-b.z)*s)-b.w/2
      const r=Math.abs((z-b.z)*c-(x-b.x)*s)-b.l/2
      return Math.abs(Math.max(a,r))<.05
    })
    return {object:'floor',label:bay?'车位线':'地面'}
  }
  for(const p of layout.pillars){
    if(Math.abs(x-p.x)<=p.w/2+.0001&&Math.abs(z-p.z)<=p.l/2+.0001)
      return {object:p,label:'立柱'}
  }
  for(const p of layout.obstacles){
    if((p.h!=null&&!layout.walls?.includes(p))||layout.pillars.includes(p))continue
    if(Math.abs(x-p.x)<=p.w/2+.0001&&Math.abs(z-p.z)<=p.l/2+.0001)
      return {object:p,label:p.name||'墙面'}
  }
  return {object:'fixture',label:y>2.35?'顶棚设施':'车库设施'}
}

function vehicleLabel(point,info){
  if(info.wheel)return info.wheel
  const {root,car}=info
  const {x,y,z}=root.worldToLocal(point.clone())
  const mirror=mirrorShell(car,Math.sign(x))
  if(Math.abs(x)>car.w/2-.012&&Math.abs(y-mirror.y)<mirror.h/2+.04&&Math.abs(z-mirror.z)<mirror.l/2+.04)
    return x<0?'左后视镜':'右后视镜'
  if(y>.925*car.h)return '车顶'
  if(Math.abs(z)>.42*car.l)return z<0?'车头':'车尾'
  return '车身'
}

// Stock raycasting walks tens of thousands of triangles on every pointer
// move. Partition only the app's static, single-material car meshes. Each
// triangle belongs to one bucket by centroid, but the box includes all
// three vertices. Let Three.js do the exact intersection on each survivor.
// CPU-only index views share their source vertices and never enter the scene.
const buckets=new WeakMap()
function partition(geometry){
  if(buckets.has(geometry))return buckets.get(geometry)
  const {index,boundingBox,attributes:{position:p}}=geometry
  const min=boundingBox.min,size=boundingBox.getSize(new T.Vector3())
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),groups=new Map()
  const cell=(val,origin,span,n)=>Math.min(n-1,Math.floor((val/3-origin)*n/(span||1)))
  for(let i=0,count=index?.count??p.count;i<count;i+=3){
    const j=index?index.getX(i):i,k=index?index.getX(i+1):i+1,l=index?index.getX(i+2):i+2
    a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l)
    const x=cell(a.x+b.x+c.x,min.x,size.x,6)
    const y=cell(a.y+b.y+c.y,min.y,size.y,4)
    const z=cell(a.z+b.z+c.z,min.z,size.z,12)
    const id=(x*4+y)*12+z
    if(!groups.has(id))groups.set(id,{box:new T.Box3(),indices:[]})
    const {box,indices}=groups.get(id)
    indices.push(j,k,l)
    box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
  }
  const parts=Array.from(groups.values(),({box,indices})=>{
    const part=new T.BufferGeometry()
    part.setAttribute('position',p);part.setIndex(indices)
    part.boundingBox=box;part.boundingSphere=box.getBoundingSphere(new T.Sphere())
    return part
  })
  buckets.set(geometry,parts)
  return parts
}
export function surfaceRaycast(objects,ray){
  const hits=[],inverse=new T.Matrix4(),local=new T.Ray()
  for(const obj of objects){
    const g=obj.geometry
    if(!g.attributes.surface||(g.index?.count??g.attributes.position.count)<12000){
      obj.raycast(ray,hits)
      continue
    }
    local.copy(ray.ray).applyMatrix4(inverse.copy(obj.matrixWorld).invert())
    if(!local.intersectsBox(g.boundingBox))continue
    const start=hits.length
    let proxy
    for(const part of partition(g))if(local.intersectsBox(part.boundingBox)){
      if(!proxy){
        proxy=new T.Mesh(part,obj.material)
        proxy.matrixWorld.copy(obj.matrixWorld)
      }else proxy.geometry=part
      proxy.raycast(ray,hits)
    }
    for(let i=start;i<hits.length;i++)hits[i].object=obj
  }
  let first
  for(const hit of hits)if(!first||hit.distance<first.distance)first=hit
  return first
}

export function makeMeasureCamera(scene){
  const orbit=new T.PerspectiveCamera(46,1,.025,150)
  const plan=new T.OrthographicCamera(-1,1,1,-1,.01,60)
  plan.up.set(0,0,-1)
  const ray=new T.Raycaster(),tmp=new T.Vector3(),ndc=new T.Vector2()
  const meshes=[],owners=new Map()
  let camera,layout,pins

  // Tiny world-space markers are rendered before the mirror and rear camera
  // composites. They obey their depth test, projection, clipping and reflection.
  // Reuse the instance buffer, and release it and the shared resources on exit.
  const matrix=new T.Matrix4(),color=new T.Color()
  function markers(points){
    if(!points?.length){
      if(pins)pins.visible=false
      return
    }
    if(!pins||pins.instanceMatrix.count<points.length){
      if(pins){scene.remove(pins);pins.dispose()}
      const geometry=pins?.geometry||new T.SphereGeometry(.043,16,12)
      const material=pins?.material||new T.MeshBasicMaterial({toneMapped:false,fog:false})
      pins=new T.InstancedMesh(geometry,material,Math.max(16,2*points.length))
      pins.frustumCulled=false
      scene.add(pins)
    }
    pins.count=0
    for(const p of points)if(finite(p)){
      pins.setMatrixAt(pins.count,matrix.makeTranslation(p.x,p.y,p.z))
      pins.setColorAt(pins.count++,color.set(p.color||'#84f1cb'))
    }
    pins.visible=pins.count>0
    pins.instanceMatrix.needsUpdate=true
    if(pins.instanceColor)pins.instanceColor.needsUpdate=true
  }
  function clear(){
    layout=null;camera=null;meshes.length=0;owners.clear()
    if(pins){
      scene.remove(pins);pins.dispose();pins.geometry.dispose();pins.material.dispose()
      pins=null
    }
  }
  function begin(config,aspect,s,car,world){
    const m=config.measure
    if(!m){
      if(camera||pins||layout)clear()
      return null
    }
    markers(config.view===0?m.markers:null)
    if(config.view===0){camera=null;return null}
    const center=m.center
    const distance=clamp(m.distance,.25,80)
    layout=world
    if(config.view===1){
      plan.left=-distance*aspect/2;plan.right=-plan.left
      plan.bottom=-distance/2;plan.top=-plan.bottom
      plan.position.set(center.x,18,center.z)
      plan.lookAt(center.x,0,center.z)
      camera=plan
    }else{
      const pitch=clamp(m.pitch,-30,89.95)*rad,r=distance*Math.cos(pitch)
      orbit.aspect=aspect
      orbit.position.set(center.x-r*Math.sin(m.yaw),center.y+Math.sin(pitch)*distance,center.z+r*Math.cos(m.yaw))
      liftEye(orbit.position,s.pose,car,world)
      orbit.lookAt(center.x,center.y,center.z)
      camera=orbit
    }
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    return camera
  }
  // Only visible, solid scene meshes participate. Never raycast the second
  // mirror-only car, cabin, tyre contact decals, halos or trajectory helpers.
  function surfaces(garage,traffic,player,car,propObject,prop){
    meshes.length=0;owners.clear()
    function add(root,object,spec){
      const wheels=new Map()
      if(spec)for(const [key,name] of [['left','左前轮'],['right','右前轮'],['rearLeft','左后轮'],['rearRight','右后轮']]){
        root.userData[key]?.traverse(o=>wheels.set(o,name))
      }
      root.traverseVisible(o=>{
        if(!o.isMesh||o.material.visible===false||o.material.depthWrite===false||o.name==='Wheel contact')return
        // Compute once per shared geometry. Using just the bounding sphere
        // would ray-test the whole car mesh even in the neighbouring stall.
        if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
        meshes.push(o)
        owners.set(o,{object,root,car:spec,wheel:wheels.get(o)})
      })
    }
    add(garage,'garage')
    layout.parked.forEach((p,i)=>add(traffic.children[i],p,p))
    add(player,'car',car)
    if(propObject)add(propObject,prop)
  }
  function project(p){
    if(!camera||!finite(p))return {u:0,v:0,visible:false,behind:true}
    tmp.copy(p).project(camera)
    const u=.5+tmp.x/2,v=.5-tmp.y/2
    if(!Number.isFinite(u)||!Number.isFinite(v))return {u:0,v:0,visible:false,behind:true}
    const behind=Math.abs(tmp.z)>1
    return {u,v,behind,visible:!behind&&u>=0&&u<=1&&v>=0&&v<=1}
  }
  function first(u,v){
    if(!camera||!(u>=0&&u<=1&&v>=0&&v<=1))return null
    ray.setFromCamera(ndc.set(2*u-1,1-2*v),camera)
    // near and far are measured perpendicular to the image plane.
    const cosine=ray.ray.direction.dot(camera.getWorldDirection(tmp))
    ray.near=camera.near/cosine;ray.far=camera.far/cosine
    return surfaceRaycast(meshes,ray)
  }
  function pick(u,v){
    const hit=first(u,v)
    if(!hit)return null
    const {point}=hit,info=owners.get(hit.object),{object}=info
    const surface=object==='garage'?buildingSurface(point,layout,hit.object):
      {object,label:info.car?(object==='car'?'':'邻车')+vehicleLabel(point,info):object.name||'障碍物'}
    return {x:point.x,y:surface.object==='floor'?0:point.y,z:point.z,...surface}
  }
  function occluded(p){
    const {u,v,visible}=project(p)
    if(!visible)return true
    const hit=first(u,v)
    return !!hit&&hit.distance+.015<ray.ray.origin.distanceTo(p)
  }
  return {begin,surfaces,clear,project,pick,occluded}
}
