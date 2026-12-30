import {sideOf} from '../sim/taxiways.js'

// Representative local stations on the two wing, fin and stabilizer lofts.
// The fuselage axis points towards -z. Mirroring nonzero x gives both tips.
export const silhouette=[
  [[0,0,-38.2],[0,2.1,38.2],[0,13.9,36.2],[14,3.2,36],[34.3,5,16.6]],
  [[0,0,-36.4],[0,3.2,36.4],[0,18.6,34.1],[15.2,4.8,35.8],[39.9,6,17.9]]
]
export const runwayViews={
  side:{orbit:2.509,tilt:-.036,radius:222,fov:10.55,z:7.9},
  tail:{orbit:.095,tilt:-.088,radius:111,fov:24,z:0}
}

// The departure queue on B is on the non-terminal side of each field.
// Pick a side on entering the view only. During a flight the orbit must
// follow the pilot's drag, even across a change of destination.
export function runwayOrbit(view,region){
  return runwayViews[view].orbit*(view==='side'&&region?sideOf(region):1)
}

// On a short landscape display the two toolbar rows above the aircraft
// take more space than the readout below it. Shift the optical centre
// consistently, including when a card appears or is dismissed. The lens,
// magnification, position on the airfield and direction of travel stay put.
export function sidelineOffset(width,height){
  if(width<=height)return 0
  return Math.max(0,Math.min(.08*height,(416-height)*.27))
}

// The camera tracks the aircraft. Measure ground travel across its sensor,
// not airspeed (a stationary jet in a headwind should stay still). The
// 1/125 s shutter and 810-line reference are photographic approximations.
export function runwaySmear(camera,a,focus){
  const {x,y,z,w}=camera.quaternion
  const across=(1-2*(y*y+z*z))*a.vx+2*(x*y+w*z)*a.vh-2*(x*z-w*y)*a.vs
  const focal=405/Math.tan(camera.fov*Math.PI/360)
  return Math.min(22,Math.abs(across)*focal/(125*Math.max(1,focus)))
}

// Preserve the photographer's position beside the strip. Backing up by
// 1/aspect puts a portrait camera behind the taxi queue and even inside
// the terminal. For a wider shot change the lens instead. Size the default
// frame against the *reference* pose so the lens does not pump with pitch,
// a strut compressing, or a pan. Deliberate zoom-ins still fill the frame.
export function runwayLens(view,aspect,radius,wide){
  const ref=runwayViews[view],side=view==='side'
  const scale=side?1:1/Math.min(1,Math.max(.39,aspect/1.58))
  const distance=side?Math.min(ref.radius,radius):radius*scale
  const sine=Math.sin(ref.orbit),cosine=Math.cos(ref.orbit)
  let height=Math.tan(ref.fov*Math.PI/360)
  const focus=side?2.26:wide?6.32:4.16
  for(const [x,y,z] of silhouette[+wide]){
    for(let sign=x?-1:1;sign<=1;sign+=2){
      const across=sign*x*cosine-(z-ref.z)*sine
      const along=sign*x*sine+(z-ref.z)*cosine
      const up=(y-focus)*Math.cos(ref.tilt)-along*Math.sin(ref.tilt)
      const depth=ref.radius*scale-along*Math.cos(ref.tilt)-(y-focus)*Math.sin(ref.tilt)
      // The approach guidance strip is above the fin, even in landscape.
      height=Math.max(height,Math.abs(across)/(.93*aspect*depth),up/(.65*depth))
    }
  }
  return {distance,fov:Math.atan(height*radius*scale/distance)*360/Math.PI}
}

// The bottom corner of a low orbit can already be underneath the runway at
// the nominal 9 m near plane. Calculate the furthest safe plane along the
// camera's local -Z, retaining depth precision for coplanar paint. Project
// both horizontal and vertical extents onto world up (row 2 of R(q)).
export function pavementNear(camera,preferred){
  const {x,y,z,w}=camera.quaternion
  const upX=2*(x*y+w*z),upY=1-2*(x*x+z*z),upZ=2*(y*z-w*x)
  const down=upZ+Math.tan(camera.fov*Math.PI/360)*(Math.abs(upY)+camera.aspect*Math.abs(upX))
  return down<=0?preferred:Math.min(preferred,Math.max(.12,(camera.position.y-.13)/down))
}
