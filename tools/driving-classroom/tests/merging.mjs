import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const {ROUND,PAGE_PATH,PLAN,TOUCH}=process.env
const touch=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {action,view,frame,click,ready,tab,seek,wait,event}=operate(p,{touch})
  const rows={}
  const snap=async key=>{
    await wait(3)
    const row=await p.evaluate(()=>{
      const $=q=>document.querySelector(q)
      return {i:+$('#scrub').value,view:$('#angle').innerText,
        info:$('#studyReading')?.innerText,side:$('#side').innerText,
        distances:Array.from(document.querySelectorAll('[data-current]'),n=>n.innerText),
        arrows:Array.from(document.querySelectorAll('[data-callout="outside"]'),n=>n.textContent),
        fits:$('#side').scrollWidth<=$('#side').clientWidth+1&&document.body.scrollWidth<=innerWidth+1}
    })
    rows[key]=row
    writeFileSync(dir+'/merge.json',JSON.stringify(rows,null,2))
    console.log(key,row.i,row.view,row.distances.join(','),row.arrows.join(','),row.fits)
    await shot(key)
    assert.ok(row.fits)
    return row
  }
  await ready();await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  if(!PLAN){
    await event('pass')
    assert.match((await snap('passing')).side,/正移出左镜/)
    await event('counter')
    assert.match((await snap('centering')).side,/接着轻微向右修正/)
    assert.match(await p.innerText('body'),/经过正中\s*向右微调/)
    await event('enter');await tab('views');await view('top');await snap('valley')
    await seek(960);await snap('horizon')
    await view('film');await tab('lesson');await event('intro')
  }
  await action('study-pause');const paused=await snap('pause')
  assert.equal(paused.i,211);assert.equal(paused.view,'左后视镜')
  assert.match(paused.info,/白车在后/)
  await seek(260)
  if(!PLAN){
    await action('check-shoulder')
    assert.equal((await snap('shoulder')).i,260)
  }
  await action('check-top')
  const same=await snap('top')
  assert.equal(same.i,260)
  assert.match(same.info,/与白车并排/)
  await action('study-near')
  const crash=await snap('crash')
  assert.equal(crash.i,260)
  assert.equal(crash.distances[1],'0 cm')
  await action('paired')
  const matched=await snap('matched')
  assert.equal(matched.i,677)
  assert.deepEqual(matched.distances,['83.8 m','0 cm','30.8 m'])
  assert.match(matched.side,/4\.02 秒/)
  assert.match(matched.side,/1\.48 秒/)
  assert.equal(matched.arrows.length,2)
  await action('coverage')
  const all=await snap('overview')
  assert.deepEqual(all.distances,matched.distances)
  assert.equal(all.arrows.length,0)
  await action('coverage')
  await action('focus-trailing')
  const rear=await snap('rear')
  assert.deepEqual(rear.distances,['79.3 m','98.6 m','90.8 m'])
  assert.equal(rear.arrows.length,3)
  await action('align-time');await action('focus-lead')
  const time=await snap('time')
  assert.equal(time.i,matched.i)
  assert.ok(Number.parseFloat(time.distances[2])>83)
  await action('align-distance');await snap('road')
  await action('delta')
  assert.equal(await frame(),260)
  await action('finish')
  const end=await snap('end')
  assert.equal(end.i,960)
  assert.equal(end.arrows.length,2)
  await action('return');assert.equal(await frame(),260)
  await action('return');assert.equal(await frame(),0)
  await event('enter')
  const across=await snap('across')
  assert.match(across.info,/整车进入主路/)
  await action('study-near');assert.equal(await frame(),677)
  await action('return');assert.equal(await frame(),677)
  if(!touch){
    await click('#courseSwitch');await click('[data-course="blind"]');await ready()
    await seek(965);await snap('roofs')
    await seek(993);await snap('courtyards')
    await seek(543);await action('compare')
    assert.match((await snap('concurrent')).side,/车尾还没越过蓝车车头/)
    await action('single-3');await snap('beside')
  }else{
    await p.setViewportSize({width:720,height:376})
    await action('compare');await action('paired')
    await snap('horizontal')
  }
},{width:touch?390:1320,height:touch?844:830,isMobile:touch,hasTouch:touch,flags:PLAN?['--disable-webgl']:[]})
