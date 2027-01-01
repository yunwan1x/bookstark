import {join} from './highway-junction.js'
// Planar road-surface contact, in metres, radians, seconds and kilograms.
// +s = forward along the middle of the road; +y = across it to the right.
// These are the road-facing ridges of the two *rendered* W-beams. The
// opposite carriageway is reflected through the same median as the mesh.
export const railFaces=Object.freeze({median:-6.30,shoulder:8.90,oppositeOrigin:-14.25})
const edges=[[railFaces.median,railFaces.shoulder],
  [railFaces.oppositeOrigin-railFaces.shoulder,railFaces.oppositeOrigin-railFaces.median]]
const skin=.000025,epsilon=1e-8
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const dot=(x,y,n)=>x*n.x+y*n.y
const cross=(x,y,n)=>x*n.y-y*n.x

// Prefer a supplied mass, then the custom setup's two axle loads. Most stock
// profiles only provide exterior dimensions: these type/size-based estimates
// and the unladen/loaded status of the generic lorry are NOT factory data.
export function highwayMass(spec,truck=false){
  if(Number.isFinite(spec.massKg)&&spec.massKg>0)return spec.massKg
  const t=spec.tireLoad
  if(t?.frontKg>0&&t.rearKg>0)return t.frontKg+t.rearKg
  return truck?12000:Math.round(spec.l*spec.w*(spec.ev?223:spec.phev?201:178))
}
const bodyInertia=(m,l,w)=>m*(l*l+w*w)/12

