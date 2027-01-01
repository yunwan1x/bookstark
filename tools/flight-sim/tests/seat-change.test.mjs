import test from 'node:test'
import assert from 'node:assert/strict'
import {seatChange,stationPointers} from '../src/ui/seat-change.js'
import {softwareFrames} from '../src/render/software-frames.js'

test('station picks wait through stale frames, superseded camera requests and a resize',()=>{
  const attributes=new Map(),layer={inert:false}
  const bar={setAttribute:(key,val)=>attributes.set(key,val),removeAttribute:key=>attributes.delete(key)}
  const seat=seatChange(bar,layer)
  const busy=value=>{
    assert.equal(layer.inert,value)
    assert.equal(attributes.get('aria-busy'),value?'true':undefined)
  }
  let ready=false,serial=0
  const device=softwareFrames({
    TIMEOUT_EXPIRED:1,SYNC_GPU_COMMANDS_COMPLETE:2,
    clientWaitSync(){return ready?3:1},fenceSync(){return ++serial},
    deleteSync(){},flush(){}
  })
  function draw(resize=false){
    if(!device.ready(resize))return
    seat.beforeFrame(device.pending)
    device.submit()
    seat.afterFrame(device.pending)
  }
  draw()
  busy(false)
  seat.begin()
  busy(true)
  for(let i=0;i<25;i++)draw()
  assert.equal(serial,1)
  ready=true
  draw()
  busy(true)
  seat.begin()  // crew changed their mind while that frame was in the queue
  draw()
  busy(true)
  ready=false
  draw(true)
  assert.equal(serial,4)
  busy(true)
  draw(true)
  assert.equal(serial,4)
  ready=true
  draw()
  busy(false)
  // A viewport rotation can also happen when the original station has
  // been fully unlocked. Its first replacement frame is not ready yet.
  ready=false
  seat.begin()
  draw(true)
  busy(true)
  draw(true)
  busy(true)
  ready=true
  draw()
  busy(false)
  seat.begin()
  seat.end() // exit to another screen without drawing
  busy(false)
  device.clear()
  seat.begin()
  seat.beforeFrame(false)
  seat.afterFrame(false) // normal synchronous submission without a software fence
  busy(false)
})

test('station changes retire mouse captures and guard touches held into the new keyboard',t=>{
  const old=globalThis.window
  const target=()=>{
    const callbacks={}
    return {addEventListener(n,call){callbacks[n]=call},fire(type,params){callbacks[type](params)}}
  }
  const page=globalThis.window=target()
  t.after(()=>{if(old)globalThis.window=old;else delete globalThis.window})
  const held=new Set()
  const stage={...target(),setPointerCapture:id=>held.add(id),
    hasPointerCapture:id=>held.has(id),releasePointerCapture:id=>held.delete(id)}
  const layer=target(),guard=stationPointers(stage,layer)
  const contact=(pointerId,pointerType='touch')=>({pointerId,pointerType,
    preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true}})
  const mouse=contact(3,'mouse')
  stage.fire('pointerdown',mouse)
  stage.setPointerCapture(3)
  assert.ok(guard.owns(mouse))
  guard.change()
  assert.ok(!held.has(3)&&!guard.owns(mouse))
  const a=contact(6),b=contact(8)
  layer.inert=true
  stage.fire('pointerdown',a)
  layer.inert=false
  layer.fire('pointerdown',b)
  for(const pointer of [a,b]){
    assert.ok(pointer.stopped&&pointer.prevented&&held.has(pointer.pointerId))
    assert.ok(!guard.owns(pointer))
  }
  page.fire('pointerup',a)
  page.fire('pointercancel',b)
  const c=contact(9)
  layer.fire('pointerdown',c)
  assert.ok(guard.owns(c)&&!c.prevented)
  page.fire('blur')
  assert.equal(guard.owns(c),false)
  const d=contact(10)
  stage.fire('pointerdown',d)
  assert.ok(guard.owns(d)&&!d.stopped)
  page.fire('pointerup',d)
  assert.equal(guard.owns(d),false)
})
