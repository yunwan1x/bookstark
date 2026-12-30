import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(24000)
  const {click,seek,action,view,frame,event,tab,ready}=operate(p)
  const rows={}
  async function snap(tag){
    const q=await p.evaluate(()=>{
      const tx=s=>document.querySelector(s)?.textContent
      return {i:+document.querySelector('#scrub').value,angle:tx('#angle'),prompt:tx('#subtitles'),note:tx('.note'),read:tx('#telemetry'),ink:tx('#ink'),info:tx('#studyReading')}
    })
    rows[tag]=q
    writeFileSync(dir+'/rows.json',JSON.stringify(rows,null,2))
    console.log(tag,q.i,q.angle,q.prompt,q.ink?.slice(0,60))
    await shot(tag)
    return q
  }
  await ready()
  await click('#courseSwitch');await click('[data-course=exit]');await ready()
  await event('turn');await snap('turn')
  await tab('views');await view('front')
  for(const i of [0,310,424,480,500,548,580,620,672,680,684,688,692,694,696,698,700,702,706,709,740,780,1020]){
    await seek(i);await snap('front'+i)
  }
  await view('film');await tab('lesson');await seek(580)
  await action('top')
  assert.match((await snap('outerTop')).ink,/对面车头.*81 cm/)
  await action('study-near');assert.equal(await frame(),580)
  await action('compare');await snap('outerCompare')
  assert.ok(await p.isVisible('[data-do="focus-opposite"].active'))
  await action('return')
  await tab('lesson');await event('inside')
  await action('top');await snap('innerTop')
  assert.ok(await p.isChecked('[data-check=wheels]'))
  await action('return');await tab('lesson');await event('straight')
  await snap('straight')
  for(const i of [730,745,777,778,807,819]){await seek(i);await snap('straight'+i)}
  await event('look');await action('compare')
  await action('single-2');await action('near-1');await action('inspect')
  await snap('early')
  await action('focus-inside');await snap('wheelEarly')
},{width:1030,height:725})
