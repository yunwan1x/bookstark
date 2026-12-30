// Passive measurements from the real UI. Each row reports distinct source
// samples displayed at rAF, not merely callbacks or requested WebGL draws.
import fs from 'node:fs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
process.env.PERF_RSS=process.env.NO_RSS?'':'true'
const round=process.env.ROUND||'05/perf'
const modes=(process.env.PROFILE||'film,driver,wheel,right,top,orbit,compare').split(',')
const duration=Number(process.env.WINDOW||4000)
const dims=(process.env.SCREEN||'1440x900').split('x').map(Number)
const percentile=(values,k)=>values.length?values.slice().sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*k))]:null
const round2=n=>n==null?null:Math.round(n*100)/100
const stats=a=>({n:a.length,median:round2(percentile(a,.5)),p95:round2(percentile(a,.95)),max:round2(percentile(a,.999))})
async function rss(session,browser){
  if(browser.classroomMemory)return round2(await browser.classroomMemory())
  const {processInfo}=await session.send('SystemInfo.getProcessInfo')
  let rss=0
  for(const p of processInfo)try{
    const status=fs.readFileSync('/proc/'+p.id+'/status','utf8')
    rss+=Number(status.match(/VmRSS:\s+(\d+)/)?.[1]||0)/1024
  }catch{}
  return round2(rss)
}
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(45000)
  const {wait,tab,view,ready,click,seek,frame}=operate(p)
  const browser=p.context().browser(),session=await browser.newBrowserCDPSession()
  let peakRss=0
  const remainingSamples=[]
  const sample=()=>remainingSamples.push(rss(session,browser).then(m=>{peakRss=Math.max(peakRss,m)}))
  const timer=setInterval(sample,260)
  try{
    await ready()
    const unit=process.env.PROFILE_COURSE||'bay'
    if(unit!=='bay'){
      await click('#courseSwitch')
      await click('[data-course="'+unit+'"]')
      await ready()
    }
    const platform=await p.evaluate(()=>{
      const surface=document.querySelector('#world')
      const gl=surface.getContext('webgl2'),gpu=gl?.getExtension('WEBGL_debug_renderer_info')
      return {agent:navigator.userAgent,viewport:[innerWidth,innerHeight,devicePixelRatio],canvas:[surface.width,surface.height],
        driver:gpu&&gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL),load:performance.now(),video:document.querySelector('#movie').videoWidth}
    })
    platform.unit=unit
    if(!platform.driver||await p.isVisible('#plan'))throw Error('Performance run requires a live 3D renderer')
    console.log('platform',JSON.stringify(platform))
    const results=[]
    await p.evaluate(()=>{
      const f=document.querySelector('#scrub'),v=document.querySelector('#movie')
      const log=[],long=[]
      if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
        const observer=new PerformanceObserver(list=>{
          for(const e of list.getEntries()){
            const {startTime,duration,renderStart,styleAndLayoutStart,blockingDuration}=e
            long.push({startTime,duration,renderStart,styleAndLayoutStart,blockingDuration,
              code:e.scripts.map(s=>({duration:s.duration,function:s.sourceFunctionName,invoker:s.invoker,offset:s.sourceCharPosition}))})
          }
        })
        observer.observe({type:'long-animation-frame',buffered:true})
        window.frameObserver=observer
      }
      document.addEventListener('click',e=>{
        const el=e.target.closest('button')
        if(!el||!el.dataset.view&&!['next','prev','scrub'].includes(el.id)&&el.dataset.tab!=='compare')return
        const row={key:el.dataset.view||el.id||'compare',at:performance.now()}
        log.push(row)
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          row.twoRAF=performance.now()-row.at
          row.frame=+f.value
        }))
      },true)
      f.addEventListener('input',()=>{
        const row={key:'scrub',at:performance.now(),to:+f.value}
        log.push(row)
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          row.twoRAF=performance.now()-row.at
          row.frame=+f.value
        }))
      },true)
      const movie=[]
      const observe=(time,data)=>{
        movie.push([performance.now(),Math.round(data.mediaTime*30),data.presentedFrames])
        v.requestVideoFrameCallback(observe)
      }
      if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(observe)
      window.passiveLogs={log,movie,long}
    })
    // Optional diagnostic only. Keep the main timing run free of wrappers.
    // Observe the queue without a readback, getParameter, or forced flush.
    if(process.env.PROBE_QUEUE)await p.evaluate(()=>{
      const proto=WebGL2RenderingContext.prototype,created=new WeakMap()
      const scrub=document.querySelector('#scrub')
      const fences=window.queueLog={events:[]}
      let seq=0
      for(const name of ['fenceSync','clientWaitSync','deleteSync']){
        const native=proto[name]
        proto[name]=function(...args){
          const result=native.apply(this,args)
          if(name==='fenceSync'&&result)created.set(result,++seq)
          const stream=window.perfRun
          if(!stream?.start||stream.done)return result
          const f=name==='fenceSync'?result:args[0]
          const kind=name==='clientWaitSync'?
            (result===this.TIMEOUT_EXPIRED?'pending':result===this.WAIT_FAILED?'failed':'ready'):
            name==='fenceSync'?'submit':'retire'
          fences.events.push([performance.now()-stream.start,kind,created.get(f),+scrub.value])
          return result
        }
      }
      const native=HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play=function(...args){
        if(this.localName==='audio')fences.coach=this
        return native.apply(this,args)
      }
    })
    for(const mode of modes){
      await tab('views')
      await view(mode==='compare'?'top':mode)
      const first=Number(process.env.START_FRAME||225)
      if(await frame()===first)await seek(first+91)
      await seek(first)
      if(mode==='compare')await tab('compare')
      await click('#next');await click('#prev');await wait(3)
      console.log('mode',mode,'ready',await frame(),await p.textContent('#angle'))
      if(!process.env.NO_SHOT)await shot(mode+'-before')
      if(process.env.SETTLE_MS)await p.waitForTimeout(+process.env.SETTLE_MS)
      const live=await p.evaluate(()=>{
        const v=document.querySelector('#movie'),scrub=document.querySelector('#scrub'),mode=document.querySelector('#mode')
        const stream=window.perfRun={start:0,log:[]}
        document.querySelector('#play').addEventListener('click',()=>{
          stream.start=performance.now()
          const queue=window.queueLog
          if(queue){queue.events=[];stream.sound=[]}
          const quality=v.getVideoPlaybackQuality()
          stream.startQuality=[quality.totalVideoFrames,quality.droppedVideoFrames]
          const record=()=>{
            if(stream.done)return
            const now=performance.now()
            stream.log.push([now-stream.start,+scrub.value,mode.textContent,performance.memory?.usedJSHeapSize])
            if(queue?.coach&&!queue.coach.paused&&!queue.coach.seeking)
              stream.sound.push([now-stream.start,+scrub.value,queue.coach.currentTime*30])
            requestAnimationFrame(record)
          }
          requestAnimationFrame(record)
        },{once:true})
        return mode.textContent
      })
      await p.locator('#play').click()
      await p.waitForFunction(duration=>window.perfRun.start&&performance.now()-window.perfRun.start>=duration,duration,{timeout:duration+12000})
      const data=await p.evaluate(()=>{
        const v=document.querySelector('#movie'),stream=window.perfRun
        stream.done=true
        const quality=v.getVideoPlaybackQuality()
        return {...stream,queue:window.queueLog?.events,movie:window.passiveLogs.movie.filter(x=>x[0]>=stream.start),
          quality:[quality.totalVideoFrames-stream.startQuality[0],quality.droppedVideoFrames-stream.startQuality[1]]}
      })
      if(await p.locator('#play').getAttribute('aria-label')==='暂停')await click('#play')
      const log=data.log.filter((s,i,a)=>!i||s[1]!==a[i-1][1])
      const ms=log.slice(1).map(([t],i)=>t-log[i][0])
      const jumps=log.slice(1).map(([,f],i)=>f-log[i][1])
      const row={mode,live,start:log[0]?.[1],end:log.at(-1)?.[1],spanMs:round2(log.at(-1)?.[0]-log[0]?.[0]),
        droppedSource:jumps.reduce((n,d)=>n+Math.max(0,d-1),0),displayed:log.length,fps:ms.length?round2(ms.length*1000/ms.reduce((a,b)=>a+b,0)):0,frameMs:stats(ms),sourceStride:stats(jumps),
        video:data.quality,compositor:data.movie.length,heapMiB:round2(Math.max(...data.log.map(r=>r[3]||0))/1048576)}
      console.log(JSON.stringify(row))
      fs.writeFileSync(dir+'/'+mode+'.json',JSON.stringify({row,data},null,2))
      results.push(row)
    }
    const {log:clicks,long}=await p.evaluate(()=>window.passiveLogs)
    fs.writeFileSync(dir+'/stalls.json',JSON.stringify(long,null,2))
    clearInterval(timer)
    await Promise.all(remainingSamples)
    const timing={peakBrowserRssMiB:peakRss||null,stepMs:stats(clicks.filter(x=>['prev','next'].includes(x.key)).map(x=>x.twoRAF)),
      scrubMs:stats(clicks.filter(x=>x.key==='scrub').map(x=>x.twoRAF)),
      switchMs:stats(clicks.filter(x=>!['prev','next','scrub'].includes(x.key)).map(x=>x.twoRAF))}
    console.log('timing',JSON.stringify(timing))
    fs.writeFileSync(dir+'/summary.json',JSON.stringify({platform,results,clicks,timing},null,2))
  }finally{clearInterval(timer);await session.detach()}
},{width:dims[0],height:dims[1]})
