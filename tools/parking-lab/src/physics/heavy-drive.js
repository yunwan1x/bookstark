// Mechanical model for the player-controlled diesel vehicles. All figures
// are training estimates. Gear ratios are dimensionless, engine torque in
// N m, brake thermal capacity in J/K and fuel in fractions of a full tank.
import {heavySpec} from '../vehicles/heavy-spec.js'
const tune={
  coach:{launch:1,dragTorque:155,ratios:[6.72,3.81,2.28,1.45,1,.78],reverse:6.01,final:4.11,
    curve:[[600,735],[950,1120],[1220,1320],[1550,1320],[1920,1160],[2170,970],[2310,0]],
    thrust:28600,brakes:93500,thermal:134000,retard:210000,governor:100,idle:625},
  stake:{launch:2,dragTorque:220,ratios:[12.1,9.53,7.42,5.76,4.47,3.48,2.71,2.11,1.64,1.28,1,.79],reverse:11.2,final:3.73,
    curve:[[600,940],[895,1540],[1100,1860],[1450,1860],[1800,1670],[2080,1300],[2230,0]],
    thrust:43900,brakes:152000,thermal:224000,retard:300000,governor:90,idle:600}
}
const g=9.80665,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),unit=x=>clamp(x,0,1)
const value=(x,fallback)=>Number.isFinite(x)?x:fallback
const revolutions=(v,c,gear)=>Math.abs(v)*gear*c.final*60/(2*Math.PI*.51)
export const heavyMass=(d,car)=>car.tare+clamp(d.heavy==='coach'?80*value(d.passengers,0):1000*value(d.load,0),0,car.maxPayload)
export function dieselTorque(id,rpm){
  const curve=tune[id].curve
  if(rpm<=curve[0][0])return curve[0][1]
  for(let i=1;i<curve.length;i++){
    const [end,b]=curve[i]
    if(rpm<=end){
      const [start,a]=curve[i-1]
      return a+(b-a)*(rpm-start)/(end-start)
    }
  }
  return 0
}

function shift(d,number){
  d.transmission=number
  d.shiftRemaining=d.heavy==='coach'?.33:.39
}
export function changeRange(d,delta){
  if(!d?.heavy||!d.manual)return '请先切换手动挡'
  if(d.state.gear==='R')return '倒挡时无法切换前进挡'
  const c=tune[d.heavy]
  const next=(d.transmission||1)+delta
  if(Math.abs(delta)!==1||!c.ratios[next-1])return delta>0?'已在最高挡':'已在最低挡'
  const rpm=revolutions(Math.max(0,d.state.v),c,c.ratios[next-1])
  if(rpm>c.curve.at(-1)[0]-70)return '车速过高，暂不能降挡'
  if(delta>0&&next>c.launch&&rpm<c.idle)return '车速过低，暂不能升挡'
  shift(d,next)
}
function ratio(d,c,dir,v,gas){
  let n=clamp(Math.trunc(value(d.transmission,1)),1,c.ratios.length)
  // At rest restore a usable starting gear, including old manual saves.
  // In motion the driver retains control of the manual range.
  if((!d.manual&&v<.15)||(dir>0&&!v&&n>c.launch))n=1
  d.transmission=n
  if(dir<0)return c.reverse
  if(!dir||d.manual||d.shiftRemaining)return c.ratios[n-1]
  // Look through the new ratio first. A long spacing between first and
  // second would otherwise cause hunting at small accelerator openings.
  const rpm=revolutions(v,c,c.ratios[n-1])
  const up=n===c.ratios.length-1?1440+gas*175:(d.heavy==='coach'?1570:1440)+gas*410
  if(n<c.ratios.length&&rpm>up&&revolutions(v,c,c.ratios[n])>915)
    shift(d,n+1)
  else if(n>1&&rpm<875&&revolutions(v,c,c.ratios[n-2])<up-45)
    shift(d,n-1)
  return c.ratios[d.transmission-1]
}

