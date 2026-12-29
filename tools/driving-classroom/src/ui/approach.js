// Measure the length of the separating segment in metres, never the
// apparent width of the aisle in the perspective projection.
import {clearance} from '../model/measures.js'
import {FPS} from '../model/vehicle.js'
import {centimeters} from './readout.js'

const plots=new WeakMap()
const stages=[['first','靠近中'],['near','最近'],['last','远离中']]
export function approach(record){
  if(plots.has(record))return plots.get(record)
  if(!record.sweepPass||!record.min.opposite)return null
  const first=record.sweepPass.hold,near=record.min.opposite.i
  const last=Math.min(record.contact?.i??record.last,2*near-first)
  if(near<=first+3||last<=near+3)return null
  const gap=i=>clearance(record,'opposite',i).d
  const values=record.frames.slice(first,last+1).map(f=>gap(f.i))
  if(gap(first)<=gap(near)||gap(last)<=gap(near)||gap(near)<0)return null
  const max=Math.max(.1,Math.ceil(Math.max(...values)*10)/10)
  const point=i=>[45+209*(i-first)/(last-first),65-56*gap(i)/max].map(v=>v.toFixed(2))
  const path=values.map((_,j)=>point(j+first).join(',')).join(' ')
  const selected={first,near,last}
  const item={...selected,gap,point,path,max}
  plots.set(record,item)
  return item
}
export function distancePanel(record,action,adjusted,watching){
  const marks=!adjusted&&approach(record)
  const heading='<div class="eyebrow">车头外摆 · 对面车辆</div><strong id="frontGap"></strong>'
  const note='<p class="fine">右镜看不到左前角。黄线连接两车的车身外接矩形，表示水平净距估算值。</p>'
  if(!marks)return '<div class="reading">'+heading+note+action('reveal','回到车头最近处','target','alt full')+'</div>'
  const {path,point,near,gap,max}=marks
  const [x,y]=point(near)
  const buttons=stages.map(([key,label])=>{
    const i=marks[key],value=centimeters(gap(i)),time=(i/FPS).toFixed(2)
    return '<button class="alt" data-do="distance-'+key+'" title="'+time+' 秒 · '+label+'"><span>'+label+'</span><b>'+value+'</b></button>'
  }).join('')
  return '<div class="reading approach">'+heading+
    '<svg viewBox="0 0 266 74" id="gapPlot" role="img">'+
    '<path d="M45 9V65H254 M45 9H254" stroke="#4f6367" fill="none"/>'+
    '<text x="39" y="13" fill="#bccacc" font-size="12" text-anchor="end">'+Math.round(max*100)+'</text>'+
    '<text x="39" y="65" fill="#bccacc" font-size="12" text-anchor="end">0</text>'+
    '<text x="39" y="39" fill="#bccacc" font-size="12" text-anchor="end">cm</text>'+
    '<polygon points="45,65 '+path+' 254,65" fill="#8ce8bf15"/>'+
    '<polyline points="'+path+'" stroke="#8ce8bf" stroke-width="2.5" fill="none"/>'+
    '<path d="M'+x+' '+y+'V65" stroke="#ffc878" stroke-width="1.7" stroke-dasharray="3 3"/>'+
    '<circle cx="'+x+'" cy="'+y+'" r="3.5" fill="#ffc878"/>'+
    '<circle id="gapDot" cx="'+x+'" cy="'+y+'" r="5" fill="#1e3036" stroke="white" stroke-width="2.5"/></svg>'+
    '<div class="distance-controls"><div class="distance-choices">'+buttons+'</div>'+
    '<div class="approach-row">'+action('play-approach',watching?'从头看外摆':'回放靠近和远离','play','alt full')+
    action('return','回到原镜头','back','alt full')+'</div></div>'+
    '<p class="fine">镜头里的空隙会受透视影响。看俯视图里的黄线，先变短，再变长。</p>'+note+'</div>'
}
export function markDistance(record,i){
  const plot=document.getElementById('gapPlot')
  const r=approach(record)
  if(!plot||!r)return
  const dot=document.getElementById('gapDot'),on=i>=r.first&&i<=r.last
  dot.setAttribute('opacity',on?'1':'0')
  if(on){
    const [x,y]=r.point(i)
    dot.setAttribute('cx',x);dot.setAttribute('cy',y)
  }
  plot.setAttribute('aria-label','两车车身净距变化，最近 '+centimeters(r.gap(r.near))+
    '，发生在 '+(r.near/FPS).toFixed(2)+' 秒。'+(on?'当前 '+centimeters(r.gap(i)):'当前不在这段内。'))
  for(const [key] of stages){
    const b=document.querySelector('[data-do="distance-'+key+'"]')
    const at=r[key]===i
    b.classList.toggle('primary',at)
    b.setAttribute('aria-pressed',String(at))
  }
}
export function focusMeasure(){
  const row=document.querySelector('.measure-controls')
  const side=document.getElementById('side')
  if(!row||!side.clientHeight||side.clientHeight>=420)return
  const panel=side.getBoundingClientRect(),area=row.getBoundingClientRect()
  if(side.clientHeight<135&&area.height<side.clientHeight-6)side.scrollTop+=area.top-panel.top-4
  else if(area.bottom>panel.bottom-2)side.scrollTop+=area.bottom-panel.bottom+2
  else if(area.top<panel.top+2)side.scrollTop+=area.top-panel.top-2
}
export function focusDistance(){
  const controls=document.querySelector('.distance-controls')
  const side=document.getElementById('side')
  if(!controls||!side.clientHeight)return
  const panel=side.getBoundingClientRect(),area=controls.getBoundingClientRect()
  if(area.bottom>panel.bottom-1)side.scrollTop+=area.bottom-panel.bottom+1
  else if(area.top<panel.top+1)side.scrollTop+=area.top-panel.top-1
}
