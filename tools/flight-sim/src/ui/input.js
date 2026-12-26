export function controls(container,onAction) {
  const active=new Set(), pointers=new Map()
  const tiller=container.querySelector('#tiller')
  function center(){tiller.value=0}
  for(const type of ['pointerup','pointercancel','lostpointercapture','keyup','blur'])tiller.addEventListener(type,center)
  const hold=new Set(['Comma','Period','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE','Space','BracketLeft','BracketRight'])
  const stride=new Set(['KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
  let enabled=false,walking=false
  const buttons=[...container.querySelectorAll('[data-code]')]
  const held=code=>+(active.has(code)||[...pointers.values()].includes(code))
  function clear(){
    center()
    active.clear()
    pointers.clear()
    buttons.forEach(btn=>btn.classList.remove('held'))
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(!enabled){
      if(!e.repeat && (e.code==='KeyP'||e.code==='Escape')&&onAction(e.code))e.preventDefault()
      return
    }
    if(e.code==='Space'&&e.target.matches?.('#deckHits button:focus-visible,#servicePanel button:focus-visible'))return
    if((walking?stride:hold).has(e.code)){
      e.preventDefault()
      active.add(e.code)
    }else if(!e.repeat && onAction(e.code))e.preventDefault()
  })
  window.addEventListener('keyup',e=>active.delete(e.code))
  window.addEventListener('blur',clear)
  for (const el of buttons) {
    el.onpointerdown=e=>{
      if(!enabled)return
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,el.dataset.code)
      el.classList.add('held')
    }
    el.onlostpointercapture=e=>{
      pointers.delete(e.pointerId)
      el.classList.remove('held')
    }
    el.oncontextmenu=e=>e.preventDefault()
  }
  return {
    set(on,onFoot=false){clear();enabled=on;walking=onFoot},
    walk(){return {ahead:held('KeyW')-held('KeyS')+held('ArrowUp')-held('ArrowDown'),
      across:held('KeyD')-held('KeyA'),look:held('ArrowRight')-held('ArrowLeft'),
      run:held('ShiftLeft')||held('ShiftRight')}},
    read(){return {tiller:tiller.closest('[hidden]')?0:Number(tiller.value)/100,leftBrake:held('Comma'),rightBrake:held('Period'),
      trim:held('BracketRight')-held('BracketLeft'),power:held('KeyW')-held('KeyS'),brake:held('Space'),pull:held('ArrowDown')-held('ArrowUp'),
      turn:held('ArrowRight')-held('ArrowLeft'),rudder:held('KeyE')-held('KeyQ')}}
  }
}
