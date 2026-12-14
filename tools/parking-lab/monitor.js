// Shared by the physical display mesh and the low-cost visibility map.
// The video covers the left 600 of 864 pixels, the rest is the bird's eye view.
export function screenMount(car){
  const width=Math.min(.352,car.w*.188),height=width*330/864
  return {x:-.012,y:car.h*.61-height*.42,z:-.192*car.l+.346,width,height,tilt:-.23,yaw:-.24}
}
export function screenTest(car,inFrame){
  const {x,y,z,width,height,tilt,yaw}=screenMount(car)
  const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(tilt),sp=Math.sin(tilt)
  return (u,v)=>{
    const a=width*(-132/864)+(u-.5)*(width*600/864-.001)
    const b=(.5-v)*height,f=sp*b+.001*cp
    return inFrame(x+c*a+s*f,y+b*cp-.001*sp,z-s*a+c*f)
  }
}
