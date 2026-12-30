import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const {ROUND,PAGE_PATH,TOUCH,PLAN,NEXT='blind'}=process.env
const mobile=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {action,click,ready,seek,wait,tab,view,frame}=operate(p,{touch:mobile})
  await ready();await click('#courseSwitch');await click('[data-course="'+NEXT+'"]');await ready()
  const results={}
  async function snap(name){
    await wait(3)
    const row=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      return {i:+$('#scrub').value,target:$('#ink [data-callout=goal]')?.dataset.origin,
        chapter:$('.note h3')?.innerText,view:$('#angle').innerText,cc:$('#subtitles').innerText,
        viewState:$('#studyReading')?.innerText,signal:$('#telemetry').innerText,
        within:$('#side').scrollWidth<=$('#side').clientWidth+1&&document.body.scrollWidth<=innerWidth+1}
    })
    console.log(name,row.i,row.view,row.target,row.viewState?.replaceAll('\n',' '))
    results[name]=row;writeFileSync(dir+'/observed.json',JSON.stringify(results,null,2))
    await shot(name);assert.ok(row.within)
    return row
  }
  const blind=NEXT==='blind'
  const mark=blind?438:undefined
  if(blind)for(const i of [0,40,89,122,152,216,306,389,428,442,460,502,775]){
    if(i)await seek(i)
    await snap('f'+i)
  }
  const from=await frame()
  await action('study-pause')
  const center=await snap('pause')
  if(blind){assert.equal(center.i,mark);assert.match(center.viewState,/未照到车身外框/)}
  const side=blind?'left':'left'
  for(const k of PLAN?['top',side]:['shoulder','driver','top',side]){
    await action('check-'+k)
    const now=await snap('switch-'+k)
    assert.equal(now.i,center.i)
    assert.equal(now.viewState,center.viewState)
  }
  if(blind){
    await seek(370);assert.match((await snap('sliver')).viewState,/可能还有部分/)
    await seek(216);assert.match((await snap('lamp')).viewState,/可以看到前灯/)
    await seek(mark);assert.deepEqual(await snap('returned'),center)
  }
  await action('return');assert.equal(await frame(),from)
  if(!PLAN){
    await tab('views');await view('shoulder')
    await snap('side')
    if(blind){
      await seek(mark);await snap('pillar')
      await view('left')
      if(!await p.isVisible('[data-value="mirrorYaw"]'))await click('details summary')
      await p.locator('[data-value="mirrorYaw"]').press('End')
      await p.waitForTimeout(270)
      const shifted=await snap('moved')
      await tab('lesson');await action('quiz')
      assert.match(await p.innerText('.note'),/示范坐姿与镜面/)
      await action('answer-0')
      await snap('default-question')
      await action('return');assert.equal(await frame(),shifted.i)
      await tab('views')
      assert.equal(await p.inputValue('[data-value="mirrorYaw"]'),'6')
      assert.deepEqual(await snap('back-shifted'),shifted)
      await action('defaults')
    }
  }
  if(blind){
    await seek(896)
    await tab('analysis')
    assert.match((await snap('after')).viewState,/轮胎至左路沿/)
    await action('study-near')
    const kerb=await snap('kerb')
    assert.equal(kerb.i,887)
    assert.equal(kerb.view,'正俯视')
    await action('return');assert.equal(await frame(),896)
    await tab('lesson');await action('quiz')
    const quiz=await snap('question')
    assert.equal(quiz.view,'左后视镜')
    await action('answer-1')
    await action('study-near')
    const collision=await snap('proof')
    assert.ok(collision.i>=492&&collision.i<505)
    await action('return');await action('return')
  }
  await tab('lesson')
  await action('find');await action('hint')
  const at=await snap('hint')
  assert.ok(at.target)
  await seek(center.i);assert.ok(!(await snap('lost')).target)
  await action('resetViewAndFind');assert.equal(await frame(),at.i)
  await action('hint')
  assert.equal((await snap('restore')).target,at.target)
},{width:mobile?390:1196,height:mobile?844:792,isMobile:mobile,hasTouch:mobile,flags:PLAN?['--disable-webgl']:[]})
