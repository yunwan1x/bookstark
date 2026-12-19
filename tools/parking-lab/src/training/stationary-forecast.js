// Cache only the distance of the advisory 8 m sweep. Never consulted by
// real movement, collision response, clearance, radar or visibility tests.
import {sweep,forecastContactAt} from '../physics/motor.js'
import {curvature,angles} from '../physics/physics.js'
import {wheelLoad} from '../physics/tire-load.js'
import {tireWidth,tireRadius} from '../physics/footprint.js'
import {obstacleContour} from '../physics/vehicle-outline.js'

export function canReuseForecast(s,layout,cfg,ctx){
  return ctx.quietForecast===true&&ctx.s===s&&ctx.standard===layout&&!ctx.renderer.flat&&
    !ctx.film&&!ctx.panelType&&!ctx.locked&&!cfg.exam&&!cfg.quiz&&!cfg.unassisted&&
    !cfg.showroom&&!cfg.measure&&!cfg.sensorCapture&&!cfg.cockpitMedia&&!cfg.kerb&&
    cfg.view===0&&cfg.expand===-1&&!layout.highway&&!layout.outdoor&&!layout.props?.length&&!s.prop&&
    (s.gear==='D'||s.gear==='R')&&s.v===0&&s.hold===true&&!s.hit&&!s.rigid&&!s.contact&&
    !s.returnMotion&&s.targetReached!==false&&Number.isFinite(s.wheel)&&s.gap>.00001
}

// The precise solver reads the rectangle and possibly the convex polygon;
// identity alone is insufficient because fixtures and contour points can be
// edited in place. The parked-neighbour contour also has its own identity
// and coordinates. Compare all scalars exactly, not rounded JSON or a hash.
function shape(out,o){
  out.push(o,o.x,o.z,o.yaw,o.l,o.w,o.h,o.id,o.kind,o.wb,o.eye,o.outline)
  if(o.outline){
    if(!Array.isArray(o.outline))return false
    out.push(o.outline.length)
    for(const p of o.outline){
      if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return false
      out.push(p,p.x,p.z)
    }
  }
  return true
}
function snapshot(out,pose,layout,car,wheel,ds){
  out.length=0
  if(!Number.isFinite(pose.x)||!Number.isFinite(pose.z)||!Number.isFinite(pose.yaw)||!Array.isArray(layout.obstacles))return false
  const a=angles(car,wheel)
  out.push(layout,car,pose,pose.x,pose.z,pose.yaw,wheel,ds,layout.includeMirrors,
    car.id,car.w,car.l,car.h,car.eye,car.wb,car.rear,car.track,car.rearTrack,
    car.ratio,car.lock,car.suv,curvature(car,wheel),a.left,a.right,
    tireRadius(car),tireWidth(car),tireWidth(car,true),wheelLoad(car).hub,wheelLoad(car,true).hub,
    layout.obstacles,layout.obstacles.length,layout.pillars,layout.walls,layout.decor,layout.parked)
  for(const o of layout.obstacles){
    if(!shape(out,o))return false
    const parked=layout.parked?.includes(o)
    out.push(parked,layout.pillars?.includes(o),layout.walls?.includes(o),layout.decor?.includes(o))
    // A generated contour is also a mutable object (including its points).
    if(parked){
      const derived=obstacleContour(layout,o)
      if(derived!==o&&!shape(out,derived))return false
    }
  }
  return true
}
export function stationaryForecast(run=sweep){
  let key=[],current=[],distance=null,valid=false
  return {
    clear(){valid=false;key.length=current.length=0},
    cast(pose,layout,car,wheel,ds){
      if(!snapshot(current,pose,layout,car,wheel,ds)){
        valid=false
        return run(pose,layout,car,wheel,ds)
      }
      if(valid&&key.length===current.length&&current.every((v,i)=>Object.is(v,key[i])))
        return distance===null?null:forecastContactAt(pose,layout,car,wheel,ds,distance)
      const hit=run(pose,layout,car,wheel,ds)
      distance=hit?.distance??null
      ;[key,current]=[current,key]
      valid=true
      return hit
    }
  }
}
