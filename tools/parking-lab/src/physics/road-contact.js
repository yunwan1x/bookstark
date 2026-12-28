import {crown,roadFeatures} from '../scenes/free/road-features.js'
import {weatherFor,sheltered} from '../scenes/free/weather.js'
import {roadWater} from '../scenes/free/road-water.js'

const clamp=x=>Math.min(1,Math.max(0,x))
const noRoofs={express:{sites:[]}}
export const roadUnder=(layout,p)=>layout.net?.nearest?.(p.x,p.z,p.y)

// Training envelope, not a tyre test. Water lowers peak tyre force most
// at speed. Light pedal demands and parking creep below that peak keep
// their calibration. The same limit feeds drive, brakes and lateral force.
export function setRoadGrip(s,layout,profile,dry,info){
  const weather=layout.session?.weather
  const film=weather&&weather!=='clear'?weatherFor(weather).film:0
  let wet=0,water=0
  if(film&&info&&!sheltered(layout.net?.express?layout.net:noRoofs,s.pose,info)){
    water=roadWater(info,weather)
    wet=film
  }
  const u=clamp((Math.abs(s.v)-2)/20),speed=u*u*(3-2*u)
  s.roadWet=wet
  profile.grip=dry*(1-wet*(.155+.215*speed)-water*(weather==='storm'?.151:.084)*speed)
}

// A tyre touches a short strip, not a mathematical point. Feather steel
// and saw-cut edges over the contact patch. A circular cover has no hard
// corners; crossing the edge with one tyre produces only a partial load.
function elevation(f,x,d){
  const edge=f.w/2-Math.abs(x)
  if(edge<=-.08||Math.abs(d)>f.l/2+.09)return 0
  if(f.kind==='cover')return f.h*clamp((.47-Math.hypot(x,d))/.16)
  if(f.kind==='hump')return f.h*clamp(edge*11/f.w)*crown(d*2/f.l)
  return f.h*clamp((edge+.08)/.16)*clamp((f.l/2+.09-Math.abs(d))/.18)
}
const impact={grate:.52,hump:1,joint:.68,cover:.62,patch:.29}

// Driver position and contact sweep stay on the surveyed grade. Find
// actual patches under each contact, including when turning or backing
// across a seam. Binary search skips remote furniture on long city roads.
function contacts(p,car,info,ds){
  const list=roadFeatures(info.road)
  const reach=car.l*.5+3.5
  let a=0,z=list.length
  while(a<z){
    const m=(a+z)>>1
    if(list[m].s<info.s-reach)a=m+1
    else z=m
  }
  if(a===list.length||list[a].s>info.s+reach)return
  const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw),grade=Math.cos(p.gradeAngle||0)
  const rear=car.rear-car.l/2,track=car.track??car.w-.25
  const hubs=car.heavy?2*car.axles.length:4
  let sample
  for(let j=a;j<list.length&&list[j].s<=info.s+reach;j++){
    const f=list[j],dx=p.x-f.p.x,dz=p.z-f.p.z
    const across=dx*f.cos+dz*f.sin,along=dx*f.sin-dz*f.cos
    const c=cs*f.cos+sn*f.sin,t=sn*f.cos-cs*f.sin
    for(let i=0;i<hubs;i++){
      const row=i>>1,dual=car.heavy&&row>=car.steering
      const side=(i%2-.5)*(dual||!car.heavy&&i>=2?car.rearTrack??track:track)
      const axle=(car.heavy?-car.axles[row]:rear+(i<2?car.wb:0))*grade
      const x=across+side*c+axle*t,d=along+axle*c-side*t
      // A twin pair runs on one hub. A raised edge under either tyre
      // moves both. On a diagonal crossing the patches are offset in s.
      const y=dual?Math.max(elevation(f,x-.153*c,d+.153*t),elevation(f,x+.153*c,d-.153*t)):elevation(f,x,d)
      // At 160 km/h the 120 Hz step can span an entire 26 cm joint.
      // Sample half a step back for spring/strike integration, but keep
      // each visible hub at its actual end-of-step height.
      const xmid=x-.5*ds*t,dmid=d-.5*ds*c
      const mid=Math.abs(ds)<=.135?y:dual?Math.max(elevation(f,xmid-.153*c,dmid+.153*t),
        elevation(f,xmid+.153*c,dmid-.153*t)):elevation(f,xmid,dmid)
      if(!(y||mid))continue
      sample??={tyres:Array(hubs).fill(0),load:Array(hubs).fill(0),mask:0,kinds:[]}
      sample.tyres[i]=Math.max(sample.tyres[i],y)
      sample.load[i]=Math.max(sample.load[i],mid)
      if(Math.max(y,mid)>f.h*.12){
        sample.mask|=1<<row
        sample.kinds[row]=f.kind
      }
    }
  }
  return sample
}

