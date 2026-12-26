// All gaze-dependent interactions are derived from the meshes which the driver
// camera renders. No fixed screen coordinates for the glazing or the monitors.
import * as T from 'three'
import {surfaceUV} from '../cockpit/media-screen.js'
import {hitControl} from '../cockpit/control-surfaces.js'
import {feedInside} from '../cockpit/display.js'
const V=T.Vector3
const inFrame=p=>Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1
const screen=p=>({x:(p.x+1)/2,y:(1-p.y)/2})

// Clip before dividing by w, including cases where the driver turns past a pane.
function clip(points){
  for(const axis of ['z','x','y'])for(const sign of [-1,1]){
    const out=[]
    if(!points.length)return []
    let a=points.at(-1),s=a.w+sign*a[axis]
    for(const b of points){
      const t=b.w+sign*b[axis]
      if((s<0)!==(t<0))out.push(a.clone().lerp(b,s/(s-t)))
      if(t>=0)out.push(b)
      s=t;a=b
    }
    points=out
  }
  return points.map(q=>screen(q.multiplyScalar(1/q.w)))
}
function extent(el,outline){
  if(!el)return
  const x=outline.map(q=>q.x),y=outline.map(q=>q.y)
  const l=Math.min(...x),t=Math.min(...y),w=Math.max(...x)-l,h=Math.max(...y)-t
  el.hidden=!(w>1e-5&&h>1e-5)
  if(el.hidden)return
  Object.assign(el.style,{left:l*100+'%',top:t*100+'%',width:w*100+'%',height:h*100+'%',
    clipPath:'polygon('+outline.map(q=>(q.x-l)/w*100+'% '+(q.y-t)/h*100+'%').join(',')+')'})
}
// Invert the projection of the steering-wheel plane. The unclipped axle
// can sit below the screen. Measuring angles around a clipped bounding box
// would move that axle, particularly after changing seat height or gaze.
function steeringSurface(rim,vp){
  // The rotor spins about its mount. Work in the stationary mount frame
  // to avoid feeding a rendered steering angle back into the next drag.
  const mount=rim.parent?.parent
  if(!mount)return null
  const {radius,tube}=rim.geometry.parameters
  const transform=new T.Matrix4().multiplyMatrices(vp,mount.matrixWorld)
  // Height of the textured grip at the crown of its rounded cross-section.
  transform.multiply(new T.Matrix4().makeTranslation(0,0,.022))
  const at=(x,y)=>new T.Vector4(x,y,0,1).applyMatrix4(transform)
  const centre=at(0,0)
  if(centre.w<=0)return null
  const edge=radius+tube
  const outline=clip(Array.from({length:64},(_,i)=>{
    const a=i*Math.PI/32
    return at(edge*Math.cos(a),edge*Math.sin(a))
  }))
  if(!outline.length)return null
  const xs=outline.map(p=>p.x),ys=outline.map(p=>p.y)
  const x=Math.min(...xs),y=Math.min(...ys)
  const w=Math.max(...xs)-x,h=Math.max(...ys)-y
  if(w<1e-5||h<1e-5)return null
  const bounds={x,y,w,h,cx:(1+centre.x/centre.w)/2,cy:(1-centre.y/centre.w)/2}
  // x, y and homogeneous w for all points on the plane (local z = 0).
  const m=transform.elements
  const inverse=new T.Matrix3().set(m[0],m[4],m[12],m[1],m[5],m[13],m[3],m[7],m[15]).invert()
  function point(u,v){
    const p=new V(2*u-1,1-2*v,1).applyMatrix3(inverse)
    return p.z>1e-8?{x:p.x/(p.z*radius),y:-p.y/(p.z*radius)}:null
  }
  function hit(u,v,width,height){
    if(!(u>=0&&u<=1&&v>=0&&v<=1))return false
    const p=point(u,v)
    if(!p)return false
    const r=Math.hypot(p.x,p.y)
    if(r<=edge/radius)return true
    // Pad in CSS pixels so the same touch allowance also applies when
    // the projection is foreshortened or the user turns their head.
    const a=at(edge*p.x/r,-edge*p.y/r)
    if(a.w<=0)return false
    const dx=u-(1+a.x/a.w)/2,dy=v-(1-a.y/a.w)/2
    return Math.hypot(dx*width,dy*height)<= (Math.min(width,height)<600?14:8)
  }
  return {point,hit,outline,bounds}
}
export function makeSight(cabin,mirrors,dash){
  const ray=new T.Raycaster(),camera=new T.PerspectiveCamera(),vp=new T.Matrix4()
  const id=s=>document.getElementById(s)
  const buttons=Array.from(document.querySelectorAll('#interior [data-expand]'))
  const panes=mirrors.glasses
  let last,enabled=[],wheel,centralMirror=-1
  function nearest(x,y){
    ray.setFromCamera({x:x*2-1,y:1-y*2},camera)
    ray.near=camera.near/Math.max(.01,ray.ray.direction.dot(camera.getWorldDirection(new V())))
    ray.far=8
    return ray.intersectObject(cabin,true).find(h=>{
      for(let o=h.object;o&&o!==cabin;o=o.parent)if(!o.visible)return false
      return true
    })
  }
  function pick(x,y){
    const first=nearest(x,y)
    if(!first)return {i:-1,u:x,v:(y-.5)/camera.aspect}
    const i=panes.indexOf(first.object)
    return i<0?null:{i,u:1-first.uv.x,v:1-first.uv.y}
  }
  function visiblePoint(obj,point){
    const p=point.clone().project(camera)
    if(!inFrame(p))return null
    const q=screen(p)
    const hit=nearest(q.x,q.y)
    // A ray on a shared radial edge may miss both triangles by roundoff.
    // Do not punch through a foreground pillar, garnish or piece of trim.
    if(hit?.object===obj)return q
    if(hit&&hit.distance<camera.position.distanceTo(point)-1e-5)return null
    for(const eps of [-1e-7,1e-7]){
      if(nearest(q.x+eps,q.y+eps)?.object===obj)return q
    }
    return null
  }
  function project({i,u,v}){
    if(i<0){
      const y=.5+v*camera.aspect
      return y>=0&&y<=1&&pick(u,y)?.i===-1?{x:u,y}:null
    }
    if(!feedInside(i,u,v)||!panes[i])return null
    const pane=panes[i],p=pane.geometry.attributes.position,uv=pane.geometry.attributes.uv
    // The stored coordinates use optical UVs. Interpolate the real triangles,
    // including the sag of each ring on a spherical mirror.
    const idx=pane.geometry.index.array,pt=new V(1-u,1-v,0)
    const at=j=>new V(uv.getX(j),uv.getY(j),0),vertex=j=>new V().fromBufferAttribute(p,j)
    const weights=new V()
    for(let n=0;n<idx.length;n+=3){
      const a=idx[n],b=idx[n+1],c=idx[n+2]
      if(!T.Triangle.getBarycoord(pt,at(a),at(b),at(c),weights)||Math.min(weights.x,weights.y,weights.z)<-1e-6)continue
      return visiblePoint(pane,vertex(a).multiplyScalar(weights.x).addScaledVector(vertex(b),weights.y).addScaledVector(vertex(c),weights.z).applyMatrix4(pane.matrixWorld))
    }
    return null
  }
  function direct(p){
    const ndc=new V(p.x,p.y,p.z).project(camera)
    if(!inFrame(ndc))return false
    const q=screen(ndc)
    return !nearest(q.x,q.y)
  }
  function sync(cam,cfg,station='driver'){
    camera.copy(cam)
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    const key=[station,cfg.camera,!cfg.cockpitMedia,cam.aspect,cfg.look,cfg.headPitch,cfg.neck,cfg.neckDepth,cfg.neckDrop,cfg.eyeSide,cfg.ipd,cfg.binocular,cfg.levelPitch,cfg.seat,cfg.height,cfg.side,cfg.fov,cfg.radius,cfg.mirrorBase,cfg.convex,JSON.stringify(cfg.mirrorFit),...cfg.mirror.flat()].join('/')
    if(key===last){
      const monitor=id('monitor')
      if(monitor)monitor.hidden=!enabled[3]
      return enabled
    }
    last=key
    const path=(obj,point)=>new T.Vector4(...point,1).applyMatrix4(obj.matrixWorld).applyMatrix4(vp)
    centralMirror=-1
    let best=Math.tan(12*Math.PI/180)**2
    enabled=panes.map((m,i)=>{
      const xyz=m.geometry.attributes.position
      const outline=[]
      for(let j=xyz.count-m.userData.edgeCount;j<xyz.count;j++)outline.push(path(m,[xyz.getX(j),xyz.getY(j),xyz.getZ(j)]))
      const pts=clip(outline)
      extent(buttons[i],pts)
      // Promote only a mirror within 12 degrees of the gaze. Use the pole
      // of the actual glass and remove the projection scale, so a wide FOV
      // or a sliver at the edge cannot promote a peripheral pane.
      if(pts.length){
        const pole=path(m,[0,0,0]),projection=cam.projectionMatrix.elements
        const dx=pole.x/projection[0],dy=pole.y/projection[5]
        const distance=(dx*dx+dy*dy)/(pole.w*pole.w)
        if(pole.w>0&&distance<best){centralMirror=i;best=distance}
      }
      return !!pts.length
    })
    const mon=dash.monitor[0].position.x>0?[dash.monitor[1],dash.monitor[0]]:dash.monitor
    const corners=[[0,2],[1,3],[1,1],[0,0]].map(([m,a])=>{
      const p=mon[m].geometry.attributes.position
      return path(mon[m],[p.getX(a),p.getY(a),0])
    })
    const pts=cfg.camera&&!cfg.cockpitMedia?clip(corners):[]
    extent(id('monitor'),pts)
    enabled.push(!!pts.length,!!pts.length)
    wheel=steeringSurface(dash.rim,vp)
    extent(id('rim'),wheel?.outline||[])
    return enabled
  }
  return {pick,project,direct,sync,
    get centralMirror(){return centralMirror},
    control:(x,y)=>hitControl(nearest(x,y)),
    mediaPoint(x,y){ray.setFromCamera({x:x*2-1,y:1-y*2},camera);return surfaceUV(ray.ray,dash.mediaFace)},
    // A second finger can move the driver's head while the first is
    // steering. Keep its coordinate system fixed until that grip ends.
    gripPlane:()=>wheel?.point,
    wheelPoint:(x,y)=>wheel?.point(x,y)??null,
    wheelHit:(x,y,width,height)=>wheel?.hit(x,y,width,height)??false,
    get wheelBounds(){return wheel?.bounds??null},
    rear(u,v){const device=dash.monitor[0];return device.visible&&visiblePoint(device,new V((u-.5)*device.geometry.parameters.width,(.5-v)*device.geometry.parameters.height,0).applyMatrix4(device.matrixWorld))}
  }
}
