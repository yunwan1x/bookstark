import {rainExposure} from './rain.js'

// The side windows do not share the windscreen heater or wipers. Integrate
// a single external flow and two water loads, even with the cabin unloaded.
// Drain rates and film speeds are visual estimates for the training shower.
export function stepCabinRain(a,dt){
  const cabin=a.system.cabin
  let film=cabin.windowWater
  if((!a.wet&&!film)||(film&&dt===0))return
  const rain=rainExposure(a)
  if(!rain&&!film)return

  // Project relative wind and gravity onto the side pane. In aircraft
  // coordinates the positive z axis runs aft on BOTH sides of the cabin.
  const forward=(a.vs+a.wind)*Math.cos(a.yaw)+(a.vx-a.crosswind)*Math.sin(a.yaw)
  const cp=Math.cos(a.pitch),sp=Math.sin(a.pitch)
  const along=forward*cp+(a.vh-(a.gustSample?.up??0))*sp
  const pressure=.5*a.air.density*along*Math.abs(along)
  const drag=pressure/(Math.abs(pressure)+620)
  const lateral=-a.air.airspeed*Math.sin(a.air.beta)
  const oblique=Math.tanh(lateral/(8+.11*Math.abs(along)))
  const load=rain*(.83-.34*Math.abs(drag))
  const left=load*(1+.2*oblique),right=load*(1-.2*oblique)
  // A flight created in rain starts with wet glass. A previously dry
  // aircraft entering a shower at a later tick starts collecting water.
  if(!film)film=cabin.windowWater={left:dt?0:left,right:dt?0:right,z:0,y:0,feedL:0,feedR:0}
  const fill=-Math.expm1(-1.1*dt)
  const drain=-Math.expm1(-(.135+.53*Math.abs(drag))*dt)
  film.left+=(left-film.left)*(left>film.left?fill:drain)
  film.right+=(right-film.right)*(right>film.right?fill:drain)
  if(!rain&&Math.max(film.left,film.right)<.0005){
    delete cabin.windowWater
    return
  }
  // Only incident rain replenishes pinned beads. Existing water can
  // keep running off the window long after this supply has stopped.
  film.feedL+=left*dt
  film.feedR+=right*dt
  film.vz=.018*sp+.216*drag
  film.vy=-.018*cp*Math.cos(a.bank)+.17*Math.abs(drag)*Math.sin(a.air.alpha)
  film.z+=film.vz*dt
  film.y+=film.vy*dt
}
