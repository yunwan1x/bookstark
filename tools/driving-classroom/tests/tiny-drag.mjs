// Chromium coalesces small touch moves in emulation. Include the final
// touch coordinates even when the browser never sends a range input.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const gl=!!process.env.GL
await inspect(process.env.ROUND,process.env.PAGE_PATH,async(p,shot,dir)=>{
  const {ready,frame,seek,wait}=operate(p)
  await ready()
  const dev=await p.context().newCDPSession(p),results=[]
  const touch=(type,x,y)=>dev.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y,id:1,radiusX:4,radiusY:4}]})
  await p.evaluate(()=>{
    window.log=[]
    const el=document.querySelector('#scrub')
    for(const name of ['pointerdown','pointermove','pointerup','touchend','input','change']){
      el.addEventListener(name,e=>log.push([name,Math.round(e.clientX??e.changedTouches?.[0].clientX),el.value,e.pointerType]))
    }
  })
  for(const [width,height] of [[320,568],[568,320],[390,810]]){
    await p.setViewportSize({width,height});await wait(3)
    for(const [from,to,n] of [[480,414,1],[480,414,3],[414,480,4],[414,274,6],[274,274,0]]){
      await seek(from);await wait(2)
      const r=await p.locator('#rail').boundingBox()
      const x=i=>r.x+r.width*i/1140,y=r.y+r.height/2
      await p.evaluate(()=>window.log=[])
      await touch('Start',x(from),y)
      for(let j=1;j<=n;j++)await touch('Move',x(from+(to-from)*j/n),y)
      await touch('End');await wait(5)
      const actual=await frame(),events=await p.evaluate(()=>window.log)
      console.log(width,from,to,n,actual)
      results.push({width,from,to,n,actual,deltaPx:x(to)-x(from),events})
      if(n===3)await shot('drag-'+width)
      writeFileSync(dir+'/drag.json',JSON.stringify(results,null,2))
      if(!process.env.BEFORE)assert.ok(Math.abs(actual-to)<=Math.ceil(1140/r.width*.57))
    }
  }
},{width:320,height:568,hasTouch:true,flags:gl?[]:['--disable-webgl']})
