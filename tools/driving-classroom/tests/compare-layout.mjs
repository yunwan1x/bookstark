// Before clicking any of the controls, check whether a user can actually
// see them. Playwright can otherwise scroll a clipped target into view.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {PLAN,BEFORE,ROUND,PAGE_PATH}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,tab,wait,action}=operate(p)
  await ready()
  await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  const rows=[]
  async function note(key){
    await wait(4)
    const data=await p.evaluate(()=>{
      const box=k=>{
        const el=document.querySelector(k)
        const {top,bottom,width,height}=el.getBoundingClientRect()
        return {top,bottom,width,height,text:el.textContent.slice(0,18)}
      }
      return {size:[innerWidth,innerHeight],doc:[document.documentElement.clientWidth,
        document.documentElement.scrollHeight],at:+document.querySelector('#scrub').value,
        offset:scrollY,screen:box('#screenBox'),track:box('#subtitles'),
        branch:box('#branchStrip'),buttons:box('#chapters'),controls:box('#controls')}
    })
    rows.push({key,...data})
    writeFileSync(dir+'/geometry.json',JSON.stringify(rows,null,2))
    console.log(key,data.size.join('x'),data.doc.join('x'),data.branch.height,data.track.height,data.buttons.bottom)
    await shot(key)
    await wait(4)
    return data
  }
  await note('lesson')
  await tab('compare')
  const initial=await note('three')
  await click('#next');await note('step')
  await action('coverage');await note('wide')
  await action('single-2');await note('held')
  await action('single-0');await note('again')
  await p.setViewportSize({width:1440,height:900});await note('notebook')
  await p.setViewportSize({width:844,height:390});await note('landscape')
  await p.setViewportSize({width:390,height:844});await note('phone')
  await action('return')
  await note('back')
  for(const row of rows){
    if(row.branch.height){
      assert.equal(row.track.text,'')
      if(!BEFORE)assert.equal(row.track.height,0)
    }
  }
  if(!BEFORE&&!PLAN){
    assert.equal(initial.doc[0],initial.size[0])
    assert.ok(initial.buttons.bottom<=initial.size[1])
    assert.ok(initial.screen.width>=rows[0].screen.width-.1)
  }
},{width:1920,height:1080,flags:PLAN?['--disable-webgl']:[]})
