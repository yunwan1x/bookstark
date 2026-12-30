import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const {ROUND,PAGE_PATH,TOUCH}=process.env,mobile=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(27000)
  const {ready,click,action,seek,frame,wait}=operate(p,{touch:mobile})
  await ready()
  await click('#courseSwitch');await click('[data-course=parallel]');await ready()
  const rows=[]
  async function snap(key){
    await wait(3)
    const r=await p.evaluate(()=>({
      text:document.querySelector('#side').innerText,angle:document.querySelector('#angle').innerText,
      status:document.querySelector('#telemetry').innerText,marks:document.querySelector('#ink').textContent,
      width:document.querySelector('#side').scrollWidth-document.querySelector('#side').clientWidth
    }))
    rows.push({key,...r,i:await frame()});await shot(key)
    writeFileSync(dir+'/proof.json',JSON.stringify(rows,null,2))
    console.log(key,await frame(),r.angle,r.status,r.marks.slice(-60))
    assert.ok(r.width<=2)
    return r
  }
  await seek(689);await action('top')
  assert.match((await snap('baseline-read')).text,/右前轮至路沿/)
  await action('compare');await action('focus-edge')
  await action('single-1');await action('near-0');await action('inspect')
  assert.match((await snap('baseline-zoom')).marks,/右前轮至路沿石.+25 cm/)
  await action('near-2')
  const late=await snap('late-zoom')
  assert.match(late.status,/右后轮触及路沿石.*22.20/)
  assert.match(late.marks,/右后轮至路沿石.+0 cm/)
  await action('focus-ahead');await action('near-1')
  const early=await snap('early-zoom')
  assert.match(early.status,/外接框触及前车.*18.30/)
  await action('return');assert.equal(await frame(),689)
  await snap('restored')
},{width:mobile?360:1320,height:mobile?640:830,isMobile:mobile,hasTouch:mobile})
