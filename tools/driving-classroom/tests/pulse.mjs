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
    if(!process.env.PLAN&&await p.isVisible('#plan'))throw Error('No WebGL')
  }
  if(process.env.MUST_FILM)await p.waitForFunction(()=>!document.querySelector('#movie').hidden&&document.querySelector('#movie').readyState>=2)
  await p.evaluate(offset=>{
    const scrub=document.querySelector('#scrub')
    const play=document.querySelector('#play'),camera=document.querySelector('#angle'),world=document.querySelector('#world')
    const movie=document.querySelector('#movie')
    // Detached <audio> elements are not discoverable in the DOM. Keep
    // a reference to the playing object on this test page only so the
    // published (non-debug) build can be measured without test globals.
    const playNative=HTMLMediaElement.prototype.play
    let playing
    HTMLMediaElement.prototype.play=function(...args){
      if(this instanceof HTMLAudioElement)playing=this
      return playNative.apply(this,args)
    }
    const data=window.passiveLogs={raf:[],paint:[],long:[],movie:[],narration:[],size:[world.width,world.height],ready:performance.getEntriesByName('driving-ready')[0]?.startTime}
    const speaker=()=>{
      const separate=playing??window.lesson?.audio?.tag
      if(movie.paused||movie.muted)return separate
      if(separate&&!separate.paused&&!separate.muted)data.overlap=(data.overlap||0)+1
      return movie
    }
    const seconds=sound=>sound?.currentTime+(sound===movie?offset:0)
    const observer=new MutationObserver(()=>{
      if(!data.start||data.done)return
      const sound=speaker()
      const wheel=window.lesson?.record?.frames[+scrub.value]?.wheel
      if(sound&&!sound.paused&&sound.readyState>=2&&!sound.seeking)
        data.narration.push([+scrub.value,seconds(sound),sound.playbackRate,sound.localName])
      data.paint.push([performance.now()-data.start,+scrub.value,camera.textContent,seconds(sound),wheel,sound?.seeking])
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
      const sound=speaker()
      data.raf.push([elapsed,+scrub.value,camera.textContent,seconds(sound),movie.hidden])
      if(+scrub.value>=+scrub.max&&play.getAttribute('aria-label')==='播放'){
        data.done=true;data.ms=elapsed
        const stats=movie.getVideoPlaybackQuality()
        data.movieFrames=[stats.totalVideoFrames,stats.droppedVideoFrames]
        data.audioBytes=movie.webkitAudioDecodedByteCount
      }else requestAnimationFrame(next)
    }
    play.addEventListener('click',()=>{
      data.start=performance.now()
      requestAnimationFrame(next)
    },{capture:true,once:true})
  },Number(process.env.FILM_OFFSET||0)/30)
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
  const clock=log.narration.map(([i,t])=>Math.abs(i-30*t)).sort((a,b)=>a-b)
  const rAF=log.raf.slice(1).map((v,i)=>v[0]-log.raf[i][0]).sort((a,b)=>a-b)
  const mid=a=>a[Math.floor(.5*a.length)]
  const p95=a=>a[Math.floor(.95*a.length)]
  summary.filmVoice=log.narration.filter(a=>a[3]==='video').length
  summary.overlap=log.overlap||0
  summary.audioBytes=log.audioBytes
  summary.audioFrames={samples:clock.length,median:mid(clock),p95:p95(clock),max:clock.at(-1),overOne:clock.filter(x=>x>1.001).length}
  summary.animationMs={median:mid(rAF),p95:p95(rAF),max:rAF.at(-1)}
  console.log('PULSE',JSON.stringify(summary));console.log('gaps',JSON.stringify(missed.slice(0,30)))
  writeFileSync(dir+'/player.json',JSON.stringify({log,missed,gaps,summary}))
  await shot('finished')
  if(process.env.NATIVE_SOUND){
    assert.ok(summary.filmVoice>0,'Native track never played')
    assert.equal(summary.overlap,0,'Duplicate narration')
    if(summary.audioBytes!=null)assert.ok(summary.audioBytes>0)
  }
  if(process.env.CAPTURE_CENTER){
    assert.ok(committed.some(v=>v[1]===795&&v[2]==='方向盘'&&Math.abs(v[4])<.00001),'Settle before the cut')
    assert.ok(summary.maxTurn<=65.01)
  }
  assert.ok(entries.at(-1)[1]===+await p.getAttribute('#scrub','max'))
},{width,height,flags:process.env.PLAN?['--disable-webgl']:[]})
