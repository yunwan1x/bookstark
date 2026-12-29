// A plan inset for the second look in the right mirror. Derive both
// traces from the very same frames as the main camera. Use the initial
// vehicle axes for the direction of displacement, never a screen sign.
import {outline,local,inverse,FPS} from '../model/vehicle.js'
const pastel='#8de8bf',amber='#ffc97b'
const project=([x,,z])=>[18+(x-.4)*27,10+(z+5.43)*27]
const at=p=>p.map(n=>+n.toFixed(1)).join(',')
const path=points=>points.map(p=>at(project(p))).join(' ')
function car(f,c){
  const center=(c.rear-c.wb-c.front)/2
  const [x,y]=project(local(f,0,center)),w=c.width*27,l=(c.wb+c.front+c.rear)*27
  const move='translate('+x+' '+y+') rotate('+(f.yaw*180/Math.PI)+')'
  return '<g transform="'+move+'"><rect x="'+(-w/2)+'" y="'+(-l/2)+'" width="'+w+'" height="'+l+'" rx="7" fill="#365e76" stroke="#b4d8e8" stroke-width="1.5"/>'+
    '<path d="M-20 -31 Q0 -39 20 -31 L16 -15 H-16 Z M-17 20 H17 L20 34 Q0 41 -20 34 Z" fill="#122d40"/>'+
    '<path d="M-14 -59 H-6 M6 -59 H14" stroke="#ecfcff" stroke-width="3"/>'+
    '<path d="M-17 59 H-9 M9 59 H17" stroke="#ff8e73" stroke-width="3"/></g>'
}
function line(points,color,label,x,y,anchor){
  const p=project(points.at(-1)),u=anchor==='end'?x-8:x+8
  return '<polyline points="'+path(points)+'" stroke="'+color+'" stroke-linecap="round" stroke-width="3" fill="none"/>'+
    '<path d="M'+at(p)+' L'+u+' '+(y+(anchor==='end'?6:-14))+'" stroke="'+color+'" stroke-width="1.4" fill="none"/>'+
    '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="'+color+'" stroke="#132328"/>'+
    '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+color+'" font-size="15" font-weight="600">'+label+'</text>'
}
export function swingNote(action,pass,running,show=true){
  const stamp=(pass.marker/FPS).toFixed(2)+' 秒'
  const hint=show?'近处的线角在镜中往左下移。车尾正向右入库，车头向左摆。虚线是起打时的车身。':'线角在镜中往左下移。看车尾相对起打时的虚线往哪边走，再猜猜车头哪一角会往外摆。'
  return '<h3>车尾和车头往哪边走？</h3><p>'+hint+'</p>'+
    '<div class="swingStudy"><div class="swing"><svg id="swingPlot" viewBox="0 0 268 164" role="img"></svg></div>'+
    '<div class="swing-actions">'+action('swing-watch',running?'重新慢放':'慢放线角','repeat')+
    action('swing-marker',show?'定位 '+stamp:'看答案',null)+
    action('swing-top','同一刻看车外','layers','alt full')+'</div></div>'
}
// Show the plot and its actions as a group in short embedded players.
// Never track the user while scrolling or while the normal film is playing.
export function focusSwing(){
  const tool=document.querySelector('.swingStudy')
  const side=document.getElementById('side')
  if(!tool||!side.clientHeight)return
  const row=tool.querySelector('.swing-actions')
  const column=tool.offsetWidth>row.offsetWidth+12
  const cap=column?side.clientHeight-10:side.clientHeight-row.offsetHeight-24
  tool.style.setProperty('--plot-height',Math.max(67,cap)+'px')
  const panel=side.getBoundingClientRect()
  const area=tool.getBoundingClientRect()
  if(area.bottom>panel.bottom-2)side.scrollTop+=area.bottom-panel.bottom+2
  else if(area.top<panel.top+2)side.scrollTop+=area.top-panel.top-2
}
export function swingPlan(record,frame,show=true){
  const begin=record.frames[record.eventIndex.turn],c=record.car
  const samples=[]
  for(let i=begin.i;i<frame.i;i+=2)samples.push(outline(record.frames[i],c))
  samples.push(outline(frame,c))
  const points=samples.at(-1)
  const delta=k=>inverse(begin,points[k])[0]-inverse(begin,samples[0][k])[0]
  const rear=Math.round(delta(2)*100),front=Math.round(-delta(0)*100)
  const label='相对起打时的车身方向，右后角向右移约'+rear+'厘米'+(show?'，左前角向左移约'+front+'厘米':'。猜一猜车头哪一角会往外摆？')
  return {label,rear,front,svg:
    '<path d="M6 11 H262 M6 158 H262" stroke="#3d4b50" stroke-width="1.5"/>'+
    '<polygon points="'+path(samples[0])+'" stroke="#a8bdc3" stroke-dasharray="5 4" stroke-width="1.5" fill="#a8bdc309"/>'+
    car(frame,c)+(show?line(samples.map(a=>a[0]),amber,'左前角',258,25,'end'):
    '<text x="258" y="25" text-anchor="end" fill="'+amber+'" font-size="15" font-weight="600">车头呢？</text>')+
    line(samples.map(a=>a[2]),pastel,'右后角',10,150,'start')+
    '<text x="255" y="147" text-anchor="end" fill="#b6c4c7" font-size="12">起打时 ┄┄</text>'}
}
export function drawSwing(plot,record,frame,show){
  const {svg,label}=swingPlan(record,frame,show)
  plot.setAttribute('aria-label',label)
  plot.innerHTML=svg
}
