import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'

await inspect(process.env.ROUND||'17/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(70000)
  const {wait,seek,tab,view,frame,action,click,ready}=operate(p)
  await ready()
  await tab('views');await view('film');await seek(264)
  if(!await p.locator('details[open]').count())await click('summary')
  const change=async (id,key)=>{
    await p.locator('[data-value="'+id+'"]').press(key)
    await wait(4)
    assert.equal(await frame(),264)
    assert.equal(await p.textContent('#mode'),'实时三维')
    assert.equal(await p.textContent('#angle'),'右后视镜')
    console.log('set',id,key,await p.locator('[data-value="'+id+'"]').inputValue())
  }
  await change('mirrorYaw','Home');await shot('in')
  if(!process.env.QUICK){
    await change('mirrorPitch','Home');await shot('in-down')
    await change('eyeY','End');await shot('in-high')
    await change('mirrorPitch','End');await shot('in-raised')
    await action('defaults');await change('mirrorYaw','Home')
  }
  await tab('lesson');await action('find')
  assert.ok(await p.isVisible('[data-do="resetViewAndFind"]'))
  await shot('hidden')
  await action('resetViewAndFind')
  assert.equal(await frame(),264)
  await tab('views');await view('film')
  if(!await p.locator('details[open]').count())await click('summary')
  await change('mirrorYaw','End');await shot('out')
  await tab('lesson');await action('find');await action('hint')
  const ring=await p.locator('#ink circle[stroke="#ffd96f"]').boundingBox()
  const screen=await p.locator('#screenBox').boundingBox()
  assert.ok(ring&&Math.abs((ring.x+ring.width/2-screen.x)/screen.width-.424)<.018)
  await p.mouse.click(screen.x+.652*screen.width,screen.y+.445*screen.height)
  await wait();await shot('miss')
  await p.mouse.click(ring.x+ring.width/2,ring.y+ring.height/2)
  await wait();await shot('out-hit')
  assert.match(await p.textContent('.note h3'),/找到了/)
  await tab('views')
  if(!await p.locator('details[open]').count())await click('summary')
  await action('defaults');await view('right');await shot('restored')
},{width:1440,height:960})
