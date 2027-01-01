import test from 'node:test'
import assert from 'node:assert/strict'
import {frameQueue} from '../src/rendering/frame-queue.js'

function fixture(){
  let next=0,lost=false
  const completed=new Set(),deleted=[],waited=[]
  const queue=frameQueue({
    SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,
    isContextLost:()=>lost,
    fenceSync(condition,flags){
      assert.equal(condition,1);assert.equal(flags,0)
      return ++next
    },
    clientWaitSync(fence,flags,ns){
      assert.equal(ns,0);assert.equal(flags,0)
      waited.push(fence)
      return completed.has(fence)?3:2
    },
    deleteSync:f=>deleted.push(f)
  })
  return {queue,completed,deleted,waited,loss:v=>{lost=v}}
}
test('two queued frames yield to the browser until the older fence signals, without a blocking wait',()=>{
  const {queue,completed,deleted,waited}=fixture()
  assert.equal(queue.poll(0),undefined)
  queue.submit()
  assert.equal(queue.poll(16),undefined)
  queue.submit()
  assert.equal(queue.poll(32),'busy')
  assert.equal(queue.poll(880),'waiting')
  completed.add(1)
  assert.equal(queue.poll(901),undefined)
  assert.deepEqual(waited,[1,1,1])
  assert.deepEqual(deleted,[1])
  queue.submit()
  queue.clear()
  assert.deepEqual(deleted,[1,2,3])
})
test('a stale fence cannot stop a trip forever, and restored contexts never see old sync handles',()=>{
  const {queue,deleted,waited,loss}=fixture()
  queue.submit();queue.submit()
  queue.poll(16)
  assert.equal(queue.poll(4020),'timeout')
  assert.equal(queue.poll(4021),undefined)
  assert.deepEqual(deleted,[1])
  queue.submit()
  assert.equal(queue.poll(4022),'busy')
  loss(true)
  assert.equal(queue.poll(4030),'lost')
  loss(false)
  assert.equal(queue.poll(4050),undefined)
  assert.deepEqual(deleted,[1])
  assert.deepEqual(waited,[1,1,2])
})
