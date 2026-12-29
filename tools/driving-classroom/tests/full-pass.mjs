// Exercise the difference between hiding annotations and restarting the
// authoritative example with the ability to recover the experiment.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
const before=!!process.env.BEFORE
await inspect(process.env.ROUND||'09/resume',process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  p.setDefaultTimeout(38000)
  const {ready,click,wait,action,tab,frame,seek}=operate(p)
  const report=async label=>{
    console.log(label,await frame(),(await p.innerText('#player')).replaceAll('\n',' ').slice(0,136))
    await shot(label)
  }
  await ready()
  await tab('views');await click('summary')
  for(const [k,v] of [['startX',25],['startZ',20]]){
    await p.locator('[data-value="'+k+'"]').fill(String(v))
    await wait(3)
  }
  await tab('lesson');await seek(1140);await report('experiment')
  assert.match(await p.textContent('.note'),/停止推算/)
  await click('#clean');await report('hidden')
  if(!before)assert.match(await p.innerText('#player'),/自定义路线.*挡轮器/)
  await click('#clean')
  assert.equal(await frame(),1140)
  await seek(1070)
  await action('cleanfilm')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>2)
  await click('#play');await seek(990)
  await report('full-top')
  await seek(1140);await report('full-end')
  await click('#clean')
  await report('full-overlay')
  assert.equal(await frame(),1140)
  if(before)return
  assert.doesNotMatch(await p.textContent('.note'),/停止推算/)
  assert.match(await p.textContent('#restGap'),/52 cm.*15 cm/)
  assert.match(await p.textContent('[data-do="return"]'),/上次调整/)
  await action('cleanfilm')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>2)
  await click('#play')
  await click('#clean')
  await click('[data-event="turn"]')
  await report('second-pass')
  assert.match(await p.textContent('[data-do="return"]'),/上次调整/)
  await tab('views');await click('[data-view="film"]');await tab('lesson')
  await action('return')
  await report('back')
  assert.equal(await frame(),1070)
  assert.match(await p.textContent('.note'),/停止推算/)
  await tab('views')
  assert.equal(await p.inputValue('[data-value="startX"]'),'25')
  assert.equal(await p.inputValue('[data-value="startZ"]'),'20')
  await tab('lesson');await action('defaults')
  assert.equal(await p.locator('[data-do="return"]').count(),0)
  await action('quiz')
  await action('answer-right')
  assert.match(await p.textContent('.note'),/留意左前角/)
  await report('quiz')
  await action('return')
  assert.equal(await frame(),1070)
},{width:1080,height:740})
