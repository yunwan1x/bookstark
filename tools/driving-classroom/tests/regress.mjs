import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
const round=process.env.ROUND||'02/feedback'
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  await p.locator('#loading').waitFor({state:'hidden'})
  const wait=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const click=async selector=>{await p.locator(selector).first().click();await wait()}
  const get=()=>p.evaluate(()=>({
    frame:+document.querySelector('#scrub').value,
    mode:document.querySelector('#mode').textContent,
    view:document.querySelector('#angle').textContent,
    mark:!!document.querySelector('#ink circle[stroke="#ffd96f"]'),
    note:document.querySelector('.note h3')?.textContent,
    overlay:document.querySelector('#notification')?.textContent
  }))
  const seek=async i=>{
    const r=await p.locator('#rail').boundingBox()
    await p.mouse.click(r.x+r.width*i/1140,r.y+1)
    await wait()
    const off=i-(await get()).frame
    if(Math.abs(off)>2)throw Error('Seek mismatch: '+off)
    for(let j=0;j<Math.abs(off);j++)await click(off>0?'#next':'#prev')
  }
  await click('#play')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>0)
  await click('#play')
  console.log('cold start paused',await get())
  await click('[data-do=find]')
  for(const [x,y,key] of [[730,325,'pillar'],[598,238,'other corner'],[517,401,'floor'],[693,327,'line']]){
    await p.mouse.click(x,y);await wait()
    const data=await get()
    console.log(key,data)
    if(key==='pillar'||key==='line')await shot(key)
    assert.equal(data.mark,key==='line')
    assert.equal(data.frame,264)
  }
  await click('[data-do=top]');assert.equal((await get()).mark,true)
  await click('[data-do=orbit]')
  await shot('open')
  const drag=async(from,to)=>{
    await p.mouse.move(from,322);await p.mouse.down();await p.mouse.move(to,322);await p.mouse.up();await wait()
    console.log('orbit',to,await get())
  }
  await drag(610,579);await shot('covered')
  assert.equal((await get()).mark,false)
  await drag(579,610);assert.equal((await get()).mark,true)
  await click('[data-do=return]')
  assert.equal((await get()).frame,264)
  assert.equal((await get()).view,'右后视镜')
  await click('[data-tab=views]');await click('[data-view=film]')
  await seek(264);await p.waitForTimeout(250);await shot('movie')
  console.log('movie',await get())
  await seek(322);await shot('wheel')
  await click('[data-view=right]');await seek(393)
  const before=await get()
  await click('[data-tab=compare]');await click('[data-do=delta]');await shot('delta')
  await click('[data-do=align-event]');await shot('event');await click('[data-do=return]')
  const after=await get()
  console.log('before / after',before,after)
  assert.equal(after.frame,393)
  assert.equal(after.view,before.view)
  await shot('return')
  await click('[data-tab=lesson]')
  for(const id of ['look','check','stop']){await click('[data-event='+id+']');await shot(id)}
  for(const speed of ['0.1×','0.25×','0.5×','1×','2×']){
    await click('[data-event=intro]')
    await p.selectOption('#speed',{label:speed})
    await click('#play')
    await p.waitForFunction(()=>+document.querySelector('#scrub').value>0)
    await click('#play')
    console.log(speed,await get())
  }
})
