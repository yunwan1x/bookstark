import test from 'node:test'
import assert from 'node:assert/strict'
import {softwareFrames} from '../src/render/software-frames.js'

test('resize can supersede a stale WebGL submission once until the new drawing buffer catches up',()=>{
  let id=0,blocked=true,flush=0
  const live=new Set()
  const driver={SYNC_GPU_COMMANDS_COMPLETE:18,TIMEOUT_EXPIRED:23,
    fenceSync(type,flags){
      assert.deepEqual([type,flags],[18,0])
      live.add(++id)
      return id
    },
    flush(){flush++},
    clientWaitSync(fence,flags,time){
      assert.ok(live.has(fence))
      assert.equal(flags|time,0)
      return blocked?23:24
    },
    deleteSync(fence){assert.ok(live.delete(fence))}
  }
  const frames=softwareFrames(driver)
  for(let k=0;k<5;k++){
    assert.ok(frames.ready(false))
    frames.submit()
    assert.ok(!frames.ready(false),'do not queue ordinary frames')
    assert.ok(frames.ready(true))
    frames.submit()
    for(let i=0;i<120;i++)assert.ok(!frames.ready(i%2===0),'rotation storm')
    assert.equal(live.size,1)
    blocked=false
    assert.ok(frames.ready(true))
    assert.equal(live.size,0)
    blocked=true
  }
  assert.equal(flush,10)
  frames.submit()
  frames.clear()
  frames.clear()
  assert.ok(frames.ready(false))
  assert.equal(live.size,0)
  frames.submit()
  assert.ok(frames.ready(true))
  frames.submit()
  frames.clear()
  assert.equal(live.size,0)
  frames.submit()
  assert.ok(frames.ready(true),'reopening the scene resets resize eligibility')
  frames.clear()
})

function softwareDriver(){
  const live=new Set()
  let serial=0
  return {
    canvas:new EventTarget(),live,flushes:0,lost:false,failFence:false,
    SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,WAIT_FAILED:3,ALREADY_SIGNALED:4,CONDITION_SATISFIED:5,
    isContextLost(){return this.lost},
    fenceSync(){
      assert.ok(!this.lost)
      if(this.failFence)return null
      live.add(++serial)
      return serial
    },
    clientWaitSync(fence,flags,time){
      assert.ok(!this.lost&&live.has(fence))
      assert.equal(flags|time,0)
      return this.result??this.TIMEOUT_EXPIRED
    },
    flush(){this.flushes++},
    deleteSync(fence){assert.ok(!this.lost&&live.delete(fence))},
    lose(){
      this.lost=true
      live.clear()
      this.canvas.dispatchEvent(new Event('webglcontextlost'))
    }
  }
}

test('failed allocation and failed wait retry a barrier without unlocking or drawing again',()=>{
  const gl=softwareDriver(),frames=softwareFrames(gl)
  gl.failFence=true
  frames.submit()
  for(let i=0;i<8;i++){
    assert.equal(frames.ready(true),false)
    assert.equal(frames.pending,true)
  }
  gl.failFence=false
  assert.equal(frames.ready(false),false)
  assert.equal(gl.live.size,1)
  gl.result=gl.WAIT_FAILED
  assert.equal(frames.ready(false),false)
  assert.equal(gl.live.size,0)
  assert.equal(frames.pending,true)
  gl.result=gl.ALREADY_SIGNALED
  assert.equal(frames.ready(false),false)
  assert.equal(frames.pending,true)
  assert.equal(gl.flushes,2)
  assert.equal(frames.ready(false),true)
  assert.equal(frames.pending,false)
  assert.equal(gl.live.size,0)
})

test('a restored context must redraw and complete before the seat can be picked',()=>{
  const gl=softwareDriver(),frames=softwareFrames(gl)
  frames.submit()
  for(const paused of [false,true]){
    gl.lose()
    if(!paused){
      assert.equal(frames.ready(true),false)
      frames.submit()
    }
    gl.lost=false
    assert.equal(frames.ready(false),true)
    assert.equal(frames.pending,true,'do not retire the old projection in beforeFrame')
    frames.submit()
    assert.equal(frames.pending,true,'wait for the replacement in afterFrame')
    assert.equal(frames.ready(false),false)
    gl.result=gl.CONDITION_SATISFIED
    assert.equal(frames.ready(false),true)
    assert.equal(frames.pending,false)
    assert.equal(gl.live.size,0)
    gl.result=gl.TIMEOUT_EXPIRED
    frames.submit()
  }
  frames.clear()
  gl.lose()
  assert.equal(frames.pending,false,'a closed scene no longer observes loss')
  gl.lost=false
  frames.submit()
  gl.lose()
  gl.lost=false
  assert.equal(frames.ready(false),true)
  assert.equal(frames.pending,true,'reopening the scene resumes observation')
  frames.clear()
})
