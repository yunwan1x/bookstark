import {wheelDelta} from '../model/cadence.js'
// Keep the physical contact threshold separate from display precision.
export function centimeters(n,metric=''){
  if(n>=10&&['incoming','parked','along','lead','trailing'].includes(metric))return n.toFixed(1)+' m'
  const cm=Math.abs(n)*100
  const value=cm<.0001?'0':metric==='backWall'?(cm<.05?'＜0.1':cm.toFixed(1)):cm<.5?'＜1':String(Math.round(cm))
  return (n<-.000001?(metric==='stopLine'?'越线 ':'重叠 '):'')+value+' cm'
}
// Numerical integration gives nearly identical speeds on either side
// of decimal half steps. Quantize sub-micro km/h noise before rounding.
export function speedKmh(speed){
  return (Math.round(Math.abs(speed)*36+1e-6)/10).toFixed(1)
}
// A sub-degree passage through centre can span many samples in a
// high-speed lane change. Preserve the direction of this continuous
// movement even at the inflection point where the rate rounds to zero.
export function wheelAt(frames,i){
  const wheel=frames[i].wheel
  if(Math.abs(wheel)<.5){
    const from=frames[Math.max(0,i-10)].wheel,to=frames[Math.min(frames.length-1,i+10)].wheel
    if(from*to<0&&Math.abs(to-from)>.5){
      const dir=to>0?'向右':'向左'
      const position=Math.abs(wheel)<.05?'经过正中':(wheel<0?'左':'右')+'偏 '+Math.abs(wheel).toFixed(1)+'°'
      return {position,action:dir+(to*wheel<0&&Math.abs(wheel)>=.05?'回转':'微调'),center:false}
    }
  }
  return steeringReadout(wheel,frames[i-1]?.wheel??wheel,frames[i+1]?.wheel??wheel)
}
export function steeringReadout(wheel,previous,next=wheel){
  const angle=Math.abs(wheel),rate=wheel-previous
  const direction=wheel>0?'右':'左'
  if(angle<.5&&Math.abs(next)>=.5&&Math.abs(previous)<.5)
    return {position:'正中',action:next>0?'开始向右转动':'开始向左转动',center:false}
  if(angle<.5)return {position:'已回正',action:'保持',center:true}
  const degrees=Math.round(angle),whole=Math.floor(degrees/360)
  const amount=whole?whole+' 圈'+(degrees%360?' + '+degrees%360+'°':''):degrees+'°'
  const position=direction+'偏 '+amount
  // A sampled extremum can have an almost imperceptible final step.
  // At a genuine reversal preserve the arriving direction for this last
  // sample. A flat plateau or sub-threshold jitter is still a hold.
  const peak=rate*wheel>0&&rate*(next-wheel)<0&&Math.abs(next-wheel)>=wheelDelta
  const action=Math.abs(rate)<wheelDelta&&!peak?'保持':(rate>0?'向右':'向左')+(rate*wheel<0?'回正':'转动')
  return {position,action,center:false}
}
