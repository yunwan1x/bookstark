import {deg} from '../model/vehicle.js'
const marks=new WeakMap()
const samples=new WeakMap()
const winding=new WeakMap()
// On the approach to the first turn the same twelve o'clock reference
// reappears while the rack is still moving. Use the sampled crossing and
// the first maximum inside this manoeuvre, including its actual offset.
export function windMarks(record){
  if(winding.has(record))return winding.get(record)
  const start=record.eventIndex.turn
  const end=Math.min(record.eventIndex.straight??record.last,record.last)
  if(start==null||start>=end)return null
  const magnitude=i=>Math.abs(record.frames[i].wheel)
  let wound=0,peak=start
  for(let j=start+1;j<=end&&!record.frames[j].contact;j++){
    if(!wound&&magnitude(j-1)<360&&magnitude(j)>=360)
      wound=360-magnitude(j-1)<=magnitude(j)-360?j-1:j
    if(magnitude(j)>magnitude(peak))peak=j
  }
  // The first maximum can still have a nonzero incoming velocity.
  // Select an interior plateau sample using the same 0.04° resolution
  // as the action readout. The wheel angle itself stays untouched.
  const stable=j=>Math.abs(record.frames[j].wheel-record.frames[j-1].wheel)<.04
  const hold=peak+2<=end&&stable(peak+1)&&stable(peak+2)?peak+1:null
  const result=wound&&peak>wound&&hold?{start,wound,peak:hold}:null
  winding.set(record,result)
  return result
}
// The top seam repeats once per revolution. Find the nearest sampled
// crossing while unwinding, not while winding on. A terminated branch
// must never be described as straight.
export function returnMarks(record){
  if(marks.has(record))return marks.get(record)
  const start=record.eventIndex.straight
  const list=record.frames
  if(start==null||Math.abs(list[start].wheel)<360)return null
  let pass=0,center=0
  for(let j=start+1;j<list.length&&!list[j].contact;j++){
    const a=Math.abs(list[j-1].wheel),b=Math.abs(list[j].wheel)
    if(a>360&&b<=360)pass=a-360<=360-b?j-1:j
    if(pass&&b<.0001&&list[j].front.every(n=>Math.abs(n)<.000001)){
      center=j;break
    }
  }
  const result=pass&&center?{pass,center}:null
  marks.set(record,result)
  return result
}
export function turnNote(action,outbound=false,hasSweep=false){
  const change=hasSweep?action('swing-peek','<span class="long">再看车尾和车头</span><span class="short">看外摆</span>','target'):''
  if(outbound)return '<h3 id="turnTransition">盘缘标记朝上，前轮直了吗？</h3><p>看标记随方向盘向右转过一圈。虚线是车轮回正的位置。</p>'+
    '<div class="axle"><svg id="frontRow" role="img" viewBox="0 0 268 83"></svg></div>'+
    '<div class="turn-marks stages">'+action('turn-start','刚起打')+action('turn-wound','约一圈')+action('turn-peak','保持')+change+'</div>'+
    '<p class="fine">三个时刻取自本次示范。换辆车，转动圈数和前轮角度也会变。</p>'
  return '<h3 id="returnTransition">标记朝上，前轮直了吗？</h3><p>盘缘标记每转一圈都会过顶。对照虚线，看看前轮还偏多少。</p>'+
    '<div class="turn-cue">标记朝上，前轮直了吗？</div>'+
    '<div class="axle"><svg id="frontRow" role="img" viewBox="0 0 268 83"></svg></div>'+
    '<div class="turn-marks">'+action('turn-pass','还差约一圈')+action('turn-center','回正时刻')+'</div>'+
    '<p class="fine">示例取自这辆车，实际转角随车型改变。</p>'
}
// Keep the angle diagram and its selected observation together. This
// scrolls the card only, never the document or the three-dimensional view.
export function focusAxle(){
  const row=document.getElementById('frontRow')
  const side=document.getElementById('side')
  const buttons=side.querySelector('.turn-marks')
  if(!row||!buttons||!side.clientHeight)return
  const card=row.closest('.note'),heading=card.querySelector('h3'),prompt=heading.nextElementSibling
  const cue=card.querySelector('.turn-cue')
  // A recovery notice can leave only 111 px of usable height. Show one
  // short instruction, lateral angle readouts and both thumb targets.
  const compact=Boolean(cue&&side.clientHeight<182)
  if(compact!==card.classList.contains('short-turn')){
    card.classList.toggle('short-turn',compact)
    if(samples.has(row))drawAxle(row,samples.get(row))
  }
  const height=side.clientHeight-buttons.getBoundingClientRect().height-(compact?33:19)
  row.style.setProperty('--row-cap',Math.max(38,Math.floor(height))+'px')
  const panel=side.getBoundingClientRect(),end=buttons.getBoundingClientRect().bottom
  // Choose the fullest explanation that fits even after widening a small
  // viewport. Scrolling just far enough to see the wheels can leave the
  // cue permanently above a bigger panel.
  const top=(compact?[cue,row]:[heading,prompt,row]).map(el=>el.getBoundingClientRect().top)
    .find(y=>end-y<=side.clientHeight-4)??row.getBoundingClientRect().top
  if(end+side.scrollTop<=panel.bottom-2)side.scrollTop=0
  else if(top<panel.top+1)side.scrollTop+=top-panel.top-2
  else if(end>panel.bottom-2)side.scrollTop+=end-panel.bottom+2
}
export function displayAxle(svg,f,record,camera,directed=true){
  const returning=document.getElementById('returnTransition')
  if(returning){
    const lookAhead=directed&&camera==='top'&&f.i===record.eventIndex.straight
    const fixed=!directed&&camera!=='driver'&&camera!=='wheel'
    const title=lookAhead?'车身快摆正了':fixed?'对照前轮和方向盘':'标记朝上，前轮直了吗？'
    if(returning.textContent!==title){
      returning.textContent=title
      const select='点「还差约一圈」，看方向盘白色标记。'
      returning.parentElement.querySelector('.turn-cue').textContent=lookAhead?'下一镜看方向盘白色标记，对照前轮。':fixed?select:title
      returning.nextElementSibling.textContent=lookAhead?'下一镜看方向盘白色标记。它转到上方时，前轮还有偏角吗？':
        fixed?select+'标记转到上方时，前轮直了吗？':'盘缘标记每转一圈都会过顶。对照虚线，看看前轮还偏多少。'
    }
  }
  const marks=svg.closest('.note').querySelector('.stages')?windMarks(record):returnMarks(record)
  const stage=document.getElementById('turnTransition')
  if(stage&&marks?.wound!=null){
    const text=f.i>=marks.peak?'保持盘角，车还在倒':
      f.i>=marks.wound?'已过一圈，继续向右转':'盘缘标记朝上，前轮直了吗？'
    if(stage.textContent!==text)stage.textContent=text
  }
  const values=f.front.map(k=>k*deg)
  samples.set(svg,values)
  drawAxle(svg,values)
  for(const k of Object.keys(marks??{})){
    const btn=document.querySelector('[data-do="turn-'+k+'"]')
    if(btn)btn.classList.toggle('primary',marks?.[k]===f.i)
  }
}

