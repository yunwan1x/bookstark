import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,TOUCH,PLAN}=process.env
const mobile=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,action,click,wait,seek,event,frame}=operate(p,{touch:mobile})
  await ready();await click('#courseSwitch');await click('[data-course="encounter"]');await ready()
  const results={}
  async function snap(name){
    await wait()
    const row=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      return {i:+$('#scrub').value,button:$('[data-do=study-near]')?.innerText,
        read:$('#studyReading')?.innerText,view:$('#angle').innerText,title:$('#side h3')?.innerText}
    })
    console.log(name,row.i,row.button,row.read?.replaceAll('\n',' '));results[name]=row
    writeFileSync(dir+'/events.json',JSON.stringify(results,null,2));await shot(name)
    return row
  }
  for(const i of [0,120,240,317]){
    await seek(i);await snap('f'+i)
  }
  await event('pass');assert.equal((await snap('pass')).i,333)
  if(!PLAN)for(const i of [441,800,824,855]){
    await seek(i);await snap('f'+i)
  }
  await event('clear');let later=await snap('right')
  assert.match(later.button,/红车/);assert.ok(later.i<1118)
  await seek(1118);assert.match((await snap('headlight')).read,/前后还差\s*107/)
  await action('study-near');assert.match((await snap('near')).read,/最短净距\s*58 cm/)
  await action('return');assert.equal(await frame(),1118)
  await seek(1145);assert.match((await snap('notyet')).read,/前后还差\s*7 cm/)
  await seek(1166);assert.match((await snap('enough')).read,/前后错开\s*71 cm/)
  await event('straight');const saved=await snap('back')
  assert.match(saved.button,/路沿/)
  await action('study-near');const kerb=await snap('kerb')
  assert.equal(kerb.i,1302);assert.match(kerb.read,/路沿\s*29 cm/)
  await action('return');assert.equal(await frame(),saved.i)
},{width:mobile?390:1200,height:mobile?844:800,hasTouch:mobile,isMobile:mobile,flags:PLAN?['--disable-webgl']:[]})
