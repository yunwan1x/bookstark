// Read-only observations of the transport, real WebGL queue and sound.
// HOLD_MS is an optional deterministic delay *after* completion of a draw.
// Without it the page sees the unmodified GPU and audio implementations.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,TOUCH,HOLD_MS,MUST_FILM,BEFORE,NORMAL,SHORT,TEST_CAMERA='driver',UNIT_ID='posts'}=process.env
const [width,height]=(process.env.SCREEN||(TOUCH?'393x852':'944x702')).split('x').map(Number)
const setup=p=>p.addInitScript(()=>{
  const tracks=new Set(),fences=new Map(),start=performance.now()
  const G=WebGL2RenderingContext.prototype,play=HTMLMediaElement.prototype.play
  const submit=G.fenceSync,poll=G.clientWaitSync
  const $=s=>document.querySelector(s)
  window.gpuSpans=[]
  window.samples=[]
  window.testDelay=0
  G.fenceSync=function(...args){
    const token=submit.apply(this,args)
    fences.set(token,performance.now())
    return token
  }
  G.clientWaitSync=function(...args){
    const timed=performance.now()-fences.get(args[0])
    const status=poll.apply(this,args)
    if(window.testDelay&&timed<window.testDelay)return this.TIMEOUT_EXPIRED
    if(status!==this.TIMEOUT_EXPIRED)window.gpuSpans.push([performance.now()-start,timed])
    return status
  }
  HTMLMediaElement.prototype.play=function(...args){
    tracks.add(this)
    return play.apply(this,args)
  }
  window.sample=()=>{
    const a=Array.from(tracks).filter(t=>!t.paused&&!t.muted)
    const frame=+$('#scrub').value
    window.samples.push({
      now:performance.now()-start,frame,
      reading:$('#time').textContent,angle:$('#angle').textContent,mode:$('#mode').textContent,
      notice:$('#slowNotice')?.innerText||'',seen:!!$('#slowNotice')?.getClientRects().length,
      cc:$('#subtitles').innerText,playing:$('#play').getAttribute('aria-label')==='暂停',
      audio:a.map(t=>({type:t.localName,time:t.currentTime,lead:t.currentTime-frame/30,rate:t.playbackRate}))
    })
  }
})
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,seek,tab,frame,view,wait}=operate(p,{touch:!!TOUCH})
  p.setDefaultTimeout(68000)
  await ready()
  if(UNIT_ID!=='bay'){
    await click('#courseSwitch')
    await click('[data-course="'+UNIT_ID+'"]')
    await ready()
  }
  assert.ok(!await p.isVisible('#plan'))
  await seek(285)
  await tab('views')
  await p.evaluate(delay=>window.testDelay=delay,+HOLD_MS||0)
  await view(TEST_CAMERA)
  await wait(3)
  assert.equal(await frame(),285)
  await shot('paused')
  await p.evaluate(()=>{
    sample()
    window.clockProbe=setInterval(sample,45)
  })
  await click('#play')
  await p.waitForTimeout(SHORT?2300:6300)
  await p.evaluate(()=>{clearInterval(window.clockProbe);sample()})
  const data=await p.evaluate(()=>({gpu:window.gpuSpans,rows:window.samples}))
  writeFileSync(dir+'/observed.json',JSON.stringify(data,null,2))
  const {rows,gpu}=data
  const lasting=rows.filter(e=>e.playing)
  const delta=rows.flatMap(e=>e.audio.filter(a=>a.type==='audio').map(a=>a.lead))
  const result={delay:+HOLD_MS||0,first:rows[0].frame,last:rows.at(-1).frame,active:lasting.length,
    visible:rows.filter(e=>e.seen).length,frames:new Set(rows.map(e=>e.frame)).size,
    largestLead:Math.max(0,...delta),audio:delta.length,gpu:gpu.slice(-13).map(x=>Math.round(x[1]))}
  console.log(result)
  writeFileSync(dir+'/summary.json',JSON.stringify(result,null,2))
  await shot('running')
  if((await p.getAttribute('#play','aria-label'))==='暂停')await click('#play')
  assert.ok(!rows.some(r=>r.audio.length>1))
  if(BEFORE||process.env.BEFORE_STALL)return
  if(NORMAL){
    assert.ok(!result.visible&&result.audio&&result.frames>5)
    return
  }
  assert.ok(result.visible>0)
  assert.ok(result.largestLead<.17,'A stalled renderer must not speak the next manoeuvre')
  assert.ok(rows.every(row=>!row.seen||!row.audio.length))
  assert.ok(result.frames>=2)
  const mark=await frame()
  await p.evaluate(()=>window.testDelay=0)
  if(MUST_FILM){
    await click('#slowFilm')
    await p.waitForFunction(()=>!document.querySelector('#movie').hidden&&!document.querySelector('#movie').seeking)
    assert.equal(await frame(),mark)
    assert.equal(await p.isVisible('#slowNotice'),false)
    await click('#play')
    await p.waitForTimeout(450)
    await p.evaluate(()=>sample())
    const restored=await p.evaluate(()=>window.samples.at(-1))
    await shot('restored')
    console.log('restored',restored.frame,restored.mode,restored.audio)
    assert.equal(restored.mode,'高清示范')
    assert.deepEqual(restored.audio.map(a=>a.type),['video'])
    assert.ok(restored.frame>mark)
    await click('#play')
  }else{
    const previous=await p.innerText('#angle')
    await click('#slowPlan')
    assert.equal(await frame(),mark)
    assert.ok(await p.isVisible('#plan'))
    assert.ok(await p.isVisible('#slowLive'))
    await click('#play')
    await p.waitForTimeout(600)
    await p.evaluate(()=>sample())
    const restored=await p.evaluate(()=>window.samples.at(-1))
    console.log('diagram',restored.frame,restored.mode,restored.audio)
    assert.ok(restored.frame>mark)
    assert.deepEqual(restored.audio.map(a=>a.type),['audio'])
    assert.ok(Math.abs(restored.audio[0].lead)<.12)
    await shot('listening')
    await click('#play')
    const from=await frame()
    await click('#slowLive')
    assert.equal(await frame(),from)
    assert.ok(await p.isVisible('#world'))
    assert.equal(await p.isVisible('#slowNotice'),false)
    if(TEST_CAMERA!=='film')assert.equal(await p.innerText('#angle'),previous)
    await shot('back-live')
  }
},{width,height,setup,hasTouch:!!TOUCH,isMobile:!!TOUCH})
