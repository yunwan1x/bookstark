import {clamp} from './aero.js'
import {aisle,doorZ,businessRows} from './walk.js'
import {bridgeY} from './boarding.js'

// Initial distances in metres from the shops. Fill the rearmost row first.
const queue=[35.2,25.6,19.7,14.43,10.15,7.29,3.1]
const scanPoint=17.56
export const seats=queue.map((_,i)=>({
  x:[1,2,4].includes(i)?-.39:-1.855,
  row:businessRows[queue.length-i-1]
}))
export const passengerCount=queue.length
const intoTurn=80+doorZ-1
const across=intoTurn+Math.PI/2
const turnIn=across+11-aisle-.8
const through=turnIn+Math.PI*.4
const threshold=across+11-3.06
const ease=t=>t*t*(3-2*t)
const smooth=(t,min,max)=>ease(clamp((t-min)/(max-min),0,1))
const pace=1.19

function progress(i,seconds){
  const start=queue[i],t=seconds*pace
  const check=Math.max(0,scanPoint-start)
  return start+t-(check?clamp(t-check,0,1.25+.28*(i%3)):0)
}
export const boardingCount=(seconds=0)=>queue.filter((_,i)=>progress(i,seconds)>=threshold).length

function path(d,i){
  // The line narrows at the reader, bridge turn and L1 sill.
  if(d<intoTurn){
    const lane=.38+.095*Math.sin(i*2.9+d*.18)
    const start=1.25*Math.sin(i*3.71+.2)*(1-smooth(d,5,13))
    const toReader=smooth(d,13.6,scanPoint)*(1-smooth(d,scanPoint,21.6))
    const offset=lane*(1-smooth(d,44,intoTurn))+(1.07-lane)*toReader
    return [-12+start+offset,d-80]
  }
  if(d<across)return [-11-Math.cos(d-intoTurn),doorZ-1+Math.sin(d-intoTurn)]
  if(d<turnIn)return [-11+d-across,doorZ]
  if(d<through){
    const theta=(d-turnIn)/.8
    return [-aisle-.8+.8*Math.sin(theta),doorZ+.8-.8*Math.cos(theta)]
  }
  return [-aisle,doorZ+.8+d-through]
}

export function passengerPose(i,seconds=0){
  const {x:seat,row}=seats[i]
  const contact=seconds*pace-(scanPoint-queue[i])
  const scan=queue[i]>scanPoint?0:smooth(contact,-.49,.33)*(1-smooth(contact,.89,1.42))
  const stop=through+row-.95-(doorZ+.8)
  const s=progress(i,seconds),distance=Math.min(stop,s)
  const [u,v]=path(distance,i),[fx,fz]=path(distance+.06,i),[bx,bz]=path(distance-.06,i)
  const turn=smooth(s,stop-.32,stop+1.63)
  const step=smooth(s,stop,stop+1.17),sit=smooth(s,stop+1.2,stop+2.53)
  const x=u+(seat-u)*step,z=v+.21*step+.45*sit
  const speed=(progress(i,seconds+.15)-progress(i,seconds-.15))/(.3*pace)
  const angle=Math.atan2(fx-bx,fz-bz)+turn*Math.PI*(seat<-1?-1:1)
  const blend=clamp(speed,0,1)*(1-.78*step)*(1-sit)
  const phase=(distance+.7*step)*Math.PI*2/(1.38+.047*(i%3))
  return {x,z,y:bridgeY(z),angle,phase,blend,sit,step,row,seat,scan,through:s>=threshold,
    open:smooth(distance,across+4,across+8),zone:'bridge',time:seconds+3.38*i}
}

// Keep the lens and subject inside the straight ramp, away from the
// corner and the narrow L1 threshold. The pilot stays where they stood.
export function trackingView(time,distance=4.35){
  for(let i=0;i<passengerCount;i++){
    const p=passengerPose(i,time)
    if(p.z< -53.8||p.z> -33.6||p.x> -10.8)continue
    const z=p.z+clamp(distance*.47,1.08,3.1),x=-12.54
    return {zone:'bridge',x,z,yaw:Math.atan2(p.x-x,z-p.z),height:bridgeY(z),first:true,
      pitch:-.21,phase:0,blend:0,subject:i}
  }
  return null
}
