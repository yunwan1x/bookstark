// Flat ground, static axle loads, equal left/right loads. No invented
// correction of yaw rate from vertical tyre compression. A measured rolling
// circumference is independent of the static, loaded hub height.
export const freeRadius=c=>c.tireRadius||(c.suv?.355:.32)
export function wheelLoad(c,rear=false){
  const r=freeRadius(c), t=c.tireLoad
  if(!t)return {r,deflection:0,hub:r,rolling:r,force:0}
  const force=(rear?t.rearKg:t.frontKg)*9.81/2
  const deflection=force/(1000*(rear?t.rearK:t.frontK))
  const circumference=rear?t.rearCirc:t.frontCirc
  // Chrono 10 TMeasy approximation, (2*R_free + R_static)/3.
  // Use only for spin when that axle has no measured rolling circumference.
  const rolling=circumference?circumference/(2000*Math.PI):r-deflection/3
  return {r,force,deflection,hub:r-deflection,rolling}
}
export function checkLoad(c){
  for(const rear of [false,true]){
    const name=rear?'后':'前'
    const {r,force,deflection,rolling}=wheelLoad(c,rear)
    const k=rear?c.tireLoad.rearK:c.tireLoad.frontK
    if(!(force>0&&force<=15000&&k>=50&&k<=800))throw Error(name+'轴请填有效轴荷和单轮刚度（50–800 kN/m）')
    if(!(deflection>0&&deflection<.18*r))throw Error(name+'轮压缩量超出简化模型范围，请核对单位')
    if(!(rolling>=r*.8&&rolling<=r*1.08))throw Error(name+'轮滚动周长请按毫米填写或留空')
  }
}
