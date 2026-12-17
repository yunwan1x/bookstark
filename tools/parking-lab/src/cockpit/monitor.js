// Shared by the physical display mesh and the low-cost visibility map.
// Both variants preserve the 600:330 video and 264:330 overhead image.
// Physical order differs. Always keep the rear camera first in the array.
export const screenPanes=car=>car.id==='sealdmi'?
  [[3,600,132],[4,264,-300]]:[[3,600,-132],[4,264,300]]
export function screenMount(car){
  if(car.id==='sealdmi'){
    // 15.6-inch landscape panel. Keep the two camera feeds at their
    // original pixel aspect even though the surrounding glass is taller.
    const width=Math.min(car.w*.188,15.6*.0254*16/Math.hypot(16,9))
    return {x:0,y:car.h*.61-.071,z:-.192*car.l+.389,width,height:width*9/16,
      videoHeight:width*330/864,tilt:-.204,yaw:-.043}
  }
  // The 16:10 display has two status bands. The reversing feed remains
  // 600:330 and the overhead feed 264:330, also when either is enlarged.
  const wide=car.id==='su7'
  const width=Math.min(wide?.347:.352,car.w*.188)
  const videoHeight=width*330/864
  const height=wide?width/1.6:videoHeight
  return {x:-.012,y:car.h*.61-(wide?.074:height*.42),z:-.192*car.l+.346,
    width,height,videoHeight,tilt:wide?-.186:-.23,yaw:wide?-.174:-.24}
}
export function screenTest(car,inFrame){
  const {x,y,z,width,videoHeight,tilt,yaw}=screenMount(car)
  const [,span,offset]=screenPanes(car)[0]
  const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(tilt),sp=Math.sin(tilt)
  return (u,v)=>{
    const a=width*(offset/864)+(u-.5)*(width*span/864-.001)
    const b=(.5-v)*videoHeight,f=sp*b+.001*cp
    return inFrame(x+c*a+s*f,y+b*cp-.001*sp,z-s*a+c*f)
  }
}
