import {clamp} from './aero.js'
import {rad} from './regions.js'
import {earthRadius as R,direct,inverse,localToGeo} from './globe.js'

export const worldFov=49
export const halfWidth=Math.tan(worldFov*rad/2)
export const maxRange=80000000
export const smooth=(low,high,x)=>{
  const t=clamp((x-low)/(high-low),0,1)
  return t*t*(3-2*t)
}

// Fit the limb, not just the equator. Leave space around it for the HUD.
export function globeRange(aspect){
  const tangent=halfWidth*Math.min(1,Math.max(.22,aspect))*(aspect<.85?.70:.78)
  return Math.min(maxRange,R*(Math.sqrt(1+1/tangent**2)-1))
}

// Columns of a right-handed east / up / south basis in Earth-centred space.
export function tangentBasis(lat,lon){
  const u=lon*rad,v=lat*rad,c=Math.cos(u),s=Math.sin(u),a=Math.cos(v),b=Math.sin(v)
  return [-s,c,0, a*c,a*s,b, b*c,b*s,-a]
}
export function sunVector({lat,lon},period){
  // The simulator uses a fixed lighting preset. Anchor it at the aircraft
  // once, never at the point the viewer is moving over.
  const declination=12
  const horizon=Math.acos(-Math.tan(lat*rad)*Math.tan(declination*rad))/rad
  const offset=period==='night'?133:period==='sunset'?horizon:47
  return tangentBasis(declination,lon-(Number.isFinite(offset)?offset:90)).slice(3,6)
}

export function orbitPose(state){
  const {region:r,x,s,range,yaw,dip}=state
  const fix=state.fix||localToGeo(r,x,s)
  const nearField=Math.hypot(x,s-r.threshold)
  const local=Math.min(nearField,Math.hypot(x-state.plane.x,s-state.plane.s))
  const remote=smooth(10000,17500,local)
  const mix=Math.max(remote,smooth(10200,25500,range))
  // Tilt to nadir as the viewer leaves the atmosphere. Preserve the
  // original elevation angle so reversing the wheel retraces the same path.
  const tilt=smooth(6400,280000,range)
  const angle=dip+(Math.PI/2-dip)*Math.max(tilt,remote*.62)
  return {fix,angle,mix,remote,heading:((yaw/rad+r.bearing)%360+360)%360}
}

// Cursor ray in east / north / up, intersecting the spherical surface.
// Coordinates are in framebuffer fractions with an upper-left origin.
export function surfacePoint(pose,u,v,aspect){
  const {dip,heading,range,fix}=pose
  const x=(2*u-1)*aspect*halfWidth,y=(1-2*v)*halfWidth
  const c=Math.cos(dip),s=Math.sin(dip)
  const cameraNorth=-c*range,alt=s*range+(pose.focusHeight||0)
  const north=c+y*s,up=-s+y*c
  const b=cameraNorth*north+(R+alt)*up
  const d=cameraNorth**2+alt*(2*R+alt),q=1+x*x+y*y
  const disc=b*b-d*q
  if(disc<0||b>=0)return null
  const t=d/(-b+Math.sqrt(disc)),across=x*t,ahead=cameraNorth+north*t
  const angle=Math.atan2(Math.hypot(across,ahead),R+alt+t*up)
  return direct(fix.lat,fix.lon,heading+Math.atan2(across,ahead)/rad,angle*R)
}

// Project in the tangent frame at the target. Backside tests use the
// sum of the two horizon angles, including the aircraft's own altitude.
export function globePin(pose,point,aspect){
  const {region,fix,dip,heading,range}=pose
  const p=localToGeo(region,point.x,point.s)
  const {distance,bearing}=inverse(fix.lat,fix.lon,p.lat,p.lon)
  const r=R+Math.max(0,point.y+region.elevation),angle=distance/R
  const flat=r*Math.sin(angle),bearingDelta=(bearing-heading)*rad
  const right=flat*Math.sin(bearingDelta),ahead=flat*Math.cos(bearingDelta)
  const vertical=r*Math.cos(angle)
  const c=Math.cos(dip),s=Math.sin(dip),cy=R+pose.focusHeight+range*s
  const d=range*c,eye=Math.hypot(cy,d)
  const limit=Math.acos(Math.min(1,R/eye))+Math.acos(R/r)
  if((vertical*cy-d*ahead)/(eye*r)<Math.cos(limit)-1e-10)return null
  const height=vertical-cy
  const depth=(ahead+d)*c-height*s
  if(depth<1)return null
  return {u:.5+right/(2*halfWidth*aspect*depth),v:.5-((ahead+d)*s+height*c)/(2*halfWidth*depth),depth}
}
