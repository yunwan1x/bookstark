import test from 'node:test'
import {strict as assert} from 'node:assert'
import {liveClock} from '../src/ui/live-clock.js'

test('only a real delayed draw pauses narration and four fresh draws release it',t=>{
  let now=0,id=0,stall=true
  const pending=new Map(),changes=[]
  const backup=Object.getOwnPropertyDescriptors(globalThis)
  t.after(()=>{
    for(const key of ['performance','document','requestAnimationFrame','cancelAnimationFrame']){
      if(backup[key])Object.defineProperty(globalThis,key,backup[key])
      else delete globalThis[key]
    }
  })
  globalThis.performance={now:()=>now}
  globalThis.document={hidden:false}
  globalThis.requestAnimationFrame=fn=>{pending.set(++id,fn);return id}
  globalThis.cancelAnimationFrame=n=>pending.delete(n)
  const draw=cost=>{
    now+=cost
    const todo=[...pending.values()]
    pending.clear()
    for(const fn of todo)fn(now)
  }
  const web={busy:()=>stall},pace=liveClock(v=>changes.push(v)),still={}
  pace.sampleDraw(web,'driver',still,now)
  draw(41)
  assert.equal(pace.probe(),false)
  // A click can arrive before a GPU has drained its outstanding fence.
  now+=150
  assert.equal(pace.probe(),true)
  draw(1300)
  stall=false
  draw(2)
  assert.deepEqual(changes,[true])
  for(let i=0;i<8;i++){
    pace.sampleDraw(web,'driver',still,now)
    draw(16)
  }
  assert.deepEqual(changes,[true])
  for(let i=0;i<4;i++){
    pace.sampleDraw(web,'driver',{},now)
    draw(26)
    assert.equal(pace.probe(),i<3)
  }
  assert.deepEqual(changes,[true,false])
  pace.sampleDraw(web,'driver',{},now)
  draw(180)
  assert.equal(pace.probe(),true)
  pace.sampleDraw(web,'wheel',{},now)
  draw(36)
  assert.equal(pace.probe(),false)
  pace.sampleDraw(web,'wheel',{},now)
  pace.reset()
  draw(1600)
  assert.deepEqual(changes,[true,false,true,false])
  assert.equal(pending.size,0)
  pace.sampleDraw(web,'right',{},now,false)
  draw(252)
  assert.equal(pace.probe(),false,'an idle shader warm-up must not disable narration')
  pace.sampleDraw(web,'right',{},now,false)
  draw(730)
  assert.equal(pace.probe(),true)
  pace.sampleDraw(web,'right',{},now,true)
  draw(56)
  assert.equal(pace.probe(),false,'first fast moving pose resumes the paused clock')
})
