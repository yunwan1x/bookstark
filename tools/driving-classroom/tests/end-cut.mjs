// Play through the unwind instead of seeking to the frame under test.
// Keep compositor screenshots as well as the sampled timeline. WebGL
// software rendering can be several seconds behind a screenshot request.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
await inspect(process.env.ROUND||'12/end-cut',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(75000)
  const {ready,event,click}=operate(p)
  await ready()
  await event('straight')
  if(process.env.CLEAN)await click('#clean')
  const take=await p.context().newCDPSession(p)
  const frames=[]
  take.on('Page.screencastFrame',msg=>{
    take.send('Page.screencastFrameAck',{sessionId:msg.sessionId}).catch(()=>{})
    const file='frame-'+String(frames.length).padStart(3,'0')+'.jpg'
    frames.push({file,ms:msg.metadata.timestamp*1000})
    writeFileSync(dir+'/'+file,Buffer.from(msg.data,'base64'))
  })
  await take.send('Page.startScreencast',{format:'jpeg',quality:96,everyNthFrame:1,maxWidth:960,maxHeight:720})
  await p.evaluate(()=>{
    const sample=document.getElementById('scrub')
    window.timings=[]
    new MutationObserver(()=>{
      if(window.timings.at(-1)?.i===+sample.value)return
      window.timings.push({ms:Date.now(),i:+sample.value,cam:document.getElementById('angle').textContent,text:document.getElementById('telemetry').textContent})
    }).observe(document.getElementById('time'),{childList:true})
  })
  await click('#play')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>=844)
  await p.keyboard.press('Space')
  await take.send('Page.stopScreencast')
  const times=await p.evaluate(()=>window.timings)
  const log={frames,times}
  writeFileSync(dir+'/timeline.json',JSON.stringify(log,null,2))
  const at=times.find(r=>r.i===795)
  console.log('wheel',times.filter(x=>x.i>=773&&x.i<=838))
  assert.ok(at&&at.cam==='方向盘'&&at.text.includes('已回正'))
  assert.ok(times.find(r=>r.i===744)?.cam==='方向盘')
  console.log('check',frames.filter(o=>Math.abs(o.ms-at.ms)<2300))
},{width:960,height:720})
