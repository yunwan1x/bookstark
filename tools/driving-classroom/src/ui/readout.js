// Keep the physical contact threshold separate from display precision.
export function centimeters(n){
  const cm=Math.abs(n)*100
  const value=cm<.0001?'0':cm<.5?'＜1':String(Math.round(cm))
  return (n<-.000001?'重叠 ':'')+value+' cm'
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
  const action=Math.abs(rate)<.04?'保持':(rate>0?'向右':'向左')+(rate*wheel<0?'回正':'转动')
  return {position,action,center:false}
}
