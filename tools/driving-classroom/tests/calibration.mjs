import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const {ROUND,PAGE_PATH,PLAN}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {action,view,frame,click,ready,tab,seek,wait}=operate(p)
  const rows={}
  const snap=async key=>{
    await wait()
    const i=await frame()
    rows[key]={i,side:await p.innerText('#side'),view:await p.innerText('#angle')}
    writeFileSync(dir+'/decisions.json',JSON.stringify(rows,null,2))
    console.log(key,i,rows[key].view)
    await shot(key)
  }
  await ready();await click('#courseSwitch');await click('[data-course="blind"]');await ready()
  for(const i of [216,306,520]){
    await seek(i)
    if(i===216)await action('top')
    await snap('at'+i)
    assert.match(await p.innerText('[data-do=study-near]'),/14\.6/)
    await action('study-near')
    await snap('proof'+i)
    assert.equal(await frame(),496)
    assert.match(await p.innerText('#result'),/14\.60 秒.*16\.53 秒/)
    await action('return')
    assert.equal(await frame(),i)
    if(i===216)await action('return')
  }
  for(const k of [0,6,-6]){
    const key=k===0?'default':k>0?'positive':'negative'
    await tab('views')
    await view('left');await seek(438)
    const slider=p.locator('[data-value="mirrorYaw"]')
    if(!await slider.isVisible())await click('#side summary')
    if(k){await slider.press(k===6?'End':'Home');await p.waitForTimeout(240)}
    await snap(key+'-before')
    assert.equal(await slider.inputValue(),String(k))
    await tab('lesson');await action('study-pause')
    await snap(key+'-own')
    assert.match(await p.innerText('#studyReading'),k===6?/部分/:/未照到/)
    await action('return');await action('quiz')
    await p.waitForTimeout(2880)
    assert.match(await p.innerText('.note'),/示范坐姿与镜面/)
    await action('answer-1')
    await seek(438)
    await snap(key+'-quiz')
    await action('return')
    assert.equal(await frame(),438)
    await tab('views')
    await snap(key+'-back')
    assert.equal(await slider.inputValue(),String(k))
  }
},{width:1320,height:830,flags:PLAN?['--disable-webgl']:[]})
