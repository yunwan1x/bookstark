import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const round=process.env.ROUND||'05/focus'
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  const {ready,click,frame,action,seek,tab,wait,view}=operate(p)
  await ready()
  await tab('views');await view('tire');await seek(623)
  await shot('tread')
  await tab('compare');await action('focus-blocks');await action('near-1')
  await shot('baseline')
  assert.match(await p.textContent('#result'),/几乎同时/)
  await action('single-2')
  await action('inspect')
  await shot('both')
  const current=()=>p.textContent('[data-current="1"]')
  const set=async n=>{
    const input=p.locator('[data-value=shift]')
    await input.scrollIntoViewIfNeeded()
    const rect=await input.boundingBox()
    await p.mouse.click(rect.x+8+(rect.width-16)*(n-10)/50,rect.y+rect.height/2)
    await wait(3)
    const d=n-Number(await input.inputValue())
    assert.ok(Math.abs(d)<=2)
    for(let k=0;k<Math.abs(d);k++)await input.press(d>0?'ArrowRight':'ArrowLeft')
    await wait()
    assert.equal(+await input.inputValue(),n)
    await action('near-1')
    console.log(n,await frame(),await current(),await p.textContent('#telemetry'),await p.textContent('#result'))
    await shot('q'+n)
  }
  for(const n of [39,15,40]){
    await set(n)
    assert.equal(await current(),n===39?'0 cm':'＜1 cm')
  }
  await action('focus-mirrors')
  for(const n of [44,41,43,52,60]){
    await set(n)
    if(n===41)assert.equal(await current(),'＜1 cm')
    else{
      assert.match(await p.textContent('#telemetry'),/触及右邻车左外镜/)
      assert.equal(await current(),'0 cm')
    }
  }
  await click('#prev')
  assert.doesNotMatch(await p.textContent('#telemetry'),/触及/)
  await shot('last-before')
  await click('#next')
  await action('align-event');await action('near-1')
  assert.match(await p.textContent('#telemetry'),/触及右邻车左外镜/)
  await shot('event')
  await action('single-0')
  await shot('both-mirrors')
  await action('focus-wall')
  await action('near-1')
  assert.equal(await current(),'60 cm')
  await shot('wall')
  await action('return')
  assert.equal(await frame(),623)
  assert.equal(await p.textContent('#angle'),'右后轮')
  await shot('return')
  await tab('views');await view('wheel');await seek(791)
  for(let i=792;i<=797;i++){
    await click('#next')
    const text=await p.textContent('#telemetry')
    console.log('wheel',i,text)
    if(i>=794)assert.match(text,/已回正\s*保持/)
    if(i===795)await shot('centered')
  }
})
