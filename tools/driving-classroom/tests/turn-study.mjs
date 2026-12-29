import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
await inspect(process.env.ROUND||'11/turn',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {wait,event,frame,click,action,seek,ready}=operate(p)
  await ready();await event('straight')
  await shot('chapter')
  const orig=await frame()
  const visible=async()=>{
    const rect=await p.evaluate(()=>{
      const [a,b,c]=['#side','#frontRow','.turn-marks'].map(k=>document.querySelector(k).getBoundingClientRect())
      return {top:b.top-a.top,bottom:Math.min(a.bottom,innerHeight)-c.bottom,left:c.left-a.left,right:a.right-c.right}
    })
    console.log('plot margins',rect)
    assert.ok(Math.min(...Object.values(rect))>=-1)
  }
  for(const [id,n] of [['pass',744],['center',795],['pass',744]]){
    await action('turn-'+id);assert.equal(await frame(),n)
    const plot=await p.locator('#frontRow').boundingBox()
    assert.ok(plot.width>136&&plot.height>42,'Diagram too small '+JSON.stringify(plot))
    const desc=await p.getAttribute('#frontRow','aria-label')
    console.log(n,desc,await p.textContent('#telemetry'))
    assert.match(desc,id==='pass'?/右21.7°.*右27.3°/:/左前轮0.0°.*右前轮0.0°/)
    const line=await p.textContent('#subtitles')
    if(id==='pass')assert.match(line,/逐渐回正方向盘/)
    else assert.doesNotMatch(line,/逐渐回正/)
    await shot(id)
  }
  await click('#clean');await wait()
  assert.ok(!await p.isVisible('#frontRow'))
  await p.keyboard.press('Escape');await wait()
  assert.equal(await frame(),744)
  await p.setViewportSize({width:390,height:844})
  await wait(3);await shot('portrait');await visible()
  await action('turn-center')
  await p.setViewportSize({width:844,height:390})
  await wait(3);await shot('landscape');await visible()
  await action('return')
  assert.equal(await frame(),orig)
  await p.setViewportSize({width:1280,height:852})
  await event('look');await shot('look')
  await seek(745);await p.keyboard.press('ArrowLeft');await wait()
  assert.equal(await frame(),744)
  await shot('back')
  await seek(816)
  assert.equal(await p.locator('#frontRow').count(),0)
  assert.match(await p.textContent('#side'),/前轮已经回正/)
  await shot('reverse')
  await event('stop')
  assert.equal(await p.locator('#frontRow').count(),0)
},{width:1280,height:852})
