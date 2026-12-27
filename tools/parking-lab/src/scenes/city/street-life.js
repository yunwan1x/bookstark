import {bay,closedAt,taxiBoarding,boardingAge} from './taxi-boarding.js'
import {gateRange} from './street-traffic.js'
import {edge,rise,pose} from './route.js'
import {moment} from './drive.js'
import {passengerPose} from './meeting.js'
import {parkEntrance,parkSeating,streetCart,foodPickups,streetLot,shopProps,busBench,frontageSpot,shadeSeat} from './building-plan.js'
import {compounds} from './lots.js'
import {courierParking} from './street-props.js'

const {PI,sin,atan2,abs}=Math
const pavement=.156
const gates=compounds.map(([s,side])=>{
  const site=streetLot(s,side),scale=site.width/17.32
  const spot=(u,d)=>frontageSpot(site,u*scale,site.setback+.13+d)
  return {s,side,locker:spot(6.64,-1.51),visitor:spot(-5.16,-1.6),guard:spot(-3.19,.17)}
})
const interval=(t,a,b,r=.6)=>rise(a,a+r,t)-rise(b-r,b,t)

export function doorstep(q,crowd){
  const {t,s}=q
  for(const {s:a,side,locker,visitor,guard} of gates){
    if(abs(s-a)>92)continue
    const phone=interval((t+a)%11,.2,6.3)
    crowd.add(9000+a,locker.s,locker.x,pavement,locker.yaw+side*1.55,t,0,false,.17*sin(t),null,
      {model:a===6408?'elder':a===5850?'visitor':'resident',phone})
    crowd.add(9100+a,visitor.s,visitor.x,pavement,visitor.yaw-side*1.76,t,0,false,.61*sin(t*.82+a),null,
      {model:a===6408?'kenji':'mother',phone:1-phone})
    const atGate=a===5850,approach=atGate?moment(q,'resident'):0
    const direct=atGate?interval(approach,1.2,4.4):0
    const guiding=atGate&&approach>0&&approach<6
    // The post stands on the level apron, while the waiting residents
    // are on the sloping footway in front of it.
    crowd.add(9200+a,guard.s,guard.x,.161+guard.level,guard.yaw-side*(1.97+.57*direct),t,0,direct,
      .43*sin(t*.74+a)*(1-direct),null,{model:'guard',priority:guiding?gateRange:atGate?5:1,
        range:guiding?gateRange:28})
  }
  for(const [i,{s:a,x}] of foodPickups.entries()){
    if(abs(s-a)>97)continue
    const [u,park]=courierParking(a),start=park+.8
    const v=(t+[14,5,11][i])%22
    const toShelf=interval(v,5,16.3,3.3),turn=1-rise(3.6,5,v)+rise(12.1,13.1,v)
    const phone=interval(v,0,4)+interval(v,8.7,11.3)
    const meal=interval(v,11.6,18.4,.8),reach=interval(v,7.5,13.2,1.2)
    const walk=interval(v,5,8.3)+interval(v,13,16.3)
    const yaw=atan2(x-start,a-u)*(1-reach)+PI*.5*reach+PI*turn
    const phase=Math.hypot(x-start,a-u)*(v>12?2-toShelf:toShelf)
    const glance=.58*sin(v*1.87)*(1-phone)*(1-walk)
    crowd.add(9350+i,u+(a-u)*toShelf,start+(x-start)*toShelf,pavement,yaw,t,walk,false,glance,null,
      {model:i===1?'casual':'resident',delivery:true,helmet:true,phone,meal,phase,priority:9})
  }
  if(abs(s-269)<83)crowd.add(9371,271.35,-3.92,.014,-2.4,t,0,false,.45*sin(t),null,{model:'builder',priority:5})
}

// The paving and street furniture share a level landing on the slope.
const reading=frontageSpot(parkEntrance,shadeSeat.u-.229,parkEntrance.front+shadeSeat.d+.081)
export function parkVisitors(q,crowd,models){
  if(!models||abs(q.s-parkEntrance.s)>74)return
  const t=q.t
  const {s,front}=parkEntrance
  const level=pose(s).y+.167
  if(models.cart){
    const a=s-streetCart.u-1.825
    const phone=interval(t%14,1.4,6.71,.9)
    crowd.add(9462,a,front+streetCart.d-.23,level-pose(a).y,.64,t,0,0,.47*sin(.8*t),null,
      {model:'resident',phone,nod:.26*(1-phone),priority:3})
  }
  if(models.bench){
    const a=s-parkSeating.u-.32
    crowd.add(9463,a,front+parkSeating.d+.119,level-pose(a).y,-PI/2-parkSeating.angle,t,
      0,0,.49*sin(t*.91),null,{model:'mother',sit:1,seatHeight:.451,seatOffset:.057,priority:4})
    const phone=interval(t%16,1.3,10.48,1.47)
    crowd.add(9464,reading.s,reading.x,reading.level+.167,reading.yaw-PI/2,t,
      0,0,.55*sin(t*.63)*(1-phone),null,{model:'elder',phone,sit:1,seatHeight:.451,seatOffset:.035})
  }
}

