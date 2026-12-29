// Tap controls as an actual reader would, with the target controls
// scrolled into view. A full-page capture hides a whole class of bugs.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const width=+(process.env.W||320),height=+(process.env.H||568),touch=!process.env.MOUSE
await inspect(process.env.ROUND||'18/pocket',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(65000)
  const {action,ready,wait,tab,view,frame}=operate(p,{touch})
  await ready()
  const metrics=[]
  async function save(id){
    await wait(3)
    await p.waitForTimeout(125)
    const info=await p.evaluate(()=>{
      const box=k=>document.querySelector(k).getBoundingClientRect().toJSON()
      const target=box('#screenBox'),bar=box('#play')
      const h=innerHeight,w=innerWidth
      return {w,h,scroll:scrollY,side:box('#side').height,
        y:target.top,bottom:target.bottom,play:bar.bottom,frame:+document.querySelector('#scrub').value,
        visible:target.top>=-1&&target.bottom<=h+1&&bar.bottom<=h+1,
        overflow:document.documentElement.scrollWidth-w,
        chips:document.querySelectorAll('[data-callout]').length,
        labels:document.querySelector('#branchStrip:not([hidden])')?.innerText??'',
        mode:document.querySelector('#mode').textContent,
        scrollSide:document.querySelector('#side').scrollTop}
    })
    console.log(id,info.w,info.h,info.scroll,info.y,info.play,info.visible)
    metrics.push({id,...info})
    writeFileSync(dir+'/metrics.json',JSON.stringify(metrics,null,2))
    await p.screenshot({path:dir+'/'+id+'.png'})
  }
  await save('open')
  await action('find');await save('find')
  await action('hint');await save('hint')
  assert.equal(await frame(),264)
  await action('compare');await save('compare')
  await action('single-0');await save('three')
  await action('delta');await save('delta')
  await action('near-1');await save('near')
  await shot('near-long')
  await action('focus-mirrors');await save('mirrors')
  await p.locator('#clean')[touch?'tap':'click']();await save('pure')
  await p.locator('#clean')[touch?'tap':'click']();await save('resume')
  await action('focus-east');await action('delta');await save('reposition')
  await action('return');await save('return')
  assert.equal(await frame(),264)
  await action('top');await save('above')
  await tab('views');await view(process.env.GL?'driver':'wheel');await save('inside')
  if(!process.env.QUICK){
    await p.setViewportSize({width:height,height:width});await wait(4)
    await tab('lesson');await action('find');await action('hint');await save('rotated')
    await action('compare');await action('single-0');await save('rotated-triple')
    await p.setViewportSize({width,height});await wait(5)
    await action('finish');await save('portrait-again')
    await action('return');await save('back')
  }
  if(process.env.STRICT){
    assert.deepEqual(metrics.filter(m=>!m.visible||m.overflow>1).map(m=>m.id),[])
    for(const m of metrics.filter(m=>['three','delta','near','mirrors'].includes(m.id)&&m.w<600)){
      assert.ok(m.labels.includes('提前')&&m.labels.includes('推迟'))
    }
    assert.ok(!metrics.find(m=>m.id==='pure').labels)
  }
},{width,height,isMobile:touch,hasTouch:touch,flags:process.env.GL?[]:['--disable-webgl']})
