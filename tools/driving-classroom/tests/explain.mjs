// Real UI verification of the question, its answer and the vehicle gap.
// Leave the production bundle uninstrumented. The reference time comes
// from the independent GEOS pass in tests/oracle.py.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
await inspect(process.env.ROUND||'06/explain',process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  const {ready,wait,tab,view,seek,action,frame,click}=operate(p)
  await ready()
  for(const i of [302,410,434,450,465,469,470,494,540]){
    await seek(i)
    await p.waitForTimeout(130)
    await wait()
    const note=await p.textContent('.note')
    const cc=await p.textContent('#subtitles')
    console.log(i,note,cc)
    if(i<470){
      const plan=await p.locator('#swingPlot').count()?await p.getAttribute('#swingPlot','aria-label'):''
      assert.doesNotMatch(note+cc+plan,/左前角|左前方|车头向左摆/)
    }
    if(i===470)assert.match(note+cc,/看蓝车的左前角.*再看车头的左前角/)
    if(i===465)assert.match(note,/靠近中/)
    if(i===494)assert.match(note,/81 cm.*最近/)
    if(i===540)assert.match(note,/已远离/)
    await shot('demo-'+i)
  }
  await action('reveal')
  assert.equal(await frame(),494)
  await shot('nearest')
  assert.match(await p.textContent('#frontGap'),/81 cm/)
  await action('return')
  assert.equal(await frame(),540)
  await shot('returned')
  await seek(413)
  assert.doesNotMatch(await p.textContent('.note'),/左前角/)
  await tab('views')
  await view('wheel')
  for(const i of [273,274,322,416,737,795]){
    if(i===274)await click('#next')
    else await seek(i)
    const text=await p.textContent('#telemetry')
    if(i===273)assert.match(text,/开始向右转动/)
    if(i===416)assert.match(text,/1 圈/)
    if(i===737)assert.match(text,/向左回正/)
    if(i===795)assert.match(text,/已回正/)
    console.log(i,text)
    await shot('wheel-'+i)
  }
},{width:1536,height:1024})
