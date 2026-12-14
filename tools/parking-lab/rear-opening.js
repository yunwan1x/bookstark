// The same car-local aperture is used for direct sight, the centre mirror
// and both rendered views. The parcel shelf continues beyond the glass.
export function rearOpening({w,h,l}){
  return {rear:.346*l,end:.498*l,half:.332*w,sill:.64*h,crown:.946*h,
    headX:.25*w,headY:.669*h,headHalf:.12,headRise:.0925}
}

export function throughRear(open,ax,ay,az,x,y,z){
  const {rear,end,half,sill,crown,headX,headY,headHalf,headRise}=open
  if(z<rear||z<=az)return false
  const t=(rear-az)/(z-az)
  const width=Math.abs(ax+(x-ax)*t),height=ay+(y-ay)*t
  if(width>=half||height<=sill||height>=crown)return false
  // A ray travelling downwards must also clear the far edge of the deck.
  if(y<ay && ay+(y-ay)*Math.min(1,(end-az)/(z-az))<=sill)return false
  return !(Math.abs(width-headX)<headHalf && Math.abs(height-headY)<headRise)
}
