// A highway frame can contain several hundred draws (mirrors, reflections,
// moving shadows and the main view). Check the GPU without waiting on it.
// Track two frames. A timed-out sync frees only one slot, so a struggling
// device never receives a new burst of both frames after a long delay.
export function frameQueue(gl){
  const pending=[]
  let stalledAt
  function clear(){
    if(!gl.isContextLost())for(const fence of pending)gl.deleteSync(fence)
    pending.length=0
    stalledAt=undefined
  }
  function poll(now){
    if(gl.isContextLost()){
      clear()
      return 'lost'
    }
    if(pending.length<2)return
    const fence=pending[0]
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
      stalledAt??=now
      if(now-stalledAt<4000)return now-stalledAt<800?'busy':'waiting'
      // Don't let a stale handle stop a trip indefinitely. Keep the
      // second fence, which also covers the preceding frame's commands.
      gl.deleteSync(pending.shift())
      stalledAt=undefined
      return 'timeout'
    }
    gl.deleteSync(pending.shift())
    stalledAt=undefined
  }
  function submit(){
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    if(fence)pending.push(fence)
  }
  return {poll,submit,clear}
}
