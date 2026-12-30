// Passenger-car reference mass (kg). All mass splits, CG and roll-centre
// heights (m), tyre stiffnesses (N/m), unsprung mass per wheel (kg), and
// angular frequencies (rad/s) are training estimates. See parking-drive-checks.
const setups={
  sealdmi:{mass:1890,front:.55,cg:.535,axis:.14,frontK:238000,rearK:226000,hub:46,pitch:10.3,roll:9.6,ride:9.7,balance:.57,frontStop:.034,rearStop:.034},
  su7:    {mass:2205,front:.50,cg:.48, axis:.12,frontK:262000,rearK:262000,hub:52,pitch:10.6,roll:10.2,ride:10,balance:.53,frontStop:.018,rearStop:.026},
  golf:   {mass:1360,front:.60,cg:.53, axis:.15,frontK:211000,rearK:194000,hub:39,pitch:10.9,roll:10.1,ride:10.3,balance:.62,frontStop:.032,rearStop:.030}
}
const g=9.80665
const limit=(x,max)=>Math.max(-max,Math.min(max,x))
export function suspensionFor(car){
  if(car.custom||!Object.hasOwn(setups,car.id))return
  const p=setups[car.id],load=car.tireLoad
  if(!load)return p
  const mass=load.frontKg+load.rearKg
  return {...p,mass,front:load.frontKg/mass,frontK:load.frontK*1000,rearK:load.rearK*1000}
}

// Implicit midpoint for a damped mode. Return its spring + damper moment
// divided by the moment of inertia, including when the body is rebounding.
export function spring(s,angle,rate,target,w,damping,dt){
  const x=s[angle]||0,v=s[rate]||0,q=w*dt/2
  const mid=(v+w*q*(target-x))/(1+2*damping*q+q*q)
  const next=x+dt*mid,speed=2*mid-v
  const settled=Math.abs(next-target)<.00002&&Math.abs(speed)<.0002
  s[angle]=settled?target:next
  s[rate]=settled?0:speed
  return w*(w*s[angle]+2*damping*s[rate])
}

// Axes in the body frame: positive ax is forward, ay to the right.
// The body carries part of the overturning moment as angular acceleration.
// Transfer only the reaction of the spring and damper, plus the direct
// force at the suspension axis. At equilibrium this sums to m*a*h.
export function passengerRide(s,car,p,ax,ay,dt){
  // Limit impact impulses, not ordinary service braking.
  ax=limit(ax,g)
  ay=limit(ay,g)
  const {mass,front,cg,axis,pitch,roll,balance}=p
  const tf=car.track,tr=car.rearTrack??tf
  const pitchI=(.43*car.wb)**2,rollI=(.24*(tf+tr))**2 // radii of gyration squared
  const anti=.10*cg
  const a=(cg-anti)*ax/(pitchI*pitch*pitch)
  const b=(cg-axis)*ay/(rollI*roll*roll)
  const mx=anti*ax+pitchI*spring(s,'pitchMotion','pitchRate',a,pitch,.68,dt)
  const my=axis*ay+rollI*spring(s,'rollMotion','rollRate',b,roll,.71,dt)
  const body=s.pose||s
  const normal=mass*g*Math.cos(body.gradeAngle||0)*Math.cos(body.bankAngle||0)
  const f=.5*Math.min(normal,Math.max(0,normal*front-mass*mx/car.wb))
  const r=normal*.5-f
  // Preserve the roll moment even when a light inside wheel unloads.
  const moment=mass*my
  const rear=limit(moment*(1-balance)/tr,r)
  const leftF=limit((moment-tr*rear)/tf,f)
  const leftR=limit((moment-tf*leftF)/tr,r)
  const force=[f+leftF,f-leftF,r+leftR,r-leftR]
  const delta=[]
  for(let j=0;j<4;j++){
    const nominal=.5*mass*g*(j<2?front:1-front)
    delta.push((force[j]-nominal)/(j<2?p.frontK:p.rearK))
  }
  // Relative to each car's existing loaded hub height. A measured
  // rolling circumference and the parking contact envelope stay fixed.
  s.support={force,delta}
}
