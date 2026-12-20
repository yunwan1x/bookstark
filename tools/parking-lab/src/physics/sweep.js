import {corners} from './physics.js'
import {bodyPart,convexGap} from './vehicle-outline.js'

// A root candidate sees the exact current bound; leave all comparisons
// and rounding in the same order as firstContact's original edge test.
function closerRoot(q,h,limit,first,pz,u,v,halfLength,maxQ) {
  if (!(q>=0&&q<=maxQ)) return first
  const t = h ? Math.atan(h*q)/h : q
  if (t>limit+1e-12 || t>=first) return first
  const along = pz + q*(v+h*q*u)/(1+(h*q)**2)
  return Math.abs(along)<=halfLength+1e-11 ? Math.min(t,limit) : first
}

// A rigid footprint moves with constant angular velocity k. At t = 0 its
// reference point (x,z) has velocity (vx,vz). For driving, t measures rear
// axle travel in metres. For turning a stationary tyre, it is turn fraction.
// The first contact of two disjoint polygons must be a vertex on an edge.
// Test vertices of each in the other's rest frame (the inverse motion has
// opposite velocities). The caller limits each rotation to less than pi.
export function firstContact(a,b,{x,z,vx,vz,k},limit) {
  let first = Infinity
  // Bound tan(x)/x by 1/(1-x²/2) for |x| < 1. Reject late roots
  // before atan. Leave ample room for the solver's endpoint tolerance.
  const dt=limit+1e-9,dt2=dt*dt,angle=Math.abs(k)*dt
  const maxQ=angle<2?dt/(1-angle*angle/8):Infinity
  function vertices(src,dest,sign) {
    const c = Math.cos(dest.yaw||0), s = Math.sin(dest.yaw||0)
    const h = sign*k/2
    function test(px,pz,u,v,halfWidth,halfLength,single=false) {
      // q = tan(k*t/2)/(k/2) tends to t for straight travel. Solving the
      // quadratic in q avoids subtracting distant turn centres near zero lock.
      // The two signed edges are tested in the original order.
      const edges = single ? 1 : 2
      for (let i=0; i<edges; i++) {
        const edge = single ? 0 : i===0 ? -halfWidth : halfWidth
        const d = px-edge, A = h*(d*h-v)
        if (!A) {
          if (u) first = closerRoot(-d/u,h,limit,first,pz,u,v,halfLength,maxQ)
          continue
        }
        const disc = u*u - 4*A*d
        // A tangency is a double root. Rounding of the segment's starting
        // pose can put the extremum just outside the edge. Its distance in
        // the quadratic is |disc/(4*A)|, an upper bound in metres after
        // undoing the half-angle denominator. Keep this below clearance EPS.
        if (disc < -4*Math.abs(A)*1e-12) continue
        const q = -.5*(u+(u<0?-1:1)*Math.sqrt(Math.max(0,disc)))
        first = closerRoot(q/A,h,limit,first,pz,u,v,halfLength,maxQ)
        if (q && disc>0) first = closerRoot(d/q,h,limit,first,pz,u,v,halfLength,maxQ)
      }
    }
    if(dest.outline){
      const pts=src.outline||corners(src)
      for(let i=0;i<dest.outline.length;i++){
        const a=dest.outline[i],b=dest.outline[(i+1)%dest.outline.length]
        const len=Math.hypot(b.x-a.x,b.z-a.z)
        if(len<1e-9)continue
        const c=(b.z-a.z)/len,s=(a.x-b.x)/len
        const midX=(a.x+b.x)*.5,midZ=(a.z+b.z)*.5
        for(const p of pts){
          const dx=p.x-midX,dz=p.z-midZ
          const ux=vx-k*(p.z-z),uz=vz+k*(p.x-x)
          // Each vertex has constant speed along its arc. If even that
          // arc length falls short of the nearest point on this finite
          // edge, no quadratic solve is needed. Include grazing contacts.
          const px=c*dx+s*dz,pz=c*dz-s*dx,over=Math.max(0,Math.abs(pz)-len*.5)
          if(px*px+over*over>(ux*ux+uz*uz)*dt2+1e-9)continue
          test(px,pz,sign*(c*ux+s*uz),sign*(c*uz-s*ux),0,len*.5,true)
        }
      }
      return
    }
    for (const p of src.outline||corners(src)) {
      const dx=p.x-dest.x, dz=p.z-dest.z
      const px=c*dx+s*dz, pz=c*dz-s*dx
      const ux=vx-k*(p.z-z), uz=vz+k*(p.x-x)
      const u=sign*(c*ux+s*uz), v=sign*(c*uz-s*ux)
      test(px,pz,u,v,dest.w/2,dest.l/2)
      test(pz,-px,v,-u,dest.l/2,dest.w/2)
    }
  }
  vertices(a,b,1)
  vertices(b,a,-1)
  return first
}

// When faces meet in parallel, report the centre of the touching interval.
function atContact(a,b) {
  if(a.outline||b.outline){
    const point={}
    convexGap(a.outline||corners(a),b.outline||corners(b),point)
    return point
  }
  let gap=Infinity,pts=[]
  for(const [src,dest] of [[a,b],[b,a]]){
    const c=Math.cos(dest.yaw||0),s=Math.sin(dest.yaw||0)
    for(const p of corners(src)){
      const dx=p.x-dest.x,dz=p.z-dest.z
      const x=Math.max(-dest.w/2,Math.min(dest.w/2,dx*c+dz*s))
      const z=Math.max(-dest.l/2,Math.min(dest.l/2,dz*c-dx*s))
      const dist=Math.hypot(dx-x*c+z*s,dz-z*c-x*s)
      if(dist+1e-7<gap){gap=dist;pts=[]}
      if(dist<=gap+1e-7)pts.push(p)
    }
  }
  return {x:pts.reduce((v,p)=>v+p.x,0)/pts.length,z:pts.reduce((v,p)=>v+p.z,0)/pts.length}
}

export function contactInfo(report,layout,car) {
  const {a,b,pose,obstacle}=report,pt=atContact(a,b)
  const part=a.part||bodyPart(pt,pose,car,obstacle)
  const name=obstacle.name || (layout.parked?.includes(obstacle)?'邻车':layout.pillars?.includes(obstacle)?'立柱':'墙面')
  return {...report,pt,part,name}
}