// The compressor is independent of road speed. Service air is spent once
// as the cylinders fill, even with a pedal held through a long descent.
function auxiliaries(d,car,dt,pedal){
  if(!(d.fuel>0)||d.fault==='engine')d.engine=false
  d.massKg=heavyMass(d,car)
  const air=value(d.air,740)
  const delta=pedal-(d.lastPedal||0)
  d.lastPedal=pedal
  if(air<680)d.pump=true
  if(air>=840)d.pump=false
  const supply=d.pump&&d.engine?clamp((d.rpm||600)/600,1,1.65)*22:0
  d.air=clamp(air-20*Math.max(0,delta)+dt*(supply-(d.fault==='air'?52:0)),0,840)
  // The brake chambers need time to fill. Below the normal reservoir
  // range, a full pedal can no longer develop full cylinder pressure.
  const demand=pedal*unit((d.air-225)/415),previous=d.chamber||0
  const span=dt*(demand<previous?10:6)
  const change=clamp(demand-previous,-span,span)
  d.chamber=previous+change
  // Reservoir air releases the rear spring actuators. Model their travel
  // separately so crossing the traction interlock cannot instantly apply
  // a full service stop. No new persistent state is needed on old saves.
  const spring=d.springBrake||0,target=unit((480-d.air)/100)
  const travel=dt*(target>spring?3:4)
  const stroke=clamp(target-spring,-travel,travel)
  d.springBrake=spring+stroke
  d.exhaust=Math.max(0,(d.exhaust||0)-dt*3.4,-delta)
  d.shiftRemaining=Math.max(0,value(d.shiftRemaining,0)-dt)
  // The gauges use end pressure. Integrate the ramp and any plateau for
  // the impulse, including when the driver releases the service brake.
  const service=d.chamber-.5*change*Math.abs(change)/span
  const rear=d.springBrake-.5*stroke*Math.abs(stroke)/travel
  // Anti-compounding valve. Only the rear group (estimated 55% of
  // available effort) can exceed what the driver requests at the pedal.
  return service+.55*Math.max(0,rear-service)
}
function thermal(d,car,c,dt,v,service,work){
  const hot=value(d.brakeTemp,30)
  d.brakeTemp=clamp(hot+dt*(service*v*d.massKg/c.thermal-(hot-25)*(.0009+.00012*v)),25,820)
  const temp=value(d.coolant,35)
  d.coolant=temp+dt*((d.engine?85+10*unit(work/230000):25)-temp)*(d.engine?.008:.002)
  // Idle and shaft-energy equivalents, including the compressor. Only
  // wheel work can burn traction fuel. A descent is not powered mileage.
  if(d.engine){
    const litres=(d.heavy==='coach'?1.65:2.05)+(d.pump?.8:0)+work*3.6e-3/12.15
    d.fuel=clamp(d.fuel-dt*litres/(3600*car.tank),0,1)
    if(!d.fuel)d.engine=false
  }
}

// A stationary or walking player can skip motor.step for many frames.
// Consume only elapsed time not already handled by the mechanical steps.
// The credit is transient and never written to a save.
const advanced=new WeakMap()
export function idleHeavy(d,dt){
  if(!d?.heavy||!(dt>0))return
  const c=tune[d.heavy],car=heavySpec(d.heavy)
  const credit=advanced.get(d)||0,gap=dt-credit
  advanced.set(d,Math.min(.28,Math.max(0,-gap)))
  if(gap<=1e-8)return
  if(!credit&&!d.state?.v)d.serviceBrake=false
  auxiliaries(d,car,gap,d.serviceBrake?d.lastPedal||0:0)
  if(!d.state?.v)d.rpm=d.engine?c.idle:0
  thermal(d,car,c,gap,Math.abs(d.state?.v||0),0,0)
}

