import {seats} from './passengers.js'
import {upperBusiness,upperCoach,upperSeats} from './a380-cabin.js'
import {upperRows,premiumRows,economyRows,seatColumns} from './walk.js'
import {seatHeight} from './seat-motion.js'
import {cabinLight,emergencyOn} from './cabin.js'
import {clamp} from './aero.js'

// Same models and stature as the seven assigned passengers at the gate.
export const party=[[1,.884],[2,.947],[4,.86],[3,.976],[6,.895],[5,.933],[8,.913]]
export const riders=seats.map(({x,row},i)=>({x,row,z:row-.29,party:true,id:party[i][0],scale:party[i][1]}))
// A small seated sample, separate from the boarding counter. Use actual
// seat columns, avoiding the two window viewpoints and the exit corridors.
for(const [row,column,id,scale] of [
  [premiumRows[0],-3,6,.9],[premiumRows[0],2,2,.92],
  [premiumRows[1],-2,3,.9],[premiumRows[2],4,5,.87],[premiumRows[3],-3,1,.92],
  [economyRows[1],-2,8,.87],[economyRows[3],3,4,.88],[economyRows[5],-4,6,.89],
  [economyRows[9],2,2,.88],[economyRows[10],-3,5,.88],[economyRows[11],-1,3,.87],
  [economyRows[12],-3,1,.89],[economyRows[13],2,6,.89],[economyRows[15],4,4,.88],
  [economyRows[17],-2,8,.86]
]){
  const x=Math.sign(column)*seatColumns(row)[Math.abs(column)-1]
  riders.push({x,z:row-.17,row,id,scale,party:false})
}

// Rows and columns refer to the existing airline layouts. Keep the
// aisles and crossovers free on both aircraft.
function upperList(wide,layout){
  return layout.map(([rowIndex,column,id,scale])=>{
    const row=wide?(rowIndex<upperBusiness.length?upperBusiness[rowIndex]:upperCoach[rowIndex-upperBusiness.length]):upperRows[rowIndex]
    const x=Math.sign(column)*(wide?upperSeats(row):[1.154-.444,1.154+.444])[Math.abs(column)-1]
    return {x,row,z:row-(wide?.17:.29),id,scale,upper:true,compact:wide}
  })
}
export const upperPassengers={
  b748:upperList(false,[
    [0,1,1,.914],[1,-2,5,.91],[2,1,2,.92],[3,-1,4,.89],[4,2,3,.94],
    [5,1,8,.9],[6,-2,1,.91],[7,2,6,.885]
  ]),
  a380:upperList(true,[
    [0,-2,5,.893],[1,-3,2,.92],[1,1,4,.88],[2,-1,6,.9],[3,2,3,.935],
    [4,-2,5,.91],[5,3,8,.895],[6,1,1,.925],
    [7,-3,4,.87],[9,2,2,.91],[12,-2,3,.89],[15,4,1,.9],
    [17,-1,6,.86],[21,3,5,.88],[24,-4,8,.89],[27,2,4,.875],[30,-2,1,.88]
  ])
}
export function occupiedUpper(model,x,row){
  return upperPassengers[model].some(s=>s.row===row&&Math.abs(s.x-x)<.001)
}


export function riderMotion(a,z,id){
  const m=a.seatMotion,down=-seatHeight(m,z)
  const response=.87+.044*(id%6)
  const remaining=a.system.cabin.remaining
  const attention=clamp(Math.min(remaining,(12-remaining-.08*(id%5))*2),0,1)
  return {
    lean:clamp(response*(m.forward*2.8+down*1.6),-.045,.19),
    tilt:clamp(m.right*response*2.2,-.077,.077),
    dip:clamp(down*response,-.012,.042),
    alert:attention*attention*(3-2*attention)
  }
}

export function riderLight(a,z,daylight,upper=false){
  // Match the two smooth boundaries used by the liner and window shaders.
  let level
  if(upper)level=cabinLight(a,3)
  else if(z<=-10.9)level=cabinLight(a,0)
  else if(z>=5)level=cabinLight(a,2)
  else if(z>=-9.1&&z<=3)level=cabinLight(a,1)
  else{
    const i=z<0?0:1,t=i?(z-3)/2:(z+10.9)/1.8
    const from=cabinLight(a,i)
    level=from+(cabinLight(a,i+1)-from)*t*t*(3-2*t)
  }
  return .085+.23*daylight+.53*level+(emergencyOn(a)?.085:0)
}
