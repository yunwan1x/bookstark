// A software WebGL device may still be drawing the previous view after
// the player rotates the screen. Keep the ordinary one-frame backpressure,
// but admit one replacement at a new size. Bound rapid rotations by the
// completion of that replacement, not the rate of resize notifications.
export function softwareFrames(gl){
  let fence=null,pending=false,reframing=false,redraw=false,watching=false
  function release(){
    if(fence)gl.deleteSync(fence)
    fence=null
  }
  function invalidate(){
    // Context loss destroys every old sync. The restored context needs
    // a real draw before a new fence can certify its picking map.
    fence=null
    pending=redraw=true
    reframing=false
  }
  function lost(){
    if(!gl.isContextLost?.())return false
    invalidate()
    return true
  }
  function mark(){
    pending=true
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    if(fence)gl.flush()
  }
  return {
    get pending(){return pending},
    ready(resized){
      if(lost())return false
      if(!pending||redraw)return true
      if(!fence){
        // An allocation or wait failed in this context. Retry only the
        // barrier, once per poll, without queueing another scene.
        mark()
        return false
      }
      const state=gl.clientWaitSync(fence,0,0)
      if(lost())return false
      if(state===gl.TIMEOUT_EXPIRED){
        if(!resized||reframing)return false
        reframing=true
        return true
      }
      release()
      if(state===gl.WAIT_FAILED)return false
      pending=reframing=false
      return true
    },
    submit(){
      // A whole loss/restore cycle can happen between two animation ticks.
      if(!watching&&gl.canvas){
        gl.canvas.addEventListener('webglcontextlost',invalidate)
        watching=true
      }
      if(lost())return
      release()
      redraw=false
      mark()
    },
    clear(){
      if(watching)gl.canvas.removeEventListener('webglcontextlost',invalidate)
      watching=false
      if(!lost())release()
      pending=redraw=reframing=false
    }
  }
}
