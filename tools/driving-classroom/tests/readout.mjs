import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const before=process.env.BEFORE==='1'
await inspect(process.env.ROUND||'07/readout',process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  const {ready,seek,view,click,wait,tab,event,frame}=operate(p)
  await ready()
  for(const [i,pattern] of [[286,/方向盘.*右偏.*向右转动/],[366,/方向盘.*右偏 1 圈/],[601,/最小.*81 cm/],[771,/方向盘.*向左回正/],[1070,/后墙.*5\d cm/]]){
    await seek(i);await wait(2)
    const data=await p.evaluate(()=>['#telemetry','.note','#subtitles'].map(k=>document.querySelector(k)?.textContent||''))
    console.log(i,data.join(' / '))
    await shot('frame-'+i)
    if(!before)assert.match(data.join(''),pattern)
  }
  await p.setViewportSize({width:390,height:844})
  await tab('views');await view('wheel')
  await event('turn');await view('wheel')
  await p.keyboard.press('Shift+ArrowRight')
  await wait(3)
  console.log('portrait',await frame(),await p.textContent('#telemetry'))
  await shot('portrait-wheel')
  await p.setViewportSize({width:844,height:390})
  await wait(3);await shot('landscape-wheel')
  if(!before){
    await click('#clean');assert.equal(await p.isVisible('#telemetry'),false)
  }
})
