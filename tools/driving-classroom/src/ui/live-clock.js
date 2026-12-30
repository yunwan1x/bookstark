// The standalone narration has its own hardware clock and keeps running
// while JavaScript is blocked on a GPU. Time an actual frame before play,
// not the camera's shader warm-up or a cached redraw of a paused image.
// A movie and the 2D fallback do not depend on this queue.
export function liveClock(changed){
  let renderer=null,view=null,sample=null,start=0,frame=0
  let slow=false,recovered=0,playing=false,warmup=false
  // A newly selected camera compiles its shaders before the user
  // plays. Give that one idle pose a larger allowance than moving frames.
  const overdue=cost=>cost>=(playing?145:360)
  function set(value){
    if(value===slow)return
    slow=value
    changed(slow)
  }
  function reset(){
    if(frame)cancelAnimationFrame(frame)
    frame=recovered=0
    warmup=false
    renderer=view=sample=null
    set(false)
  }
  function late(){
    recovered=0
    warmup=!playing
    set(true)
  }
  function check(){
    const cost=performance.now()-start
    if(!document.hidden&&overdue(cost))late()
    if(renderer.busy()){
      frame=requestAnimationFrame(check)
      return
    }
    frame=0
    if(document.hidden)return
    // One fast moving draw disproves a cold-start stall. During an
    // established stall require consecutive draws to avoid audio chatter.
    if(cost<94&&slow&&++recovered>=(warmup&&playing?1:4))set(false)
    if(cost>=94)recovered=0
  }
  function sampleDraw(web,key,output,when,moving=true){
    if(renderer!==web||view!==key)reset()
    renderer=web;view=key
    if(sample===output)return
    if(frame)cancelAnimationFrame(frame)
    sample=output
    playing=moving
    start=when
    frame=requestAnimationFrame(check)
  }
  function probe(){
    // Pointer input may be delivered before the animation frame queued
    // by the previous paint, especially under software rasterisation.
    if(frame&&overdue(performance.now()-start))late()
    return slow
  }
  return {sampleDraw,reset,probe}
}
