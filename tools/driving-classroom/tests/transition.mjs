// Catch incomplete reading rows even when an entire WebGL frame takes 1s.
// Interactions are physical buttons, slider input and keys. Observe before
// the next animation callback and after the camera is visible.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=!!process.env.BEFORE
const diagram=!process.env.GL
await inspect(process.env.ROUND||'16/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(60000)
  const {click,wait,view,tab,frame,seek,event,ready,action}=operate(p)
  await ready()
  await p.evaluate(()=>{
    const val=()=>Array.from(document.querySelectorAll('[data-current]'),e=>e.textContent)
    const report=window.compareDates=[]
    let last
    document.addEventListener('click',e=>{
      const key=e.target.closest('button')?.dataset
      if(!key||!(key.tab==='compare'||/^(near-|focus-|align-)/.test(key.do)))return
      const t=performance.now()
      const snap=phase=>({phase,at:performance.now()-t,data:val(),
        note:document.querySelector('#difference')?.textContent,i:Number(document.querySelector('#scrub').value)})
      const out=last={key:key.do||key.tab,list:[]}
      report.push(out)
      requestAnimationFrame(()=>requestAnimationFrame(()=>out.list.push(snap('painted'))))
      out.snap=snap
    },true)
    window.addEventListener('click',()=>{
      if(!last)return
      last.list.push(last.snap('event'))
      last=null
    })
  })
  await event('turn')
  await tab('compare')
  await shot('compare')
  await action('near-1')
  await action('focus-blocks')
  await action('align-event')
  await action('near-1')
  await shot('contact')
  await action('return')
  assert.equal(await frame(),273)
  await tab('compare');await action('return')
  const log=await p.evaluate(()=>window.compareDates.map(({key,list})=>({key,list})))
  writeFileSync(dir+'/events.json',JSON.stringify(log,null,2))
  for(const {key,list} of log){
    console.log(key,list[0].data,list.at(-1).data,list.at(-1).at)
    if(!before){
      assert.equal(list.length,2)
      assert.equal(list[0].data.length,3)
      assert.ok(list[0].data.every(v=>v.includes('cm')||v.includes('米')))
      assert.equal(list[0].i,list[1].i)
      assert.deepEqual(list[0].data,list[1].data)
      assert.equal(list[0].note,list[1].note)
    }
  }
  await tab('views');await view('wheel')
  await seek(364)
  await shot('annotated')
  await click('#clean')
  await shot('clean')
  if(diagram){
    assert.equal(await p.textContent('#mode'),'转向示意')
    const letters=await p.locator('#plan').evaluate(c=>{
      const k=c.getContext('2d'),w=c.width,h=c.height
      const bytes=k.getImageData(Math.floor(w*.48),Math.floor(h*.593),Math.floor(w*.5),Math.floor(h*.075)).data
      return bytes.filter((v,i)=>i%4===1&&v>168).length
    })
    const status=await p.textContent('#studyStatus')
    console.log('clean glyph area',letters,status)
    if(!before){assert.ok(letters<=5);assert.match(status,/示意/)}
    await click('#clean')
    await view('film')
    await seek(264)
    await click('#clean')
    if(!before)await p.locator('#movie').waitFor({state:'visible'})
    await shot('hd')
    await seek(418)
    await shot('mirror')
    await p.setViewportSize({width:740,height:360})
    await seek(795)
    await wait()
    await shot('small')
    assert.ok(await p.isVisible('#clean'))
    await click('#clean')
    assert.ok(await p.isVisible('#retry'))
  }
},{width:1060,height:800,flags:diagram?['--disable-webgl']:[]})
