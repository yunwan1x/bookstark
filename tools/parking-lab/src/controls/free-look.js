import {clampPitch} from '../camera/eye-pose.js'

const rad=Math.PI/180
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const yaw=x=>clamp(x,-Math.PI,Math.PI)
const leftRight=(v,left,right)=>Math.round(Math.abs(v/rad))?(v<0?left:right)+Math.round(Math.abs(v/rad))+'°':'0°'
const $=q=>document.querySelector(q)

// Relative mouse motion controls the angle. A thumbstick instead requests
// an angular velocity, keeping large turns possible on small screens.
export function thumbRate(x,y){
  const length=Math.hypot(x,y)
  if(length<=.1)return {x:0,y:0}
  const gain=Math.pow(Math.min(1,(length-.1)/.9),1.45)/length
  return {x:x*gain,y:y*gain}
}
export function lookStep(eye,rate,dt){
  return {look:yaw(eye.look+rate.x*155*rad*dt),
    headPitch:clampPitch(eye.headPitch-rate.y*80*rad*dt)}
}
export function lookBetween(a,b,t){
  if(t>=1)return b
  if(t<=0)return a
  // The driver cannot rotate straight through the headrest from one
  // shoulder to the other. Pass through forward rather than wrapping yaw.
  const blend=t*t*(3-2*t)
  return {look:a.look+(b.look-a.look)*blend,headPitch:a.headPitch+(b.headPitch-a.headPitch)*blend}
}

