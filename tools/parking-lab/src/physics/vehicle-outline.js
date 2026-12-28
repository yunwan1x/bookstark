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

// Use one witness classification for both the live warning and the ruler.
// A central kerb can clear the bumper before touching the underside.
export function bodyPart(p,pose,car,obstacle){
  const c=Math.cos(pose.yaw||0),s=Math.sin(pose.yaw||0)
  const x=(p.x-pose.x)*c+(p.z-pose.z)*s,f=(p.x-pose.x)*s-(p.z-pose.z)*c
  const side=x<0?'左':'右',middle=Math.abs(x)<car.w*.28
  if(Math.abs(f)<car.l*.36){
    if(middle&&isKerb(obstacle))return f>0?'前部底盘':'后部底盘'
    return side+'侧车身'
  }
  if(middle)return f>0?'车头':'车尾'
  return side+(f>0?'前角':'后角')
}

// A fixed neighbour has the same rounded bumpers as a car we drive. Keep
// the original object for selection, naming and membership in the layout.
// Small stone posts are round. A tangent polygon keeps the same continuous
// vertex/edge solver as the body and errs outwards by <0.7 mm at r=14 cm.
// Its four cardinal faces stay inside the original broad-phase square.
// The wide planter with an inset pole is still a solid rectangular box.
const neighbours=new WeakMap()
const postSides=32
const postNormals=Array.from({length:postSides},(_,i)=>{
  const a=i*2*Math.PI/postSides
  return [Math.cos(a),Math.sin(a)]
})
export const roundPost=o=>(o.kind==='bollard'||o.kind==='fixture'&&o.round)&&o.w===o.l&&o.w>0&&o.w<=.8&&!o.outline
// Clip a sight line in post-local coordinates against the same tangent
// planes as the collision polygon. The caller has clipped height already.
export function postBlocks(radius,x,z,dx,dz,lo,hi){
  for(const [nx,nz] of postNormals){
    const d=radius-x*nx-z*nz,v=dx*nx+dz*nz
    if(Math.abs(v)<1e-12){
      if(d<0)return false
    }else if(v<0)lo=Math.max(lo,d/v)
    else hi=Math.min(hi,d/v)
    if(lo>=hi)return false
  }
  return true
}
function postContour(o){
  const r=o.w/(2*Math.cos(Math.PI/postSides))
  const outline=Array.from({length:postSides},(_,i)=>{
    const a=(i+.5)*2*Math.PI/postSides+(o.yaw||0)
    return {x:o.x+r*Math.cos(a),z:o.z+r*Math.sin(a)}
  })
  return {outline,yaw:o.yaw??0}
}
export function obstacleContour(layout,o){
  const post=roundPost(o)
  if(!post&&!layout.parked?.includes(o))return o
  const shape=neighbours.get(o)
  if(shape&&shape.x===o.x&&shape.z===o.z&&shape.yaw===(o.yaw??0)&&
    shape.l===o.l&&shape.w===o.w&&shape.h===o.h&&shape.id===o.id&&shape.kind===o.kind)return shape
  const contour=post?postContour(o):section(o,o)
  if(!contour)return o
  const result={...o,...contour}
  neighbours.set(o,result)
  return result
}

// The distance between two convex footprints is the distance from zero
// to their Minkowski difference. Traverse its boundary without allocating
// it. Starting at minimum (z,x), the CCW edges of A and -B merge in
// polar order. Each edge now needs just the opposite support vertex.
function lowest(poly,sign){
  let k=0
  for(let i=1;i<poly.length;i++){
    const p=poly[i],q=poly[k]
    if(sign*(p.z-q.z)<0||p.z===q.z&&sign*(p.x-q.x)<0)k=i
  }
  return k
}
function before(ax,az,bx,bz){
  const a=az>0||az===0&&ax>=0,b=bz>0||bz===0&&bx>=0
  return a!==b?a:ax*bz>=az*bx
}
function boundaryGap(a,b){
  let i=lowest(a,1),j=lowest(b,-1),na=a.length,nb=b.length
  let min=Infinity,apart=false
  while(na||nb){
    const u=a[i],v=b[j],nextI=i+1===a.length?0:i+1,nextJ=j+1===b.length?0:j+1
    const ax=a[nextI].x-u.x,az=a[nextI].z-u.z,bx=v.x-b[nextJ].x,bz=v.z-b[nextJ].z
    let x,z
    if(!nb||na&&before(ax,az,bx,bz)){
      x=ax;z=az;i=nextI;na--
    }else{
      x=bx;z=bz;j=nextJ;nb--
    }
    const sq=x*x+z*z
    if(sq<1e-18)return null
    const dx=v.x-u.x,dz=v.z-u.z,far=x*dz-z*dx
    if(far<0&&far*far>1e-20*sq)apart=true
    const t=Math.max(0,Math.min(1,(x*dx+z*dz)/sq))
    min=Math.min(min,(dx-t*x)**2+(dz-t*z)**2)
  }
  return apart?Math.sqrt(min):0
}

// For a disjoint convex pair a closest pair contains a vertex and a point
// on a closed edge. Signed support on each edge also detects full containment.
export function convexGap(a,b,contact,pair){
  // Preserve the exhaustive tie averaging used by measurement and impact
  // reports. Degenerate edges also use the original general path.
  if(!contact&&!pair&&a.length*b.length>=64){
    const gap=boundaryGap(a,b)
    if(gap!==null)return gap
  }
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

// All three stock bodies clear the 120 mm street kerb in the mesh
// survey. The 160/180 mm practice kerbs still need full lower sections.
// A high-floor vehicle clears those as well.
// At the 128 mm boarding island only some cars have a low body section.
// The other bodies clear the slab and use the tyre chords alone.
export const tyresOnly=(o,car)=>!!car.wb&&(o.kind==='wheelStop'||
  o.boardingIsland&&!profiles[car.id]?.[128]||
  o.kind==='kerb'&&o.h<=(car.heavy?.18:.12)||car.heavy&&isKerb(o))
export const isKerb=o=>o.boardingIsland===true||o.kind==='curb'&&(o.h===.16||o.h===.18)
export const builtObstacle=(layout,obstacle)=>isKerb(obstacle)||obstacle.kind==='perimeter'||obstacle.kind==='fixture'||
  layout.pillars?.includes(obstacle)||layout.walls?.includes(obstacle)
  ||layout.decor?.includes(obstacle)||layout.parked?.includes(obstacle)
