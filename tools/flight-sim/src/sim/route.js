import {clamp,feet,indicatedHeight,selectedHeight,airColumn,calibratedSpeed,jet} from './aero.js'
import {rad,regions} from './regions.js'
import {direct,inverse,localToGeo,geoToLocal,earthRadius} from './globe.js'
import {wrap,approaching,armApproach,routeHeading,disconnect,unavailable} from './guidance.js'

const origin=regions.hk,destination=regions.tokyo
const total=inverse(origin.lat,origin.lon,destination.lat,destination.lon).distance
export const approachFix=localToGeo(destination,0,destination.threshold-36000)
const originVariation=origin.magnetic-origin.bearing
const destinationVariation=destination.magnetic-destination.bearing
const cruise=35000
const descentStart=280000 // distance to the approach fix, in metres
const handoff=120000
const windTurn=(destination.bearing-origin.bearing+540)%360-180
const remaining=(lat,lon)=>inverse(lat,lon,destination.lat,destination.lon).distance

export function initRoute(a){
  a.route={total,wind:a.wind,crosswind:a.crosswind,joined:false}
  groundPosition(a)
}

export function groundPosition(a){
  const {lat,lon}=localToGeo(a.region,a.x,a.s)
  updatePosition(a,lat,lon,remaining(lat,lon))
}

function updatePosition(a,lat,lon,distance){
  const r=a.route
  r.lat=lat
  r.lon=lon
  r.remaining=distance
  // Interpolate the simulator's two local magnetic variations, keeping the
  // selected and indicated headings continuous across the frame change.
  const f=clamp((total-handoff-distance)/(total-2*handoff),0,1)
  r.variation=originVariation+f*(destinationVariation-originVariation)
  const fix=inverse(lat,lon,approachFix.lat,approachFix.lon)
  r.toFix=fix.distance
  r.course=fix.bearing
  const speed=Math.hypot(a.vx,a.vs)
  // Tangent distance for a 97° turn at 25° bank, plus roll-in time.
  const lead=speed*speed/(jet.g*Math.tan(25*rad))*1.13+speed*3
  // A missed approach must clear the runway before turning back. Crossing
  // the extended centreline outbound is not another inbound capture.
  if(a.missed&&!a.clearedField){
    r.joined=false
    r.course=a.region.bearing
    return
  }
  const inbound=a.vs>25&&a.s<0&&Math.abs(a.x)<2000&&r.remaining<36000
  if(r.toFix<lead||inbound&&!a.missed)r.joined=true
  if(r.remaining>60000||!a.grounded&&a.s>destination.threshold+1200)r.joined=false
  if(r.joined)r.course=wrap(destination.bearing-Math.atan(a.x/1700)/rad)
}

// Horizontal velocity is in a tangent plane aligned with the airport's
// true bearing. Parallel transport it and the airframe to the new tangent
// plane. Only the map coordinates use an airport-centred projection.
export function flyRoute(a,dt){
  const r=a.route,old=a.region
  const bearing=old.bearing+Math.atan2(a.vx,a.vs)/rad
  const distance=Math.hypot(a.vx,a.vs)*dt*earthRadius/(earthRadius+a.h+old.elevation)
  const {lat,lon}=direct(r.lat,r.lon,bearing,distance)
  const halfLon=(lon-r.lon)*rad/2
  let turn=2*Math.atan2(Math.sin((r.lat+lat)*rad/2)*Math.sin(halfLon),
    Math.cos((r.lat-lat)*rad/2)*Math.cos(halfLon))
  const left=remaining(lat,lon)
  if(old.id===origin.id&&left<handoff){
    a.region=destination
    turn+=(old.bearing-destination.bearing)*rad
    const correction=old.elevation-destination.elevation
    a.h+=correction
    a.maxHeight+=correction
    a.ap.hold+=correction
  }
  const c=Math.cos(turn),s=Math.sin(turn)
  const vx=a.vx*c+a.vs*s
  a.vs=a.vs*c-a.vx*s
  a.vx=vx
  a.yaw=Math.atan2(Math.sin(a.yaw+turn),Math.cos(a.yaw+turn))
  const local=geoToLocal(a.region,lat,lon)
  a.x=local.x
  a.s=local.s
  updatePosition(a,lat,lon,left)
  // Blend the two runway-relative weather settings over the ocean. A
  // reference change preserves both the true wind and the airspeed.
  const t=clamp((1200000-r.remaining)/900000,0,1)
  const direction=(origin.bearing+windTurn*t*t*(3-2*t)-a.region.bearing)*rad
  if(a.windLayer){r.windAngle=direction;return}
  a.wind=r.wind*Math.cos(direction)+r.crosswind*Math.sin(direction)
  a.crosswind=r.crosswind*Math.cos(direction)-r.wind*Math.sin(direction)
}

