import {mirrorEditor,fitHint,setMirrorFit} from '../mirrors/mirror-editor.js'
import {lookAtMirror,mirrorGeometry} from '../mirrors/optics.js'
import {feedRect,feedInside} from '../cockpit/display.js'
import {seatLimits} from './seat-limits.js'
import {defaultEye} from './drivers.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const prefix=n=>n>0?'+'+n:String(n)
const cm=n=>prefix(n)+' cm'
const degree=n=>clamp(Math.round(n*10)/10,-12,12)

// Keep the glyph away from the edge labels even at the mechanical stops.
function padScale(rect){
  return [Math.max(1,rect.width-98),Math.max(1,rect.height-58)]
}
export function seatDrag(rect,bounds,{seat,height}){
  const [w,h]=padScale(rect)
  return (dx,dy)=>[clamp(Math.round(seat+28*dx/w),-14,14),
    clamp(Math.round(height-(bounds.max-bounds.min)*dy/h),bounds.min,bounds.max)]
}

// Match the zoom shader's letterbox and rounded glass. Drag the *image* with
// the finger. The local gain at the pole comes from differentiating the
// reflected ray for a distant feature held fixed. Moving over the glass by
// ds adds (I - ttᵀ)ds/d to the tangential ray and rotates a convex normal
// by ds/R. Mirror tilt contributes 2 cos(incidence) times its rotation.
// Only this input gain is approximate. Rendering still uses the full optics.
export function mirrorDrag(rect,x,y,i,g,[yaw,pitch],entry=rect){
  const hit=feedRect(i,entry.width/entry.height)
  if(!feedInside(i,(x/entry.width-hit.x)/hit.w,(y/entry.height-hit.y)/hit.h))return null
  const r=feedRect(i,rect.width/rect.height)
  const eye=g.eye.clone().sub(g.center).normalize()
  const a=eye.dot(g.right),b=eye.dot(g.up)
  const k=1/(2*g.distance),curve=g.radius?1/g.radius:0
  const horizontal=Math.hypot(g.n.x,g.n.z)
  return (dx,dy)=>{
    const u=dx*g.w/(rect.width*r.w)*180/Math.PI
    const v=-dy*g.h/(rect.height*r.h)*180/Math.PI
    const f=k*(a*u+b*v)
    return [degree(yaw-(u*(k+curve)-a*f)/horizontal),degree(pitch-v*(k+curve)+b*f)]
  }
}

