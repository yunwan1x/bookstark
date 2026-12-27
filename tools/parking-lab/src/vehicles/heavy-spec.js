// Large through traffic shares the existing heavy-vehicle following rules.
// Coordinates run from the centre of the rigid vehicle towards the rear.
// For the four-axle truck the rear group centre is the kinematic datum.
export const coachSize=Object.freeze({
  heavy:'coach',name:'长途客车',l:12,w:2.55,h:3.83,wb:6.05,front:2.62,rear:3.33,
  track:2.02,rearTrack:1.86,massKg:15400,axles:[-3.38,2.67],steering:1
})
export const stakeSize=Object.freeze({
  heavy:'stake',name:'四轴高栏货车',l:11.99,w:2.55,h:3.92,wb:7.275,front:1.645,rear:3.07,
  track:2.05,rearTrack:1.878,massKg:22600,axles:[-4.35,-2.25,2.25,3.6],steering:2
})
export const largeBody=id=>id==='coach'?coachSize:id==='stake'?stakeSize:null
export function heavyFor(serial){
  const pick=serial%5
  return pick===0?coachSize:pick===2?stakeSize:null
}
export const heavyHalfTrack=(body,i)=>i<body.steering?body.track/2:body.rearTrack/2+.153

// Keep the dimensional survey common to traffic and the player. Steering,
// curb mass, tank size and powertrain data below are training estimates.
// The service axle group is referenced at the midpoint of the tandem.
const playerSpec=(body,values)=>Object.freeze({...body,id:body.heavy,ev:false,
  tyre:'295/80 R22.5',tireRadius:.51,mass:body.massKg,...values})
const coach=playerSpec(coachSize,{eye:2.125,mirrorOverhang:.212,lock:900,ratio:22.5,
  tare:11800,tank:350,maxPayload:3600,gears:6})
const stake=playerSpec(stakeSize,{eye:2.253,mirrorOverhang:.222,lock:990,ratio:25,
  tare:12600,tank:500,maxPayload:16000,gears:12})
export const heavySpec=id=>id==='coach'?coach:id==='stake'?stake:null
