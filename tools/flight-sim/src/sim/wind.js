import {clamp,knots} from './aero.js'

// The selected increment is the wind difference from the field to 300 m.
// The cubic has zero slope at both boundaries. Never change inertial speed.
export function layerWind(layer,height,direction=0){
  const u=clamp(height/300,0,1),mix=u*u*(3-2*u)
  const head=layer.head+layer.delta*mix,cross=layer.cross+(layer.crossDelta||0)*mix
  const c=Math.cos(direction),s=Math.sin(direction)
  return {head:head*c+cross*s,cross:cross*c-head*s}
}
export function sampleWind(a,direction=0){
  if(!a.windLayer)return
  const flow=layerWind(a.windLayer,a.h,direction)
  const g=a.gust?(a.gustSample=gustField(a)):null
  a.wind=flow.head+(g?.head??0)
  a.crosswind=flow.cross+(g?.cross??0)
}

// Surface observations remain tied to the local runway on both fields.
export function surfaceWind(a){
  return {head:a.windLayer?.head??a.route?.wind??a.wind??0,
    cross:a.windLayer?.cross??a.route?.crosswind??a.crosswind??0}
}
export function coneProfile(a){
  const {head,cross}=surfaceWind(a)
  const speed=Math.hypot(head,cross)
  const fill=clamp(speed/(15/knots),0,1)
  const rings=[]
  let y=0,z=0
  for(let i=0;i<=25;i++){
    const t=i/25
    const slope=(1-fill*fill)*1.53*(1-Math.exp(-7*t))
    if(i){y-=.15*Math.sin(slope);z+=.15*Math.cos(slope)}
    rings.push({y,z,slope,opening:1-.74*(1-fill)*Math.min(1,2*t),radius:.45-.255*t})
  }
  return {yaw:Math.atan2(cross,head),rings}
}

// Wind in the cloud layer, in runway axes and in geographic axes.
// Remove only the missing part of the shear increment at low altitude.
export function cloudWind(a){
  const {head:z,cross:x}=a.windLayer?layerWind(a.windLayer,300,a.route?.windAngle):{head:a.wind,cross:a.crosswind}
  const b=a.region.bearing*Math.PI/180
  return {x,z,east:x*Math.cos(b)-z*Math.sin(b),north:-x*Math.sin(b)-z*Math.cos(b)}
}

// Repeatable low-level training field, fixed in runway coordinates.
// Raised-cosine packets advect through the approach. Return to calm
// at the surface and above the layer. No frame-dependent random input.
export function gustField(a){
  if(!a.gust||a.h<=0||a.h>=1500)return {head:0,cross:0,up:0,gradient:0}
  const fade=x=>x*x*(3-2*x)
  const strength=a.gust*fade(Math.min(1,a.h/65,(1500-a.h)/500))
  const phase=(a.s+.31*a.x+8*a.time)*2*Math.PI/610
  const wave=(a.s-.23*a.x+5*a.time)*2*Math.PI/287
  const packet=(1-Math.cos(phase))*.5
  const up=strength*packet*(.25*Math.sin(wave)+.11*Math.sin(phase))
  // Spatial derivative normal to the fuselage, used by wing loading.
  const ds=-Math.sin(a.yaw),dx=Math.cos(a.yaw)
  const dp=(ds+.31*dx)*2*Math.PI/610,dw=(ds-.23*dx)*2*Math.PI/287
  const gradient=strength*(.5*Math.sin(phase)*dp*(.25*Math.sin(wave)+.11*Math.sin(phase))+
    packet*(.25*Math.cos(wave)*dw+.11*Math.cos(phase)*dp))
  return {head:strength*packet,cross:strength*.48*Math.sin(phase)*Math.cos(wave),up,gradient}
}

// Resolve wind-from in the local magnetic frame. "to" is the transport
// direction relative to a chart whose top points down the runway.
export function windVector(head,cross,magnetic){
  const speed=Math.round(Math.hypot(head,cross)*knots)
  const angle=Math.atan2(-cross,head)
  const bearing=(Math.round(magnetic+angle*180/Math.PI)+360)%360||360
  return {speed,to:angle+Math.PI,label:speed?String(bearing).padStart(3,'0')+'°/'+speed:'CALM'}
}
export function windProfile(a){
  const layer=a.windLayer??{...surfaceWind(a),delta:0}
  return [0,150,300].map(height=>{
    const {head,cross}=layerWind(layer,height)
    return {height,head,cross,...windVector(head,cross,a.region.magnetic)}
  })
}
export function aircraftWind(a){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  return {head:a.wind*c-a.crosswind*s,cross:a.wind*s+a.crosswind*c}
}
