// Passive rAF timestamps on the actual full lesson. A source sample that
// never occurs is a skip. Track gaps and exact drift separately.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const [width,height]=(process.env.SCREEN||'1920x1080').split('x').map(Number)
process.env.PERF_RSS=process.env.NO_RSS?'':'true'
await inspect(process.env.ROUND||'09/play',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(60000)
  const {ready,wait}=operate(p)
  await ready()
  if(process.env.PULSE_COURSE){
    await p.click('#courseSwitch')
    await p.click('[data-course="'+process.env.PULSE_COURSE+'"]')
    await ready()
    if(await p.isVisible('#plan'))throw Error('No WebGL')
  }
  await p.evaluate(()=>{
    const scrub=document.querySelector('#scrub')
    const play=document.querySelector('#play'),camera=document.querySelector('#angle'),world=document.querySelector('#world')
    const movie=document.querySelector('#movie')
    const data=window.passiveLogs={raf:[],paint:[],long:[],movie:[],size:[world.width,world.height],ready:performance.getEntriesByName('driving-ready')[0]?.startTime}
    const observer=new MutationObserver(()=>{
      if(!data.start||data.done)return
      const sound=window.lesson?.audio?.tag
      const wheel=window.lesson?.record?.frames[+scrub.value]?.wheel
      data.paint.push([performance.now()-data.start,+scrub.value,camera.textContent,sound?.currentTime,wheel,sound?.seeking])
    })
    observer.observe(document.querySelector('#time'),{childList:true})
    if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
      const obs=new PerformanceObserver(list=>{
        for(const e of list.getEntries()){
          data.long.push({offset:e.startTime-data.start,dt:e.duration,renderStart:e.renderStart-e.startTime,layoutStart:e.styleAndLayoutStart-e.startTime,
            scripts:e.scripts.map(s=>[s.invoker,s.duration,s.sourceFunctionName,s.sourceCharPosition])})
        }
      })
      obs.observe({type:'long-animation-frame'})
      window.pulseObserver=obs
    }
    if(movie.requestVideoFrameCallback){
      function delivered(time,info){
        data.movie.push([time-data.start,info.mediaTime,info.presentedFrames,+scrub.value,movie.paused])
        if(!data.done)movie.requestVideoFrameCallback(delivered)
      }
      movie.requestVideoFrameCallback(delivered)
    }
    const next=()=>{
      const elapsed=performance.now()-data.start
      const sound=window.lesson?.audio?.tag
      data.raf.push([elapsed,+scrub.value,camera.textContent,sound?.currentTime,movie.hidden])
      if(+scrub.value>=+scrub.max&&play.getAttribute('aria-label')==='播放'){
        data.done=true;data.ms=elapsed
        const stats=movie.getVideoPlaybackQuality()
        data.movieFrames=[stats.totalVideoFrames,stats.droppedVideoFrames]
      }else requestAnimationFrame(next)
    }
    play.addEventListener('click',()=>{
      data.start=performance.now()
      requestAnimationFrame(next)
    },{capture:true,once:true})
  })
  await p.click('#play')
  if(process.env.CAPTURE_CENTER){
    await p.waitForFunction(()=>+document.getElementById('scrub').value>=795,null,{timeout:145000})
    await shot('at-center')
  }
  await p.waitForFunction(()=>window.passiveLogs.done,null,{timeout:Number(process.env.PULSE_TIMEOUT||85000)})
  await wait()
  const log=await p.evaluate(()=>window.passiveLogs)
  const entries=log.raf.filter((e,i,a)=>i===0||e[1]!==a[i-1][1])
  const missed=[],gaps=[],by={},delta=[]
  for(let i=1;i<entries.length;i++){
    const last=entries[i-1],current=entries[i],n=current[1]-last[1],dt=current[0]-last[0]
    const id=current[2],rec=by[id]??={n:0,skipped:0,maxDt:0}
    rec.n++;rec.maxDt=Math.max(rec.maxDt,dt)
    if(n>1){rec.skipped+=n-1;missed.push([last[1],current[1],Math.round(dt),id])}
    if(dt>56)gaps.push([Math.round(current[0]),current[1],Math.round(dt)])
    if(current[3]>0)delta.push(Math.abs(current[3]-current[1]/30))
  }
  delta.sort((a,b)=>a-b)
  const committed=log.paint.filter((v,i,a)=>!i||v[1]!==a[i-1][1])
  const travel=committed.slice(1).flatMap((v,i)=>v[4]!=null?[Math.abs(v[4]-committed[i][4])]:[])
  const drift=committed.filter(v=>v[3]>0&&!v[5]).map(v=>Math.abs(v[3]-v[1]/30)).sort((a,b)=>a-b)
  const summary={commits:committed.length,maxTurn:Math.max(0,...travel),audioDrift95:drift[Math.floor(.95*drift.length)],audioDriftMax:drift.at(-1),samples:entries.length,ready:log.ready,size:log.size,ms:log.ms,mean:(entries.length-1)*1000/(entries.at(-1)[0]-entries[0][0]),
    missed:missed.reduce((n,[a,b])=>n+b-a-1,0),maxGap:Math.max(0,...gaps.map(e=>e[2])),movieFrames:log.movieFrames,
    soundClockP95:delta[Math.floor(delta.length*.95)],long:log.long.length,by}
  console.log('PULSE',JSON.stringify(summary));console.log('gaps',JSON.stringify(missed.slice(0,30)))
  writeFileSync(dir+'/player.json',JSON.stringify({log,missed,gaps,summary}))
  await shot('finished')
  if(process.env.CAPTURE_CENTER){
    assert.ok(committed.some(v=>v[1]===795&&v[2]==='方向盘'&&Math.abs(v[4])<.00001),'Settle before the cut')
    assert.ok(summary.maxTurn<=65.01)
  }
  assert.ok(entries.at(-1)[1]===+await p.getAttribute('#scrub','max'))
},{width,height})
