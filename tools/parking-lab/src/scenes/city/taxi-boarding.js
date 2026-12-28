import {rise,edge} from './route.js'

// The side labels and car share the hinged panel. Keep one detailed
// passenger and one taxi until the door has latched, even in the mirror.
export const doorRange=48
export const bay=6240,taxiOffset=3.51
export const hingeX=.82,hingeZ=.168,closedAt=4.94
// Same hinge and angle as taxi-door.js. Free driving uses either side of
// the car for the roadside door and taxi stop encounters.
export function placeRearDoor(leaf,car,side,angle){
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const x=side*(hingeX+leaf.l*.5*Math.sin(angle)),z=hingeZ+leaf.l*.5*Math.cos(angle)
  leaf.x=car.x+c*x-s*z
  leaf.z=car.z+s*x+c*z
  leaf.yaw=car.yaw-side*angle
  leaf.y=car.y
  return leaf
}
export const taxiAngle=age=>1.055*(rise(1.57,2.46,age)-rise(4.09,closedAt,age))

// Keep the actual parking time for the turn signal. The passenger, door
// and fare display share a clock that stops while the doorway is occupied.
export const boardingAge=q=>q.starts.taxiStop==null?0:Math.max(0,q.t-q.starts.taxiStop-(q.taxiDelay||0))
export function boardingBlocked(person){
  const x=person.l-taxiOffset,z=bay-person.s
  // The rear leaf reaches almost a metre from its hinge. Include the
  // driver's standing radius and the passenger's approach from the kerb.
  const swing=x>.5&&z>-.19&&Math.hypot(x-hingeX,z-hingeZ)<1.36
  return swing||z>.52&&z<1.97&&x>.55&&x<3.08
}

// Coordinates relative to the right rear door. +X is the pavement and +Z
// is the boot. Stay behind the door's arc until the latch has cleared.
export function taxiBoarding(age){
  const approach=rise(.28,1.54,age),step=rise(2.24,3.14,age)
  const sit=rise(2.95,3.76,age),inward=rise(3.23,4.06,age)
  const x=2.55-1.37*approach-.123*step-.626*inward
  const z=1.408-.16*approach-.418*step-.037*inward
  const turn=rise(1.54,2.14,age),pivot=rise(2.53,3.43,age)
  const yaw=-2.19+.64*rise(.12,.64,age)+1.23*turn+1.4*pivot-1.08*rise(3.6,4.21,age)
  const s=bay-z,offset=taxiOffset+x
  const ground=.003+.154*rise(edge(s)-.15,edge(s)+.15,offset)+.147*inward
  // Both shoes start on the road. Lift the inner shoe first, cross the
  // 30 cm sill, then rest on the raised floor without lifting the head.
  const shoes=age>3.23?{
    road:.003-ground,
    left:.349*rise(3.41,3.71,age)-.103*rise(3.87,4.07,age),
    right:.349*rise(3.59,3.86,age)-.103*rise(4.04,4.24,age)
  }:null
  const walk=rise(.2,.53,age)-rise(1.24,1.62,age)+rise(2.16,2.49,age)-rise(3,3.41,age)
  const duck=.269*(rise(1.08,1.53,age)-rise(1.96,2.41,age))+
    .66*(rise(2.91,3.34,age)-rise(3.72,4.24,age))
  const grasp=rise(1.03,1.56,age)-rise(1.91,2.48,age)
  const pull=rise(3.55,4.11,age)-rise(4.51,4.9,age)
  let handle
  if(grasp||pull){
    const a=taxiAngle(age),cos=Math.cos(a),sin=Math.sin(a)
    const side=pull?-.133:.056,rear=pull?.46:.729
    const dx=hingeX+cos*side+sin*rear-x,dz=hingeZ+cos*rear-sin*side-z
    const c=Math.cos(yaw),d=Math.sin(yaw),size=.94
    handle={x:-(dx*c+dz*d)/size,y:((pull?.75:.857)-ground)/size,z:(dx*d-dz*c)/size,
      weight:grasp+pull}
  }
  return {s,x:offset,h:ground,yaw,walk,options:{model:'kenji',scale:.94,phase:1.31*approach+.52*step,
    sit,seatHeight:.298,duck,handle,shoes,priority:age>0?doorRange:10,range:age>0?doorRange+2:28}}
}
