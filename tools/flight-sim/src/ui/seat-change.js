// Projection is synchronous, but a software GL device can keep showing the
// previous view after submission. During a change of station keep the seat
// strip and flight controls alive, without accepting a pick on either map.
export function seatChange(bar,layer){
  let submitted=false
  function end(){
    if(!layer.inert)return
    submitted=false
    bar.removeAttribute('aria-busy')
    layer.inert=false
  }
  return {
    begin(){
      // A second request supersedes a submitted but unfinished projection.
      submitted=false
      bar.setAttribute('aria-busy','true')
      layer.inert=true
    },
    beforeFrame(pending){
      // A resized buffer can be submitted before its predecessor retires.
      if(submitted&&!pending)end()
    },
    afterFrame(pending){
      if(!layer.inert)return
      if(pending)submitted=true
      else end()
    },
    end
  }
}

// An implicit touch capture can outlive a camera change. Only gestures
// that started on this view may move it. Keep fingers that began during
// the switch out of the next two-finger gesture until they lift.
export function stationPointers(stage,hits){
  const active=new Map(),held=new Set()
  function down(e){
    const touch=e.pointerType==='touch'
    if(hits.inert||touch&&held.size){
      e.preventDefault()
      e.stopImmediatePropagation()
      if(touch)held.add(e.pointerId)
      stage.setPointerCapture(e.pointerId)
    }else active.set(e.pointerId,touch)
  }
  function release(e){
    active.delete(e.pointerId)
    held.delete(e.pointerId)
  }
  function change(){
    for(const [id,touch] of active){
      if(touch)held.add(id)
      if(stage.hasPointerCapture(id))stage.releasePointerCapture(id)
    }
    active.clear()
  }
  for(const node of [stage,hits])node.addEventListener('pointerdown',down,true)
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,release,true)
  window.addEventListener('blur',()=>{change();held.clear()})
  return {change,owns:e=>active.has(e.pointerId)}
}
