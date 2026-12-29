import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const before=process.env.BEFORE==='1'
await inspect(process.env.ROUND||'07/compare',process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  p.setDefaultTimeout(45000)
  const {ready,wait,action,tab,view,click,frame,seek}=operate(p)
  await ready()
  const values=async()=>p.locator('[data-current]').allTextContents()
  const record=async tag=>{
    await wait(2)
    const text=await p.textContent('#result'),ink=await p.textContent('#ink')
    console.log(tag,await frame(),await values(),ink, text)
    await shot(tag)
    return {text,ink}
  }
  await tab('compare');await record('first')
  await action('delta');await record('largest')
  if(!before){
    await action('finish');await record('finish')
    assert.equal(await frame(),1140)
  }
  await action('return')
  assert.equal(await frame(),0)
  await tab('views');await click('summary')
  for(const [k,v] of [['startX',25],['startZ',20]]){
    await p.locator('[data-value="'+k+'"]').fill(String(v))
    await wait(3)
  }
  await view('right');await seek(264)
  await tab('compare')
  await action('align-event')
  await action('delta')
  const last=await record('collision')
  if(!before){
    assert.match(last.ink,/右车身 19 cm/)
    assert.match(last.ink,/触及右邻车左外镜/)
    assert.ok(await p.locator('#ink circle[stroke="#ff9162"]').count()>0)
  }
  await action('focus-mirrors')
  const witness=await record('mirror-clearance')
  assert.equal((await values())[1],'0 cm')
  if(!before)assert.match(witness.ink,/外镜 0 cm/)
  await action('align-distance')
  await action('near-1')
  await record('distance')
  assert.equal((await values())[1],'0 cm')
  await p.locator('[data-value="shift"]').fill('60')
  await wait(2)
  if(!before)await action('finish')
  const end=await record('angled')
  if(!before){
    assert.match(end.text,/仍倾斜，尚未入位/)
    assert.doesNotMatch(end.text,/124 cm/)
  }
  await action('return')
  assert.equal(await frame(),264)
  await shot('back')
},{width:1440,height:960})
