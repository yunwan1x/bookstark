// Use the menu without navigation. Keep the time in the current lesson,
// allow explicit restart, then return to a different course and back.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
const gl=!!process.env.GL,before=!!process.env.BEFORE
await inspect(process.env.ROUND,process.env.PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(28000)
  const {ready,seek,wait,frame,click,action,event,tab}=operate(p)
  await ready()
  const rows=[]
  async function capture(id){
    const m=await p.evaluate(()=>{
      const $=s=>document.querySelector(s),dlg=$('#popup')
      return {i:+$('#scrub').value,course:$('#currentCourse').textContent,mode:$('#mode').textContent,
        scene:$('#angle').textContent,title:$('#side h1')?.textContent,dialog:dlg.open,scroll:dlg.scrollWidth-dlg.clientWidth,
        units:Array.from(dlg.querySelectorAll('button[data-course]'),b=>b.dataset.course),errors:$('#recovery').innerText}
    })
    rows.push({id,...m});console.log(id,m.i,m.title,m.mode,m.units.join(' '))
    writeFileSync(dir+'/run.json',JSON.stringify(rows,null,2));await shot(id)
    return m
  }
  await event('turn');await seek(414)
  await click('#courseSwitch');const menu=await capture('menu')
  if(before){
    await click('#sheet button')
    await wait(4);await capture('reopened')
    return
  }
  assert.equal(menu.scroll,0)
  const choose=async id=>{
    await click('[data-course="'+id+'"]')
    await p.locator('#popup').waitFor({state:'hidden'});await ready()
  }
  await choose('bay')
  const back=await capture('same')
  assert.equal(back.i,414)
  await click('#courseSwitch');await click('#replayCourse');await ready()
  assert.equal(await frame(),0)
  await event('turn');await seek(414)
  if(!process.env.NEXT)return
  await click('#courseSwitch')
  await choose(process.env.NEXT)
  const opened=await capture('loaded')
  assert.equal(opened.i,0);assert.notEqual(opened.title,back.title)
  await seek(216)
  await click('#courseSwitch');await choose('bay')
  assert.equal(await frame(),414)
  await p.waitForFunction(()=>!document.querySelector('#movie').hidden)
  await capture('revisit')
  await p.setViewportSize({width:320,height:568})
  await click('#courseSwitch')
  const small=await capture('small');assert.equal(small.scroll,0)
  await choose(process.env.NEXT)
  assert.equal(await frame(),216)
  await capture('mobile')
  await p.setViewportSize({width:568,height:320})
  await click('#courseSwitch')
  const landscape=await capture('landscape');assert.equal(landscape.scroll,0)
  await choose('bay')
  assert.equal(await frame(),414)
  await capture('landscape-return')
},{width:1300,height:820,flags:gl?[]:['--disable-webgl']})