// Match the seat to the rigid pavement and chair transform on the bend.
const cafe=streetLot(18,1)
const chair=shopProps(cafe).find(item=>item.name==='chair')
export function cafeGuests(q,crowd,models){
  if(q.s>101||!models?.chair||!chair)return
  const s=cafe.s-chair.u,level=pose(cafe.s).y+.212-pose(s).y
  const t=q.t,check=interval((t+2)%18,4,13,1.5)
  crowd.add(9571,s,cafe.front+chair.d,level,-Math.PI/2-chair.angle,t,0,false,
    .42*sin(t*.72),null,{model:'visitor',sit:1,seatHeight:.424,seatOffset:.033,phone:check})
  if(models.bakes){
    const wait=interval(t%14,4,12,1.36)
    crowd.add(9572,42.21,4.416,.156,1.34+.19*wait,t,0,false,.205*sin(t*.51),
      null,{model:'elder',nod:.19*wait})
  }
}

export function schoolFamilies(q,crowd){
  if(q.s<609||q.s>848)return
  const t=q.t,wait=(t+14.8)%27
  const away=interval(wait,3,25,8),back=interval(wait,15,26.4,1)
  const walk=interval(wait,3,11,1.5)+interval(wait,17,25,1.5)
  const pause=interval(wait,10.85,15.96,.92),hello=interval(wait,12,14.3,.5)
  const u=751.3+6.8*away,x=edge(u)
  const phase=6.8*(wait>15?2-away:away)
  // The pair turn towards one another at the school gate. Follow the
  // shorter turn back so that the child doesn't pirouette on departure.
  crowd.add(9400,u,x+2.57,pavement,PI*back+2.21*pause,t,walk,false,-.32+.21*pause,null,
    {model:'mother',phase,priority:4,nod:.29*pause})
  crowd.add(9401,u-.58,x+3.34,pavement,-PI*back-.87*pause,t,walk,hello,.25*(1-pause),null,
    {model:'pupil',scale:.968,fallbackScale:.762,bag:true,phase,priority:5,nod:-.19*pause})
  crowd.add(9402,761.71,edge(762)+2.82,pavement,-2.14,t,0,false,.36*sin(t),null,{model:'kenji',phone:.9})
  const atCar=edge(726)
  const look=interval((t+.7)%9,2,6.9,1.29)
  crowd.add(9403,722.79,atCar+1.08,pavement,-1.47+.88*look,t,0,false,.27*look,null,
    {model:'visitor',priority:4,nod:.32*look})
  crowd.add(9404,723.72,atCar+.83,pavement,-1.84-1.16*look,t,0,false,-.28*look,null,
    {model:'girl',scale:.941,fallbackScale:.735,bag:true,priority:5,nod:-.31*look})
  crowd.add(9405,753.09,edge(753)+4.36,pavement,-1.36,t,0,false,.53*sin(t*.73),null,
    {model:'guard',priority:3})
}

export function busStop(q,crowd){
  if(q.s<860||q.s>1115)return
  const t=q.t
  // One traveller gets up as each service approaches.
  for(const [id,a,model,arrive] of [[0,1003.4,'elder',moment(q,'station')-.75],[1,1006.25,'mei',(q.busS-964)/5+moment(q,'arrived')]]){
    const stand=rise(0,1.23,arrive),sit=1-stand
    const phone=id?sit*(.65+.35*sin(t*.8)):0
    // Keep the shoes planted while the hips move above the ankles. Look
    // up the street with the head instead of rotating the seated rig.
    const x=busBench.x-busBench.hips-.311*stand
    const look=.15*sin(t+id*1.8)+.63*rise(-.72,.21,arrive)*(1-rise(1.9,3.7,arrive))
    crowd.add(9420+id,a,x,busBench.platform+.001,-PI/2,t,0,false,look,null,
      {model,sit,phone,seatHeight:busBench.height,seatOffset:id?.021:.035,plantFeet:true,priority:5})
  }
  const hail=rise(946,951,q.busS)*(1-rise(967,974,q.busS))
  crowd.add(9422,1000.32,9.04,.234,-2.17,t,0,hail,.26*sin(t),null,{model:'kenji',priority:4})
  crowd.add(9423,1009.7,9.24,.234,-1.31,t,0,false,.36*sin(t*.92),null,{model:'visitor',phone:.96})
  crowd.add(9424,991.53,9.32,pavement,-1.86,t,0,false,.26*sin(t),null,{model:'hiker',phone:1})
}

export function pickups(q,crowd){
  const {s,t}=q
  if(abs(s-bay)<111){
    const age=boardingAge(q)
    if(age<closedAt){
      const p=taxiBoarding(age)
      crowd.add(9440,p.s,p.x,p.h,p.yaw,t,q.taxiBlocked?0:p.walk,s>6199&&age===0,.17*sin(t)*(1-p.options.sit),null,p.options)
    }
  }
  if(abs(s-6400)>135)return
  const {s:a,x,walk,yaw,phase}=passengerPose(q)
  const wave=q.meeting&&!q.meeting.approach?0:
    rise(6350,6357,s)*(1-rise(0,.4,q.parked))*(s>6383?1:interval(t%5,0,4))
  const h=pavement*rise(edge(a)-.14,edge(a)+.17,x)+.003
  crowd.add(3,a,x,h,yaw,t,walk,wave,.12*sin(t*1.43),null,
    {model:'mei',priority:15,phase,phone:1-rise(6344,6350,s)})
}
