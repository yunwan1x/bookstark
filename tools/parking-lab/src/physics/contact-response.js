// Low-speed horizontal rigid-body impact against a fixed obstacle. The game
// knows dimensions but not crash-test inertias: use a uniform rectangular
// body about its centre. Impulses and yaw inertia below are per unit mass.
import {corners} from './physics.js'

const friction=.28, restSpeed=1e-6
const dot=(p,n)=>p.x*n.x+p.z*n.z
const cross=(x,z,n)=>x*n.z-z*n.x

// SAT's least-separated axis at first touch is the face normal. The support
// intervals also distinguish a corner contact from two bumpers meeting flat.
// Choose the witness on the overlap nearest the centreline of the load, so a
// head-on flat hit doesn't generate artificial yaw.
export function contactFrame(a,b,centre) {
  const A=a.outline||corners(a), B=b.outline||corners(b)
  let gap=-Infinity,n
  for(const poly of [B,A]) for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length],dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz)
    if(len<1e-10)continue
    for(const sign of [1,-1]){
      const d={x:sign*dz/len,z:-sign*dx/len}
      const sep=Math.min(...A.map(v=>dot(v,d)))-Math.max(...B.map(v=>dot(v,d)))
      if(sep>gap+1e-9){gap=sep;n=d}
    }
  }
  const t={x:-n.z,z:n.x}
  const amin=Math.min(...A.map(v=>dot(v,n))), bmax=Math.max(...B.map(v=>dot(v,n)))
  const av=A.filter(v=>dot(v,n)<=amin+1e-6).map(v=>dot(v,t))
  const bv=B.filter(v=>dot(v,n)>=bmax-1e-6).map(v=>dot(v,t))
  const lo=Math.max(Math.min(...av),Math.min(...bv)),hi=Math.min(Math.max(...av),Math.max(...bv))
  const along=lo<=hi?Math.max(lo,Math.min(hi,dot(centre,t))):(lo+hi)/2
  const surface=(amin+bmax)/2
  return {n,t,x:n.x*surface+t.x*along,z:n.z*surface+t.z*along}
}

// A vertex exactly on a face is also a root of the sweep while moving
// OUT or tangent. Only ignore this pair when the entire upcoming rigid arc
// has a separating supporting plane. Project all vertices, including the
// extremum between endpoints (one substep turns much less than pi).
export function staysOutside(a,b,centre,v,n,dt){
  if(Math.abs(v.omega*dt)>=Math.PI)return false
  const A=a.outline||corners(a),B=b.outline||corners(b)
  const limit=Math.max(...B.map(p=>dot(p,n)))-1e-11
  const h=v.omega*dt/2,cs=Math.cos(2*h),sn=Math.sin(2*h)
  const integral=t=>{const a=v.omega*t/2,f=a?Math.sin(a)/a:1;return [t*f*Math.cos(a),t*f*Math.sin(a)]}
  const [c,s]=integral(dt)
  for(const q of A){
    const d=dot(q,n)-limit
    const x=v.vx-v.omega*(q.z-centre.z),z=v.vz+v.omega*(q.x-centre.x)
    const slope=x*n.x+z*n.z,turn=x*n.z-z*n.x
    if(d<0||d+c*slope+s*turn<0)return false
    if(slope<0&&cs*slope+sn*turn>0){
      let a=Math.atan2(-slope,turn)
      if(a*v.omega<0)a+=Math.sign(v.omega)*Math.PI
      const [cx,sx]=integral(a/v.omega)
      if(d+cx*slope+sx*turn<0)return false
    }
  }
  return true
}

// Carry the actual swept proxy to impact. Looking up the nearest shape at
// that instant could instead return an older, still-touching wall.
export function relocate(shape,from,to){
  const angle=to.yaw-from.yaw,c=Math.cos(angle),s=Math.sin(angle)
  function point(p){
    const x=p.x-from.x,z=p.z-from.z
    return {x:to.x+c*x-s*z,z:to.z+s*x+c*z}
  }
  return {...shape,...point(shape),yaw:(shape.yaw||0)+angle,
    ...(shape.outline?{outline:shape.outline.map(point)}:{})}
}

