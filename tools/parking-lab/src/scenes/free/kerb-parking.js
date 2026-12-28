import {clearStop} from './wheel-stop.js'
import {roadsideFleet} from '../../vehicles/road-fleet.js'
import {mirrorWidth} from '../../physics/footprint.js'
import {trafficModel,trafficPaint} from '../highway/highway-sim.js'

const hash=v=>{const f=Math.sin(v*123.572)*43533;return f-Math.floor(f)}
const models=[...new Set(roadsideFleet)]
// The two neighbours of the parallel-parking exercise determine the room
// to swing the nose out. Preserve the original weighted draw as cars arrive.
const teachingModels=roadsideFleet.slice(0,10)
const demand={shops:.69,mall:.68,campus:.64,home:.62,village:.57,river:.49,quay:.44}

export const refreshBay=(slot,seed,epoch)=>hash(seed+epoch*41+slot.s*1.97)<(slot.demand??.57)

function placeAlongKerb(slot,car,seed){
  // Independent triangular errors favour small corrections, with a few
  // larger ones. Both directions have the pavement on the driver's right.
  const error=i=>hash(seed+i)+hash(seed+i+.47)-1
  const offset=error(3),half=car.w/2+mirrorWidth
  const mark=slot.road.pose(slot.s+Math.sign(offset)*slot.side*slot.l/2,slot.side*(slot.road.width+slot.w)/2)
  const sin=Math.sin(slot.yaw),cos=Math.cos(slot.yaw)
  // Reserve the kerb's 8 cm inside lip and room for the bend. A long
  // saloon has less freedom to turn than a short hatchback in this gap.
  const bend=Math.abs((mark.x-slot.x)*cos+(mark.z-slot.z)*sin)
  const slack=Math.max(0,slot.w/2-half-Math.max(.10,.08+bend))
  const angle=error(1)*Math.min(.043,2*slack/car.l)
  const right=(slack-car.l*.5*Math.abs(Math.sin(angle)))*(.21+.79*error(2))
  car.x+=right*cos
  car.z+=right*sin
  car.yaw+=angle

  // At the inside of the village bend a stripe is up to 39 cm closer
  // than half the pitch. Project the whole car on its actual normal.
  const reach=Math.abs((mark.x-car.x)*Math.sin(mark.yaw)-(mark.z-car.z)*Math.cos(mark.yaw))
  const delta=car.yaw-mark.yaw
  const extent=car.l*.5*Math.abs(Math.cos(delta))+half*Math.abs(Math.sin(delta))
  const forward=offset*Math.max(0,Math.min(.65,reach-extent-.27))
  car.x+=forward*sin
  car.z-=forward*cos
}

// Near cars and instanced traffic both recover their model, plate and
// paint from the numeric ID. Sample the actual available finishes once
// per space, keeping the original non-overlapping 70-ID blocks.
function chooseFinish(slot,index,seed,previous,occupied){
  const car=slot.car,start=100000+index*70
  let total=0,selected
  for(let id=start;id<start+70;id++){
    if(trafficModel(id).id!==car.id)continue
    selected??=id
    const paint=trafficPaint(id),r=paint>>16,g=paint>>8&255,b=paint&255
    const spread=Math.max(r,g,b)-Math.min(r,g,b)
    let weight=spread>46?.45:r+g+b>600?1.8:1
    const last=previous?.car.color
    if(last!=null){
      if(paint===last)continue
      if((r-(last>>16))**2+(g-(last>>8&255))**2+(b-(last&255))**2<48**2)weight*=.23
    }
    if(paint===occupied?.car.color)weight*=.09
    if(id%31===previous?.trafficId%31||id%31===occupied?.trafficId%31)weight*=.08
    total+=weight
    if(hash(seed+id*.391)*total<weight)selected=id
  }
  slot.trafficId=selected
  car.color=trafficPaint(selected)
}

export function parkRow(bays,first,seed){
  let previous,occupied
  const training=s=>teachingModels[Math.floor(hash(seed*.341+s*1.71)*teachingModels.length)]
  for(let i=first;i<bays.length;i++){
    const slot=bays[i],{s,road,x,y,z,yaw,gradeAngle}=slot
    // Local demand varies by district and block. Keep the occupancy
    // draw separate from the choice of vehicle and its orientation.
    if(!road.lot)slot.demand=(demand[road.id]??.58)+.16*(hash(seed*.571+Math.floor(s/32))-.5)
    slot.busy=slot.fixed||slot.doorRisk||!slot.reserved&&hash(s+seed+i)<(slot.demand??.27)
    const draw=hash(seed*.341+s*1.71)
    let model
    if(road.lot){
      let k=Math.floor(draw*roadsideFleet.length)
      while(roadsideFleet[k].id===previous?.car.id)k=(k+1)%roadsideFleet.length
      model=roadsideFleet[k]
    }else if(slot.fixed||slot.reserved)model=training(s)
    else if(slot.doorRisk)model=models.find(m=>m.id==='b17')
    else{
      const next=bays[i+1]?.doorRisk?'b17':bays[i+1]?.fixed?training(bays[i+1].s).id:null
      const pool=models.filter(m=>m.id!==previous?.car.id&&m.id!==occupied?.car.id&&m.id!==next)
      model=pool[Math.floor(draw*pool.length)]
    }
    const car=slot.car={...model,x,y,z,yaw,gradeAngle,kind:'parked'}
    if(road.lot){
      // Preserve the saved forecourt positions and head-in/reverse split.
      const along=(hash(s+seed+52)-.5)*.23
      car.x+=Math.cos(yaw)*along
      car.z+=Math.sin(yaw)*along
      car.yaw+=(hash(s*2.13+seed)<.24?Math.PI:0)+(hash(s+seed+7.31)-.5)*.058
      if(slot.stop)clearStop(car,car,0,slot.stop)
    }else if(!slot.fixed&&!slot.reserved)placeAlongKerb(slot,car,seed*.719+s*2.38+i*.53)
    chooseFinish(slot,i,seed,previous,occupied)
    previous=slot
    if(slot.busy)occupied=slot
  }
}
