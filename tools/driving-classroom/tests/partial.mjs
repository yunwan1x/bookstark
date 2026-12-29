import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const before=!!process.env.BEFORE
const round=process.env.ROUND||'08/partial'
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  p.setDefaultTimeout(36000)
  const {ready,wait,click,action,tab,frame,seek}=operate(p)
  await ready()
  await tab('views');await click('summary')
  for(const [name,v] of Object.entries({startX:24,startZ:19,mirrorPitch:5,mirrorYaw:6})){
    await p.locator('[data-value="'+name+'"]').fill(String(v))
    await wait()
  }
  await seek(264)
  await tab('lesson')
  const note=()=>p.textContent('.note')
  await shot('guide')
  console.log('follow',await frame(),await note())
  if(!before)assert.match(await note(),/一部分/)
  await action('find')
  await shot('find')
  console.log('find',await frame(),await note())
  assert.equal(await frame(),264)
  if(!before)assert.match(await note(),/一部分/)
  const b=await p.locator('#screenBox').boundingBox()
  await p.mouse.click(b.x+.28*b.width,b.y+.618*b.height)
  await wait()
  console.log('try',await frame(),await note(),await p.textContent('#notification'))
  await shot('try')
  if(!before){
    assert.ok(!await p.isVisible('[data-do="hint"]'))
    assert.doesNotMatch(await note(),/找到了/)
    await action('resetViewAndFind')
    assert.match(await note(),/点出/)
    await p.mouse.click(b.x+.652*b.width,b.y+.445*b.height);await wait()
    assert.match(await note(),/找到了/)
    await shot('restored')
    await action('top')
    console.log('readout',await p.textContent('#mirrorState'))
    await shot('top')
    await action('return')
    assert.equal(await frame(),264)
  }
},{width:1440,height:960})
