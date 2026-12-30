import * as T from 'three'
import {rad} from '../sim/regions.js'

// FAA AC 150/5340-30J, table 7-2, L-880 height group 4 / ILS column.
// A fixed 3 degree training installation, not a survey of either airport.
// The baseline is measured from the landing threshold, not the pavement.
// guidance.js flies the wheels through 15.5 m. The eye is another 9–13 m
// higher on that path, including its 32.3 m lead and the approach pitch.
// The two cockpit heights straddle a nominal 26.7 m eye crossing. This
// simulator-specific setback differs from the 449 m on the 34L chart.
const height=.72
const setback=495
const offsets=[35,15,-15,-35]
const lenses=[-.162,0,.162]
const smooth=T.MathUtils.smoothstep

export function papiUnits(region){
  const bar=[]
  // VHHH 07R has bars on both sides. The 34L exercise uses a left bar.
  for(const side of region.id==='hk'?[-1,1]:[-1]){
    for(const [i,minutes] of offsets.entries()){
      bar.push({x:side*(region.width/2+15.5+9*i),s:region.threshold+setback,
        height,aim:(3+minutes/60)*rad})
    }
  }
  return bar
}

// The colour boundary is a plane across the beam, so elevation uses
// down-runway distance. Use slant range for extinction. FAA AC 150/5345-28H
// §3.2.1 specifies a 3 arcmin centre transition, 5 arcmin at the edges.
// The aperture taper and intensities are visual estimates for this renderer.
export function papiSignal(unit,eye,night,density,out){
  const along=eye.z+unit.s,across=eye.x-unit.x,up=eye.y-unit.height
  if(along<=0)return out.set(0,0,0)
  const azimuth=Math.atan2(Math.abs(across),along)
  if(azimuth>=10*rad)return out.set(0,0,0)
  const elevation=Math.atan2(up,along)
  const edge=smooth(azimuth,4*rad,10*rad)
  const halfWidth=(3+2*edge)*rad/120
  const white=smooth(elevation,unit.aim-halfWidth,unit.aim+halfWidth)
  const coverage=(1-smooth(azimuth,8*rad,10*rad))*smooth(elevation,-1.5*rad,.6*rad)*
    (1-smooth(elevation,5*rad,7.5*rad))
  const range=Math.hypot(along,across,up)
  const transmission=Math.exp(-.38*(range*density)**2)
  // Three optical channels merge into one point as their separation
  // becomes subpixel. Conserve the combined signal in the additive pass.
  const overlap=1+2*smooth(range,25,95)
  // Apparent contrast after dark adaptation, not a candela setting.
  const power=(night?1.36:1.04)*coverage*transmission/(overlap*Math.hypot(1,range/4800))
  return out.set(power,power*(.012+.933*white),power*(.004+.825*white))
}

// Keep the render callback separate from the construction arrays. Evaluate
// for every drawing camera, including the wet runway mirror.
function illuminate(lights,units,night,beams){
  const eye=new T.Vector3(),inverse=new T.Matrix4()
  lights.onBeforeRender=(_,scene,camera)=>{
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(lights.matrixWorld).invert())
    for(let i=0;i<units.length;i++)papiSignal(units[i],eye,night,scene.fog?.density??0,beams[i])
    lights.material.uniformsNeedUpdate=true
  }
}

// Use the existing fixture batch for the concrete pads, breakaway legs,
// weather hoods, aiming hardware and three recessed optical channels.
export function approachIndicators(region,posts){
  const units=papiUnits(region)
  const steel=0x909194,paint=0xe3a438,trim=0x424949,black=0x121b20
  const tilted=[]
  for(const unit of units){
    const {x,s,aim}=unit
    posts.push([x,.017,-s-.408,1.12,.052,1.48,0x838379])
    for(const [dx,dz] of [[-.218,-.125],[.218,-.125],[0,-.788]]){
      posts.push([x+dx,.073,-s+dz,.148,.06,.148,trim],
        [x+dx,.141,-s+dz,.085,.085,.085,paint],
        [x+dx,.365,-s+dz,.051,.424,.051,steel],
        [x+dx,.538,-s+dz,.098,.05,.102,trim])
    }
    const c=Math.cos(aim),t=Math.sin(aim)
    const panel=(dx,dy,dz,w,h,d,color)=>{
      tilted.push([posts.length,aim])
      posts.push([x+dx,height+dy*c+dz*t,-s+dz*c-dy*t,w,h,d,color])
    }
    panel(0,-.011,-.469,.574,.28,.89,paint)
    panel(0,-.125,-.466,.604,.047,.91,trim)
    panel(0,.135,-.394,.617,.03,1.074,steel)
    panel(0,.113,.136,.62,.035,.021,paint)
    panel(0,0,-.021,.56,.215,.022,black)
    for(const k of [-1,1]){
      panel(k*.289,.016,.046,.022,.211,.176,paint)
      panel(k*.294,-.013,-.62,.022,.119,.251,trim)
      for(let j=0;j<4;j++)panel(k*.307,-.012,-.697+.049*j,.01,.081,.017,black)
    }
    for(const dx of lenses){
      panel(dx,0,-.006,.145,.143,.016,trim)
      panel(dx,0,.002,.121,.11,.009,0x253342)
      panel(dx,.037,.008,.103,.012,.005,0x7f929c)
    }
  }
  const beams=Array.from({length:8},()=>new T.Vector3())
  return {
    beams,
    align(fixtures){
      const m=new T.Matrix4(),size=new T.Vector3()
      for(const [index,aim] of tilted){
        const [x,y,z,w,h,d]=posts[index]
        m.makeRotationX(-aim).scale(size.set(w,h,d)).setPosition(x,y,z)
        fixtures.setMatrixAt(index,m)
      }
    },
    emitters(positions,colors,powers){
      const ids=new Float32Array(powers.length+units.length*lenses.length)
      for(const [i,unit] of units.entries())for(const dx of lenses){
        ids[powers.length]=i+1
        positions.push(unit.x+dx,height,-unit.s+.012)
        colors.push(1,1,1)
        powers.push(1)
      }
      return new T.BufferAttribute(ids,1)
    },
    bind(lights,night){illuminate(lights,units,night,beams)}
  }
}