function support(b,c,s,n){
  return Math.abs(c*n.x+s*n.y)*b.l/2+Math.abs(-s*n.x+c*n.y)*b.w/2
}
// Interval of a body's support face on the tangent. For edge-to-edge contact
// use the midpoint of the *overlapping* bumpers, not an arbitrary corner.
function face(b,c,s,n,t,sign,pad){
  // Keep a small multi-point manifold when nominally flat bumpers are
  // milliradians apart; the arbitrary foremost vertex alone would convert
  // a centred rear-end strike into a large, unjustified spin.
  const pt=[[-b.l/2,-b.w/2],[b.l/2,-b.w/2],[b.l/2,b.w/2],[-b.l/2,b.w/2]].map(([u,v])=>{
    const x=u*c-v*s,y=u*s+v*c
    return {d:sign*dot(x,y,n),t:dot(x,y,t)}
  })
  const level=Math.max(...pt.map(p=>p.d))-pad,base=dot(b.x,b.y,t),ts=[]
  for(let i=0;i<4;i++){
    const p=pt[i],q=pt[(i+1)%4]
    if(p.d>=level)ts.push(base+p.t)
    if((p.d>level)!==(q.d>level))ts.push(base+p.t+(q.t-p.t)*(level-p.d)/(q.d-p.d))
  }
  return [Math.min(...ts),Math.max(...ts)]
}
function pose(b,time){
  return time?{...b,x:b.x+b.vx*time,y:b.y+b.vy*time,a:b.a+b.omega*time}:b
}
function geometry(A,B,rail,time,witness=false){
  const a=pose(A,time),b=B&&pose(B,time)
  const ac=Math.cos(a.a),as=Math.sin(a.a),bc=b?Math.cos(b.a):0,bs=b?Math.sin(b.a):0
  let gap=-Infinity,n
  if(b){
    for(const [nx,ny] of [[ac,as],[-as,ac],[bc,bs],[-bs,bc]]){
      const d=(a.x-b.x)*nx+(a.y-b.y)*ny,sign=d<0?-1:1
      const axis={x:nx*sign,y:ny*sign}
      const g=Math.abs(d)-support(a,ac,as,axis)-support(b,bc,bs,axis)
      if(g>gap+1e-10){n=axis;gap=g}
    }
  }else{
    n={x:0,y:rail.sign}
    gap=(a.y-rail.y)*rail.sign-support(a,ac,as,n)
  }
  if(!witness)return {gap,n}
  const t={x:-n.y,y:n.x},spin=a.omega-(b?.omega||0),pad=Math.abs(spin)>.04?1e-8:.009
  const af=face(a,ac,as,n,t,-1,pad)
  let lo=af[0],hi=af[1]
  let surface=dot(a.x,a.y,n)-support(a,ac,as,n)
  if(b){
    const bf=face(b,bc,bs,n,t,1,pad)
    lo=Math.max(af[0],bf[0]);hi=Math.min(af[1],bf[1])
    surface=(surface+dot(b.x,b.y,n)+support(b,bc,bs,n))/2
  }else surface=(surface+rail.y*n.y)/2
  // During rotation the leading endpoint, not the centre of a parallel
  // face, can still be entering. Solve that endpoint before the other one.
  const v=lo<=hi&&Math.abs(spin)>.04?(spin>0?hi:lo):(lo+hi)/2
  return {gap,n,t,x:n.x*surface+t.x*v,y:n.y*surface+t.y*v}
}
function speedAt(a,b,f){
  const ax=f.x-a.x,ay=f.y-a.y,bx=b?f.x-b.x:0,by=b?f.y-b.y:0
  return {x:a.vx-a.omega*ay-(b?b.vx-b.omega*by:0),y:a.vy+a.omega*ax-(b?b.vy+b.omega*bx:0)}
}
// Conservative advancement: the current separating axis cannot close faster
// than the projected relative speed plus either corner's rotational speed.
// A thin fixed rail is a half-plane, not a wall tested only at frame end.
function firstHit(a,b,rail,duration){
  let h=0
  for(let i=0;i<40;i++){
    const f=geometry(a,b,rail,h)
    if(f.gap<=skin+epsilon){
      if(h>0||f.gap< -epsilon)return h
      const g=geometry(a,b,rail,0,true),v=speedAt(a,b,g)
      if(dot(v.x,v.y,g.n)<-epsilon)return 0
      // Parallel/separating initial contact is not an impact. Rotation can
      // still curve a different corner back into contact during this slice.
      if(Math.abs(a.omega)+(b?Math.abs(b.omega):0)<1e-8)return Infinity
      const end=geometry(a,b,rail,duration)
      if(end.gap>=-epsilon)return Infinity
      let lo=0,hi=duration
      for(let j=0;j<25;j++){const m=(lo+hi)/2;if(geometry(a,b,rail,m).gap< -epsilon)hi=m;else lo=m}
      return hi
    }
    const closing=-dot(a.vx-(b?.vx||0),a.vy-(b?.vy||0),f.n)+Math.abs(a.omega)*a.r+(b?Math.abs(b.omega)*b.r:0)
    if(closing<=epsilon)return Infinity
    const delta=(f.gap-skin)/closing
    if(h+delta>duration+1e-10)return Infinity
    h+=Math.max(delta,1e-10)
    if(h>duration)h=duration
  }
  // A nearly parallel corner can make the bound arbitrarily conservative.
  // Within this substep use its endpoint to bracket a real entering contact.
  if(geometry(a,b,rail,duration).gap>skin)return Infinity
  let lo=h,hi=duration
  for(let i=0;i<25;i++){const m=(lo+hi)/2;if(geometry(a,b,rail,m).gap<=skin)hi=m;else lo=m}
  return hi
}

// Equal/opposite impulse at a common world point, including yaw inertia.
// First solve the normal target. The second correction removes tangential
// slip without changing that normal target, limited by |Jt| <= mu * Jn.
function impact(a,b,f){
  const q=speedAt(a,b,f),vn=dot(q.x,q.y,f.n),vt=dot(q.x,q.y,f.t)
  if(vn>=-epsilon)return {vn,j:0,jt:0}
  const ax=f.x-a.x,ay=f.y-a.y,bx=b?f.x-b.x:0,by=b?f.y-b.y:0
  const an=cross(ax,ay,f.n),at=cross(ax,ay,f.t),bn=cross(bx,by,f.n),bt=cross(bx,by,f.t)
  const inv=a.im+(b?.im||0),bi=b?.ii||0
  const kn=inv+an*an*a.ii+bn*bn*bi,kt=inv+at*at*a.ii+bt*bt*bi,knt=an*at*a.ii+bn*bt*bi
  const restitution=vn<-.8?.05:0,mu=b?.30:.23
  const j0=-(1+restitution)*vn/kn,link=knt/kn
  let jt=-(vt+knt*j0)/(kt-knt*link)
  const bound=1+Math.sign(jt)*mu*link
  if(bound>0)jt=Math.sign(jt)*Math.min(Math.abs(jt),mu*j0/bound)
  const j=j0-link*jt
  const jx=f.n.x*j+f.t.x*jt,jy=f.n.y*j+f.t.y*jt
  a.vx+=a.im*jx;a.vy+=a.im*jy;a.omega+=a.ii*(ax*jy-ay*jx)
  if(b){b.vx-=b.im*jx;b.vy-=b.im*jy;b.omega-=b.ii*(bx*jy-by*jx)}
  return {vn,vt,j,jt}
}