function drawAxle(svg,values){
  const label=theta=>Math.abs(theta)<.05?'0.0°':(theta>0?'右':'左')+Math.abs(theta).toFixed(1)+'°'
  svg.setAttribute('aria-label','左前轮'+label(values[0])+'，右前轮'+label(values[1]))
  const compact=svg.closest('.note').classList.contains('short-turn')
  const x=compact?23:49,cy=compact?22:30
  svg.setAttribute('viewBox',compact?'0 0 268 44':'0 0 268 83')
  let html='<path d="M'+x+' '+cy+'H'+(268-x)+'" stroke="#607576" stroke-width="3"/>'+
    '<rect x="103" y="'+(cy-14)+'" width="62" height="28" rx="5" fill="#253333"/>'+
    '<text x="134" y="'+(cy+5)+'" text-anchor="middle" fill="#c6dbd9" font-size="13">车头 ↑</text>'
  for(const [i,a] of values.entries()){
    const cx=i?268-x:x,c=i?'#ffcb72':'#94e3ca'
    html+='<g transform="translate('+cx+' '+cy+')'+(compact?' scale(.69)':'')+'">'+
      '<g transform="rotate('+a+')" stroke="'+c+'"><rect x="-9" y="-21" width="18" height="42" rx="4" fill="#354748" stroke-width="2"/>'+
      '<path d="M-6 -12H6 M-6 -6H6 M-6 6H6 M-6 12H6" opacity=".4"/><path d="M0 -27V27" stroke-width="2"/></g>'+
      '<path d="M0 -29V29" stroke="white" stroke-dasharray="3 5" stroke-width="1.35"/></g>'
    const tx=compact?(i?197:71):cx
    if(compact)html+='<rect x="'+(tx-28)+'" y="10" width="56" height="24" fill="#101719"/>'
    html+='<text x="'+tx+'" y="'+(compact?27:75)+'" text-anchor="middle" font-size="13" fill="'+c+'">'+
      (compact?'':i?'右轮':'左轮')+label(a).replace('右','↗').replace('左','↖')+'</text>'
  }
  svg.innerHTML=html
}
