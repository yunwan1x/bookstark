// Inspect the introduction, the handover from the mirror to a side glance,
// steering correction and both edges of the lamp switch via visible controls.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,TOUCH}=process.env
const touch=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(42000)
  const {view,frame,click,ready,tab,seek,wait,event}=operate(p,{touch})
  const rows={}
  const check=async(label,expected,angle,signal)=>{
    await wait(3)
    const r=await p.evaluate(()=>{
      const $=q=>document.querySelector(q)
      return {i:+$('#scrub').value,angle:$('#angle').innerText,info:$('#telemetry').innerText,
        signal:$('.turn-light')?.innerText,lit:!!$('.turn-light.lit'),chapter:$('[aria-current=step]')?.dataset.event,
        lesson:$('#side').innerText,mode:$('#mode').innerText}
    })
    console.log(label,r.i,r.angle,r.signal,r.lit,r.chapter)
    rows[label]=r
    writeFileSync(dir+'/entrance.json',JSON.stringify(rows,null,2))
    await shot(label)
    assert.equal(r.i,expected)
    assert.equal(r.mode,'实时三维')
    if(angle)assert.equal(r.angle,angle)
    if(signal!==undefined)assert.equal(Boolean(r.signal),signal)
    return r
  }
  await ready();await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  await check('start',0,'车外全景')
  await event('signal')
  assert.ok((await check('signal',58,'方向盘',true)).lit)
  await click('#prev');await check('before',57,'车外全景',false)
  await click('#next');await check('again',58,'方向盘',true)
  await event('pass')
  await p.selectOption('#speed','0.25×')
  const from=await frame()
  await click('#play')
  await p.waitForFunction(()=>+document.getElementById('scrub').value>=254)
  await click('#play')
  const to=await frame()
  assert.ok(from<245&&to>245)
  console.log('quarter speed',from,to)
  await seek(244);await check('last-mirror',244,'左后视镜')
  await click('#next');await check('first-side',245,'左侧窗')
  await click('#prev');await check('reversed',244,'左后视镜')
  await seek(260);await check('along',260,'左侧窗')
  await tab('views')
  for(const k of ['left','top','shoulder','film']){
    await view(k);await check('check-'+k,260)
  }
  await tab('lesson')
  await seek(472);await check('following',472,'中央后视镜')
  await event('counter')
  const center=await check('counter',648,'驾驶位',true)
  assert.match(center.info,/经过正中/)
  await event('enter');await check('enter',677,'驾驶位',true)
  await event('straight')
  const off=await check('off',753,'驾驶位',false)
  assert.match(off.lesson,/已关闭转向灯/)
  await click('#prev');await check('last-tick',752,'驾驶位',true)
  await click('#next');await check('off-again',753,'驾驶位',false)
  await click('#courseSwitch');await click('[data-course="overhang"]');await ready()
  await tab('views');await view('wheel')
  await seek(877);await check('reverse',877,'方向盘')
  await click('#next');await check('park',878,'方向盘')
  await click('#prev');await check('reverse-again',877,'方向盘')
  await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  await check('restored',753,'驾驶位',false)
},{width:touch?390:1196,height:touch?844:792,isMobile:touch,hasTouch:touch})
