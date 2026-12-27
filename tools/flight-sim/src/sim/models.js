// Dimensions in metres, thrust in newtons per engine. Dynamics are estimates
// for this simulator, not dispatch or aircraft performance data.
export const a380=Object.freeze({
  length:72.73,span:79.75,area:845,thrust:311000,g:9.80665,
  pitchInertia:3.05e8,rollInertia:2.35e8,yawInertia:5.1e8,
  zeroFuel:320000,engineArms:[25.7,14.8],
  masses:{takeoff:448000,start:448000,circuit:399000,circuitJP:399000,
    bay:425000,city:425000,cruise:418000,final:389000,inbound:389000},
  noseArm:31.395,
  // Airbus airport planning guide §7-2-0, dimensions rounded in metres.
  mainRadius:.7,noseRadius:.635,mainHalfTrack:.765,noseHalfTrack:.525,
  mainHalfWidth:.265,noseHalfWidth:.254,wingAxles:[-.85,.85],bodyAxles:[-1.7,0,1.7],
  trucks:[[-6.23,2.185],[-2.63,5.455],[6.23,2.185],[2.63,5.455],[0,-31.395]]
})
