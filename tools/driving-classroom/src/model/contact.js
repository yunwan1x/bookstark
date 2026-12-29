import {profiles} from './block-profiles.js'
import {housing} from './pier-profiles.js'
import {cases} from './mirror-profiles.js'

// A support pair A,B at one height represents q = B - R A. A translated
// moving part touches the fixed one when its reference point reaches this
// convex set. Rubber, yellow inserts and fasteners are kept separate.
function pack(pairs){
  const coordinates=new Float64Array(pairs.length*5)
  const limits=[Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity]
  pairs.forEach((pair,i)=>pair.forEach((k,j)=>{
    const d=coordinates[5*i+j]=k/1e5
    if(j<4){
      limits[2*j]=Math.min(limits[2*j],d)
      limits[2*j+1]=Math.max(limits[2*j+1],d)
    }
  }))
  return {coordinates,limits}
}
const rubber=profiles.map(pack)
const shells={}
const cross=(a,b)=>a.x*b.z-a.z*b.x
const sq=v=>v.x*v.x+v.z*v.z
function edge(a,b){
  const dx=b.x-a.x,dz=b.z-a.z
  const length=dx*dx+dz*dz
  const t=length>0?-(a.x*dx+a.z*dz)/length:0
  if(t<=0)return {a,m:a}
  if(t>=1)return {a:b,m:b}
  return {a,b,m:{x:a.x+t*dx,z:a.z+t*dz,bx:a.bx+t*(b.bx-a.bx),bz:a.bz+t*(b.bz-a.bz),h:a.h+t*(b.h-a.h)}}
}
// 2D GJK distance. Retain support weights so a line in the analysis view
// joins the actual witnesses, not the centres of bounding boxes. Only the
// sign is used after penetration. The timeline re-solves the first contact.
function nearest({coordinates:q},x,z,c,s,side){
  function extreme(dx,dz){
    const a=-side*(dx*c+dz*s),b=dx*s-dz*c
    let best=-Infinity,k=0
    for(let j=0;j<q.length;j+=5){
      const score=a*q[j]+b*q[j+1]+dx*q[j+2]+dz*q[j+3]
      if(score>best){best=score;k=j}
    }
    const tx=side*q[k],tz=q[k+1],bx=q[k+2],bz=q[k+3]
    return {x:bx-x-c*tx+s*tz,z:bz-z-s*tx-c*tz,bx,bz,h:q[k+4]}
  }
  const first=extreme(x,z)
  let simplex={a:first,m:first}
  for(let n=0;n<28;n++){
    const {a,b,m}=simplex
    const d2=sq(m)
    if(d2<1e-20)return {...m,d:0}
    const p=extreme(-m.x,-m.z)
    if(d2-(m.x*p.x+m.z*p.z)<1e-16+d2*1e-13)return {...m,d:Math.sqrt(d2)}
    const left=edge(a,p)
    if(!b){simplex=left;continue}
    const ab=cross(a,b),bp=cross(b,p),pa=cross(p,a)
    if((ab>=0&&bp>=0&&pa>=0)||(ab<=0&&bp<=0&&pa<=0))return {...m,d:-1e-9}
    const right=edge(b,p)
    simplex=sq(left.m)<=sq(right.m)?left:right
  }
  // A repeated support on a nearly collinear face changes the separating
  // distance by less than floating point precision.
  return {...simplex.m,d:Math.sqrt(sq(simplex.m))}
}
// Squared distance between axis-aligned enclosing boxes is a lower
// bound. Rejection only skips parts that cannot equal the current witness.
function outside(b,x,z,u,v,side,min){
  const px=u*side*b[0],qx=u*side*b[1],rx=-v*b[2],sx=-v*b[3]
  const pz=v*side*b[0],qz=v*side*b[1],rz=u*b[2],sz=u*b[3]
  const gx=Math.max(0,x+Math.min(px,qx)+Math.min(rx,sx)-b[5],b[4]-x-Math.max(px,qx)-Math.max(rx,sx))
  const gz=Math.max(0,z+Math.min(pz,qz)+Math.min(rz,sz)-b[7],b[6]-z-Math.max(pz,qz)-Math.max(rz,sz))
  return gx*gx+gz*gz>min*min+1e-14
}
function world(hit,o,c,s){
  const {x,z,bx,bz,h,d}=hit
  const to=[o.x+c*bx-s*bz,h,o.z+s*bx+c*bz]
  const from=[to[0]-c*x+s*z,h,to[2]-s*x-c*z]
  return {id:o.id,from,to,d}
}
export function shellGap(p,o,side){
  const c=Math.cos(o.yaw||0),s=Math.sin(o.yaw||0),a=p.yaw-(o.yaw||0)
  const dx=p.x-o.x,dz=p.z-o.z
  let hit=null
  const code=side||o.neighbour
  const parts=shells[code]??=(side?housing[side]:cases[o.neighbour]).map(pack)
  const x=dx*c+dz*s,z=dz*c-dx*s,u=Math.cos(a),v=Math.sin(a)
  for(const shell of parts){
    if(hit&&outside(shell.limits,x,z,u,v,1,hit.d))continue
    const next=nearest(shell,x,z,u,v,1)
    if(!hit||next.d<hit.d)hit=next
  }
  return world(hit,o,c,s)
}
export function stopGap(wheels,p,o){
  const c=Math.cos(o.yaw||0),s=Math.sin(o.yaw||0)
  let min=Infinity,hit,wheel
  // Visit the likely winner first, retaining the original wheel ordering
  // for ties. The full height-matched query still decides every hit.
  let first=0,r2=Infinity
  for(let i=0;i<4;i++){
    const w=wheels[i],d=(w[0]-o.x)**2+(w[2]-o.z)**2
    if(d<r2){first=i;r2=d}
  }
  for(let j=-1;j<4;j++){
    if(j===first)continue
    const i=j<0?first:j
    const point=wheels[i],dx=point[0]-o.x,dz=point[2]-o.z
    const x=dx*c+dz*s,z=dz*c-dx*s
    if(Math.sqrt(x*x+z*z)>min+.60)continue
    const side=i%2?1:-1
    const a=p.yaw+(p.front?.[i]||0)-(o.yaw||0),u=Math.cos(a),v=Math.sin(a)
    for(const part of rubber){
      if(hit&&outside(part.limits,x,z,u,v,side,min))continue
      const candidate=nearest(part,x,z,u,v,side)
      if(candidate.d<min||candidate.d===min&&i<wheel){hit=candidate;min=hit.d;wheel=i}
    }
  }
  return {...world(hit,o,c,s),wheel}
}