export function bindFreeLook({cfg,renderer,refresh,menu,head,canUse,aimMirror}){
  const world=$('#world'),app=$('#app'),view=$('#viewToggle span')
  $('#headBar').insertAdjacentHTML('afterbegin',
    '<button id="freeLookToggle" aria-pressed="false" aria-controls="lookControls"><span>自由观察</span><small>摇杆与快捷视角</small><kbd>G</kbd></button>')
  const toggle=$('#freeLookToggle')
  const labels={backLeft:'左后',left:'左镜',front:'正前',right:'右镜',backRight:'右后'}
  app.insertAdjacentHTML('beforeend',
    '<section id="lookControls" aria-label="自由观察" hidden>'+
    '<div id="lookPad" title="拖动摇杆控制视线，松手保持朝向"><output for="lookPad"></output>'+
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M46 10l4-4 4 4M90 46l4 4-4 4M54 90l-4 4-4-4M10 54l-4-4 4-4" /></svg><i></i></div>'+
    '<div id="lookPresets" role="group" aria-label="快捷视角，短按保持，长按松开返回">'+
    Object.entries(labels).map(([k,v])=>'<button data-gaze="'+k+'" title="'+v+' · 点按保持，长按松开返回">'+v+'</button>').join('')+
    '</div></section>')
  const layer=$('#lookControls'),pad=$('#lookPad'),thumb=pad.querySelector('i'),label=pad.querySelector('output')
  const presets=Array.from($('#lookPresets').children)
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
  let enabled=false,gesture=null,motion=null,held=null
  const quick=$('#quickSteer')
  const active=()=>enabled||!!gesture
  const allowed=()=>canUse()&&!menu.active()&&quick.hidden&&!document.hidden
  const pose=()=>({look:cfg.look,headPitch:cfg.headPitch})
  function goal(key){
    if(key==='left'||key==='right')return aimMirror(key==='left'?0:2)
    return {look:(key==='backLeft'?-135:key==='backRight'?135:0)*rad,headPitch:0}
  }
  function aim({look,headPitch}){
    if(cfg.look===look&&cfg.headPitch===headPitch)return
    cfg.look=look;cfg.headPitch=headPitch;refresh()
  }
  function travel(to){
    const from=pose(),angle=Math.hypot(to.look-from.look,to.headPitch-from.headPitch)/rad
    motion=angle>.01&&!reduceMotion.matches?{from,to,t:0,duration:Math.min(.28,.1+angle/800)}:null
    if(!motion)aim(to)
    refresh()
  }
  function releasePointer(p){
    if(p?.el.hasPointerCapture(p.id))p.el.releasePointerCapture(p.id)
  }
  function endDrag(){
    const prev=gesture
    gesture=null
    releasePointer(prev)
    pad.classList.remove('deflected')
    pad.style.removeProperty('left');pad.style.removeProperty('top')
    thumb.style.transform=''
  }
  function cancel(exit=true){
    if(!active()&&!held&&!motion)return
    const prev=held
    held=null;motion=null
    endDrag()
    releasePointer(prev)
    if(prev)aim(prev.eye)
    if(exit)enabled=false
    refresh()
  }
  function switchMode(){
    if(!canUse())return
    menu.close()
    head.close()
    cancel(false)
    enabled=!enabled
    refresh()
  }
  toggle.onclick=switchMode
  function sync(){
    const available=canUse()
    toggle.hidden=!available
    if(!available)cancel()
    toggle.setAttribute('aria-pressed',String(enabled))
    toggle.firstElementChild.textContent=enabled?'退出自由观察':'自由观察'
    toggle.querySelector('small').textContent=enabled?'保留当前朝向':'摇杆与快捷视角'
    const visible=available&&active()&&!menu.active()
    layer.hidden=!visible||!quick.hidden
    app.classList.toggle('free-looking',visible)
    if(!visible)return
    view.textContent='自由观察'
    if(layer.hidden)return
    label.textContent=leftRight(cfg.look,'左转 ','右转 ')+' · '+leftRight(cfg.headPitch,'低头 ','抬头 ')
    for(const b of presets){
      const a=goal(b.dataset.gaze)
      b.setAttribute('aria-pressed',String(Math.hypot(a.look-cfg.look,a.headPitch-cfg.headPitch)<.5*rad))
    }
  }
  function tick(dt){
    if(!gesture&&!motion&&!held)return
    if(!allowed())return cancel(false)
    if(gesture?.rate)aim(lookStep(cfg,gesture.rate,dt))
    if(motion){
      motion.t+=dt
      aim(lookBetween(motion.from,motion.to,motion.t/motion.duration))
      if(motion.t>=motion.duration)motion=null
    }
  }

  function deflect(dx,dy){
    const r=gesture.radius
    const scale=Math.max(1,Math.hypot(dx,dy)/r)
    gesture.rate=thumbRate(dx/r,dy/r)
    thumb.style.transform='translate('+dx/scale+'px,'+dy/scale+'px)'
  }
  function start(e){
    if(!allowed()||gesture||held||e.defaultPrevented)return
    const fixed=e.currentTarget===pad,mouse=e.pointerType==='mouse'
    const r=world.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
    const right=mouse&&e.button===2
    if(!right&&e.button!==0)return
    if(!fixed){
      if(renderer.sight?.wheelHit(x,y,r.width,r.height))return
      if(!enabled&&!right&&(mouse||x<.68))return
    }
    // Use a pointer of our own, separate from the steering, gas and brake
    // captures. Dragging on the actual rim always goes to bindDriving.
    e.preventDefault()
    e.stopImmediatePropagation()
    motion=null
    const el=e.currentTarget
    el.setPointerCapture(e.pointerId)
    gesture={id:e.pointerId,el,start:pose(),x:e.clientX,y:e.clientY,r}
    const stick=fixed||!mouse&&x>=.5
    if(stick){
      sync()
      const box=pad.getBoundingClientRect()
      gesture.radius=box.width*.32
      if(fixed){
        gesture.x=box.x+box.width/2;gesture.y=box.y+box.height/2
      }else{
        const a=app.getBoundingClientRect(),radius=box.width/2
        pad.style.left=clamp(e.clientX-a.x-radius,8,a.width-box.width-8)+'px'
        pad.style.top=clamp(e.clientY-a.y-radius,36,a.height-box.height-8)+'px'
      }
      pad.classList.add('deflected')
      deflect(e.clientX-gesture.x,e.clientY-gesture.y)
    }
    refresh()
  }
  function move(e){
    if(gesture?.id!==e.pointerId||gesture.el!==e.currentTarget)return
    if(!allowed())return cancel(false)
    const {x,y,r,start,rate}=gesture
    const dx=e.clientX-x,dy=e.clientY-y
    if(rate)deflect(dx,dy)
    else aim({look:yaw(start.look+dx*5/r.width),headPitch:clampPitch(start.headPitch-dy*1.5/r.height)})
  }
  function finish(e){
    if(gesture?.id!==e.pointerId||gesture.el!==e.currentTarget)return
    if(e.type==='pointerup')move(e)
    endDrag();refresh()
  }
  for(const el of [world,pad]){
    el.addEventListener('pointerdown',start,true)
    el.addEventListener('pointermove',move,true)
    for(const k of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(k,finish,true)
    el.addEventListener('contextmenu',e=>{if(allowed())e.preventDefault()})
  }
  function finishPreset(e){
    if(held?.id!==e.pointerId||held.el!==e.currentTarget)return
    const prev=held
    held=null
    releasePointer(prev)
    if(e.type!=='pointerup'||e.timeStamp-prev.time>=330)travel(prev.eye)
  }
  for(const b of presets){
    b.onpointerdown=e=>{
      if(!allowed()||e.button!==0||held||gesture)return
      e.preventDefault()
      held={el:b,id:e.pointerId,eye:pose(),time:e.timeStamp}
      b.setPointerCapture(e.pointerId)
      travel(goal(b.dataset.gaze))
    }
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=finishPreset
    b.oncontextmenu=e=>e.preventDefault()
    b.onclick=e=>{if(!e.detail&&allowed()&&!gesture&&!held)travel(goal(b.dataset.gaze))}
  }
  $('#faceFront').addEventListener('click',()=>cancel(false),true)
  world.addEventListener('dblclick',()=>cancel(false),true)
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('input,textarea,[contenteditable=true]'))return
    const key=e.key.toLowerCase()
    if(key==='g'&&canUse()&&!app.classList.contains('coachDuty')&&!e.repeat){
      e.preventDefault();e.stopImmediatePropagation();switchMode()
    }else if(key==='escape'&&active()&&!menu.active()&&quick.hidden){
      e.preventDefault();e.stopImmediatePropagation();cancel()
    }else if(['j','k','l','0'].includes(key)&&!e.repeat)cancel(false)
  },true)
  window.addEventListener('blur',()=>cancel())
  return {sync,tick,cancel,active}
}
