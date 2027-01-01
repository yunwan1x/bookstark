import {clamp} from './aero.js'
import {stepWipers} from './wipers.js'
import {stepClimate} from './glass-climate.js'
import {feedTracks} from './rain-supply.js'

// Single low-level shower for the offline wet-night scenario. Heights
// above the reference airfield are authored weather, not a freezing level.
export function rainExposure(a){
  if(!a?.wet)return 0
  const x=clamp((a.h-1200)/2400,0,1)
  return 1-x*x*(3-2*x)
}

// Residual liquid on the outside pane. Wiper coverage is local to each
// blade and applied separately by the renderer. No ice accretion model.
export function stepGlass(a,dt){
  const s=a.system,d=s.instruments,exposure=rainExposure(a)
  stepClimate(a,exposure,dt)
  const current=d.rainFilm??exposure
  if(!exposure&&!current)d.rainFilm=0
  else{
    const q=Math.max(0,a.air?.q??0)
    const drain=.13+.54*q/(q+2200)+(s.bus&&d.windowHeat?.14:0)
    const rate=exposure>current?1.35:drain
    d.rainFilm=current+(exposure-current)*(-Math.expm1(-rate*dt))
    // Apply the cockpit's visibility threshold to the exterior view too.
    // Clear old sweep history only once the remaining film is gone.
    if(dt>0&&!exposure&&d.rainFilm<=.001)d.rainFilm=0
  }
  feedTracks(d,dt,exposure,current)
  // The remaining film drains even when the incident supply is zero.
  // Neither dry glass nor a hidden cockpit disconnects the motor circuit.
  stepWipers(a,dt,exposure)
}

// Positive when the airflow carries water towards the right seat.
export function glassDrift(a){
  const lateral=(a.crosswind-a.vx)*Math.cos(a.yaw)+(a.vs+a.wind)*Math.sin(a.yaw)
  return 90*Math.tanh(lateral/10)/Math.sqrt(1+a.air.q/3200)
}

// Training shower. Exponential-squared fog reaches 5% transmission
// at 4 km in the low layer. Preserve a denser local fog if present.
export const showerRange=4000
export function rainHaze(base,a,h){
  if(!a.wet)return base
  const amount=rainExposure({wet:true,h})
  return Math.hypot(base*Math.sqrt(1-amount),Math.max(base,Math.sqrt(-Math.log(.05))/showerRange)*Math.sqrt(amount))
}
