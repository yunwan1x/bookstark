// Compare the directed cut with a fixed view across the entire correction.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,BEFORE,TOUCH,PLAN}=process.env
const touch=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(53000)
  const {ready,event,view,seek,tab,frame,wait,action,click}=operate(p,{touch})
  const rows={}
  async function snap(tag,i){
    await wait(3)
    const row=await p.evaluate(()=>{
      const $=id=>document.querySelector('#'+id)
      const s=$('side'),panel=s.getBoundingClientRect()
      const controls=[...s.querySelectorAll('[data-do]')].filter(b=>['return','study-correction','study-along','check-left','check-shoulder','check-top'].includes(b.dataset.do))
      return {i:+$('scrub').value,view:$('angle').innerText,caption:$('subtitles').innerText,
        speed:$('speed').value,info:$('telemetry').innerText,mode:$('mode').innerText,play:$('play').getAttribute('aria-label'),
        overflow:s.scrollWidth-s.clientWidth,visible:controls.filter(b=>{
          const r=b.getBoundingClientRect()
          return r.height>3&&r.bottom<=Math.min(panel.bottom,innerHeight)+.5&&r.top>=panel.top-.5
        }).map(b=>b.dataset.do)}
    })
    rows[tag]=row
    console.log(tag,row.i,row.view,row.speed,row.caption.replaceAll('\n',' '),row.visible.join('/'))
    writeFileSync(dir+'/study.json',JSON.stringify(rows,null,2))
    await shot(tag)
    assert.ok(row.overflow<2);if(i!=null)assert.equal(row.i,i)
    return row
  }
  await ready();await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  await event('pass')
  await snap('yield',237)
  if(!BEFORE){
    await action('study-along')
    for(const k of ['left',...(PLAN?[]:['shoulder','driver']),'top']){
      await action('check-'+k);await snap('same-'+k,260)
    }
    await action('return');await snap('rejoined',237)
  }
  await event('counter');const enter=await snap('cross',648)
  if(BEFORE){
    for(const i of [604,631,632,648,692,735]){await seek(i);await snap('film-'+i,i)}
    await tab('views');await view('driver')
    for(const i of [604,648,692,735]){await seek(i);await snap('driver-'+i,i)}
    return
  }
  assert.ok(enter.visible.includes('study-correction'))
  await p.selectOption('#speed','2×')
  await action('study-correction')
  const expected=PLAN?'方向盘':'驾驶位'
  await p.waitForFunction(()=>+document.getElementById('scrub').value>=597)
  const first=await snap('left')
  assert.equal(first.view,expected);assert.equal(first.speed,'0.5×')
  await click('#play')
  const stopped=await snap('paused')
  assert.equal(stopped.play,'播放')
  const old=await frame()
  await p.waitForTimeout(200)
  assert.equal(await frame(),old)
  await click('#play')
  await p.waitForFunction(()=>+document.getElementById('scrub').value>=644)
  const crossing=await snap('through')
  assert.equal(crossing.view,expected)
  await p.waitForFunction(()=>+document.getElementById('scrub').value>=686)
  const right=await snap('right')
  assert.equal(right.view,expected)
  await p.waitForFunction(()=>+document.getElementById('scrub').value>=704)
  const settling=await snap('settling')
  assert.ok(settling.i>=704&&settling.i<735)
  assert.match(settling.caption,/逐渐/)
  await p.waitForFunction(()=>document.getElementById('play').getAttribute('aria-label')==='播放')
  const end=await snap('settled',735)
  assert.equal(end.speed,'2×');assert.equal(end.view,expected)
  assert.ok(end.visible.includes('return'))
  await action('study-correction')
  await p.waitForFunction(()=>+document.getElementById('scrub').value<620)
  await snap('repeat')
  await action('return')
  const back=await snap('restored',648)
  assert.equal(back.speed,'2×');assert.equal(back.play,'播放');assert.equal(back.view,enter.view)
  await action('study-correction')
  await click('#next')
  assert.equal((await snap('step-exit')).speed,'2×')
  await action('return')
  await event('pass')
  await action('study-along')
  if(touch)await p.setViewportSize({width:844,height:390})
  await snap('second',260)
  await action('return');await snap('back-again',237)
},{width:touch?320:1330,height:touch?568:864,hasTouch:touch,isMobile:touch,flags:PLAN?['--disable-webgl']:[]})
