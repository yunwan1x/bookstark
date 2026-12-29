// A control for sudden long gaps between animation callbacks. Run in the
// same disposable Edge session as the actual film. Never alter frame rates.
import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import {operate} from './operate.mjs'
await inspect(process.env.ROUND||'15/idle-clock',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(50000)
  await operate(p).ready()
  const mode=await p.textContent('#mode')
  const log={mode}
  await shot('opened')
  for(const stage of ['paused','blank']){
    if(stage==='blank')await p.goto('about:blank')
    log[stage]=await p.evaluate(ms=>new Promise(resolve=>{
      const start=performance.now()
      const raf=[],timers=[]
      let lastTimer=start,lastFrame=start
      const timer=setInterval(()=>{
        const t=performance.now();timers.push([t-start,t-lastTimer]);lastTimer=t
      },30)
      function time(){
        const t=performance.now();raf.push([t-start,t-lastFrame]);lastFrame=t
        if(t-start>ms){
          clearInterval(timer)
          resolve({raf,timers})
        }else requestAnimationFrame(time)
      }
      requestAnimationFrame(time)
    }),Number(process.env.MEASURE||15000))
    const summary=Object.fromEntries(Object.entries(log[stage]).map(([key,values])=>[key,{
      n:values.length,max:Math.max(...values.map(t=>t[1])),gaps:values.filter(t=>t[1]>=135)
    }]))
    console.log('Control',stage,JSON.stringify(summary))
    log[stage].summary=summary
    writeFileSync(dir+'/idle.json',JSON.stringify(log))
  }
},{width:1920,height:1080})
