// Separate long callback bodies, renderer thread stalls, display cadence,
// page visibility and display-list resizes. No framebuffer readbacks,
// per-frame round trips or screenshots during the timed interval.
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {callbackTrace} from './callback-trace.mjs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'

const {SCREEN='1920x1080',WINDOW=4800,REPEATS=2,PROFILE='driver,compare',PROFILE_COURSE='merge',START_FRAME=280}=process.env
const [width,height]=SCREEN.split('x').map(Number)

function setup(){
  const raf=window.requestAnimationFrame
  const task=window.refreshProbe={run:null}
  window.requestAnimationFrame=function(cb){
    return raf.call(this,function(timestamp){
      const begin=performance.now()
      try{return cb(timestamp)}
      finally{
        const run=task.run
        if(run&&performance.now()-begin>12)run.work.push([begin-run.t,performance.now()-begin,cb.name])
      }
    })
  }
  setInterval(()=>{
    if(task.run)task.run.queue.push(performance.now()-task.run.t)
  },14)
  addEventListener('visibilitychange',()=>{
    if(task.run)task.run.visibility.push([performance.now()-task.run.t,document.visibilityState])
  })
  for(const name of ['longtask','long-animation-frame']){
    if(!PerformanceObserver.supportedEntryTypes.includes(name))continue
    const observer=new PerformanceObserver(rows=>{
      if(!task.run)return
      for(const r of rows.getEntries()){
        if(r.startTime>=task.run.t)task.run.blocking.push([r.startTime-task.run.t,r.duration,name])
      }
    })
    observer.observe({type:name})
  }
}
function watch(){
  const $=id=>document.getElementById(id)
  const data=window.refreshProbe,c=$('world')
  const media=HTMLMediaElement.prototype,play=media.play
  media.play=function(...args){
    if(this.localName==='audio')data.coach=this
    return play.apply(this,args)
  }
  new MutationObserver(()=>{
    const r=data.run
    if(!r)return
    const audio=data.coach
    const t=audio&&!audio.paused&&!audio.seeking?audio.currentTime:null
    r.paint.push([performance.now()-r.t,+$('scrub').value,t===null?null:t*30])
  }).observe($('time'),{childList:true})
  new MutationObserver(()=>{
    const r=data.run
    if(r)r.resize.push([performance.now()-r.t,c.width,c.height])
  }).observe(c,{attributes:true,attributeFilter:['width','height']})
  $('play').addEventListener('click',()=>{
    if(data.run||$('play').getAttribute('aria-label')!=='播放')return
    performance.mark('classroom-play-start')
    const r=data.run={t:performance.now(),size:[c.width,c.height],raf:[],queue:[],work:[],paint:[],visibility:[],blocking:[],resize:[]}
    function tick(ts){
      if(data.run!==r)return
      const now=performance.now()
      r.raf.push([now-r.t,+$('scrub').value,ts-r.t,now-ts])
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  },true)
}
function dimensions(){
  const read=el=>{
    const {y,bottom,width,height}=el.getBoundingClientRect()
    return [y,bottom,width,height].map(v=>Math.round(v))
  }
  return {size:[innerWidth,innerHeight],doc:[document.documentElement.clientWidth,document.documentElement.scrollHeight],
    page:[scrollX,scrollY],areas:Object.fromEntries(['header','#player','#screenBox','#branchStrip','#subtitles','#controls','#chapters','#side','#app'].map(k=>[k,read(document.querySelector(k))]))}
}
const rounded=n=>Math.round(n*10)/10
const gaps=times=>times.slice(1).flatMap((v,i)=>v-times[i]>65?[[rounded(times[i]),rounded(v-times[i])]]:[])
function describe(r){
  const frames=r.raf.filter((row,i)=>!i||r.raf[i-1][1]!==row[1])
  const missed=frames.slice(1).flatMap(([t,k],i)=>k>frames[i][1]+1?[[frames[i][1],k,rounded(t-frames[i][0])]]:[])
  const drift=r.paint.flatMap(([,k,clock])=>clock===null?[]:[Math.abs(k-clock)])
  return {mode:r.mode,round:r.round,size:r.size,hidden:r.visibility.length,resize:r.resize.length,
    fps:rounded((frames.length-1)*1000/(frames.at(-1)[0]-frames[0][0])),missed,
    display:gaps(r.raf.map(a=>a[0])),timers:gaps(r.queue),
    maxWork:rounded(Math.max(0,...r.work.map(x=>x[1]))),long:r.blocking.length,
    audio:drift.length?{n:drift.length,overOne:drift.filter(x=>x>1.001).length,max:rounded(Math.max(...drift))}:null}
}

await inspect(process.env.ROUND,process.env.PAGE_PATH,async (p,shot,dir)=>{
  p.setDefaultTimeout(52000)
  const {ready,click,tab,view,seek,wait}=operate(p)
  const output=[],layout=[]
  await ready()
  if(PROFILE_COURSE!=='bay'){
    await click('#courseSwitch');await click('[data-course="'+PROFILE_COURSE+'"]');await ready()
  }
  assert.equal(await p.isVisible('#plan'),false)
  await p.evaluate(watch)
  const finish=await callbackTrace(p,dir)
  layout.push(['film',await p.evaluate(dimensions)])
  for(const mode of PROFILE.split(',')){
    await tab('views')
    await view(mode==='compare'?'top':mode)
    if(mode==='compare')await tab('compare')
    for(let j=1;j<=+REPEATS;j++){
      await seek(+START_FRAME)
      await wait(5)
      const viewport=await p.evaluate(dimensions)
      layout.push([mode+j,viewport])
      await p.locator('#play').click()
      await p.waitForTimeout(+WINDOW)
      const row=await p.evaluate(()=>{
        performance.mark('classroom-play-stop')
        const r=window.refreshProbe.run
        window.refreshProbe.run=null
        return r
      })
      assert.ok(row?.raf?.length)
      assert.equal(await p.getAttribute('#play','aria-label'),'暂停')
      await click('#play')
      Object.assign(row,{mode,round:j})
      row.summary=describe(row)
      console.log('Trace',JSON.stringify(row.summary).slice(0,570))
      output.push(row)
      writeFileSync(dir+'/refresh.json',JSON.stringify(output))
      writeFileSync(dir+'/layout.json',JSON.stringify(layout,null,2))
    }
    await shot(mode)
  }
  await finish()
},{width,height,setup:p=>p.addInitScript(setup)})
