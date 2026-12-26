import {clamp, jet} from './aero.js'
import {rad} from './regions.js'

// Local coordinates follow the model. Positive x is starboard, positive z aft.
export const trucks=[[-5.5,1.12],[-1.92,4.19],[5.5,1.12],[1.92,4.19],[0,-27]]
export const wheelRadius=nose=>nose?.635:.6604
export const countLinks=r=>r.id==='hk'?9:7
export function linkAt(r,i,sign){
  const n=countLinks(r)
  return 77+i*(r.length-154)/(n-1)+(i>0&&i<n-1?Math.sin(i*4.7+sign*2.8)*42:0)
}
export function onPavement(r,x,s){
  const d=Math.abs(x)
  if(d<=r.width/2)return s>=0&&s<=r.length
  if(s<44.5||s>r.length-44.5)return false
  if(d>133&&Math.sign(x)!==(r.id==='hk'?-1:1))return false
  if(d>=154)return d<=193&&s>58.5&&s<r.length-58.5
  if(d>=99&&d<=133)return true
  const width=d>133?16:16+Math.max(0,(61-d)*32/31,(d-87)*23/12)
  const i=clamp(Math.round((s-77)/(r.length-154)*(countLinks(r)-1)),0,countLinks(r)-1)
  return Math.abs(s-linkAt(r,i,Math.sign(x)))<=width
}

// The simulation origin is close to the centre of mass. A wheel can be
// outside the strip while this origin is still over its centre portion.
export function boundary(a,landing=false){
  const r=a.region, sy=Math.sin(a.yaw),cy=Math.cos(a.yaw)
  const taxi=!landing&&a.ground.taxi&&Math.hypot(a.vs,a.vx)<18
  for(const [x,z] of trucks){
    if(!x&&!a.ground.nose)continue
    const half=x?.8617:.7112
    for(const dx of [-half,half])for(const dz of x?[-.718,.718]:[0]){
      const station=a.s-(z+dz)*cy-(x+dx)*sy
      const across=a.x+(x+dx)*cy-(z+dz)*sy
      if(taxi&&onPavement(r,across,station))continue
      if(station>r.length)return landing?'越过跑道末端':'冲出跑道末端'
      if(station<0)return landing?'未到跑道即接地':'驶离道面'
      if(landing&&station<r.threshold)return '接地过早'
      if(Math.abs(across)>r.width/2)return landing?'偏出跑道接地':taxi?'驶离道面':'滑出跑道侧边'
    }
  }
  return ''
}

// Geometry used by both the bogie renderer and wheel dynamics. At full
// extension h is clearance of the lowest main truck above the surface.
export function groundState(a){
  return {nose:a.grounded,taxi:!!a.cold,compression:a.grounded?.18:0,compressionRate:0,
    loads:[],spin:[0,0,0,0,0],angle:[0,0,0,0,0],steer:0,grip:0,peak:0,rejected:false,
    noseTime:null,rebounds:0,guide:false,sequence:false}
}
export function suspension(a){
  const g=a.ground,sp=Math.sin(a.pitch),cp=Math.cos(a.pitch),sb=Math.sin(a.bank),cb=Math.cos(a.bank)
  const up=cp*cb
  const offsets=trucks.map(([x,z])=>{
    const radius=wheelRadius(!x)
    return radius+(5.5-radius)*up+x*sb*cp+z*sp
  })
  const lowest=Math.max(...offsets)
  const height=5.5+a.h+(.18-g.compression)*a.gear+clamp(1-a.h/8,0,1)*(lowest-5.5)
  const extension=offsets.map(base=>clamp((height-base)/Math.max(.2,up),-.36,.18))
  return {height,extension}
}

export function wheels(a,dt){
  const g=a.ground
  // Damped strut response to changing lift plus the touchdown impulse.
  const load=a.grounded?clamp(1-a.air.fh/(a.mass*jet.g),0,1.4):0
  g.compressionRate+=(165*(.18*load-g.compression)-19*g.compressionRate)*dt
  g.compression=clamp(g.compression+g.compressionRate*dt,0,.33)
  const {extension}=suspension(a)
  const forces=extension.map((ext,i)=>a.grounded?Math.max(0,.18-ext)*(i===4?.52:1):0)
  const sum=forces.reduce((total,n)=>total+n,0)
  g.loads=forces.map(n=>sum?n/sum*load:0)
  g.nose=g.loads[4]>.002
  if(g.nose&&a.touch&&g.noseTime===null)g.noseTime=a.time
  const speed=Math.hypot(a.vs,a.vx)
  for(let i=0;i<5;i++){
    const radius=wheelRadius(i===4)
    const rolling=g.loads[i]>.0001
    const target=rolling?Math.max(0,speed-trucks[i][0]*a.yawRate)/radius:0
    const change=rolling?(i===4?370:415):a.gearTarget?1.8:65
    g.spin[i]+=clamp(target-g.spin[i],-change*dt,change*dt)
    g.angle[i]=(g.angle[i]+g.spin[i]*dt)%(Math.PI*2)
  }
}

