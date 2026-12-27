// Overlay owns all pointers while walking. The joystick, look/pinch pair,
// quick-step and elevation controls can each have a different finger.
export function walkInput(root,read,action){
  const pad=root.querySelector('#walkStick'),knob=pad.firstElementChild
  const keys=new Set(),look=new Map(),held=new Map(),taps=new Map()
  let finger=null,x=0,y=0
  const movement=['w','a','s','d','q','e','arrowup','arrowdown','arrowleft','arrowright','shift']
  const down=k=>keys.has(k)||[...held.values()].includes(k)
  function values(){
    return {right:x+Number(down('d')||down('arrowright'))-Number(down('a')||down('arrowleft')),
      forward:y+Number(down('w')||down('arrowup'))-Number(down('s')||down('arrowdown')),
      rise:Number(down('e'))-Number(down('q')),fast:down('shift')}
  }
  function key(e){
    if(root.hidden)return
    const k=e.key.toLowerCase()
    // A modifier can be pressed between a movement key's down and up.
    if(e.type==='keyup')keys.delete(k)
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(k==='tab'||k==='enter'&&e.target.closest?.('button'))return
    e.stopImmediatePropagation()
    e.preventDefault()
    if(e.type==='keyup'||e.repeat)return
    if(k==='m'&&e.shiftKey)action('sound')
    else if(movement.includes(k))keys.add(k)
    else if(/^[1-8]$/.test(k))action('place'+(Number(k)-1))
    else action(({t:'task',i:'alternate',m:'tour',j:'coach',y:'board',escape:'return',r:'auto',v:'view',g:'hide',h:'hide',' ':'stop',c:'driver',f:'find'})[k])
  }
  window.addEventListener('keydown',key,true)
  window.addEventListener('keyup',key,true)
  function stick(e){
    const r=pad.getBoundingClientRect()
    let dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2
    const d=Math.hypot(dx,dy),max=r.width*.33
    if(d>max){dx*=max/d;dy*=max/d}
    x=d>4?dx/max:0;y=d>4?-dy/max:0
    knob.style.transform='translate('+dx+'px,'+dy+'px)'
  }
  function finish(id){
    if(finger===id){
      finger=null;x=y=0
      knob.style.transform=''
    }
    look.delete(id);taps.delete(id)
    if(held.delete(id))for(const b of root.querySelectorAll('[data-hold]'))b.classList.toggle('held',down(b.dataset.hold))
  }
  function release(){
    keys.clear()
    if(finger!==null)finish(finger)
    for(const id of held.keys())finish(id)
    look.clear();taps.clear()
  }
  function span(){
    if(look.size!==2)return 0
    const [a,b]=look.values()
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  function update(e){
    const q=read()
    if(!q)return
    if(e.pointerId===finger){stick(e);return}
    const old=look.get(e.pointerId)
    if(!old)return
    const before=span(),dx=e.clientX-old.x,dy=e.clientY-old.y
    old.x=e.clientX;old.y=e.clientY
    if(look.size===1){
      const factor=2.67/Math.min(965,Math.max(392,root.clientWidth))
      q.turn(-dx*factor,dy*factor)
    }else if(before>12&&span()>12)q.zoomBy(Math.log(before/span()))
  }
  root.onpointerdown=e=>{
    if(e.button!==0)return
    const id=e.pointerId,b=e.target.closest('button')
    // A touchscreen may omit the synthetic click immediately after a
    // joystick drag. Capture the tap on the overlay so the compatibility
    // click targets the overlay, not the button, and activate on release.
    if(b&&!b.dataset.hold){
      if(e.pointerType==='touch'&&!b.disabled&&b.dataset.do){
        e.preventDefault()
        root.setPointerCapture(id)
        taps.set(id,b)
      }
      return
    }
    if(!read())return
    e.preventDefault()
    root.setPointerCapture(id)
    if(b){
      held.set(id,b.dataset.hold)
      b.classList.add('held')
    }else if(pad.contains(e.target)&&finger===null){
      finger=id;stick(e)
    }else if(look.size<2)look.set(id,{x:e.clientX,y:e.clientY})
  }
  root.onpointermove=update
  root.onpointercancel=root.onlostpointercapture=e=>finish(e.pointerId)
  root.onpointerup=e=>{
    const b=taps.get(e.pointerId)
    finish(e.pointerId)
    if(!b||b.disabled)return
    const r=b.getBoundingClientRect()
    if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)action(b.dataset.do)
  }
  root.onclick=e=>{
    if(e.pointerType!=='touch'||!e.detail)action(e.target.closest('button')?.dataset.do)
  }
  root.onwheel=e=>{e.preventDefault();read()?.zoomBy(Math.sign(e.deltaY)*.123)}
  root.oncontextmenu=e=>e.preventDefault()
  return {release,values}
}