export function routePhase(a){
  if(a.missed&&!a.clearedField)return 'climb'
  return a.route.joined||a.ap.mode==='APP'?'approach':
    a.route.toFix<descentStart?'descend':indicatedHeight(a)<cruise/feet-75?'climb':'cruise'
}

// Reconnect only inside the part of the profile the director can recover.
// Rejected requests leave the pilot's active modes and aircraft untouched.
export function resumeRoute(a){
  const r=a.route,alt=a.h+a.region.elevation
  const reason=unavailable(a)
  if(reason)return reason
  if(a.missed&&(!a.clearedField||a.ap.vertical==='GA'))return '复飞中 · 飞越跑道末端并完成爬升后再恢复'
  if(a.h<15.24||a.air.stall||Math.abs(a.bank)>35*rad||Math.abs(a.pitch)>18*rad||Math.abs(a.vh)>15)
    return '请先稳定飞行姿态和高度'
  if(r.joined&&a.s>destination.threshold-14000){
    const warning=armApproach(a,true)
    if(warning)return warning
    a.descent=3
    a.ap.speed=a.ap.vref=151
  }else{
    if(a.h<450)return '请先爬升至离地 450 米以上'
    const minimum=r.joined&&a.flaps>=19?145:165
    if(a.air.ias<minimum||a.air.ias>340||a.air.mach>.88||r.joined&&a.air.ias>220)
      return '请先稳定空速再恢复全程辅助'
    // Leave room for configuring the aircraft and capturing the glide path.
    const ceiling=r.joined?2400/feet+100+Math.max(0,-a.s-14000)*.04:
      4000/feet+200+Math.max(0,r.toFix-15000)*.05
    if(alt>ceiling)return '高度偏高 · 请先下降或拉开进近距离'
    disconnect(a,true)
    Object.assign(a.ap,{cmd:true,at:true,fd:true,track:false,path:false})
    if(!r.joined){
      a.gearTarget=0
      a.flapTarget=a.air.ias>215?0:a.air.ias>190?10:20
    }else if(a.air.ias<210)a.flapTarget=Math.max(20,a.flapTarget)
  }
  const outbound=a.region.id===origin.id&&a.s>0&&a.s<8500&&Math.abs(a.x)<1500&&a.vs>25
  a.journey.leg=r.joined?'final':outbound?'out':'enroute'
  return ''
}

// Simulated arrival via an extended centreline, with turn anticipation.
// As in the practice circuit the director controls only targets and switches.
export function navigateRoute(a,j){
  const r=a.route,p=a.ap,alt=indicatedHeight(a)
  const gs=Math.hypot(a.vx,a.vs)
  const descending=r.toFix<descentStart
  if(j.leg==='out'&&a.s>8500)j.leg='enroute'
  if(r.joined)j.leg='final'
  const final=j.leg==='final'
  p.heading=routeHeading(a,j.leg==='out'?origin.bearing-Math.atan(a.x/1200)/rad:r.course)
  p.altitude=descending?4000:cruise
  const machLimit=calibratedSpeed(airColumn(a).pressure,.83)
  p.speed=Math.round(Math.min(machLimit,alt<3050?248:305))
  p.vertical='ALT'
  p.vs=0
  if(final){
    p.altitude=2400
    p.speed=Math.round(clamp(160+(-a.s-20000)*.002,160,190))
    if(alt>p.altitude/feet+30){
      p.vertical='VS'
      p.vs=-750
    }
    if(a.s> -27000){
      a.gearTarget=1
      if(a.air.ias<183)a.flapTarget=30
    }
    if(approaching(a)&&a.gear>.999&&a.flaps>29.99){
      a.descent=3
      p.vref=151
      j.note=armApproach(a,true)
    }
    if(a.s> -6500&&p.mode!=='APP')j.note||='未能截获进近 · 请手动接管并复飞'
  }else if(!descending){
    if(a.h>135&&a.air.ias>189)a.flapTarget=a.air.ias>211?0:10
    if(alt<cruise/feet-45){
      const climb=clamp(12-alt*.00055+(a.air.ias-p.speed)*.12,3,12)
      p.vertical='VS'
      p.vs=Math.round(climb*feet*60)
    }
  }else{
    if(r.toFix<110000)p.speed=Math.round(clamp(245+(r.toFix-80000)*.002,245,305))
    if(r.toFix<53000)p.speed=Math.round(clamp(195+(r.toFix-18000)/700,195,245))
    if(r.toFix<42000&&a.air.ias<233)a.flapTarget=10
    if(r.toFix<19000&&a.air.ias<209)a.flapTarget=20
    if(alt>4000/feet+35){
      const slope=(cruise-4000)/feet/(descentStart-30000)
      const path=4000/feet+Math.max(0,r.toFix-30000)*slope
      const descent=clamp(gs*slope+(alt-path)*.04,.5,11.5)
      p.vertical='VS'
      p.vs=-Math.round(descent*feet*60)
    }
  }
  p.hold=selectedHeight(a)
}
