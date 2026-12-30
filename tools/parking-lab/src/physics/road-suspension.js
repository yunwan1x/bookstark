// Four unsprung hubs and one sprung body. The four body displacements
// have three degrees of freedom: (right-left)/track must be identical at
// both axles. The constraint force has zero heave, pitch and roll moment.
const gravity=9.80665
const buffer=50e6 // N/m², progressive jounce stop, training estimate

// A road profile is independent of the grade, brake and steering loads
// already applied by passengerRide. A wheel in the air cannot pull down.
export function roadLoads(support,p,{tyres,hubs}){
  for(let i=0;i<4;i++){
    const dy=tyres[i]-hubs[i]
    support.delta[i]+=dy
    support.force[i]=Math.max(0,support.force[i]+dy*(i<2?p.frontK:p.rearK))
  }
}

function corner(p,s,car,last,i,y,base){
  const front=i<2,side=i%2-.5
  const mass=.5*p.mass*(front?p.front:1-p.front)
  const mu=Math.min(p.hub,mass*.3),ms=mass-mu
  const kt=front?p.frontK:p.rearK,ks=ms*p.ride*p.ride
  const track=front?car.track:car.rearTrack??car.track
  const c=side*(front?2:-2)*car.track/track
  const lever=car.rear-car.l*.5+(front?car.wb:0)
  // Include the remaining travel under body roll and braking. Subtract
  // the buffer's flat-road reaction to avoid counting weight transfer twice.
  const offset=-lever*(s.pitchMotion||0)-side*track*(s.rollMotion||0)-
    (s.support?.delta[i]||0)-(front?p.frontStop:p.rearStop)
  return {y,base,c,ms,mu,kt,ks,damping:1.06*ms*p.ride,offset,
    x:last?.z[i]||0,v:last?.v[i]||0,u:last?.hubs[i]||0,w:last?.rates[i]||0,
    load:s.support?.force[i]??mass*gravity}
}

// Implicit midpoint for suspension and tyre together. Each corner is a
// two-by-two solve, plus its response to a unit constraint impulse.
// Linearise the stop at the previous estimate of mid-step compression.
function response(q,h){
  const {x,u,v,w,ms,mu,kt,ks,damping,base,load,c,offset}=q
  const slope=2*buffer*q.bump
  const b=h*(damping+h*(ks+slope)),a=ms+b
  const bias=buffer*(q.bump*q.bump-Math.max(0,offset)**2)
  const spring=ks*(u-x)+bias+slope*(u-x+offset-q.bump)
  const road=q.free?-load:kt*(base-u)
  const d=mu+b+(q.free?0:h*h*kt)
  const body=ms*v+h*spring,hub=mu*w+h*(road-spring)
  const inv=1/(a*d-b*b)
  q.vm=(body*d+b*hub)*inv
  q.wm=(hub*a+b*body)*inv
  q.dv=c*d*inv
  q.dw=c*b*inv
}

function advance(corners,dt){
  const h=dt/2
  for(const q of corners){
    q.bump=Math.max(0,q.u-q.x+q.offset+h*(q.w-q.v))
    q.free=q.kt*(q.base-q.u-h*q.w)<-q.load
  }
  for(let pass=0;pass<8;pass++){
    let speed=0,compliance=0
    for(const q of corners){
      response(q,h)
      speed+=q.c*q.vm
      compliance+=q.c*q.dv
    }
    const impulse=-speed/compliance
    let solved=true
    for(const q of corners){
      q.vm+=q.dv*impulse
      q.wm+=q.dw*impulse
      const bump=Math.max(0,q.u-q.x+q.offset+h*(q.wm-q.vm))
      const free=q.kt*(q.base-q.u-h*q.wm)<-q.load
      if(free!==q.free||Math.abs(q.bump-bump)>1e-7)solved=false
      q.bump=bump;q.free=free
    }
    if(solved)break
  }
  for(const q of corners){
    q.x+=dt*q.vm;q.v=2*q.vm-q.v
    q.u+=dt*q.wm;q.w=2*q.wm-q.w
  }
}

export function roadSuspension(p,s,car,last,tyres,base,dt){
  const corners=tyres.map((y,i)=>corner(p,s,car,last,i,y,base[i]))
  if(dt)advance(corners,dt)
  // Static diagonal load on uneven ground. The suspension and tyre are
  // two springs in series. Snap all four corners together so a resting
  // car neither rocks nor loses the extra compression on the high side.
  let twist=0,compliance=0
  for(const q of corners){
    twist+=q.c*q.y
    compliance+=q.c*q.c*(1/q.ks+1/q.kt)
  }
  let active=false
  for(const q of corners){
    const load=q.c*twist/compliance
    q.restU=q.y-load/q.kt
    q.restX=q.restU-load/q.ks
    if(dt&&(Math.abs(q.x-q.restX)>.00002||Math.abs(q.u-q.restU)>.00002||
       Math.abs(q.v)>.0002||Math.abs(q.w)>.0002))active=true
  }
  return {active,z:corners.map(q=>active?q.x:q.restX),v:corners.map(q=>active?q.v:0),
    hubs:corners.map(q=>active?q.u:q.restU),rates:corners.map(q=>active?q.w:0)}
}
