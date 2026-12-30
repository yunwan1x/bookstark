import {clamp} from '../model/vehicle.js'

// All candidates are in the player's 1280 × 720 viewBox. Respect the
// actual footprint of the Chinese captions and the HTML controls at this
// breakpoint. Keep the ring fixed on the same point in the scene.
const area=(a,b)=>{
  const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)
  const h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)
  return w>0&&h>0?w*h:0
}
function choose(source,blocked,scale,header=false){
  const {x,y,w,h}=source
  let best,score=Infinity
  const margin=6*scale
  const candidate=(u,v,penalty=0)=>{
    const a=clamp(u,3,1277-w),b=clamp(v,3,717-h)
    const target={x:a-margin,y:b-margin,w:w+2*margin,h:h+2*margin}
    const damage=blocked.reduce((sum,t)=>sum+area(target,t),0)
    const diff=Math.abs(a-x)+Math.abs(b-y)*(header?5.3:1.28)
    const cost=damage*850+diff+penalty
    if(cost<score){best={x:a,y:b,w,h};score=cost}
  }
  candidate(x,y)
  if(score<1)return source
  // Keep horizontal information strips on the perimeter. Moving a short
  // label around a nearby label is less disruptive than changing rows.
  if(header){
    for(const t of blocked){
      candidate(t.x-margin-w,y)
      candidate(t.x+t.w+margin,y)
    }
    for(const a of [x,13,1267-w,640-w/2])for(const b of [y,17,703-h])candidate(a,b)
    for(const a of [x,13,1267-w])for(const t of blocked){
      candidate(a,t.y-h-margin);candidate(a,t.y+t.h+margin)
    }
  }else{
    const xs=[x],ys=[y]
    for(const t of blocked){
      xs.push(t.x-w-margin,t.x+t.w+margin)
      ys.push(t.y-h-margin,t.y+t.h+margin)
    }
    for(const a of xs)for(const b of ys)candidate(a,b)
  }
  return best
}

export function fitLabels(ink,box,active){
  const hud=['badge','telemetry','legend'].map(id=>document.getElementById(id))
  for(const el of hud)if(el.style.translate)el.style.translate=''
  if(!active)return
  const groups=[...ink.querySelectorAll('[data-callout]')]
  if(!groups.length)return
  const b=box.getBoundingClientRect()
  if(b.width<2||b.height<2)return
  const sx=1280/b.width,sy=720/b.height,scale=clamp(sx,1,2.25)
  const bounds=el=>{
    const r=el.getBoundingClientRect()
    return {x:(r.x-b.x)*sx,y:(r.y-b.y)*sy,w:r.width*sx,h:r.height*sy}
  }
  const occupied=[]
  const clean=document.getElementById('clean')
  if(box.contains(clean)&&clean.offsetWidth)occupied.push(bounds(clean))
  const ring=ink.querySelector('circle[stroke="#ffd96f"]')
  if(ring)occupied.push(bounds(ring))
  // Reserve the actual path and point markers, including stroke width.
  // A contact can make the segment shorter than a single glyph.
  for(const wheel of ink.querySelectorAll('[data-wheel],[data-clearance]')){
    const p=bounds(wheel)
    occupied.push({x:p.x-7,y:p.y-7,w:p.w+14,h:p.h+14})
  }
  const strips=hud.map(el=>[el,bounds(el)])
  const calls=groups.map(el=>[el,bounds(el.firstElementChild)])
  for(const [el,r] of strips){
    if(!r.w||!r.h)continue
    const spot=choose(r,occupied,scale,true)
    occupied.push(spot)
    if(spot!==r)el.style.translate=(spot.x-r.x)/sx+'px '+(spot.y-r.y)/sy+'px'
  }
  for(const [el,r] of calls){
    const spot=choose(r,occupied,scale)
    occupied.push(spot)
    if(spot===r)continue
    const dx=spot.x-r.x,dy=spot.y-r.y
    el.setAttribute('transform','translate('+dx+' '+dy+') '+el.getAttribute('transform'))
    if(Math.hypot(dx,dy)<38*scale||!el.hasAttribute('data-origin'))continue
    const [x,y]=el.dataset.origin.split(',').map(Number)
    const u=clamp(x,spot.x+5,spot.x+spot.w-5),v=clamp(y,spot.y+5,spot.y+spot.h-5)
    const len=Math.hypot(x-u,y-v)
    if(len<30*scale)continue
    const line=document.createElementNS('http://www.w3.org/2000/svg','path')
    const t=(el.dataset.callout==='goal'?25:9)*Math.sqrt(scale)/len
    line.setAttribute('d','M'+(x+(u-x)*t)+' '+(y+(v-y)*t)+' L'+u+' '+v)
    line.setAttribute('stroke',el.lastElementChild.getAttribute('fill'))
    line.setAttribute('stroke-width',1.9*scale)
    line.setAttribute('opacity','.92')
    el.parentNode.insertBefore(line,el.parentNode.firstChild)
  }
}
