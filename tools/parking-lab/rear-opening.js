// The same car-local aperture is used for direct sight, the centre mirror
// and both rendered views. The parcel shelf continues beyond the glass.
export function rearOpening({w,h,l,id}){
  // The DM-i is a fastback-shaped saloon. Its rear glass meets a raised
  // deck behind the seat backs. The boot lid then falls towards the tail.
  if(id==='sealdmi')return {rear:.346*l,end:.487*l,half:.332*w,sill:.656*h,crown:.946*h,outer:w/2,
    headX:.23*w,headY:.697*h,headZ:.346*l-.408,headHalf:.073*w,headRise:.085,
    rim:.409*l,rimY:.752*h,tailY:.702*h}
  return {rear:.346*l,end:.498*l,half:.332*w,sill:.64*h,crown:.946*h,outer:w/2,
    headX:.23*w,headY:.675*h,headZ:.346*l-.408,headHalf:.073*w,headRise:.085}
}

// Interior mirror captures use a closed tunnel up to the backlight.
// The ray starts inside a convex box, so checking the far endpoint of
// the segment also covers every point on it. The trim mesh handles the
// actual curved edges, seats and head restraints at their own depths.
export function clearsMirrorMask(open,ax,ay,az,x,y,z){
  const t=z>open.rear?(open.rear-az)/(z-az):1
  const height=ay+(y-ay)*t
  return height>0&&height<open.crown&&Math.abs(ax+(x-ax)*t)<open.outer
}

export function throughRear(open,ax,ay,az,x,y,z){
  const {rear,end,half,sill,crown,headX,headY,headHalf,headRise}=open
  if(z<rear||z<=az)return false
  const t=(rear-az)/(z-az)
  const width=Math.abs(ax+(x-ax)*t),height=ay+(y-ay)*t
  if(width>=half||height<=sill||height>=crown)return false
  // A ray travelling downwards must also clear the far edge of the deck.
  if(open.rim&&z>=open.rim&&ay+(y-ay)*(open.rim-az)/(z-az)<=open.rimY)return false
  if(y<ay && ay+(y-ay)*Math.min(1,(end-az)/(z-az))<=(open.tailY??sill))return false
  const u=(open.headZ-az)/(z-az)
  return !(Math.abs(Math.abs(ax+(x-ax)*u)-headX)<headHalf&&Math.abs(ay+(y-ay)*u-headY)<headRise)
}
