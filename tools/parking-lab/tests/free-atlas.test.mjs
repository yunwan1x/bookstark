import {test} from 'node:test'
import assert from 'node:assert/strict'
import {routeAtlas} from '../src/scenes/free/atlas.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'

const net=configureStreets(makeNetwork(addExpress),35)

function phone(t){
  let repaint,marker,scale
  const stubs={
    window:{devicePixelRatio:2},
    Path2D:class {moveTo(){} lineTo(){} closePath(){}},
    ResizeObserver:class {observe(){}},
    requestAnimationFrame(fn){repaint=fn;return 1},
    cancelAnimationFrame(){repaint=null}
  }
  for(const [key,value] of Object.entries(stubs)){
    const previous=globalThis[key]
    t.after(()=>{if(previous===undefined)delete globalThis[key];else globalThis[key]=previous})
    globalThis[key]=value
  }
  const dots=[],selected=[]
  // The final translation draws the driver arrow in CSS pixels.
  const ctx=new Proxy({
    measureText:text=>({width:text.length*12}),
    setTransform(){dots.length=0},
    translate(x,y){marker=[x,y]},
    scale(k){scale=k},
    arc(x,y){dots.push([x,y])}
  },{get:(o,key)=>o[key]??(()=>{})})
  const captured=new Set()
  const canvas={clientWidth:320,clientHeight:320,getContext:()=>ctx,
    setPointerCapture(id){captured.add(id)},releasePointerCapture(id){captured.delete(id)},
    getBoundingClientRect:()=>({left:12,top:64})}
  const atlas=routeAtlas(canvas,p=>selected.push(p.key))
  return {
    selected,atlas,captured,
    frame:()=>({scale,marker,pending:!!repaint}),
    show(mode,key){
      const pose=net.places.find(p=>p.key===key)
      atlas.show(net,pose,null,null,mode,true)
      assert.ok(dots.some(([x,y])=>Math.hypot(x-marker[0],y-marker[1])<.01),key+' pin missing')
      return marker
    },
    send(type,pointerId,x,y){
      canvas['onpointer'+type]({button:0,pointerId,clientX:x+12,clientY:y+64})
    },
    draw(){const fn=repaint;repaint=null;fn();return marker}
  }
}

test('a tap at the centre of a crowded phone map pin selects that destination',t=>{
  const map=phone(t)
  for(const [mode,key] of [['guide','mews'],['guide','parkLot'],['guide','homesLot'],['guide','gate'],['city','gate']]){
    const point=map.show(mode,key)
    map.send('down',1,...point)
    map.send('up',1,...point)
    assert.equal(map.selected.pop(),key,mode+' '+key)
  }
})

test('closing the phone cancels queued drawing and touches even if a finger remains down',t=>{
  const map=phone(t)
  const marker=map.show('guide','mews')
  map.send('down',1,...marker)
  map.atlas.zoom(1.5)
  assert.ok(map.frame().pending)
  map.atlas.hide()
  assert.equal(map.captured.size,0)
  assert.equal(map.frame().pending,false)
  map.show('guide','mews')
  map.send('up',1,...marker)
  assert.deepEqual(map.selected,[])
  map.send('down',2,...marker)
  map.send('up',2,...marker)
  assert.deepEqual(map.selected,['mews'])
})

test('vehicle location keeps its zoom on reopen at the new pose and a fresh guide resets it',t=>{
  const map=phone(t),atlas=map.atlas
  const guide=map.show('guide','base')
  map.show('world','base')
  atlas.locate();atlas.zoom(1.6)
  assert.deepEqual(map.draw(),[160,160])
  const scale=map.frame().scale
  atlas.hide()
  atlas.show(net,net.places.find(p=>p.key==='far'),null,null,'world',false)
  assert.deepEqual(map.frame().marker,[160,160])
  assert.equal(map.frame().scale,scale)
  atlas.hide()
  atlas.show(net,net.places.find(p=>p.key==='base'),null,null,'guide',false)
  assert.deepEqual(map.frame().marker,guide)
  assert.ok(map.frame().scale<scale)
})

test('two-finger map drags and pinches preserve the moving midpoint without selecting a pin',t=>{
  const map=phone(t)
  for(const factor of [1,2]){
    const [x,y]=map.show('city','base')
    for(const [id,dx] of [[1,-60],[2,60]])map.send('down',id,160+dx,160)
    for(const type of ['move','up']){
      for(const [id,dx] of [[1,-60],[2,60]])map.send(type,id,184+factor*dx,172)
    }
    const [u,v]=map.draw()
    assert.ok(Math.abs(u-(184+factor*(x-160)))<.01)
    assert.ok(Math.abs(v-(172+factor*(y-160)))<.01)
    assert.deepEqual(map.selected,[])
  }
})
