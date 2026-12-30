import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const {ROUND,PAGE_PATH,PLAN}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(30000)
  const {ready,click,action,wait,event,seek}=operate(p)
  const rows=[]
  async function panel(name,width){
    await wait(4)
    const s=await p.evaluate(()=>{
      const all=s=>Array.from(document.querySelectorAll('#ink '+s))
      const rects=all('[data-callout] rect').map(e=>e.getBoundingClientRect())
      const marks=all('[data-clearance],circle[stroke="#ffd96f"]').map(el=>{
        const r=el.getBoundingClientRect(),pad=1
        return {x:r.x,y:r.y,w:r.width,h:r.height,
          covered:rects.some(b=>b.left<r.right+pad&&b.right>r.left-pad&&b.top<r.bottom+pad&&b.bottom>r.top-pad)}
      })
      return {i:+document.querySelector('#scrub').value,marks,label:all('[data-callout] text').map(t=>t.textContent)}
    })
    rows.push({name,width,...s})
    writeFileSync(dir+'/rects.json',JSON.stringify(rows,null,2))
    await shot(name+'-'+width)
    console.log(name,width,s.i,s.label.join(' + '),s.marks.filter(m=>m.covered).length,'obscured')
  }
  async function widths(name){
    for(const [w,h] of [[1336,810],[844,390],[390,844]]){
      await p.setViewportSize({width:w,height:h})
      await panel(name,w)
    }
  }
  await ready();await click('#courseSwitch');await click('[data-course=turn]');await ready()
  await event('inside');await action('study-near')
  await widths('minimum')
  await action('compare');await action('single-2');await action('near-1')
  await widths('contact')
  await action('focus-outer');await action('near-2')
  await widths('outer')
  await action('return');await click('[data-tab=lesson]');await action('find');await action('hint')
  await action('top');await widths('band')
  await action('return');await p.setViewportSize({width:1336,height:810})
  await click('[data-tab=lesson]');await event('steady')
  for(const i of [740,749,763,810]){
    await seek(i);await shot('turn'+i)
    const line=await p.innerText('#subtitles')
    console.log(i,line)
    if(i<763)assert.doesNotMatch(line,/逐渐回正/)
  }
  for(const r of rows)assert.ok(r.marks.length>=2&&!r.marks.some(m=>m.covered),r.name+' '+r.width)
},{width:1336,height:810,flags:PLAN?['--disable-webgl']:[]})
