export const doorZ=-27.7,floorHeight=4.96,footX=-13.72,headX=-4.76,steps=28
export function worldPoint(a,x,z){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  return {x:a.x+c*x-s*z,z:-a.s+s*x+c*z}
}
