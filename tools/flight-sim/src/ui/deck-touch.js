// In flight, start on the glass or lining. Two live levers and brake
// pedals always keep their own pointers. In inspection all controls are
// read-only, so even a tightly packed keypad can be spread in place.
const slop=12 // CSS pixels of fingertip travel while holding a readout

export function deckTouch(stage,hits,apply,pan){
  const points=new Map()
  let origin,active=false,reading=null
  function reset(anchor=null){
    origin=null
    active=false
    reading=anchor
  }
  const start=(e,inspect=false)=>{
    if(e.pointerType!=='touch')return
    const point=[e.clientX,e.clientY]
    reset(inspect&&!points.size?point:null)
    points.set(e.pointerId,point)
  }
  function pair(){
    const [[x,y],[u,v]]=points.values()
    return {x:(x+u)/2,y:(y+v)/2,length:Math.hypot(x-u,y-v)}
  }
  function move(e){
    const previous=points.get(e.pointerId)
    if(!previous)return false
    const before=points.size===2&&(origin||pair())
    points.set(e.pointerId,[e.clientX,e.clientY])
    if(!before){
      if(points.size>1)return true
      if(!reading)return false
      // Use the same finger's client coordinates across a pinch handoff.
      // Subtract the dead zone once, then even fine reversals track 1:1.
      const [x,y]=active?previous:reading
      const dx=e.clientX-x,dy=e.clientY-y,length=Math.hypot(dx,dy)
      if(!active&&length<=slop)return true
      const scale=active?1:(length-slop)/length
      const {width,height}=stage.getBoundingClientRect()
      if(width&&height){
        pan(dx*scale/width,dy*scale/height)
        active=true
      }
      return true
    }
    const after=pair()
    if(before.length<8)return true
    // A simultaneous drag can briefly bring one finger within a few
    // pixels of the other's previous position. Suppress that intermediate
    // scale without replacing the valid starting distance and midpoint.
    origin=before
    if(after.length<8)return true
    const {left,top,width,height}=stage.getBoundingClientRect()
    if(width&&height){
      // A browser delivers each finger separately. Anchor both to the
      // initial pair, avoiding a transient zoom stop between move events.
      apply({width,height,begin:!active,factor:after.length/before.length,
        x:(before.x-left)/width,y:(before.y-top)/height,
        u:(after.x-left)/width,v:(after.y-top)/height})
      active=true
    }
    return true
  }
  // A finger spreading from a clear area can land on a switch. Reserve
  // that second contact for the gesture before the switch sees it. A
  // first contact on a control retains its original drag and tap logic.
  hits.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return
    if(!points.size){
      if(!hits.classList.contains('inspecting'))return
      // Let the control receive its original pointerdown to describe it.
      // A deliberate drag can then pan, even on a fully covered keypad.
      stage.setPointerCapture(e.pointerId)
      start(e,true)
      return
    }
    e.preventDefault()
    e.stopPropagation()
    stage.setPointerCapture(e.pointerId)
    start(e)
  },true)
  function release(id){
    if(stage.hasPointerCapture(id))stage.releasePointerCapture(id)
  }
  function clear(){
    for(const id of points.keys())release(id)
    points.clear()
    reset()
  }
  stage.addEventListener('pointerup',e=>{
    // On a busy compositor the last position can be delivered on the
    // release itself. Commit that sample before dropping either contact.
    const point=points.get(e.pointerId)
    if(!point)return
    if((points.size===2||reading)&&(e.clientX!==point[0]||e.clientY!==point[1]))move(e)
    points.delete(e.pointerId)
    release(e.pointerId)
    // Both lift orders start a fresh hold at the remaining fingertip.
    const held=points.size===1&&hits.classList.contains('inspecting')
    reset(held?points.values().next().value:null)
  })
  for(const event of ['pointercancel','lostpointercapture'])stage.addEventListener(event,e=>{
    // A normal release also emits lostpointercapture, after pointerup.
    if(points.has(e.pointerId))clear()
  })
  window.addEventListener('blur',clear)
  window.addEventListener('resize',clear)
  return {start,move,clear}
}
