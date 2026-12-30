import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
const {ROUND,PAGE_PATH,PLAN,TOUCH}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {wait,ready,click,action,seek,frame,event}=operate(p,{touch:!!TOUCH})
  p.setDefaultTimeout(36000)
  await ready()
  await click('#courseSwitch');await click('[data-course=parallel]');await ready()
  const rows=[]
  async function snap(name){
    await wait(3)
    const r=await p.evaluate(()=>{
      const $=q=>document.querySelector(q)
      return {i:+$('#scrub').value,shot:$('#angle').innerText,side:$('#side').innerText,feedback:$('#notification').innerText,
        sub:$('#subtitles').innerText,telemetry:$('#telemetry').innerText}
    })
    console.log(name,r.i,r.shot,r.feedback,r.sub)
    rows.push({name,...r});writeFileSync(dir+'/run.json',JSON.stringify(rows,null,2));await shot(name)
    return r
  }
  await snap('start')
  await seek(311);await snap('roof')
  await event('unwind');await seek(383)
  assert.match((await snap('unwind')).sub,/逐渐回正/)
  await event('look')
  assert.match((await snap('centered')).telemetry,/回正/)
  await seek(425)
  assert.match((await snap('straight')).side,/方向盘已正/)
  await action('study-pause')
  const check=await snap('pause')
  assert.equal(check.i,488);assert.match(check.side,/方向盘仍在正中/)
  await action('return');assert.equal(await frame(),425)
  await action('find')
  const b=await p.locator('#ink').boundingBox()
  await (TOUCH?p.touchscreen.tap(b.x+b.width*.56,b.y+b.height*.52):p.mouse.click(b.x+b.width*.56,b.y+b.height*.52))
  assert.match((await snap('offset')).feedback,/点偏了，往左/)
  await action('hint');await snap('hint')
  await action('return');await seek(998);await snap('street')
},{width:TOUCH?360:1196,height:TOUCH?640:792,flags:PLAN?['--disable-webgl']:[],isMobile:!!TOUCH,hasTouch:!!TOUCH})
