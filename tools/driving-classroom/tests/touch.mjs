import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const round=process.env.ROUND||'04/touch'
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  const {ready,click,wait,action,tab,view,seek,frame}=operate(p,{touch:true})
  const overflow=[]
  async function snap(id){
    await wait()
    const sizes=await p.evaluate(()=>({
      w:innerWidth,h:innerHeight,page:document.documentElement.scrollWidth,
      extra:['header','.transport','#side','#loopTools','#controls'].map(id=>{
        const el=document.querySelector(id)
        return [id,el.clientWidth,el.scrollWidth]
      }).filter(([,w,s])=>s-w>1),
      frame:+document.querySelector('#scrub').value,
      play:document.querySelector('#play').getBoundingClientRect().bottom
    }))
    if(sizes.page>sizes.w+1||sizes.extra.length)overflow.push({...sizes,id})
    console.log(id,JSON.stringify(sizes))
    await shot(id)
  }
  const size=async(width,height)=>{await p.setViewportSize({width,height});await wait(3)}
  await ready();await snap('start')
  await action('find')
  const b=await p.locator('#screenBox').boundingBox()
  await p.touchscreen.tap(b.x+b.width*.652,b.y+b.height*.445)
  await wait()
  await snap('picked')
  assert.match(await p.textContent('.note h3'),/找到了/)
  await action('top')
  assert.equal(await frame(),264)
  await snap('top')
  await tab('compare');await action('single-2');await action('focus-blocks')
  await action('near-1')
  await snap('solo')
  await action('single-0');await snap('multi')
  await click('#region')
  for(const [w,h] of [[360,800],[320,710],[430,910],[844,390],[667,375],[568,320]]){
    await size(w,h);await snap('layout-'+w)
  }
  await size(844,390)
  await action('return')
  await click('#region')
  await tab('views');await view('wheel')
  await seek(311,false)
  await snap('wheel')
  await size(390,844)
  await click('#region')
  await click('#setIn');const a=await frame()
  const r=await p.locator('#rail').boundingBox()
  const drag=await p.context().newCDPSession(p)
  for(const [type,n] of [['touchStart',a],['touchMove',440],['touchMove',508],['touchEnd']]){
    await drag.send('Input.dispatchTouchEvent',{type,touchPoints:n?[{x:r.x+r.width*n/1140,y:r.y+2}]:[]})
  }
  await wait()
  await click('#setOut')
  assert.equal(await p.locator('#beginLoop').isDisabled(),false)
  assert.ok(Math.abs(await frame()-508)<=5)
  await snap('ab')
  await click('#clearLoop')
  console.log('overflow',JSON.stringify(overflow))
  assert.deepEqual(overflow,[])
},{width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true})