// Draft edits change the live projection but keep the cockpit's aspect ratio.
// Only a completed edit becomes a calibration and replay keyframe.
export function adjustSeat({cfg,car,tab,refresh,meter,blind,finish,entryRect}){
  const app=document.querySelector('#app'),box=document.querySelector('#adjustSeat')
  const world=app.querySelector('#world'),events=new AbortController()
  const $=q=>box.querySelector(q)
  const titles=['座椅','左镜','内镜','右镜']
  const tabs=[-1,0,1,2]
  const bounds=seatLimits(car)
  const zoomed=()=>cfg.expand>=0
  let timeout,repeat,zoom=tab>=0,fit=false,fine=false,drag=null
  const updates=[]
  function stop(){clearTimeout(timeout);clearInterval(repeat)}
  function release(rollback=false){
    if(!drag)return
    const {node,id,start}=drag
    drag=null
    if(node.hasPointerCapture(id))node.releasePointerCapture(id)
    app.removeAttribute('data-seat-drag')
    if(rollback)move(start)
  }
  function exit(apply){
    if(apply&&!valid())return
    stop();release();events.abort()
    box.replaceChildren();box.hidden=true
    app.classList.remove('adjusting')
    delete app.dataset.lens
    delete app.dataset.zoomed
    finish(apply)
  }
  const valid=()=>!$('#fitValue')||$('#fitValue').reportValidity()
  window.addEventListener('blur',()=>{stop();release(true)},{signal:events.signal})
  app.classList.add('adjusting')
  box.hidden=false
  box.innerHTML=`<div class="seatPicker" aria-label="调节部位">${tabs.map(n=>'<button data-part="'+n+'">'+titles[n+1]+'</button>').join('')}</div>
    <div id="seatDirect">
      <div id="seatPad" role="group" tabindex="0" aria-label="拖动或按方向键调座椅，左右调前后，上下调高低" aria-describedby="seatHint">
        <span>升高</span><span>后移</span><span>前移</span><span>降低</span>
        <svg aria-hidden="true" viewBox="0 0 32 32"><path d="M7 4l1 4m1 4 3 10h14M8 27h18" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
      <label for="seatLean">左右探身 <input type="range" id="seatLean" min="-10" max="10" step="1"><output></output></label>
    </div>
    <div id="seatTip"><span id="seatHint"></span></div>
    <div class="seatAux"><button id="seatZoom"></button><button id="seatAim"></button><button id="seatFit"></button></div>
    <div class="seatSmall"><button id="seatFine" aria-controls="seatControls">微调</button><button id="seatReset"></button></div>
    <div class="seatAxes" id="seatControls"></div>
    <div class="seatDone"><button id="seatCancel">取消</button><button class="primary" id="seatApply">完成</button></div>`
  const pad=$('#seatPad'),lean=$('#seatLean')
  const axes=()=>tab<0?[cfg.seat,cfg.height]:cfg.mirror[tab]
  function move(values){
    if(values.every((v,i)=>v===axes()[i]))return
    values.forEach((v,i)=>updates[i](v))
    paint()
  }
  // The triggering down event may already be in flight on the old viewport.
  if(entryRect)setTimeout(()=>{entryRect=null},0)
  function start(e){
    if(drag||fit||e.button!==0)return
    const node=e.currentTarget,seat=tab<0
    if(seat?node!==pad:node!==world||!zoomed())return
    const rect=node.getBoundingClientRect(),entry=entryRect||rect
    entryRect=null
    const delta=seat?seatDrag(rect,bounds,cfg):mirrorDrag(rect,e.clientX-entry.left,e.clientY-entry.top,tab,
      mirrorGeometry({x:0,z:0,yaw:0},car,cfg,tab),cfg.mirror[tab],entry)
    if(!delta)return
    e.preventDefault();e.stopImmediatePropagation()
    node.setPointerCapture(e.pointerId)
    drag={node,id:e.pointerId,x:e.clientX,y:e.clientY,start:[...axes()],delta}
    app.setAttribute('data-seat-drag','')
    if(seat)pad.focus({preventScroll:true})
  }
  function track(e){
    if(!drag||drag.id!==e.pointerId||drag.node!==e.currentTarget)return
    e.stopImmediatePropagation()
    if(e.type==='pointercancel'||e.type==='lostpointercapture'){release(true);return}
    move(drag.delta(e.clientX-drag.x,e.clientY-drag.y))
    if(e.type==='pointerup')release()
  }
  for(const node of [pad,world]){
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
      node.addEventListener(type,type==='pointerdown'?start:track,{capture:true,signal:events.signal})
    }
  }
  box.addEventListener('keydown',e=>{
    if(e.target!==pad&&!e.target.matches('[data-part]'))return
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}[e.key]
    if(!delta||fit||drag)return
    e.preventDefault();e.stopPropagation()
    move(axes().map((v,i)=>tab<0?v+delta[i]:degree(v+delta[i]*.5)))
  },{signal:events.signal})
  lean.oninput=()=>{cfg.side=+lean.value;paint()}
  $('#seatCancel').onclick=()=>exit(false)
  $('#seatApply').onclick=()=>exit(true)
  $('#seatFine').onclick=()=>{if(valid()){fine=!fine;fit=false;draw()}}
  $('#seatFit').onclick=()=>{if(valid()){fit=!fit;fine=false;draw()}}
  $('#seatZoom').onclick=()=>{release();zoom=!zoom;if(!fit)fine=!zoom;paint()}
  $('#seatAim').onclick=()=>{
    cfg.mirror[tab][1]=cfg.mirror[tab][1]>=2?0:3
    draw()
  }
  $('#seatReset').onclick=()=>{
    if(tab<0){cfg.height=clamp(0,bounds.min,bounds.max);cfg.seat=cfg.side=0}
    else if(fit)setMirrorFit(cfg,tab,-1,0)
    else cfg.mirror[tab]=defaultEye().mirror[tab]
    draw()
  }
  for(const b of box.querySelectorAll('[data-part]'))b.onclick=()=>{
    if(!valid())return
    tab=+b.dataset.part
    zoom=tab>=0;fit=fine=false
    draw()
  }
  function paint(){
    Object.assign(cfg,tab<0?{look:0,headPitch:0}:lookAtMirror(car,cfg,tab))
    cfg.expand=tab>=0&&zoom?tab:-1
    app.dataset.lens=tab
    app.toggleAttribute('data-zoomed',zoomed())
    $('#seatDirect').hidden=tab>=0||fine
    $('.seatAux').hidden=tab<0
    $('.seatAxes').hidden=!fit&&!fine
    $('#seatFine').setAttribute('aria-expanded',String(fine))
    $('#seatFine').textContent=fine?(tab<0?'拖动调节':'收起微调'):'微调'
    $('#seatAim').hidden=fit||tab!==0&&tab!==2
    if(tab>=0)$('#seatAim').textContent=cfg.mirror[tab][1]>=2?'泊车下看':'抬高看远'
    $('#seatZoom').textContent=zoomed()?'看实景':'放大镜面'
    $('#seatReset').textContent=fit?'复位标定':'复位'+titles[tab+1]
    $('#seatFit').textContent=fit?'退出标定':tab===1?'镜片位置':'位置与曲率'
    $('#seatFit').setAttribute('aria-pressed',String(fit))
    const hint=$('#seatHint')
    if(tab<0){
      const mid=bounds.max===bounds.min ? .5 : (bounds.max-cfg.height)/(bounds.max-bounds.min)
      pad.style.setProperty('--x',.5+cfg.seat/28)
      pad.style.setProperty('--y',mid)
      meter(lean,cfg.side)
      const leanText=cfg.side?(cfg.side<0?'左':'右')+Math.abs(cfg.side)+' cm':'居中'
      lean.setAttribute('aria-valuetext',leanText)
      $('#seatDirect output').textContent=leanText
      const position='前后 '+cm(cfg.seat)+' · 高低 '+cm(cfg.height)
      if(fine){
        const d=blind(car,cfg)
        hint.textContent='眼高 '+Math.round(car.eye*100+cfg.height)+' cm · 前方盲区'+(Number.isFinite(d)?'约 '+d.toFixed(2)+' m':'超过 80 m')
      }else hint.textContent=cfg.seat||cfg.height?position:'拖动座椅调整前后和高低'
    }else{
      hint.textContent=fit?fitHint(car,cfg,tab):fine?'按视野方向微调镜面':zoomed()?'直接拖动镜中画面':'放大后可拖动镜中画面'
    }
    refresh()
  }
  function draw(){
    stop();release()
    const seat=tab<0,container=$('.seatAxes')
    for(const b of box.querySelectorAll('[data-part]')){
      b.classList.toggle('active',+b.dataset.part===tab)
      b.setAttribute('aria-pressed',String(+b.dataset.part===tab))
    }
    container.replaceChildren()
    container.classList.toggle('fitting',fit)
    if(fit){
      mirrorEditor(container,cfg,tab,titles[tab+1],meter,paint)
      paint()
      return
    }
    for(const i of [0,1]){
      const [label,minus,plus,min,max,step]=seat?
        i?['座椅高低','降低','升高',bounds.min,bounds.max,1]:['座椅前后','后移','前移',-14,14,1]:
        i?['上下','向下','向上',-12,12,.1]:['左右','向左','向右',-12,12,.1]
      const key=seat?(i?'height':'seat'):i
      const target=seat?cfg:cfg.mirror[tab]
      const row=document.createElement('div')
      const id='seatAxis'+i
      row.innerHTML=`<label for="${id}">${seat?'':titles[tab+1]}${label}<output></output></label>
        <button type="button" data-nudge="-1">${minus}</button>
        <input id="${id}" min="${min}" max="${max}" step="${step}" type="range">
        <button type="button" data-nudge="1">${plus}</button>`
      container.append(row)
      const slider=row.querySelector('input'),output=row.querySelector('output')
      function update(v){
        const value=clamp(v,min,max)
        meter(slider,value)
        target[key]=value
        output.textContent=seat?cm(value):prefix(value)+'°'
        slider.setAttribute('aria-valuetext',value?(value<0?minus:plus)+Math.abs(value)+(seat?'厘米':'度'):seat?'默认':'0°')
        for(const b of row.querySelectorAll('button'))b.disabled=+b.dataset.nudge<0?value<=min:value>=max
      }
      updates[i]=update
      update(target[key])
      slider.oninput=()=>{update(+slider.value);paint()}
      for(const b of row.querySelectorAll('button')){
        let repeated=false
        function nudge(){
          if(b.disabled||!b.isConnected){stop();return}
          update(+(target[key]+Number(b.dataset.nudge)*(seat?1:.5)).toFixed(1));paint()
          if(b.disabled)stop()
        }
        b.onpointerdown=e=>{
          stop();repeated=false
          b.setPointerCapture(e.pointerId)
          timeout=setTimeout(()=>{repeated=true;repeat=setInterval(nudge,115);nudge()},370)
        }
        b.onlostpointercapture=b.onpointerup=b.onpointercancel=stop
        b.onclick=e=>{if(!repeated||!e.detail)nudge();repeated=false}
      }
    }
    paint()
  }
  draw()
}
