// Exercise a real backwards seek. Observe each animation frame, not just
// the DOM after playback has settled. The script never sets the time.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=!!process.env.BEFORE,gl=!!process.env.GL
await inspect(process.env.ROUND||'27/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {ready,wait,action,event,seek,frame,tab,click}=operate(p,{touch:true})
  p.setDefaultTimeout(18000)
  await ready()
  const rows=[]
  async function record(tag){
    const row=await p.evaluate(()=>{
      const $=k=>document.querySelector(k)
      const side=$('#side').getBoundingClientRect()
      const label=sel=>$(sel)?.innerText
      const controls=Object.fromEntries(['reveal','return','swing-marker','swing-top','swing-peek','play-approach','distance-first','distance-near','distance-last','swing-right'].map(k=>{
        const b=$('[data-do="'+k+'"]')
        if(!b)return [k,null]
        const r=b.getBoundingClientRect()
        return [k,{text:b.innerText,y:r.y,end:r.bottom,h:r.height,shown:r.height>23&&r.y>=side.y-1&&r.bottom<=side.bottom+1&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b}]
      }))
      return {i:+$('#scrub').value,mode:label('#mode'),angle:label('#angle'),panel:[side.top,side.bottom],controls,
        playing:$('#play').getAttribute('aria-label')==='暂停',caption:label('#subtitles'),over:$('#side').scrollWidth-$('#side').clientWidth,plot:$('#swingPlot')?.getAttribute('aria-label')}
    })
    rows.push({tag,...row})
    console.log(tag,row.i,row.mode,row.angle,Object.keys(row.controls).filter(k=>row.controls[k]?.shown).join(','))
    await shot(tag)
    writeFileSync(dir+'/steps.json',JSON.stringify(rows,null,2))
    return row
  }
  const wanted=(row,...keys)=>{
    if(before)return
    assert.ok(row.over<2)
    for(const k of keys)assert.ok(row.controls[k]?.shown,'Offscreen '+k+' '+JSON.stringify([row.panel,row.controls[k]]))
  }
  await seek(480)
  wanted(await record('front'),'reveal')
  await action('reveal');await wait()
  wanted(await record('closest'),'play-approach','return','distance-first','distance-near','distance-last')
  await action('play-approach')
  await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='播放'&&+document.querySelector('#scrub').value===554)
  wanted(await record('after'),'return','play-approach')
  await action('return')
  const q=await record('returned');wanted(q,'reveal')
  assert.equal(q.i,480)
  const rail=await p.locator('#rail').boundingBox()
  const tap=i=>p.touchscreen.tap(rail.x+rail.width*i/1140,rail.y+1)
  await p.evaluate(()=>{
    window.transitions=[]
    const $=s=>document.querySelector(s)
    const t=performance.now()
    function watch(){
      const v=$('#movie')
      transitions.push({ms:Math.round(performance.now()-t),i:+$('#scrub').value,label:$('#mode').textContent,
        view:$('#angle').textContent,plan:!$('#plan').hidden,live:!$('#world').hidden,video:!v.hidden,
        seeking:v.seeking,ready:v.readyState,hint:!!document.querySelector('[data-loading-frame]')})
      if(window.transitions)requestAnimationFrame(watch)
    }
    watch()
  })
  for(let j=0;j<3;j++){
    if(j){await tap(480);await wait(3)}
    await tap(j===1?403:414)
    await wait(1)
    await shot('early-'+j)
    await p.waitForFunction(()=>{const v=document.querySelector('#movie');return !v.hidden&&!v.seeking&&v.readyState>=2})
    await wait(3)
    await shot('settled-'+j)
  }
  const obs=await p.evaluate(()=>window.transitions)
  writeFileSync(dir+'/transitions.json',JSON.stringify(obs,null,2))
  const faulty=obs.filter(r=>r.label==='高清示范'&&(!r.video||r.seeking||r.ready<2||r.plan||r.live))
  console.log('bad hd labels',faulty.length,'/',obs.length)
  if(!before)assert.equal(faulty.length,0)
  await p.setViewportSize({width:568,height:320});await wait(3)
  await seek(414)
  const auto=await record('guess')
  wanted(auto,'swing-marker','swing-top')
  await action('swing-marker');await wait()
  await record('answer')
  await action('swing-top')
  wanted(await record('from-landscape'),'return')
  await action('return')
  if(!before)assert.doesNotMatch(auto.plot,/左前角/)
  await p.setViewportSize({width:320,height:568})
  await event('turn');await action('turn-peak');await wait()
  wanted(await record('hold'),'swing-peek')
  await action('swing-peek');await wait()
  const first=await record('peek')
  wanted(first,'swing-marker')
  if(!before)assert.doesNotMatch(first.plot,/左前角/)
  await action('swing-marker');await wait()
  const solved=await record('result')
  assert.match(solved.plot,/左前角/)
  await action('swing-top');wanted(await record('from-mirror'),'return');await action('return')
  await record('reverse')
  await action('return')
  assert.equal(await frame(),352)
  await click('#play')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>=390)
  await click('#play');await wait(3)
  const follow=await record('automatic')
  assert.match(follow.angle,/右后视镜/)
  assert.ok(follow.i>=390&&follow.i<=434)
  wanted(follow,'swing-marker','swing-top')
},{width:320,height:568,hasTouch:true,isMobile:true,flags:gl?[]:['--disable-webgl']})
