import {roadAttitude} from './highway-route.js'
import {blend} from './highway-junction.js'
import {stakeSize} from '../../vehicles/heavy-spec.js'

// G205 training plaza. Islands 0..4 separate opposing traffic, 4..7
// border the three passenger lanes. A closed lane buffers the freight side.
export const islands=[11.5,18,24.5,31,37.5,44,50.5,57,63.5,70,78]
export const booths=islands.slice(1).map((x,i)=>(islands[i]+x)/2)
export const channels=booths.slice(4,7)
export const apron=d=>blend((275-Math.abs(d))/187)
export const fan=(d,x)=>7.5+(x-7.5)*apron(d)
export const nose=22.25
export const limitLine=-3.2
export const cones=[-1,1].flatMap(side=>Array.from({length:9},(_,i)=>{
  const d=side*(51+i*4.7)
  return {x:fan(d,44),d,w:.46,l:.46,h:.806}
}))
export function tollEdge(d,x){
  return fan(d,x===islands[4]?channels[0]:channels[2])+(x===islands[4]?-3.25:3.25)
}

export const medianEnd=nose+150
export const medianStations=Array.from({length:(medianEnd-nose)/2},(_,i)=>nose+2*i)
// The footprint of every two-metre panel follows the actual curve.
export const medians=[-1,1].flatMap(side=>[islands[4],islands[7]].flatMap(x=>
  medianStations.map(a=>{
    const u=tollEdge(a,x),v=tollEdge(a+2,x)
    return {x:(u+v)*.5,d:side*(a+1),angle:Math.atan((v-u)*.5*side),w:.666,l:Math.hypot(2,v-u),h:2.6}
  })))
// A short passenger queue and a weigh-in lane share the freight apron.
// Each cycle accelerates through an open arm, then brakes into the next
// stop. Other streams run through separate islands in the reverse direction.
// Recycle cars only beyond the ends of the full-width approach.
export function tollTraffic(model,truck,light=false){
  const vehicles=[],arms=[]
  function lane(index,count,offset,seconds,heavy=false){
    const reverse=index<4,dir=reverse?-1:1
    const period=seconds*count
    // Leave clearance between a departing vehicle and the next braking
    // one, including the two overlapping acceleration curves.
    const wait=seconds-(heavy?6.85:4.51)
    // The staging area is screened from the passenger lane. Reserve the
    // last metres on both ends exclusively for recycling; even a long
    // vehicle must be completely hidden before its instance is reused.
    const span=174,speed=2*span/(period-wait-2.7)
    const sweep=.5*speed*2.7
    const length=speed*(period-wait-2.7)
    const rows=[]
    for(let j=0;j<count;j++){
      const id=14000+index*20+j,car=heavy?(j%3===1?stakeSize:truck):model(id)
      const obj={id,l:car.l,w:car.w,h:car.h,type:heavy?'truck':'car',opposite:reverse,
        heavy:car.heavy,plazaLane:index,detailRange:21,travel:0,signal:0}
      rows.push(obj)
      vehicles.push(obj)
    }
    return (network,station,origin,time)=>{
      let open=0
      for(const [j,obj] of rows.entries()){
        const total=time+offset+j*seconds,cycle=Math.floor(total/period)
        const t=total-cycle*period,elapsed=t-wait
        // Rest at the window, accelerate for 2.7 s and cruise. Negative
        // distance is on the approach side of the cyclic origin.
        const leaving=Math.min(1,Math.max(0,elapsed/2.7)),back=period-t
        const slowing=Math.min(1,back/2.7)
        const along=elapsed<2.7?sweep*leaving**2:
          back<2.7?-sweep*slowing**2:
          speed*(elapsed-1.35)<span+obj.l/2-limitLine?speed*(elapsed-1.35):speed*(1.35-back)
        const d=dir*(along-obj.l/2+limitLine),x=fan(d,booths[index])
        const p=network.pose(station+d,x,origin)
        // Use the derivatives of the same quintic as the lane edges.
        // The reverse stream follows the curve with opposite steering.
        const r=Math.abs(d)
        const u=Math.min(1,Math.max(0,(275-r)/187)),q=u*(1-u)
        const width=booths[index]-7.5
        const slope=-Math.sign(d)*width*30*q*q/187
        const rate=width*60*q*(1-2*u)/(187*187)
        const stretch=Math.sqrt(1+slope*slope)
        const angle=Math.atan(slope)
        obj.visibility=1-blend((r-141)/21)
        obj.detailRange=21*(1-blend((r-112)/26))
        Object.assign(obj,p,{offset:x,s:station+d,yaw:p.yaw+angle+(reverse?Math.PI:0),
          steerCurve:dir*rate/(stretch**3),turnTravel:angle,
          brake:elapsed<0||back<2.7,v:speed*leaving*slowing*stretch,
          travel:along+length*(cycle+(along<0?1:0))})
        roadAttitude(obj,p)
        // The loop behind the arm must clear the tail, including a lorry.
        if(elapsed>=-1.25&&along<obj.l+11)open=Math.max(open,
          Math.min(1,elapsed+1.25,(obj.l+11-along)/speed))
      }
      arms[index]=open
    }
  }
  // Keep all four independent lanes in a lighter, longer-dwell cycle
  // for the shared city scene. Never remove a visible vehicle in motion.
  const queues=light?
    [lane(1,4,4.1,18,true),lane(2,5,2.4,13),lane(8,5,5,13.7),lane(9,4,8.6,19,true)]:
    [lane(1,8,4.1,12,true),lane(2,9,2.4,7.9),lane(8,8,5,9.4),lane(9,8,8.6,12.5,true)]
  return {vehicles,arms,update(network,s,origin,t){for(const update of queues)update(network,s,origin,t)}}
}
