import assert from 'node:assert/strict'
import test from 'node:test'
import {soundTrack} from '../src/ui/media.js'

// Startup, stalled output and the first media sample after a camera
// switch are deterministic here. Real codec timings are covered in
// voice-route.mjs on the standalone web page.
test('late narration owns its pose, relinquishes a stalled clock and reacquires after recovery',async t=>{
  let now=30
  const saved=Object.getOwnPropertyDescriptors(globalThis)
  t.after(()=>{
    for(const key of ['performance','document','Audio']){
      if(saved[key])Object.defineProperty(globalThis,key,saved[key])
      else delete globalThis[key]
    }
  })
  globalThis.performance={now:()=>now}
  globalThis.document={querySelector:()=>({textContent:'AA==',dataset:{type:'audio/mpeg'},remove(){}})}
  globalThis.Audio=class {
    paused=true
    currentTime=0
    duration=38
    seeking=false
    readyState=0
    hasAttribute(k){return !!this[k]}
    removeAttribute(k){delete this[k]}
    async play(){this.paused=false}
    pause(){this.paused=true}
    load(){}
  }
  const player=soundTrack('late-output',assert.fail)
  await player.sourceReady
  const {tag}=player
  try{
    const s={playing:true,speed:1,i:304}
    player.update(s,true)
    now+=170
    assert.equal(player.frameClock(s),304)
    tag.seeking=true;tag.readyState=3
    now+=40
    assert.equal(player.frameClock(s),304)
    tag.seeking=false;tag.currentTime=305/30
    now+=16
    assert.equal(player.frameClock(s),305)
    s.i=305
    now+=460
    assert.equal(player.frameClock(s),null)
    now+=140
    s.i=310;tag.currentTime+=.014
    assert.equal(player.frameClock(s),310)
    assert.equal(tag.currentTime,310/30)
    s.loop=[250,340]
    assert.equal(player.frameClock(s),null)
    s.loop=null;s.speed=.25
    assert.equal(player.frameClock(s),null)
    s.speed=1;s.slowVoice=true
    player.update(s,true)
    assert.ok(tag.paused)
    s.i=324;player.update(s,true)
    assert.ok(tag.paused)
    s.slowVoice=false
    player.update(s,true)
    assert.equal(player.frameClock(s),324)
    s.filmVoice=true
    player.update(s,true)
    assert.ok(tag.paused)
    assert.equal(player.frameClock(s),null)
    s.filmVoice=false;s.i=168
    player.update(s,true)
    assert.equal(player.frameClock(s),168)
    s.mute=true;player.update(s)
    assert.ok(tag.paused)
    assert.equal(player.frameClock(s),null)
  }finally{
    URL.revokeObjectURL(tag.src)
    player.destroy()
  }
})