function physical(a,dt,heading){
  if(a.ready)return
  const o=a.obj
  a.x=a.s0;a.y=a.y0
  a.vx=(o.s-a.s0)/dt;a.vy=(o.offset-a.y0)/dt
  // The sweep uses mean station speed. Preserve the difference from
  // end-of-step road speed so repeated scrapes cannot add engine power
  // or discard half the braking impulse on each step.
  a.speedDelta=o.v-Math.hypot(a.vx,a.vy)
  let from,to
  if(o.roadMotion){
    from=a.local0;to=o.roadMotion.angle
  }else if(!o.id){
    from=angle(a.raw0-heading(a.s0));to=angle(o.yaw-heading(o.s))
  }else{
    // Traffic body follows its own direction, not the player's direction.
    // Cruise yaw offset changes very little in 1/30 s. The measured motion
    // supplies the tangent even across a lane change inside a coarse tick.
    const path=(Math.abs(a.vx)+Math.abs(a.vy)>1e-6)?Math.atan2(a.vy,a.vx):(o.opposite?Math.PI:0)
    to=path+(o.bodySlip||0);from=to
  }
  a.a=from;a.omega=angle(to-from)/dt;a.ready=true
}
function step(a,dt){a.x+=a.vx*dt;a.y+=a.vy*dt;a.a=angle(a.a+a.omega*dt)}
function separation(a,b,f){
  const d=skin*2-f.gap
  if(d<=0)return
  const ratio=a.im/(a.im+(b?.im||0))
  a.x+=f.n.x*d*ratio;a.y+=f.n.y*d*ratio
  if(b){b.x-=f.n.x*d*(1-ratio);b.y-=f.n.y*d*(1-ratio)}
}