export function incoming(pose,car,k,speed){
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw),omega=k*speed,axle=car.l/2-car.rear
  return {vx:s*speed+c*axle*omega,vz:-c*speed+s*axle*omega,omega,sign:Math.sign(speed)}
}

export function impulse(v,frame,pose,car) {
  const {n,t}=frame,rx=frame.x-pose.x,rz=frame.z-pose.z
  const inertia=(car.l**2+car.w**2)/12
  const armN=cross(rx,rz,n),armT=cross(rx,rz,t)
  const vn=v.vx*n.x+v.vz*n.z+v.omega*armN,vt=v.vx*t.x+v.vz*t.z+v.omega*armT
  if(vn>=0)return {...v}
  // Solve the coupled effective mass, zero restitution. First try static
  // friction. If the Coulomb cone is exceeded, dynamically slide on its edge.
  const a=1+armN**2/inertia,b=armN*armT/inertia,c=1+armT**2/inertia,det=a*c-b*b
  let jn=(-c*vn+b*vt)/det,jt=(b*vn-a*vt)/det
  if(jn<=0||Math.abs(jt)>friction*jn){
    const ratio=friction*Math.sign(jt) // tangential impulse / normal impulse
    jn=-vn/(a+b*ratio)
    jt=ratio*jn
  }
  return {...v,vx:v.vx+jn*n.x+jt*t.x,vz:v.vz+jn*n.z+jt*t.z,omega:v.omega+(jn*armN+jt*armT)/inertia}
}

export const edgeSpeed=(v,car)=>Math.hypot(v.vx,v.vz)+Math.abs(v.omega)*(Math.hypot(car.w,car.l)/2+.20)
export const resting=(v,car)=>edgeSpeed(v,car)<restSpeed

// Over a <=1/120 s segment use the same rigid twist that is swept by the
// continuous vertex/edge solver. No centre integration after the sweep can
// move the car off the verified trajectory.
export function twistPose(p,v,t){
  const a=v.omega*t,h=a/2,sinc=h===0?1:Math.sin(h)/h
  const c=Math.cos(h)*sinc,s=Math.sin(h)*sinc
  return {x:p.x+t*(c*v.vx-s*v.vz),z:p.z+t*(s*v.vx+c*v.vz),yaw:p.yaw+a}
}

// The swept motion is a constant twist in the body frame. The derivative
// of twistPose at impact is the initial velocity rotated by the swept yaw.
export function twistVelocity(v,t){
  const a=v.omega*t
  if(!a)return v
  const c=Math.cos(a),s=Math.sin(a)
  return {...v,vx:c*v.vx-s*v.vz,vz:s*v.vx+c*v.vz}
}

const toward=(v,target,max)=>v+Math.max(-max,Math.min(max,target-v))
// Ground constraints recover the rolling bicycle model after an impact, at
// finite tyre force. Pedals, gear and handwheel remain the driver's inputs.
export function grounded(v,pose,car,k,target,rate,dt){
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw)
  const fore=toward(s*v.vx-c*v.vz,target,rate*dt),omega=fore*k
  const side=toward(c*v.vx+s*v.vz,(car.l/2-car.rear)*omega,3.4*dt)
  const out={...v,vx:s*fore+c*side,vz:-c*fore+s*side,omega:toward(v.omega,omega,1.3*dt)}
  // The unpowered tyre constraint can redistribute energy into yaw but
  // cannot create energy. In unit-mass coordinates 2E = v² + I ω².
  if(!target){
    const inertia=(car.l**2+car.w**2)/12
    const e=q=>q.vx*q.vx+q.vz*q.vz+inertia*q.omega*q.omega
    const old=e(v),next=e(out)
    if(next>old){const f=Math.sqrt(old/next);out.vx*=f;out.vz*=f;out.omega*=f}
  }
  return out
}
