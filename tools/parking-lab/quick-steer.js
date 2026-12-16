// The same commands drive the keyboard, precision panel and cockpit overlay.
// Command angles are absolute steering-wheel angles, never increments.
export function quickAngle(value,side,limit){
  const magnitude=value==='lock'?limit:Math.min(Number(value),limit)
  return magnitude===0?0:side*magnitude
}
export function precisionTurns(limit){
  const turns=[[180,'半圈'],[360,'1 圈'],[540,'1 圈半']].filter(([a])=>a<=limit)
  if(limit<540&&turns.at(-1)?.[0]!==limit)turns.push([limit,'打满 '+limit+'°'])
  turns.push([0,'回正'])
  return turns
}
export function quickSteering({controls,canUse,select,steer,release,precise,refresh}){
  const opener=document.getElementById('angle'),box=document.getElementById('quickSteer')
  // Browsers synthesize a click for the primary touch only. If the first
  // finger is on a pedal, dispatch the second tap on release inside the
  // same button. Ignore any delayed native click for that touch.
  const taps=new Map()
  let handled=null
  const clickable='#angle,#centerWheel,#quickSteer button,#letGo,#gears button'
  document.addEventListener('pointerdown',e=>{
    if(e.pointerId===handled)handled=null
    if(e.pointerType!=='touch'||e.isPrimary)return
    const target=e.target.closest(clickable)
    if(target&&!target.disabled)taps.set(e.pointerId,target)
  },true)
  document.addEventListener('pointerup',e=>{
    const b=taps.get(e.pointerId)
    if(!b)return
    taps.delete(e.pointerId)
    handled=e.pointerId
    if(b.contains(document.elementFromPoint(e.clientX,e.clientY)))b.click()
  },true)
  document.addEventListener('pointercancel',e=>taps.delete(e.pointerId),true)
  window.addEventListener('blur',()=>taps.clear())
  document.addEventListener('click',e=>{
    if(e.detail&&e.pointerType==='touch'&&e.pointerId===handled&&e.target.closest(clickable)){
      e.preventDefault();e.stopImmediatePropagation()
    }
  },true)
  const get=id=>box.querySelector('#'+id)
  function close(){
    if(box.hidden)return
    box.hidden=true
    opener.setAttribute('aria-expanded','false')
    refresh()
  }
  opener.onclick=()=>{
    if(!box.hidden)return close()
    if(!canUse())return
    box.hidden=false
    opener.setAttribute('aria-expanded','true')
    refresh()
  }
  const sides=box.querySelectorAll('[data-side]'),amounts=box.querySelectorAll('[data-turn]')
  for(const b of sides)b.onclick=()=>{select(+b.dataset.side);refresh()}
  for(const b of amounts)b.onclick=()=>{
    const {side,limit}=controls()
    steer(quickAngle(b.dataset.turn,side,limit))
  }
  get('openPrecise').onclick=()=>{close();precise()}
  get('releaseTurn').onclick=()=>{release();close()}
  get('quickClose').onclick=close
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#quickSteer,#drive'))close()
  },true)
  function sync(st){
    const {side,limit,fixed,pending,canRelease}=controls()
    opener.classList.toggle('fixed',fixed&&canRelease)
    if(box.hidden)return
    if(!canUse())return close()
    const label=value=>(Math.abs(value)<.5?'':value<0?'左 ':'右 ')+Math.round(Math.abs(value))+'°'
    get('turnActual').textContent=label(st.wheel)
    for(const b of sides)b.setAttribute('aria-pressed',String(+b.dataset.side===side))
    const target=pending??st.wheel
    for(const b of amounts){
      const lock=b.dataset.turn==='lock'
      const v=lock?limit:Number(b.dataset.turn)
      b.setAttribute('aria-pressed',String((v!==0||pending===0)&&Math.abs(v*side-target)<.01&&(lock||v<limit)))
      if(lock)b.title='本车单侧限位 '+limit+'°'
    }
    get('releaseTurn').hidden=!fixed||!canRelease
    get('turnState').textContent=pending!=null?'目标 '+label(pending):fixed?'已定角':
      st.returnMotion?'松手回正中':'打满 '+limit+'°'
  }
  return {close,sync,active:()=>!box.hidden}
}
