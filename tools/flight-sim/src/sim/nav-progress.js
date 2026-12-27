import {knots} from './aero.js'
import {rad,regions} from './regions.js'
import {inverse} from './globe.js'
import {headingText,magneticAxis} from './guidance.js'

export const clock=units=>Math.floor(units/60)+':'+String(Math.floor(units)%60).padStart(2,'0')
export function progress(a){
  const r=a.region,ds=r.threshold-a.s
  const dest=a.route?regions.tokyo:r
  const range=a.route?a.route.remaining:Math.hypot(ds,a.x)
  const angle=a.route?(inverse(a.route.lat,a.route.lon,dest.lat,dest.lon).bearing-r.bearing)*rad:Math.atan2(-a.x,ds)
  const closing=range>1?a.vs*Math.cos(angle)+a.vx*Math.sin(angle):0
  const seconds=!a.grounded&&closing>1?Math.round(range/closing):Infinity
  return {
    dest,distance:(range/1852).toFixed(1),
    speed:Math.round(Math.hypot(a.vx,a.vs)*knots),
    fuel:a.system.tank.reduce((sum,v)=>sum+v,0)/1000,
    bearing:range>1?headingText(magneticAxis(a)+angle/rad)+'°':'---',
    // Time to the runway at current closing speed. Suppress a misleading
    // time estimate while stationary, taxiing or diverging from the field.
    ete:seconds<3600?clock(seconds):seconds<360000?clock(seconds/60):'--:--',
    eteLabel:seconds<3600?'ETE M:S':'ETE H:M'
  }
}
