// Observe the native compositor timestamps independently of the player clock.
// Use the public UI for all transport, including random and frame-accurate seeks.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tool,production} from '../scripts/dirs.mjs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'

const round=process.env.ROUND||'03/clock'
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {click,frame,wait,seek,ready,tab,view}=operate(p)
  await ready()
  const lesson=process.env.MOVIE_COURSE
  if(lesson){
    assert.match(lesson,/^[a-z]+$/)
    await click('#courseSwitch');await click('[data-course="'+lesson+'"]');await ready()
  }
  const cut=process.env.MOVIE
  const group=process.env.REEL_GROUP
  if(group)assert.match(group,/^[a-z0-9-]+$/)
  if(cut&&!/^[a-z0-9-]+$/.test(cut))throw Error('Invalid movie name')
  const retained=()=>JSON.parse(fs.readFileSync(tool+'/assets/lessons.json'))
  const clip=lesson?(group?JSON.parse(fs.readFileSync(production+'/reels/'+group+'/'+lesson+'.json')).clip:retained().reels?.[lesson]):
    cut?JSON.parse(fs.readFileSync(production+'/'+cut+'.media.json')):
    await p.evaluate(()=>window.lesson?.film.clip)??retained().clip
  assert.ok(clip,'A packaged movie is required')
  await p.waitForFunction(()=>document.querySelector('#movie').readyState>=2)
  const actual=await p.locator('#movie').evaluate(v=>[v.duration,v.videoWidth,v.videoHeight])
  assert.ok(Math.abs(actual[0]-(clip.last+1-clip.first)/30)<(clip.audio?.codec==='opus'?.012:.0015))
  assert.deepEqual(actual.slice(1),[clip.width,clip.height])
  const first=clip.first,last=clip.last
  await p.evaluate(first=>{
    const movie=document.querySelector('#movie'),clock=[]
    window.snapshots=clock
    const original=HTMLMediaElement.prototype.play
    let speaker
    HTMLMediaElement.prototype.play=function(...args){
      if(this instanceof HTMLAudioElement)speaker=this
      return original.apply(this,args)
    }
    const record=(now,meta)=>{
      const data={now,expected:meta.expectedDisplayTime,movie:first+Math.round(meta.mediaTime*30),
        at:+document.querySelector('#scrub').value,playing:!movie.paused,hidden:movie.hidden,seeking:movie.seeking}
      clock.push(data)
      requestAnimationFrame(()=>{
        Object.assign(data,{ui:+document.querySelector('#scrub').value,mode:document.querySelector('#mode').textContent,
          video:movie.currentTime,voice:movie.muted?speaker?.currentTime:movie.currentTime+first/30,
          shown:!movie.hidden&&!movie.seeking&&movie.readyState>=2,angle:document.querySelector('#angle').textContent})
      })
      movie.requestVideoFrameCallback(record)
    }
    movie.requestVideoFrameCallback(record)
  },first)
  const settled=async()=>{
    await p.waitForFunction(()=>{const v=document.querySelector('#movie');return !v.hidden&&v.readyState>=2&&!v.seeking&&v.paused})
    await wait(4)
    const data=await p.evaluate(()=>{
      const v=document.querySelector('#movie'),c=document.createElement('canvas')
      c.width=48;c.height=27
      const ctx=c.getContext('2d');ctx.drawImage(v,0,0,48,27)
      const mean=ctx.getImageData(0,0,48,27).data.filter((_,j)=>j%4!==3).reduce((a,b)=>a+b,0)/(48*27*3)
      const q=window.snapshots.at(-1)
      return {mean,frame:+document.querySelector('#scrub').value,time:v.currentTime,decoded:q?.movie,position:window.lesson?.f().s,angle:document.querySelector('#angle').textContent}
    })
    console.log('seek',data)
    assert.ok(data.mean>9)
    return data
  }
  const seeks=[]
  const pivot=Number(process.env.PIVOT)||clip.cuts.find(([i,k])=>k==='wheel'&&i>first)?.[0]||first+60
  const [a,b]=[Math.max(first,pivot-35),Math.min(last,pivot+13)]
  await seek(a);seeks.push(await settled());await click('#region');await click('#setIn')
  await click('#setOut');assert.ok(await p.locator('#beginLoop').isDisabled())
  await seek(b);seeks.push(await settled());await click('#setOut')
  await shot('set')
  await click('#beginLoop')
  await p.waitForFunction(([a,b])=>window.snapshots.filter((t,j,log)=>t.movie<=a+4&&log[j-1]?.movie>=b-5).length>=3,[a,b])
  await click('#play')
  await shot('paused');seeks.push(await settled())
  await click('#clearLoop')
  assert.equal(await p.locator('#repeat').getAttribute('aria-pressed'),'false')
  await click('#region')
  const looplog=await p.evaluate(()=>window.snapshots.splice(0))
  const t0=process.env.LONG?first:Math.max(first,pivot-70)
  const t1=process.env.LONG?last-1:Math.min(last-2,pivot+75)
  await seek(t0);seeks.push(await settled())
  await p.evaluate(()=>window.snapshots.splice(0))
  await click('#play')
  await p.waitForFunction(last=>+document.querySelector('#scrub').value>=last,t1,{timeout:60000})
  if(await p.locator('#play').getAttribute('aria-label')==='暂停')await click('#play')
  await wait(4)
  const linear=await p.evaluate(()=>window.snapshots.splice(0))
  const quality=await p.locator('#movie').evaluate(v=>{const q=v.getVideoPlaybackQuality();return [q.totalVideoFrames,q.droppedVideoFrames]})
  for(const i of new Set([first+3,pivot-1,pivot,pivot+1,Math.round(first*.65+last*.35),last-1,...(lesson?clip.cuts.flatMap(([i])=>[i-1,i]):[]),...(process.env.LONG?[78,168,264,452,494,640,745,795,809,810,838,851,852,897,898,926,959,960,1139]:[])])){
    if(i<first||i>last)continue
    await seek(i)
    seeks.push(await settled())
    if(i===pivot||i===pivot-1||process.env.LONG||lesson&&clip.cuts.some(([start])=>start===i))await shot('f'+i)
  }
  await seek(pivot-2)
  for(const id of ['next','next','next','prev','prev','prev']){
    await click('#'+id);seeks.push(await settled())
  }
  const orig=await frame()
  await tab('views');await view(process.env.PLAN?'top':'orbit')
  assert.equal(await frame(),orig)
  await view('film');seeks.push(await settled());assert.equal(await frame(),orig)
  const stats=log=>{
    const shown=log.filter(x=>x.shown&&!x.seeking&&!x.hidden&&x.playing&&x.ui!=null)
    const delta=shown.map(x=>Math.abs(x.ui-x.movie))
    return {n:log.length,visible:shown.length,off1:delta.filter(x=>x===1).length,
      max:Math.max(...delta),off2:shown.filter(x=>Math.abs(x.ui-x.movie)>1).length}
  }
  const summary={first,last,a,b,t0,t1,quality,linear:stats(linear),loop:stats(looplog),seeks:seeks.length,
    misses:seeks.filter(x=>x.frame!==x.decoded)}
  fs.writeFileSync(dir+'/metrics.json',JSON.stringify({summary,seeks,linear,looplog},null,2))
  console.log(summary)
  assert.ok(summary.linear.visible>0&&summary.loop.visible>0,'No movie callback recorded')
  assert.equal(summary.misses.length,0,'decoder frame mismatch')
  assert.equal(summary.linear.off2,0,'playback drift')
  assert.equal(summary.loop.off2,0,'loop drift')
},{flags:process.env.PLAN?['--disable-webgl']:[]})
