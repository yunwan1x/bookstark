import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const {ROUND,PAGE_PATH,TOUCH,PLAN}=process.env
const phone=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {click,action,tab,seek,view,wait,ready}=operate(p,{touch:phone})
  const trace={}
  const snap=async name=>{
    await wait(3)
    const v=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      return {i:+$('#scrub').value,label:$('#angle').innerText,signal:$('#telemetry').innerText,
        caption:$('#subtitles').innerText,point:$('#ink [data-callout=goal]')?.dataset.origin,
        compare:$('#branchStrip').innerText,align:$('[data-do^="align-"].active')?.innerText,
        distance:$('#ink').textContent,
        fits:document.body.scrollWidth<=innerWidth+1&&$('#side').scrollWidth<=$('#side').clientWidth+2}
    })
    trace[name]=v;console.log(name,v.i,v.label,v.signal,v.align,v.point)
    writeFileSync(dir+'/passing.json',JSON.stringify(trace,null,2))
    await shot(name);assert.ok(v.fits)
    return v
  }
  await ready();await click('#courseSwitch');await click('[data-course="encounter"]');await ready()
  await action('compare');await action('single-0')
  const start=await snap('start')
  assert.equal(start.align,'相同时刻')
  const note=p.locator('#side p').filter({hasText:'不含外镜'}).first()
  assert.ok(await note.isVisible())
  if(!phone)assert.ok(await note.evaluate(el=>{
    const side=document.querySelector('#side').getBoundingClientRect(),r=el.getBoundingClientRect()
    return r.top>=side.top&&r.bottom<Math.min(side.bottom,innerHeight)
  }),'measurement scope visible above fold')
  assert.match(await p.innerText('[data-do="delta"]'),/外框首次接触/)
  await action('delta')
  const danger=await snap('danger')
  assert.equal(danger.i,365)
  assert.match(danger.compare,/触及/)
  await action('align-distance');await action('single-2')
  await action('near-1');await action('inspect')
  assert.match((await snap('close')).caption,/外接框触及白色来车/)
  await action('align-event');await action('near-2')
  assert.match((await snap('wait')).distance,/57 cm/)
  await action('align-distance');await action('near-0')
  assert.match((await snap('wait-long')).distance,/78 cm/)
  await action('finish');await action('single-0');await snap('end')
  await action('return');await action('find');await action('hint')
  const {i,point}=await snap('lamp')
  assert.equal(i,520);assert.ok(point)
  await seek(544);assert.notEqual((await snap('later')).point,point)
  await seek(427);assert.ok(!(await snap('out')).point)
  await seek(i);assert.equal((await snap('again')).point,point)
  if(!PLAN){
    await tab('views');await view('wheel')
    for(const j of [686,699,706,787,1067,1081,1295,1451]){
      await seek(j)
      const row=await snap('signal'+j)
      if(j<800)assert.match(row.signal,/左灯/)
      if(j>1040&&j<1400)assert.match(row.signal,/右灯/)
      if(j===1451)assert.doesNotMatch(row.signal,/左灯|右灯/)
    }
    await view('front');await seek(693);await snap('head')
    await view('top');await seek(1086);await snap('back')
    await view('left');await seek(550);await snap('left')
    await view('right');await snap('right')
    await view('center');await snap('rear')
  }
},{width:phone?384:1216,height:phone?824:788,isMobile:phone,hasTouch:phone,flags:PLAN?['--disable-webgl']:[]})
