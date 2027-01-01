export function controls(container,onAction) {
  const active=new Set(), pointers=new Map()
  const tiller=container.querySelector('#tiller')
  function center(){tiller.value=0}
  for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])tiller.addEventListener(type,center)
  tiller.addEventListener('keyup',e=>{
    if(['Home','End','PageUp','PageDown'].includes(e.code))center()
  })
  const hold=new Set(['Comma','Period','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE','Space','BracketLeft','BracketRight'])
  const stride=new Set(['KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
  const survey=new Set([...stride,'KeyQ','KeyE'])
  let enabled=false,walking=false,observing=false,suspended=false
  const buttons=[...container.querySelectorAll('[data-code]')]
  const held=code=>+(active.has(code)||[...pointers.values()].includes(code))
  function releaseButtons(){
    center()
    pointers.clear()
    buttons.forEach(btn=>btn.classList.remove('held'))
  }
  function clear(){
    active.clear()
    releaseButtons()
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||observing&&e.target.id==='worldPlace'&&!['KeyO','Escape','KeyV'].includes(e.code))return
    if(!enabled||suspended){
      if(!e.repeat && (e.code==='KeyP'||e.code==='Escape')&&onAction(e.code))e.preventDefault()
      return
    }
    if(e.code==='Space'&&e.target.matches?.('#deckHits button:focus-visible,#servicePanel button:focus-visible'))return
    if((observing?survey:walking?stride:hold).has(e.code)){
      e.preventDefault()
      // A repeat can outlive blur, pause, or a switch from walking to flying.
      if(!e.repeat)active.add(e.code)
    }else if(!e.repeat && onAction(e.shiftKey&&e.code==='KeyV'&&!walking&&!observing?'wide':e.code))e.preventDefault()
  })
  window.addEventListener('keyup',e=>active.delete(e.code))
  window.addEventListener('blur',clear)
  // A rotation moves the flight pad under the fingers. Clear captured
  // touches independently of a deliberately held physical key.
  window.addEventListener('resize',releaseButtons)
  for (const el of buttons) {
    el.onpointerdown=e=>{
      if(!enabled||suspended||e.button!==0)return
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,el.dataset.code)
      el.classList.add('held')
    }
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
      pointers.delete(e.pointerId)
      if(![...pointers.values()].includes(el.dataset.code))el.classList.remove('held')
    }
    el.oncontextmenu=e=>e.preventDefault()
  }
  return {
    releaseButtons,
    // Preserve flight/walk mode if pause or seat changes interrupt recovery.
    suspend(value){clear();suspended=value},
    set(on,onFoot=false,inWorld=false){clear();enabled=on;walking=onFoot;observing=inWorld},
    survey(){return {ahead:held('KeyW')-held('KeyS'),across:held('KeyD')-held('KeyA'),
      turn:held('ArrowRight')-held('ArrowLeft'),tilt:held('ArrowDown')-held('ArrowUp'),
      lift:held('KeyE')-held('KeyQ'),run:held('ShiftLeft')||held('ShiftRight')}},
    walk(){return {ahead:held('KeyW')-held('KeyS')+held('ArrowUp')-held('ArrowDown'),
      across:held('KeyD')-held('KeyA'),look:held('ArrowRight')-held('ArrowLeft'),
      run:held('ShiftLeft')||held('ShiftRight')}},
    read(){return {tiller:tiller.closest('[hidden]')?0:Number(tiller.value)/100,leftBrake:held('Comma'),rightBrake:held('Period'),
      trim:held('BracketRight')-held('BracketLeft'),power:held('KeyW')-held('KeyS'),brake:held('Space'),pull:held('ArrowDown')-held('ArrowUp'),
      turn:held('ArrowRight')-held('ArrowLeft'),rudder:held('KeyE')-held('KeyQ')}}
  }
}
