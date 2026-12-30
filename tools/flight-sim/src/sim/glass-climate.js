import {airColumn,atmosphere,clamp} from './aero.js'

// WMO-No. 8, vol. I, Annex 4.B. Pure-phase saturation pressure in hPa.
// Use a liquid-water dew point inside. The cold outside air may be in
// equilibrium with ice. This does not simulate ice on the airframe.
export function saturationPressure(c){
  const t=clamp(c,-45,60)
  return 6.112*Math.exp(17.62*t/(243.12+t))
}

export function dewPoint(hPa){
  const log=Math.log(clamp(hPa,.01,200)/6.112)
  return 243.12*log/(17.62-log)
}

const relax=(current,target,rate,dt)=>current+(target-current)*(-Math.expm1(-rate*dt))
const vapourRatio=(e,p)=>e/(p-e)
// e/(p-e) is a molar ratio. The prescribed steady humidity includes
// return air from the occupied cabin. Once isolated, only the two crew
// add moisture (about 110 g/h total for 24 kg of dry air).
const crew=.11/(3600*24*.622),occupied=.0042
const clamp01=v=>clamp(v,0,1)

// The outer and inner faces are coupled through the laminate. Interior
// convection and electrical film warm the glass. Rain and relative speed
// increase outside heat transfer. Frame conduction cools the clamped ends
// more quickly. Effective heat capacities, resistances and heater inputs
// are training estimates in J/(m² K), m² K/W and W/m² respectively.
function temperature(previous,inside,outside,external,capacity,flow,heat,edge,dt){
  const outer=1/((edge?.042:.072)+1/external)
  const inner=(edge?6.1:8.2)+capacity*(edge?1.2:1.8)+flow*(edge?14:26)
  const gain=(edge?495:670)*heat
  const target=(inner*inside+outer*outside+gain)/(outer+inner)
  return relax(previous,target,(outer+inner)/(edge?1240:3180),dt)
}

function condensate(current,dew,surface,flow,dt){
  // Liquid already deposited evaporates over time, even after the
  // humid air at the pane disperses. Wipers only touch the outside.
  const delta=dew-surface
  const deposit=.075*clamp(delta,0,3.8)
  const evaporation=(.013+.044*clamp(-delta,0,8))*(1+1.5*flow)
  return relax(current,deposit/(deposit+evaporation),deposit+evaporation,dt)
}

export function stepClimate(a,exposure,dt){
  if(!(dt>0))return
  const s=a.system,d=s.instruments,o=s.overhead
  const air=airColumn(a),t=air.temperature-273.15
  const flightPressure=air.pressure/100,pressure=atmosphere(o.altitude,a.qnh).pressure/100
  const temp=o.cockpitTemp,saturation=saturationPressure(temp),cold=Math.max(-65,t)
  const outside=t>=0?saturationPressure(t):6.112*Math.exp(22.46*cold/(272.62+cold))
  // A low-level shower supplies moisture. PACK air exchange, cabin
  // pressure and occupancy set water vapour content inside. The dry
  // cruising asymptote near 12–15% RH is an authored scenario.
  const humid=.56-.16*clamp01(a.h/6200)+.4*exposure
  const intake=vapourRatio(Math.min(.58*flightPressure,humid*outside),flightPressure)
  const mach=a.air?.mach||0
  const recovery=t+.84*.2*air.temperature*mach*mach-.8*exposure
  let active=0
  if(s.bus)for(const pack of o.active)if(pack)active++
  const capacity=active/o.active.length
  const dilution=1/760+(1/124-1/760)*capacity
  const source=crew+capacity*(occupied/124-crew)
  const h=7+13*exposure+1.7*Math.sqrt(Math.max(0,a.air?.q||0))
  // A new flight starts with conditioned air. A parked cold start
  // inherits an outside-soaked frame. Old saves carry only one mist value.
  const warm=!a.grounded&&s.bus&&d.windowHeat
  const g=d.glassClimate??={
    mix:Math.min(vapourRatio(saturation*.88,pressure),intake+(a.cold?0:occupied)),
    pane:a.cold?recovery:warm?27:temp+.19*(recovery-temp),
    edge:a.cold?recovery:warm?22:temp+.37*(recovery-temp),
    flow:0,heat:warm?.35:0,dew:0,humidity:0,fogCentre:d.mist||0,fogEdge:d.mist||0
  }
  // Coarse steps are accepted by replays. Limit the coupling error of
  // heat and mass transfer while leaving 120 Hz steps unsplit.
  const count=Math.ceil(dt/.25),step=dt/count
  const limit=vapourRatio(.99*saturation,pressure)
  for(let i=0;i<count;i++){
    g.mix=Math.min(limit,relax(g.mix,intake+source/dilution,dilution,step))
    const e=pressure*g.mix/(1+g.mix)
    g.humidity=e/saturation
    g.dew=dewPoint(e)
    g.flow=relax(g.flow,s.bus&&d.defog?1:0,1.9,step)
    // The switch requests heat. The thermostat limits the input without
    // toggling the switch. A loss of power still leaves a warm laminate.
    const load=s.bus&&d.windowHeat?clamp01((34-g.pane)/5):0
    g.heat=relax(g.heat,load,.55,step)
    const vent=g.flow*capacity
    const inside=temp+vent*4.6
    g.pane=temperature(g.pane,inside,recovery,h,capacity,g.flow,g.heat,false,step)
    g.edge=temperature(g.edge,inside,recovery,h,capacity,g.flow,g.heat,true,step)
    // A fan on its own recirculates existing air. The operating packs
    // supply drier air to the boundary layer beside the glass.
    const margin=vent>0?g.dew-dewPoint(e*(1-.23*vent)):0
    g.fogCentre=condensate(g.fogCentre,g.dew-margin,g.pane,g.flow,step)
    g.fogEdge=condensate(g.fogEdge,g.dew-.63*margin,g.edge,g.flow,step)
  }
  d.mist=Math.max(g.fogCentre,g.fogEdge)
}
