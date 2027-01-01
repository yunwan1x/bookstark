import assert from 'node:assert/strict'
import test from 'node:test'
import {deckTouch} from '../src/ui/deck-touch.js'

function rig(t){
  const previous=globalThis.window
  const target=()=>{
    const listeners={}
    return {addEventListener(type,fn){listeners[type]=fn},fire(type,e){listeners[type](e)}}
  }
  const page=globalThis.window=target()
  t.after(()=>{if(previous)globalThis.window=previous;else delete globalThis.window})
  const hits=target(),captured=new Set(),log=[],pans=[]
  hits.classList={contains:name=>name==='inspecting'&&hits.inspecting}
  const stage={...target(),setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),
    releasePointerCapture:id=>captured.delete(id),getBoundingClientRect:()=>({left:4,top:5,width:400,height:600})}
  const touch=deckTouch(stage,hits,v=>log.push(v),(dx,dy)=>pans.push([dx,dy]))
  const event=(pointerId,x,y=305,pointerType='touch')=>({pointerId,pointerType,clientX:x,clientY:y,
    preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true}})
  return {event,page,hits,stage,touch,captured,log,pans}
}

test('a second contact can spread across an overhead control without activating it',t=>{
  const {event,hits,stage,touch,captured,log}=rig(t)
  const independent=event(7,204)
  hits.fire('pointerdown',independent)
  assert.ok(!independent.prevented&&!independent.stopped&&!captured.size)
  touch.start(event(1,144))
  assert.equal(touch.move(event(1,154)),false)
  const second=event(2,254)
  hits.fire('pointerdown',second)
  assert.ok(second.prevented&&second.stopped&&captured.has(2))
  assert.ok(touch.move(event(1,104)))
  assert.ok(touch.move(event(2,304)))
  assert.equal(log.length,2)
  assert.equal(log[0].begin,true)
  assert.deepEqual(log[1],{begin:false,width:400,height:600,factor:2,x:.5,y:.5,u:.5,v:.5})
  stage.fire('pointerup',event(1,104))
  assert.equal(touch.move(event(2,289)),false)
  stage.fire('lostpointercapture',event(2,289))
  assert.equal(log.length,2)
})

test('a moving pinch keeps its initial midpoint even if the first move nearly coincides with the other finger',t=>{
  const {event,touch,log}=rig(t)
  touch.start(event(1,265))
  touch.start(event(2,324))
  for(const [id,x] of [[2,269],[1,179],[2,191],[1,59]])touch.move(event(id,x))
  assert.deepEqual(log.map(v=>v.begin),[true,false,false])
  assert.deepEqual(log.map(v=>v.factor),[90/59,12/59,132/59])
  assert.ok(log.every(v=>v.x===(294.5-4)/400))
  assert.equal(log.at(-1).u,(125-4)/400)
})

test('inspection can start on the CDU, while a held explanation does not pan or activate a button',t=>{
  const {hits,stage,touch,event,captured,log,pans}=rig(t)
  hits.inspecting=true
  const first=event(2,167)
  hits.fire('pointerdown',first)
  assert.ok(captured.has(2)&&!first.stopped,'the original description still opens')
  assert.equal(touch.move(event(2,179)),true,'do not pass the drag to single-finger pan')
  assert.deepEqual(log,[])
  const second=event(4,229)
  hits.fire('pointerdown',second)
  assert.ok(captured.has(4)&&second.stopped)
  assert.ok(touch.move(event(4,279)))
  assert.ok(touch.move(event(2,129)))
  assert.equal(log.at(-1).factor,3)
  stage.fire('pointerup',event(4,279))
  assert.deepEqual([...captured],[2])
  assert.ok(touch.move(event(2,140)))
  assert.deepEqual(pans,[])
  assert.equal(log.length,2)
  touch.clear()
  assert.equal(captured.size,0)
  hits.inspecting=false
  hits.fire('pointerdown',event(2,180))
  assert.equal(captured.size,0)
  touch.start(event(2,205))
  assert.equal(touch.move(event(2,210)),false,'reused pointer can pan again after unlocking')
})