// Resolve tyre forces before integrating position. Combined lateral grip
// and braking are bounded by a single contact patch budget.
export function friction(a,dt){
  const g=a.ground, cos=Math.cos(a.yaw),sin=Math.sin(a.yaw)
  const normal=Math.max(0,jet.g-a.air.fh/a.mass)
  const longitudinal=a.vs*cos+a.vx*sin,lateral=a.vx*cos-a.vs*sin
  // Static grip at rest differs from the available energy dissipation
  // on a moving, water-covered tyre.
  const locked=a.system.parking&&Math.hypot(a.vs,a.vx)<.55
  const limit=normal*(locked?(a.wet?.42:.61):a.wet?.325:.52)
  const corner=clamp(lateral/dt,-limit,limit)
  const remaining=Math.sqrt(Math.max(0,limit*limit-corner*corner))
  const roll=.016*normal
  const brake=Math.min(remaining,locked?limit:(a.wet?.225:.385)*normal*a.system.brake)
  const speed=Math.max(0,longitudinal-(roll+brake)*dt)
  const slip=lateral-corner*dt
  g.grip=limit?Math.hypot(corner,Math.min(Math.abs(longitudinal)/dt,brake))/limit:0
  a.vs=speed*cos-slip*sin
  a.vx=speed*sin+slip*cos
  if(Math.hypot(speed,slip)<1e-5)a.yawRate=0
}

export function steering(a,input,dt){
  const g=a.ground
  const speed=Math.hypot(a.vs,a.vx),pedal=input.rudder||0
  const tiller=clamp((input.turn||0)+pedal,-1,1)
  const angle=tiller*rad*(4+61/(1+(speed/8)**3))
  g.steer+=clamp((g.nose?angle:0)-g.steer,-.7*dt,.7*dt)
  const aero=clamp(a.air.q/3200,0,1)*(.045*pedal+.02*(input.turn||0))
  return clamp(speed*Math.tan(g.steer)/31.4+aero,-.3,.3)
}

export function takeoffSpeeds(a){
  // Reference speeds for this model only. These are not dispatch data.
  const vr=Math.round(155*Math.sqrt(a.mass/318000)*(1+.005*(20-a.flaps)))
  return {v1:vr-(a.wet?14:8),vr,v2:vr+10}
}
export function departureWarning(a){
  if(!a.system.bus)return '电源断开'
  if(a.system.parking)return '驻车制动未解除'
  if(a.system.idle.some(v=>v<.99))return '等待四台发动机稳定'
  if(a.system.hyd<.6)return '液压低'
  if(a.gear<.999||a.flaps<9.95||a.flaps>20.05||Math.abs(a.flaps-a.flapTarget)>.05)return '检查起落架和起飞襟翼'
  if(a.system.reversePower||a.system.spoiler>.01)return '等待反推和扰流板收起'
  if(Math.abs(a.x)>rampLimit||Math.cos(a.yaw)<.985)return '尚未对准跑道'
  if(a.region.length-a.s<1100)return '剩余跑道不足'
  return ''
}
const rampLimit=12

// Optional A1 steering assistance. Track the centreline on a tangent arc,
// then settle on 07R. It sends the same steering, thrust and brake inputs
// as manual taxi. A pilot input cancels it immediately.
export function taxiGuide(a,input){
  const g=a.ground,s=a.system
  if(!g.guide)return input
  if(!a.grounded||s.parking||input.turn||input.rudder||input.power||input.brake||
    input.throttle!=null||s.manualBrake||s.hyd<.5||!s.bus){
    g.guide=false
    return input
  }
  const speed=Math.hypot(a.vs,a.vx)
  const dx=a.x+55,ds=a.s-77
  let course=Math.PI/2,curve=0
  if(ds>=55){
    course=-Math.atan2(a.x,18)
  }else if(dx>=-1){
    const error=Math.hypot(dx,55-ds)-55
    course=Math.atan2(55-ds,dx)-Math.atan2(error,18)
    curve=-1/55
  }
  const limit=(4+61/(1+(speed/8)**3))*rad
  const turn=clamp(Math.atan(31.4*(curve+(course-a.yaw)/11))/limit,-1,1)
  const stop=a.s>192
  const throttle=stop?0:clamp(.117+.122*(5-speed),0,.33)
  if(stop&&speed<.1){
    s.parking=true
    g.guide=false
    g.taxi=false
  }
  return {turn,throttle,brake:stop,taxiBrake:stop,auto:true}
}
