import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
const {ROUND,PAGE_PATH}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {click,action,tab,seek,view,wait,ready}=operate(p)
  const rows={}
  const snap=async name=>{
    await wait(3)
    const row=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      const rect=s=>$(s).getBoundingClientRect()
      const ts=rect('#time'),line=rect('#line')
      return {i:+$('#scrub').value,gear:$('#subtitles').textContent,chapter:$('[aria-current=step]')?.innerText,
        t:$('#time').innerText,limit:$('#result')?.innerText,nav:$('#scrub').getAttribute('aria-label'),
        fits:document.body.scrollWidth<=innerWidth+1&&$('#controls').scrollWidth<=$('#controls').clientWidth+1&&
          (ts.top>=line.bottom-.5||ts.left>=line.right)}
    })
    rows[name]=row;console.log(name,row.i,row.gear,row.t,row.fits)
    writeFileSync(dir+'/readings.json',JSON.stringify(rows,null,2))
    await shot(name)
    assert.ok(row.fits)
    return row
  }
  await ready();await click('#courseSwitch');await click('[data-course="uturn"]');await ready()
  await snap('start')
  await tab('views');await view('wheel')
  for(const i of [737,950]){await seek(i);await snap('wheel'+i)}
  await tab('lesson');await action('find');await action('top')
  await action('compare');await action('align-distance')
  await action('focus-rail');await action('single-3');await action('near-2');await action('inspect')
  const result=await snap('rail')
  assert.match(result.gear,/多退 29.63 s · R 挡/)
  assert.match(result.chapter,/基准/)
  assert.match(result.t,/基准/)
  assert.match(result.limit,/未计外镜/)
  await action('focus-land');await action('near-1')
  assert.match((await snap('dock')).gear,/少退 40.83 s · D 挡/)
  await action('align-event')
  await action('finish')
  await action('single-0')
  await p.locator('#result').scrollIntoViewIfNeeded()
  await snap('all')
  for(const [width,height] of [[390,844],[360,640],[844,390],[1336,810]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(112)
    await snap('w'+width)
  }
  await action('return')
  assert.doesNotMatch((await snap('returned')).t,/基准/)
},{width:1336,height:810,flags:process.env.PLAN?['--disable-webgl']:[]})
