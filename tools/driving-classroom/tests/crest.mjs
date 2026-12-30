import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,PLAN,TOUCH}=process.env
const mobile=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,view,tab,seek,wait,event,action,frame}=operate(p,{touch:mobile})
  await ready()
  await click('#courseSwitch');await click('[data-course="ramp"]');await ready()
  const readings={}
  async function snap(name){
    await wait()
    const r=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      return {i:+$('#scrub').value,mode:$('#angle').innerText,study:$('#studyReading')?.innerText,
        caption:$('#subtitles').innerText,axles:$('#ink')?.textContent,clip:document.body.scrollWidth>innerWidth+1}
    })
    readings[name]=r
    console.log(name,r.i,r.mode,r.study?.replaceAll('\n',' '))
    writeFileSync(dir+'/measurements.json',JSON.stringify(readings,null,2))
    await shot(name)
    assert.equal(r.clip,false)
    return r
  }
  await action('study-pause')
  const s=await snap('axles')
  assert.match(s.axles,/前轮在平地.*后轮在坡上/)
  await action('return')
  await tab('views');await view('front')
  for(const i of [0,185,334,368,369,370,407,545,868,1079]){
    await seek(i);await snap('profile'+i)
  }
  assert.doesNotMatch(readings.profile368.caption,/前轮上了平地/)
  assert.match(readings.profile370.caption,/前轮上了平地/)
  if(!PLAN){
    await seek(0);await view('orbit');await snap('orbit0')
    await seek(100);await snap('orbit100')
    await seek(312);await snap('orbit')
    await action('orbit-reset');await snap('reset')
  }
  await tab('lesson');await action('find');await action('hint');await snap('check')
  await action('top');await click('[data-check="blind"]')
  const shadow=await snap('hidden')
  assert.match(shadow.study,/被遮挡/)
  await seek(500)
  const clear=await snap('visible')
  assert.match(clear.study,/可见/)
  await seek(730)
  assert.match((await snap('under')).study,/被遮挡/)
  await tab('views');await view('front')
  await seek(500)
  for(const [k,code] of [['low','Home'],['high','End']]){
    if(!await p.isVisible('[data-value="eyeY"]'))await click('details summary')
    await p.locator('[data-value="eyeY"]').press(code)
    await p.waitForTimeout(315);await wait(3)
    if(!PLAN)await view('driver')
    assert.equal(await frame(),500);await snap(k)
    if(!PLAN){
      await tab('lesson')
      const current=await snap(k+'-lesson')
      assert.match(current.study,k==='high'?/可见/:/被遮挡/)
      assert.match(current.caption,/白线看得见吗/)
    }
    await tab('analysis')
    assert.match((await snap(k+'-answer')).study,k==='high'?/可见/:/被遮挡/)
    await tab('views')
  }
  await action('defaults');await tab('lesson');await action('compare')
  await action('align-distance');await action('single-3')
  await action('near-2');await action('inspect');await snap('over')
  assert.match(readings.over.axles,/越线\s*69/)
  assert.equal(readings.over.i,786)
  await action('focus-boom');await action('align-distance');await action('near-2')
  const boom=await snap('gate')
  assert.match(boom.axles,/横杆\s*69/)
  assert.equal(boom.i,786)
  await action('return')
},{width:mobile?370:1320,height:mobile?780:830,hasTouch:mobile,isMobile:mobile,flags:PLAN?['--disable-webgl']:[]})
