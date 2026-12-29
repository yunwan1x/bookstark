// Offline release page, driven only by the visible controls.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,NEXT='posts',FRAMES='0,105,143,231,303,377,424,480,539,558,615,625,637,665,720,809,893',PLAN}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(40000)
  const {ready,seek,click,frame,action,wait}=operate(p)
  await ready()
  await click('#courseSwitch');await click('[data-course="'+NEXT+'"]')
  await ready()
  assert.equal(await p.isVisible('#plan'),!!PLAN)
  const rows=[]
  for(const i of FRAMES.split(',').map(Number)){
    if((await frame())!==i)await seek(i)
    await wait()
    const brief=await p.evaluate(()=>({
      frame:+document.querySelector('#scrub').value,
      camera:document.querySelector('#angle').textContent,
      subtitle:document.querySelector('#subtitles').textContent,
      mode:document.querySelector('#mode').textContent,
      title:document.querySelector('#shortCourse').textContent,
      chapter:document.querySelector('[aria-current=step]')?.textContent
    }))
    console.log(brief.frame,brief.title,brief.camera,brief.subtitle)
    rows.push(brief)
    writeFileSync(dir+'/frames.json',JSON.stringify(rows,null,2))
    await shot('f'+i)
    if(i===0&&NEXT!=='bay')assert.notEqual(brief.title,'右侧倒车入库')
  }
  await action('find');await wait();await shot('find')
  if(await p.isVisible('[data-do=hint]')){
    await action('hint');await wait();await shot('hint')
  }
  await action('top');await shot('top')
  await action('compare');await shot('compare')
  await action('finish');await shot('finish')
},{width:+process.env.CAPTURE_W||1320,height:+process.env.CAPTURE_H||830,flags:PLAN?['--disable-webgl']:[]})
