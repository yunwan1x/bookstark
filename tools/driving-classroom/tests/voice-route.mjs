// Verify playback ownership through the actual packaged UI. Observe the
// detached element without exposing a testing API in the release player.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const {PAGE_PATH,ROUND,PLAN,UNIT_ID='posts',TOUCH,OFFSET}=process.env
const testSetup=p=>p.addInitScript(()=>{
  window.tracks=[]
  const play=HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play=function(...args){
    if(!window.tracks.includes(this))window.tracks.push(this)
    return play.apply(this,args)
  }
})
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,wait,seek,tab,view,frame}=operate(p,{touch:!!TOUCH})
  const data={}
  p.setDefaultTimeout(50000)
  async function check(key,expected){
    await wait(3)
    await p.waitForTimeout(225)
    const row=await p.evaluate(()=>{
      const $=q=>document.querySelector(q)
      const movie=$('#movie')
      const tracks=window.tracks.map(t=>({type:t.localName,muted:t.muted,playing:!t.paused,
         clock:t.currentTime,decoded:t.webkitAudioDecodedByteCount,rate:t.playbackRate,
         ready:t.readyState,local:t.currentSrc.startsWith('blob:')}))
      return {frame:+$('#scrub').value,angle:$('#angle').textContent,mode:$('#mode').textContent,
        movie:!movie.hidden,subtitle:$('#subtitles').innerText,tracks}
    })
    data[key]=row
    const audible=row.tracks.filter(t=>!t.muted&&t.playing)
    console.log(key,row.frame,row.mode,row.angle,audible.map(t=>[t.type,t.clock.toFixed(3)]))
    writeFileSync(dir+'/audio.json',JSON.stringify(data,null,2))
    await shot(key)
    assert.deepEqual(audible.map(t=>t.type),expected?[expected]:[])
    if(expected){
      const [track]=audible
      assert.ok(track.ready>=2&&track.local&&track.clock>0)
      if(track.decoded!=null)assert.ok(track.decoded>0)
      assert.ok(Math.abs(track.clock+(expected==='video'?Number(OFFSET||0)/30:0)-row.frame/30)<.145,'Audio offset after switching')
    }
    return row
  }
  await ready()
  if(UNIT_ID!=='bay'){
    await click('#courseSwitch');await click('[data-course="'+UNIT_ID+'"]');await ready()
  }
  const start=UNIT_ID==='bay'?180:150
  await seek(start)
  await p.waitForFunction(()=>!document.querySelector('#movie').hidden&&!document.querySelector('#movie').seeking)
  await click('#play')
  await check('one','video')
  await click('#mute');await check('mute',null)
  await click('#mute');await check('unmute','video')
  await click('#clean');await check('pure',null)
  await click('#clean');await check('return','video')
  await click('#play')
  const pause=await frame()
  await check('paused',null)
  await tab('views');await view(PLAN?'top':'driver')
  assert.equal(await frame(),pause)
  await click('#play')
  const live=await check('live','audio')
  assert.equal(live.movie,false)
  await click('#play')
  const now=await frame()
  await view('film')
  await p.waitForFunction(()=>!document.querySelector('#movie').hidden&&!document.querySelector('#movie').seeking)
  assert.equal(await frame(),now)
  await p.selectOption('#speed','0.5×');await click('#play')
  await check('again','video')
  await click('#play');await seek(155)
  await p.waitForFunction(()=>!document.querySelector('#movie').hidden&&!document.querySelector('#movie').seeking)
  await p.selectOption('#speed','1×')
  await click('#play');await check('rewound','video')
  await click('#play')
  if(+OFFSET>10){
    await seek(+OFFSET-39)
    await click('#play');await check('before','audio')
    await p.waitForFunction(()=>!document.querySelector('#movie').hidden)
    await check('after','video')
    await click('#play')
  }
},{width:TOUCH?390:1340,height:TOUCH?844:890,hasTouch:!!TOUCH,isMobile:!!TOUCH,setup:testSetup,flags:PLAN?['--disable-webgl']:[]})
