// The near/far prompt and the feedback from a wrong pick can coexist.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const full=!!process.env.GL
await inspect(process.env.ROUND||'16/alerts',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {ready,action,wait}=operate(p,{touch:true})
  p.setDefaultTimeout(50000)
  await ready()
  await action('find')
  async function tap(x,y){
    const b=await p.locator('#screenBox').boundingBox()
    await p.touchscreen.tap(b.x+b.width*x,b.y+b.height*y)
    await wait()
  }
  await tap(.551,.282)
  await p.locator('#notification').waitFor()
  await action('hint')
  await p.setViewportSize({width:320,height:690});await wait(3)
  const report=[]
  for(const [index,[w,h]] of [[320,690],[360,740],[390,844],[844,390]].entries()){
    if(index){await p.setViewportSize({width:w,height:h});await wait(2)}
    await tap(.551,.282)
    const info=await p.evaluate(()=>{
      const rect=k=>document.querySelector(k).getBoundingClientRect().toJSON()
      const msg=rect('#notification'),balloon=rect('[data-callout="goal"] rect'),frame=rect('#screenBox')
      return {msg,balloon,frame,gap:msg.top-balloon.bottom,playBottom:rect('#play').bottom,
        height:innerHeight,label:document.querySelector('#notification').textContent}
    })
    report.push(info)
    console.log('width',w,info.gap,info.playBottom)
    await shot('alert-'+w)
    if(!process.env.BEFORE){
      assert.ok(info.msg.height>0&&info.gap>=0)
      assert.ok(info.msg.top>=info.frame.bottom-1)
      assert.ok(info.playBottom<=info.height+1)
    }
  }
  await tap(.652,.445)
  await shot('correct')
  assert.match(await p.textContent('.note h3'),/找到了/)
  await action('top')
  assert.equal(await p.locator('#notification').isVisible(),false)
  writeFileSync(dir+'/checks.json',JSON.stringify(report,null,2))
},{width:390,height:844,isMobile:true,hasTouch:true,flags:full?[]:['--disable-webgl']})