export function highwayContacts(sim,heading){
  const stored=new WeakMap(),list=[],near=new Map()
  function begin(o){
    let a=stored.get(o)
    if(!a){
      a={obj:o,r:Math.hypot(o.w,o.l)/2,l:o.l,w:o.w,im:1/o.massKg,ii:1/bodyInertia(o.massKg,o.l,o.w)}
      stored.set(o,a)
    }
    a.s0=o.s;a.y0=o.offset;a.raw0=o.yaw;a.local0=o.roadMotion?.angle
    a.ready=false;a.hit=false
    list.push(a)
  }
  // The planner remains in charge when it is clear. After impact a continuous
  // bounded tyre/driver response, never an assignment to lane centre, brings
  // the body back to its lane. These gains are simulation assumptions.
  function drive(o,target,dt){
    const m=o.roadMotion,dir=o.opposite?-1:1
    const oldX=m.vx,oldY=m.vy,oldW=m.omega
    const err=target-o.offset
    const held=clamp(1.45*err,-2,2)
    const lateral=clamp(2.5*(held-m.vy),-3.4,3.4)
    const aim=(dir<0?Math.PI:0)+Math.atan(dir*held/Math.max(3,Math.abs(m.vx)))
    const yawAccel=clamp(7*angle(aim-m.angle)-4.8*m.omega,-1.8,1.8)
    m.vx+=dir*o.a*dt
    if(oldX*dir>=0&&m.vx*dir<0&&o.a<0)m.vx=0
    m.vy+=dt*lateral;m.omega+=dt*yawAccel
    m.angle=angle(m.angle+(oldW+m.omega)*dt/2)
    o.s+=(oldX+m.vx)*dt/2;o.offset+=(oldY+m.vy)*dt/2
    o.v=Math.hypot(m.vx,m.vy);o.travel+=Math.hypot(oldX+m.vx,oldY+m.vy)*dt/2
    o.yaw=heading(o.s)+m.angle
  }
  function record(A,B,rail,out,time,witness){
    if(out.j<=0)return
    const key=B?[A.obj.id,B.obj.id].sort((a,b)=>a-b).join(':'):A.obj.id+':'+rail.side
    if(!near.has(key)){
      sim.contactCount++
      sim.lastContact={kind:B?'vehicle':'guardrail',ids:B?[A.obj.id,B.obj.id]:[A.obj.id],side:rail?.side,
        time,closingMps:-out.vn,normalImpulseNs:out.j,tangentImpulseNs:out.jt}
      // NPC contacts can overwrite lastContact again inside this tick.
      // Deliver the ego edge directly at the same separation-gated manifold.
      const ego=A.obj===sim.ego?A:B?.obj===sim.ego?B:null
      if(ego&&sim.onPlayerContact){
        const x=witness.x-ego.x,y=witness.y-ego.y,c=Math.cos(ego.a),s=Math.sin(ego.a)
        sim.onPlayerContact({...sim.lastContact,key,slideMps:out.vt,forward:2*(x*c+y*s)/ego.l,right:2*(-x*s+y*c)/ego.w})
      }
    }
    near.set(key,{A,B,rail,time})
  }
  function separateRoads(a,b){
    const h=sim.network?.current
    if(!h||(a.lane===2)===(b.lane===2))return false
    const d=(a.lane===2?a:b).s-h.s
    return h.swapped?d<join-40:d>40
  }
  function finish(dt){
    let remaining=dt,elapsed=0
    // Broad phase is a short sweep in station. On the normal cruising path
    // it creates neither rigid body state nor allocations per distant pair.
    for(const a of list){
      a.lo=Math.min(a.s0,a.obj.s)-a.r;a.hi=Math.max(a.s0,a.obj.s)+a.r
      a.bottom=Math.min(a.y0,a.obj.offset)-a.r;a.top=Math.max(a.y0,a.obj.offset)+a.r
    }
    for(let iter=0;iter<28&&remaining>1e-10;iter++){
      list.sort((a,b)=>a.lo-b.lo)
      let earliest=Infinity,A,B,rail
      function check(a,b,r){
        physical(a,dt,heading);if(b)physical(b,dt,heading)
        const t=firstHit(a,b,r,Math.min(remaining,earliest))
        if(t<earliest){earliest=t;A=a;B=b;rail=r}
      }
      for(let i=0;i<list.length;i++){
        const a=list[i],e=sim.network?.rails(a.obj)??edges[a.obj.opposite?1:0]
        if(a.bottom<=e[0]+skin)check(a,null,{y:e[0],sign:1,side:a.obj.opposite?'shoulder':'median'})
        if(a.top>=e[1]-skin)check(a,null,{y:e[1],sign:-1,side:a.obj.opposite?'median':'shoulder'})
        for(let j=i+1;j<list.length&&list[j].lo<=a.hi+skin;j++){
          const b=list[j]
          // A continuous median physically separates the two carriageways.
          if(b.obj.opposite!==a.obj.opposite||separateRoads(a.obj,b.obj)||a.top<b.bottom-skin||b.top<a.bottom-skin)continue
          check(a,b,null)
        }
      }
      if(!A)break
      // For a multi-contact step keep all participating paths at the same
      // instant, so a struck car can reach the next vehicle or a rail.
      for(const a of list){physical(a,dt,heading);step(a,earliest)}
      elapsed+=earliest;remaining-=earliest
      const f=geometry(A,B,rail,0,true),out=impact(A,B,f)
      separation(A,B,f);A.hit=true;if(B)B.hit=true
      record(A,B,rail,out,sim.time+elapsed,f)
      for(const a of list){
        const x=a.x+a.vx*remaining,y=a.y+a.vy*remaining
        a.lo=Math.min(a.x,x)-a.r;a.hi=Math.max(a.x,x)+a.r
        a.bottom=Math.min(a.y,y)-a.r;a.top=Math.max(a.y,y)+a.r
      }
    }
    const changed=list.some(a=>a.hit)
    if(changed){
      for(const a of list)step(a,remaining)
      // Only in contact islands: multiple almost-simultaneous corner hits
      // can exhaust the event budget. Enforce the end pose with the same
      // impulse law and a mass-weighted geometric correction (no momentum
      // from de-penetration), rather than zeroing their speeds or freezing.
      for(let i=0;i<6;i++){
        let overlaps=false
        function repair(a,b,rail){
          if(geometry(a,b,rail,0).gap>=-epsilon)return
          const f=geometry(a,b,rail,0,true)
          record(a,b,rail,impact(a,b,f),sim.time+dt,f);separation(a,b,f)
          a.hit=true;if(b)b.hit=true;overlaps=true
        }
        for(let k=0;k<list.length;k++){
          const a=list[k],e=sim.network?.rails(a.obj)??edges[a.obj.opposite?1:0]
          if(a.hit&&a.y-a.r<e[0])repair(a,null,{y:e[0],sign:1,side:a.obj.opposite?'shoulder':'median'})
          if(a.hit&&a.y+a.r>e[1])repair(a,null,{y:e[1],sign:-1,side:a.obj.opposite?'median':'shoulder'})
          for(let j=k+1;j<list.length;j++){
            const b=list[j],r=a.r+b.r
            if((a.hit||b.hit)&&!separateRoads(a.obj,b.obj)&&a.obj.opposite===b.obj.opposite&&Math.abs(a.x-b.x)<r&&Math.abs(a.y-b.y)<r)repair(a,b,null)
          }
        }
        if(!overlaps)break
      }
    }
    for(const a of list)if(a.hit){
      const o=a.obj
      if(!o.roadMotion)o.travel-=Math.hypot(o.s-a.s0,o.offset-a.y0)
      if(!o.roadMotion)o.travel+=Math.hypot(a.x-a.s0,a.y-a.y0)
      if(o===sim.ego&&sim.mode&&sim.mode!=='auto'){
        const speed=Math.hypot(a.vx,a.vy)
        const scale=speed>epsilon?Math.max(0,1+a.speedDelta/speed):0
        a.vx*=scale;a.vy*=scale
      }
      o.s=a.x;o.offset=a.y;o.yaw=heading(o.s)+a.a;o.v=Math.hypot(a.vx,a.vy)
      o.roadMotion={angle:a.a,vx:a.vx,vy:a.vy,omega:a.omega,last:sim.time+elapsed}
    }
    for(const [key,{A,B,rail,time}] of near){
      // Re-arm counting after genuine separation, not every solver tick.
      const leave=()=>{near.delete(key);if(A.obj===sim.ego||B?.obj===sim.ego)sim.onPlayerSeparate?.(key)}
      if(!list.includes(A)||B&&!list.includes(B)){leave();continue}
      const current=t=>({...t,x:t.obj.s,y:t.obj.offset,a:t.obj.roadMotion?.angle??(t.obj===sim.ego?t.obj.yaw-heading(t.obj.s):(t.obj.opposite?Math.PI:0)+(t.obj.bodySlip||0))})
      const g=geometry(current(A),B&&current(B),rail,0).gap
      if(g>.15||g>.025&&sim.time-time>.18)leave()
    }
    list.length=0
    return changed
  }
  function settled(o,target){
    const m=o.roadMotion,rest=o.opposite?Math.PI:0
    return m&&sim.time-m.last>.45&&Math.abs(target-o.offset)<.001&&Math.abs(m.vy)<.0035
      &&Math.abs(angle(m.angle-rest))<.002&&Math.abs(m.omega)<.0035&&m.vx*(o.opposite?-1:1)>1
  }
  return {begin,drive,finish,settled}
}