// Called by the 120 Hz solver, including in Park. The return value is a
// signed velocity target and the rate at which it is approached. Unlike
// a road-speed servo, this permits a rollback after hill hold expires.
export function heavyPedals(d,s,car,p,dir,gas,brake,creep,dt){
  const c=tune[d.heavy],v=Math.abs(s.v)
  advanced.set(d,(advanced.get(d)||0)+dt)
  const pressure=auxiliaries(d,car,dt,brake)
  s.payloadFraction=(d.massKg-car.tare)/car.maxPayload
  const unsecured=d.load>0&&(d.strapped===false||d.tarp===false)
  const locked=d.walking||d.locked||d.belt===false||d.operation||unsecured||d.luggageOpen||d.frontOpen||d.middleOpen||d.front>0||d.middle>0
  d.retarderLoad=0
  const lowAir=d.air<480
  const release=unit((d.air-480)/30)
  gas=locked||!d.engine?0:gas*release
  const use=locked?1:pressure
  // The gearbox and speed governor see motion in the selected range.
  // During rollback the shaft must still be able to arrest the descent.
  const rangeSpeed=Math.max(0,dir*s.v)
  const gear=ratio(d,c,dir,rangeSpeed,gas)
  const shaftRpm=revolutions(rangeSpeed,c,gear)
  // Protect the engine if a grade or wheel slip forces even the lowest
  // available ratio beyond its mechanical limit. Re-engage below fuel cut.
  const cut=c.curve.at(-1)[0]
  d.clutchOpen=shaftRpm>(d.clutchOpen?cut:cut+180)
  const connected=d.engine&&!d.shiftRemaining&&!d.clutchOpen
  const coupled=rangeSpeed>0&&connected
  const rev=coupled?shaftRpm:0
  const rpm=d.engine?Math.max(c.idle+gas*(v<1?305:120),rev):0
  d.rpm=d.engine?value(d.rpm,c.idle)+(rpm-value(d.rpm,c.idle))*Math.min(1,dt*9):0
  const mass=d.massKg,roadGrade=g*Math.sin(s.pose.gradeAngle)
  // Spring brakes hold a stopped vehicle with low air. Do not consume
  // additional service air for a stationary interlock.
  if(s.gear==='P'||!v&&(locked||lowAir||!gas&&(s.hold||use||!d.engine))){
    s.axleThrust=0
    d.hillTime=0
    thermal(d,car,c,dt,0,0,0)
    return {target:0,rate:1}
  }
  const limit=(dir<0?9:d.fault==='tyre'?18:c.governor)/3.6
  // Creep is the zero-pedal end of clutch take-up. A light accelerator
  // should add torque even with a full load or while rolling backwards.
  const idle=creep&&connected&&!use&&dir?release*unit((creep-dir*s.v)*1.2)*.24:0
  const throttle=idle+(1-idle)*gas
  const shaft=gear*c.final
  const torque=dieselTorque(d.heavy,Math.max(c.idle,rev,rpm))
  const wheel=Math.min(c.thrust,torque*shaft*.91/car.tireRadius)
  // Declutch a tall manual range below idle instead of transmitting
  // unlimited slipping torque after the vehicle has slowed to a crawl.
  const takeup=dir>0&&d.transmission>c.launch?unit((rev/c.idle-.6)/.4):1
  const protection=unit((rev-cut+240)/240)
  const request=connected?takeup*throttle*wheel/mass*unit((limit-rangeSpeed)*2)*(1-protection):0
  // Torque take-up ramps under load, and is interrupted on each shift.
  const effort=Math.min(request,Math.max(0,(s.axleThrust||0)*dir)+dt*3.7)
  s.axleThrust=dir*effort
  const fade=1-.6*unit((value(d.brakeTemp,30)-250)/285)
  const service=use*Math.min(6.7,c.brakes/mass)*fade
  const retard=dir>0&&coupled&&!throttle?clamp(d.retarder||0,0,3)/3*c.retard/Math.max(v,10)/mass*unit(v/7):0
  // Pumping losses persist past fuel cut. Progressively add exhaust
  // braking near redline even if the accelerator is still held down.
  const coast=unit((rev-c.idle)/350)*(1-throttle)
  const overrun=coupled?c.dragTorque*shaft/(car.tireRadius*mass)*
    (coast+(3-coast)*protection):0
  const normal=g*Math.cos(s.pose.gradeAngle)
  const friction=p.grip*normal*Math.cos(s.pose.bankAngle)
  const side=normal*Math.sin(s.pose.bankAngle)
  const resistance=(p.rolling+(d.fault==='tyre'?.024:0))*g*Math.cos(s.pose.gradeAngle)
  const motion=Math.sign(s.v)
  const drag=motion*p.aero*v*v
  let demand=s.axleThrust-motion*(resistance+service+retard+overrun)
  const total=Math.hypot(demand,s.cornerDemand||0)
  // Reserve the force needed to hold a straight line on a crossfall,
  // including the first tick after reaching a banked section.
  const reserve=Math.sqrt(Math.max(0,friction*friction-side*side))
  const grip=Math.min(total>friction?friction/total:1,Math.abs(demand)>reserve?reserve/Math.abs(demand):1)
  // Acoustic output follows absorbed power, including limited grip,
  // shifts and backwards roll with the forward range selected.
  d.retarderLoad=retard*grip*mass*v/c.retard
  demand*=grip
  let a=demand-roadGrade-drag
  if(!v){
    a=Math.sign(a)*Math.max(0,Math.abs(a)-resistance-service)
    if(gas&&dir*a<=0&&(d.hillTime||0)<.75){
      d.hillTime=(d.hillTime||0)+dt
      a=0
    }
  }else d.hillTime=0
  const power=Math.max(0,s.axleThrust*s.v*mass)*grip
  thermal(d,car,c,dt,v,service*grip,power)
  // Braking and coast always reach zero before any change of direction.
  // On a downgrade a governor cuts fuel rather than deleting momentum.
  const target=!a?s.v:a*s.v<0?0:Math.sign(a)*Math.max(v+.5,limit)
  return {target,rate:Math.abs(a)||1}
}
