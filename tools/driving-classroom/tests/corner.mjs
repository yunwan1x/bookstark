import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot)=>{
  p.setDefaultTimeout(38000)
  const {ready,click,wait,action,event,seek,frame}=operate(p)
  await ready()
  await click('#courseSwitch');await click('[data-course=turn]');await ready()
  await event('inside');await action('compare')
  await action('single-2');await action('near-1');await action('inspect')
  assert.equal(await frame(),508)
  await shot('contact')
  await action('near-0');assert.equal(await frame(),575)
  await shot('baseline')
  await action('focus-innerFront');await shot('front')
  await action('focus-outer');await action('near-2');await shot('outer')
  await action('return');await action('find');await action('hint')
  const take=async id=>{await wait();console.log(id,await frame(),await p.innerText('.note'));await shot(id)}
  await take('hint')
  const [x,y]=(await p.locator('#ink [data-origin]').first().getAttribute('data-origin')).split(',').map(Number)
  const r=await p.locator('#ink').boundingBox()
  await action('hint')
  const tap=async(dx,dy)=>{
    await p.mouse.click(r.x+(x+dx)*r.width/1280,r.y+(y+dy)*r.height/720);await wait()
  }
  await tap(-38,132);await take('black')
  assert.doesNotMatch(await p.innerText('.note'),/找到了/)
  await tap(29,-32);await take('yellow')
  assert.match(await p.innerText('.note'),/找到了/)
  await action('top');await shot('wheels')
  await action('return');await event('outside');await action('top')
  await action('study-near');assert.equal(await frame(),637)
  await shot('minimum')
  await action('return');await seek(778);await shot('straight')
},{width:1100,height:738})