test('inspection pans from the key after 12 CSS pixels, tracks fine reversals and commits a final release sample',t=>{
  const {event,hits,stage,touch,pans,log,captured}=rig(t)
  hits.inspecting=true
  hits.fire('pointerdown',event(1,120))
  for(const x of [126,115,132])assert.ok(touch.move(event(1,x)))
  assert.deepEqual(pans,[],'small movements are measured from the original hold')
  assert.ok(touch.move(event(1,156)))
  assert.ok(touch.move(event(1,154,308)))
  stage.fire('pointerup',event(1,152,314))
  assert.deepEqual(pans,[[24/400,0],[-2/400,3/600],[-2/400,6/600]])
  assert.equal(captured.size,0)
  hits.fire('pointerdown',event(2,120))
  stage.fire('pointerup',event(2,120,269))
  assert.deepEqual(pans.at(-1),[0,-24/600],'release-only swipe')
  assert.deepEqual(log,[],'a single drag must not change scale')
})

test('either finger can pan after an inspection pinch, even after the other loses capture',t=>{
  const {event,hits,stage,touch,pans,log,captured}=rig(t)
  hits.inspecting=true
  for(const lifted of [1,2]){
    const held=3-lifted,x=held===1?90:290
    hits.fire('pointerdown',event(1,140))
    hits.fire('pointerdown',event(2,240))
    touch.move(event(1,90))
    touch.move(event(2,290))
    assert.equal(log.at(-1).factor,2)
    const up=event(lifted,lifted===1?90:290)
    stage.fire('pointerup',up)
    stage.fire('lostpointercapture',up)
    assert.deepEqual([...captured],[held])
    assert.ok(touch.move(event(held,x+11)))
    assert.deepEqual(pans,[])
    assert.ok(touch.move(event(held,x+72)))
    stage.fire('pointerup',event(held,x+72))
    assert.deepEqual(pans.splice(0),[[60/400,0]])
    assert.equal(captured.size,0)
  }
})

test('cancel, capture loss and rotation discard both contacts without replaying a stale pan',t=>{
  const {event,hits,page,stage,touch,captured,pans}=rig(t)
  hits.inspecting=true
  for(const type of ['pointercancel','lostpointercapture','resize','blur']){
    hits.fire('pointerdown',event(1,130))
    hits.fire('pointerdown',event(2,230))
    touch.move(event(1,105))
    if(type==='resize'||type==='blur')page.fire(type)
    else stage.fire(type,event(2,270))
    assert.equal(captured.size,0)
    assert.equal(touch.move(event(1,190)),false)
    stage.fire('pointerup',event(1,195))
    hits.fire('pointerdown',event(1,170))
    assert.ok(touch.move(event(1,182)))
    stage.fire('pointercancel',event(1,230))
    assert.equal(captured.size,0)
  }
  assert.deepEqual(pans,[])
})

test('a delayed final spread is applied on release and a cancellation never commits it',t=>{
  const {event,stage,touch,log}=rig(t)
  for(const end of ['pointerup','pointercancel']){
    touch.clear()
    touch.start(event(1,154))
    touch.start(event(2,254))
    touch.move(event(2,304))
    stage.fire(end,event(1,104))
  }
  assert.deepEqual(log.map(entry=>entry.factor),[1.5,2,1.5])
})

test('blur, rotation and cancellation release a pinch without stealing mouse or pen input',t=>{
  const {event,hits,page,stage,touch,captured,log}=rig(t)
  for(const type of ['blur','resize','cancel']){
    for(const id of [1,2]){
      stage.setPointerCapture(id)
      touch.start(event(id,id*100))
    }
    assert.equal(touch.move(event(3,110,40,'mouse')),false)
    if(type==='cancel'){
      stage.releasePointerCapture(1)
      stage.fire('pointercancel',event(1,100))
      assert.equal(touch.move(event(2,110)),false)
      touch.clear()
    }else page.fire(type)
    const pen=event(4,220,40,'pen')
    hits.fire('pointerdown',pen)
    assert.ok(!pen.prevented&&!pen.stopped)
    assert.equal(captured.size,0)
    assert.equal(touch.move(event(1,134)),false)
  }
  assert.equal(log.length,0)
})
