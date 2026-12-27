// Coordinates in metres, mirrored at the far threshold. Each lot supplies
// the footprint for its geometry, shadows and pedestrian collision bounds.
export function serviceLots(length,side){
  const plan=[
    // station, offset, width, depth, eaves, type
    [125,510,46,71,11.2,'bay'],[226,537,84,36,11.4,'office'],
    [352,502,76,100,18.4,'bay'],[141,649,92,46,6.5,'store'],
    [298,629,40,51,15.1,'office'],[377,659,108,37,5.9,'store'],
    [203,748,57,77,9.1,'bay'],[307,762,42,29,7.8,'office']
  ]
  const lots=[]
  for(const far of [false,true]){
    for(const [s,x,w,d,h,type] of plan){
      // Keep the Haneda satellite concourse clear.
      if(far&&s+d/2>350)continue
      lots.push({x:side*x,z:far?s-length:-s,w,d,h,type})
    }
  }
  return lots
}
