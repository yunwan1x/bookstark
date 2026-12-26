import {checkBay,chargers,coaches,rows,entrance,boards} from './service-plan.js'
import {gardens} from './service-garden.js'
import {serviceHall} from './service-hall.js'
import {charging} from './service-charge.js'
import {forecourt} from './service-fuel.js'
import {serviceMeters} from './service-meters.js'
import {serviceGraphics} from './service-graphics.js'
import {trafficModel,freightSize} from './highway-sim.js'
import {serviceFleet} from './service-plan.js'

const white=0xeeeada,slate=0x293943,ink=0x18242a,yellow=0xffb823
export function serviceCourt(tools,shared){
  const {box,line,arrow,board,sign,lamp,materials}=tools
  materials.leaf=shared.foliage
  serviceGraphics(tools)
  serviceMeters(tools)
  if(tools.site.fuelOnly){tools.parked=[];forecourt(tools);return}
  tools.parked=serviceFleet(0,trafficModel,freightSize)
  for(const d of [-129,-76,-35,41,79,131])lamp(9.81,d,1)
  for(const d of [-58,-24,31,62])arrow(32.17,d)
  for(const d of [-104,-77,74,98])arrow(37.5,d)
  for(const args of boards)board(...args)
  // Passenger parking and the diagonally striped long bays along the
  // motorway. A clear approach aisle separates them from the pull-in.
  for(const d of rows){
    line(23.34,d-1.75,28.91,d-1.75)
    line(23.34,d-1.75,23.34,d+1.75)
    if(d===7||d===42||d===-17.5)line(23.34,d+1.75,28.91,d+1.75)
    for(const k of [-1,1])box(23.93,.067,d+k*.848,.186,.134,.548,ink)
  }
  for(const d of coaches){
    for(const k of [-1,1])line(12.28+k*2.274,d-6.516,17.84+k*2.274,d+6.516,.151)
    line(10.006,d-6.516,14.554,d-6.516,.14)
    line(15.566,d+6.516,20.114,d+6.516,.14)
  }
  for(let i=0;i<11;i++){
    const d=-99+i*3.5
    line(52.8,d,58.7,d)
    if(i%2===1)box(58.29,.072,d+1.75,.19,.146,2.33,ink)
  }
  line(58.7,-99,58.7,-64)
  for(let d=-76;d<75;d+=6)line(34.462,d,34.462,d+3,.132)
  for(const dir of [-1,1]){
    line(checkBay-2,dir*5.8,checkBay+2,dir*5.8,.158,yellow)
    line(checkBay+2*dir,-5.8,checkBay+2*dir,5.8,.158,yellow)
    for(const z of [-1,1])line(checkBay+dir*2,5.8*z,checkBay+dir*1.36,5.8*z,.265,white,.02)
  }
  for(const d of [entrance,-14]){
    for(let j=0;j<21;j++)line(29.36+j*.78,d-1.554,29.36+j*.78,d+1.551,.468)
    for(let j=0;j<8;j++)line(22.93+j*.78,d-1.554,22.93+j*.78,d+1.551,.468)
  }
  // The matching hatching either side of the crossings is painted by
  // the paving shader, including when seen in a low-resolution mirror.
  for(const d of chargers)charging(tools,d)
  // Tall guide pylon with floor-level identity on the approach end.
  box(46.448,5.313,-57,2.666,10.648,1.074,slate)
  box(46.448,10.725,-57,2.833,.368,1.113,0xddd6ba)
  for(const [k,id] of [2,3,4,6,27].entries())sign(id,46.448,9.45-k*1.7,-57.556,2.453,1.63)
  gardens(tools)
  serviceHall(tools,shared)
  forecourt(tools)
}
