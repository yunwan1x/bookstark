import {clamp,local} from './vehicle.js'

// A straight ramp with a circular vertical curve. +Z is down the ramp.
// The two tangent points of a tyre run on a line and a circle offset
// outwards by the loaded radius. Solve for the front axle at a fixed
// Euclidean wheelbase, instead of tilting the car by the local grade.
export function convexCrest(car,gradient,radius){
  const r=car.radius,R=radius+r,alpha=Math.atan(gradient)
  const sn=Math.sin(alpha),cs=Math.cos(alpha),end=radius*sn
  const rise=radius*(1-cs),base=R*alpha
  function height(z){
    if(z<=0)return 0
    if(z>=end)return -rise-gradient*(z-end)
    return Math.sqrt(radius*radius-z*z)-radius
  }
  function axle(s){
    const a=clamp(s/R,0,alpha),c=Math.cos(a),b=Math.sin(a)
    const t=s-a*R,z=R*b+t*c,y=R*c-t*b-radius
    return {z,y,s,foot:[y-r*c,z-r*b]}
  }
  function mate(p){
    let d=car.wb
    for(let k=0;k<5;k++){
      const q=axle(p.s-d)
      const err=Math.hypot(p.z-q.z,p.y-q.y)-car.wb
      if(Math.abs(err)<1e-12)return q
      d-=err
    }
    return axle(p.s-d)
  }
  function vehicle(initial){
    const origin=mate(axle(initial))
    return (f,controls)=>{
      const rear=axle(initial-controls.at),front=mate(rear)
      const pitch=Math.atan2(front.y-rear.y,rear.z-front.z)
      const y=rear.y-r*Math.cos(pitch),z=rear.z-r*Math.sin(pitch)
      const spin=(front.s-origin.s)/r
      const contacts=[[-car.tf/2,...front.foot],[car.tf/2,...front.foot],
        [-car.tr/2,...rear.foot],[car.tr/2,...rear.foot]]
      return {...f,y,z,pitch,contacts,roll:[spin,spin,...f.roll.slice(2)]}
    }
  }
  // The ray may graze the bonnet and still be intercepted by the crest.
  // Minimise height above the circular arc at its tangent, including the
  // end points. Linear parts only need to be checked at their ends.
  function ahead(p,eye,slope){
    const [,y,z]=local(p,eye[0],eye[2],eye[1])
    const limit=Math.tan(Math.atan(slope)-p.pitch)
    return (target,level=height(target))=>{
      if(target>=z)return false
      const fall=(y-level)/(z-target)
      if(fall>=limit)return false
      const tangent=clamp(-radius*fall/Math.hypot(1,fall),0,end)
      const k=clamp(tangent,target,z)
      return level+(k-target)*fall>=height(k)-1e-8
    }
  }
  return {height,vehicle,ahead,gradient,radius,alpha,end,rise}
}
