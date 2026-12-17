// Geometry for contact against the built environment. Parking lines and the
// teaching props still measure the nominal rectangle. A low kerb only reaches
// the lower part of the mesh and the wheel chords at its own height.
import {directions,profiles} from '../vehicles/vehicle-sections.js'

const cache=new Map()
function localContour(car,level){
  const p=profiles[car.id]
  if(!p||!p[level]||car.l!==p.dims[0]||car.w!==p.dims[1]||car.h!==p.dims[2])return
  const key=car.id+'/'+level
  if(cache.has(key))return cache.get(key)
  const w=car.w/2,l=car.l/2
  let points=[[-w,-l],[w,-l],[w,l],[-w,l]]
  // Intersect the supporting half-planes. Intersecting consecutive tangent
  // lines directly is unstable when a run of planes touches the same vertex.
  for(const [i,deg] of directions.entries())for(const sign of [-1,1]){
    const a=sign*Math.sin(deg*Math.PI/180),b=-Math.cos(deg*Math.PI/180)
    const d=p[level][i]*.001
    const q=[]
    for(let j=0;j<points.length;j++){
      const [x,z]=points[j],[u,v]=points[(j+1)%points.length]
      const t=x*a+z*b-d,s=u*a+v*b-d
      if(t<=0)q.push([x,z])
      if(t*s<0)q.push([x+(u-x)*t/(t-s),z+(v-z)*t/(t-s)])
    }
    points=q
  }
  points=points.filter(([x,z],j)=>{
    const [x1,z1]=points[(j+1)%points.length]
    return Math.hypot(x-x1,z-z1)>1e-8
  })
  cache.set(key,points)
  return points
}
export function section(car,pose,level='body'){
  const points=localContour(car,level)
  if(!points)return
  const {x,z,yaw=0}=pose,c=Math.cos(yaw),s=Math.sin(yaw)
  const outline=points.map(([u,v])=>({x:x+c*u-s*v,z:z+s*u+c*v}))
  return {x,z,yaw,w:car.w,l:car.l,outline}
}

// A fixed neighbour has the same rounded bumpers as a car we drive. Keep
// the original object for selection, naming and membership in the layout.
const neighbours=new WeakMap()
export function obstacleContour(layout,o){
  if(!layout.parked?.includes(o))return o
  const shape=neighbours.get(o)
  if(shape&&shape.x===o.x&&shape.z===o.z&&shape.yaw===(o.yaw??0)&&
    shape.l===o.l&&shape.w===o.w&&shape.h===o.h&&shape.id===o.id)return shape
  const contour=section(o,o)
  if(!contour)return o
  const result={...o,...contour}
  neighbours.set(o,result)
  return result
}

// For a disjoint convex pair a closest pair contains a vertex and a point
// on a closed edge. Signed support on each edge also detects full containment.
export function convexGap(a,b,contact,pair){
  let min=Infinity,apart=false,count=0
  function edges(points,other,reverse){
    for(let i=0;i<points.length;i++){
      const u=points[i],v=points[(i+1)%points.length]
      const x=v.x-u.x,z=v.z-u.z,sq=x*x+z*z
      if(sq<1e-18)continue
      let far=-Infinity
      for(let j=0;j<other.length;j++){
        const q=other[j],dx=q.x-u.x,dz=q.z-u.z
        far=Math.max(far,x*dz-z*dx)
        const t=Math.max(0,Math.min(1,(x*dx+z*dz)/sq))
        const gap=(dx-t*x)**2+(dz-t*z)**2
        if((contact||pair)&&gap<=min+1e-18){
          if(gap<min-1e-18)count=0
          ++count
          const p={x:u.x+t*x,z:u.z+t*z}
          const avg=(dst,src)=>{
            dst.x=count===1?src.x:dst.x+(src.x-dst.x)/count
            dst.z=count===1?src.z:dst.z+(src.z-dst.z)/count
          }
          if(contact)avg(contact,p)
          if(pair){
            avg(pair[reverse?1:0],p)
            avg(pair[reverse?0:1],q)
          }
        }
        if(gap<min)min=gap
      }
      if(far<0&&far*far>1e-20*sq)apart=true
    }
  }
  edges(a,b,false);edges(b,a,true)
  if(!apart&&pair)pair[1]={...pair[0]}
  return apart?Math.sqrt(min):0
}

export const isKerb=o=>o.kind==='curb'&&(o.h===.16||o.h===.18)
export const builtObstacle=(layout,obstacle)=>isKerb(obstacle)||obstacle.kind==='perimeter'||
  layout.pillars?.includes(obstacle)||layout.walls?.includes(obstacle)
  ||layout.decor?.includes(obstacle)||layout.parked?.includes(obstacle)
