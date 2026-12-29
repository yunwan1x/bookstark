// Reproduce the R09 independent observer's exact mouse gestures, then
// perturb the angles and viewport. Count actual SVG/HUD intersections.
import fs from 'node:fs'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
await inspect(process.env.ROUND||'11/hud',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {ready,action,wait,seek,frame,click}=operate(p)
  const drag=async(x,y,dx,dy)=>{
    await p.mouse.move(x,y);await p.mouse.down()
    await p.mouse.move(x+dx,y+dy,{steps:3})
    await p.mouse.up();await wait(3)
  }
  const wheel=async delta=>{await p.mouse.move(370,265);await p.mouse.wheel(0,delta);await wait(5)}
  const reports=[]
  const save=async tag=>{
    await wait(2)
    const row=await p.evaluate(()=>{
      const box=document.querySelector('#screenBox').getBoundingClientRect()
      const overlaps=[],entries=[]
      for(const el of document.querySelectorAll('#telemetry,#legend,#badge,#clean,#ink g>rect,#ink circle[stroke="#ffd96f"]')){
        const r=el.getBoundingClientRect()
        if(r.width<1||r.height<1||r.x>box.right||r.y>box.bottom||r.bottom<box.top||getComputedStyle(el).opacity==='0')continue
        const label=el.id||(el.tagName==='circle'?'goal':el.parentNode.textContent)
        const item={label,x:r.x,y:r.y,right:r.right,bottom:r.bottom}
        for(const a of entries){
          const w=Math.min(a.right,r.right)-Math.max(a.x,r.x),h=Math.min(a.bottom,r.bottom)-Math.max(a.y,r.y)
          if(w>1&&h>1)overlaps.push([a.label,label,Math.round(w*h)])
        }
        entries.push(item)
      }
      const headings=[...document.querySelectorAll('[data-callout="angle"]')].map(el=>({
        color:el.querySelector('text').getAttribute('fill'),...el.querySelector('rect').getBoundingClientRect().toJSON()
      }))
      return {i:+document.querySelector('#scrub').value,box:box.toJSON(),entries,headings,overlaps,orbit:window.lesson?.s.orbit}
    })
    await shot(tag)
    const im=PNG.sync.read(fs.readFileSync(dir+'/'+tag+'.png'))
    let outside=0,total=0
    const {x,y,right,bottom}=row.box
    for(let a=Math.ceil(y)+2;a<bottom-2;a++)for(let b=Math.ceil(x)+2;b<right-2;b++){
      const d=im.data,k=4*(a*im.width+b)
      total++
      if(Math.abs(d[k]-139)+Math.abs(d[k+1]-146)+Math.abs(d[k+2]-154)<2)outside++
    }
    let covering=0
    for(const region of row.headings){
      for(let y=Math.ceil(region.y+3);y<region.bottom-3;y++)for(let x=Math.ceil(region.x+3);x<region.right-3;x++){
        const j=4*(im.width*y+x)
        const r=im.data[j],g=im.data[j+1],b=im.data[j+2]
        if(region.color==='#9eeadb'?r>160&&g>115&&b<129&&r-g>22:g>170&&g-r>47&&b>160)covering++
      }
    }
    const point={tag,...row,outside,total,covering}
    console.log(tag,point.i,JSON.stringify(row.overlaps),outside,covering,JSON.stringify(row.orbit))
    reports.push(point)
    fs.writeFileSync(dir+'/report.json',JSON.stringify(reports,null,2))
  }
  await ready()
  await action('find')
  await p.mouse.click(493,244);await wait()
  assert.match(await p.textContent('.note h3'),/找到了/)
  await action('top');await save('01')
  await drag(318,398,144,-195);await drag(198,303,205,-144)
  await seek(494);await save('04')
  await seek(1140);await save('06')
  await drag(577,230,-349,0);await save('07')
  await drag(208,240,156,0);await save('08')
  await drag(192,250,340,0);await save('09')
  await wheel(-1800);await save('10')
  await drag(658,244,-310,0);await save('11')
  await wheel(2080);await save('12')
  await seek(264);await save('13')
  if(process.env.EXTRA){
    await seek(1140)
    await drag(390,290,-235,122);await save('14')
    for(const [n,d] of [5,3,2,-2,-3,-5,134,137,-304,193,172].entries()){
      await drag(340,238,d,0);await save('shift'+n)
      assert.equal(await frame(),1140)
    }
    await p.setViewportSize({width:800,height:680});await wait(3);await save('small')
    await p.setViewportSize({width:390,height:844});await wait(3);await save('phone')
    await p.setViewportSize({width:844,height:390});await wait(3);await save('landscape')
  }
  if(process.env.COLUMNS){
    await p.setViewportSize({width:1080,height:740});await wait(3)
    await click('[data-tab="lesson"]');await action('return');await action('compare')
    await save('compare')
    await action('finish');await save('finish')
    await action('return')
  }
  if(process.env.STRICT)assert.ok(reports.every(r=>!r.overlaps.length&&r.outside<r.total*.00015&&!r.covering))
},{width:1080,height:740})