// Quarter-car base excitation, integrated by implicit midpoint. Store
// transformed velocity (body speed minus damping * road height) to avoid
// numerically differentiating a narrow metal strip. Resolve four supports
// to one plane for the body, plates, mirrors and driver's eye. Unsprung
// hub travel and the physical driving reference remain independent.
export function settleRoad(s,car,info,dt,speed=0){
  const last=s.roadRide
  if(dt&&speed===0&&!last?.active)return
  const ds=speed*dt
  const input=info?.road?.pose&&contacts(s.pose,car,info,ds)
  const offsets=s.pose.hubOffsets
  if(!input&&!last&&!offsets)return
  const tyres=input?.tyres||Array(car.heavy?2*car.axles.length:4).fill(0),mask=input?.mask||0
  const z=[],v=[]
  const w=car.heavy?7.6-1.1*(s.payloadFraction||0):car.id==='citybus'?7.4:car.suv?8.6:9.7,damping=1.06*w
  const h=dt/2,denom=1+damping*h+w*w*h*h
  let active=false
  for(let i=0;i<tyres.length;i++){
    // Add articulation over a crest without a false impact event.
    const offset=offsets?.[i]||0
    tyres[i]+=offset
    const y=tyres[i],prev=last?.tyres[i]||0
    // Integrate contact height through the substep. In particular a
    // motorway joint must not appear wider at a lower display rate.
    const mid=(input?.load[i]||0)+.5*(offset+(last?.offsets?.[i]||0))
    const base=Math.abs(ds)>.135?(prev+4*mid+y)/6:.5*(prev+y)
    const x=last?.z[i]||0,u=last?.v[i]||0
    const rate=(u+damping*base+h*w*w*(base-x))/denom
    const level=x+dt*rate,next=2*(rate-damping*base)-u
    if(!dt||Math.abs(level-y)<.00002&&Math.abs(next+damping*y)<.0002){
      z.push(y);v.push(-damping*y)
    }else{
      active=true;z.push(level);v.push(next)
    }
  }
  if(!active&&!input&&!offsets){
    delete s.roadRide
    return
  }
  const front=(z[0]+z[1])/2,rear=(z[2]+z[3])/2
  let pitch=(front-rear)/car.wb,heave=rear+pitch*(car.l/2-car.rear)
  const track=car.track??car.w-.25
  let bank=.5*((z[1]-z[0])/track+(z[3]-z[2])/(car.rearTrack??track))
  if(tyres.length>4){
    // Fit a common plane to all axles. Regress on the actual lever arms
    // so the two unequal axle spacings are reflected in pitch and heave.
    let sum=0,y=0,xx=0,xy=0,side=0
    const n=car.axles.length
    for(let i=0;i<n;i++){
      const x=-car.axles[i],h=.5*(z[2*i]+z[2*i+1])
      sum+=x;y+=h;xx+=x*x;xy+=x*h
      side+=(z[2*i+1]-z[2*i])/(i<car.steering?track:car.rearTrack)
    }
    pitch=(n*xy-sum*y)/(n*xx-sum*sum)
    heave=(y-sum*pitch)/n
    bank=side/n
  }
  s.roadRide={tyres,mask,z,v,pitch,heave,bank,active,offsets}
  const hits=mask&~(last?.mask||0)
  if(hits&&Math.abs(speed)>.12){
    const kind=input.kinds[31-Math.clz32(hits&-hits)]
    s.roadHit=(s.roadHit||0)+1
    s.roadKind=kind
    s.roadImpact=impact[kind]*Math.min(1,Math.sqrt(Math.abs(speed)/(kind==='hump'?4:10)))
  }
}
