import {clampPitch} from '../camera/eye-pose.js'
// Inspection and enlarged mirrors share one aperture. The inset margin is
// applied to both dimensions equally, so it cannot stretch the reflection.
export const feedAspects=[179/118,276/65,179/118,600/330,264/330]
export function feedRect(index,aspect,margin=0){
  const a=feedAspects[index],w=Math.min(1,a/aspect)*(1-2*margin),h=w*aspect/a
  return {x:(1-w)/2,y:(1-h)/2,w,h}
}
// Sizes are framebuffer pixels, not CSS pixels. Allocate only for the
// glass, excluding the border and letterbox. Never undersample a small
// mirror relative to the normal cockpit feed.
export function mirrorPixels(index,width=0,height=0,margin=0){
  const min=index===1?[720,170]:[408,268]
  if(!width||!height)return min
  const rect=feedRect(index,width/height,margin)
  return [Math.max(min[0],Math.ceil(width*rect.w-1e-8)),
          Math.max(min[1],Math.ceil(height*rect.h-1e-8))]
}
// Both sizes of the mirror share this rounded aperture, including the
// blocked corners. The GLSL implementation is in render.js.
export function feedInside(index,u,v){
  if(index>=3)return u>=0&&u<=1&&v>=0&&v<=1
  return (2*u-1)**4+(2*v-1)**4<=1
}

// Before 4.9 the bonnet compensation was evaluated at the selected FOV.
export const axisFov=96
const offset=fov=>Math.atan(.084*Math.tan(fov*Math.PI/360))
const windshield=look=>Math.max(0,Math.cos(look))**4
const referenceOffset=offset(axisFov)
// Raise the fixed neutral sight line by about 1.3 degrees. Keep the
// user's head rotation and the real eye position independent of this.
export const horizonLift=cfg=>cfg.levelPitch?.022:0

// Direct landmarks store the camera ray scaled to half the screen width.
// Reproject old rays by the difference in pitch without mutating the save.
// A mirror landmark stores UV on the glass and needs no rotation.
export function landmarkFrame({frame,driver,axisFov:recorded=driver.fov,lift=0}){
  if(frame.i>=0)return frame
  const delta=(offset(recorded)-referenceOffset+horizonLift(driver)-lift)*windshield(driver.look||0)
  if(!delta)return frame
  const t=2*Math.tan(driver.fov*Math.PI/360),s=Math.sin(delta),c=Math.cos(delta)
  const depth=c-t*frame.v*s
  const u=.5+(frame.u-.5)/depth,v=(frame.v*c+s/t)/depth
  return depth>0&&u>=0&&u<=1?{i:-1,u,v}:null
}

// Anchor the bonnet below the visible road, allowing clearance for trim.
// At other headings blend smoothly towards a level view of the side windows.
export function driverPitch(car,eye,cfg){
  // Use the same neutral compensation for both eyes. A fixed reference
  // pitch lets the driver inspect the actual vertical parallax of a seat move.
  const moving=cfg.neck||cfg.eyeSide||cfg.binocular
  const y=cfg.levelPitch?car.eye:moving?car.eye+(cfg.height??0)/100:eye.y
  const z=cfg.levelPitch?-.08:moving?-.08-(cfg.seat??0)/100:eye.z
  const hood=Math.atan2(y-car.h*.56,car.l/2+z)
  // Hold the 96° reference optical axis when zooming or resizing.
  const base=.095+(hood+referenceOffset-horizonLift(cfg)-.095)*windshield(cfg.look)
  // The camera convention is down-positive. A positive user adjustment
  // looks up relative to the neutral angle for the current heading.
  return base-clampPitch(cfg.headPitch)
}
// Fit the driver's complete optical viewport inside the inspection panel.
// Width and height are framebuffer pixels, with the origin at bottom left.
export function previewRect([x,y,width,height],aspect){
  const w=Math.max(1,Math.round(Math.min(width,height*aspect)))
  const h=Math.max(1,Math.round(Math.min(height,width/aspect)))
  return [x+Math.floor((width-w)/2),y+Math.floor((height-h)/2),w,h]
}
