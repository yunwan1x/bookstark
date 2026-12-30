// Follow the public transport and inspect every change of steering sign
// against the footage. No assignment to private player values.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {openCourse} from '../src/courses/catalog.js'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const {PLAN,TOUCH,ROUND,PAGE_PATH,BEFORE,MUST_FILM,REPLAY}=process.env
const {record}=openCourse('posts')
const [width,height]=(process.env.SCREEN||(TOUCH?'390x844':'1366x875')).split('x').map(Number)
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,seek,tab,click,frame,wait,view,event,action}=operate(p,{touch:!!TOUCH})
  p.setDefaultTimeout(62000)
  const data={}
  await ready()
  await click('#courseSwitch');await click('[data-course="posts"]');await ready()
  const read=async(id,i,context=false)=>{
    assert.equal(await frame(),i)
    if(MUST_FILM&&!context)await p.waitForFunction(()=>{
      const m=document.getElementById('movie')
      return !m.hidden&&!m.seeking&&m.readyState>=2
    })
    await wait(3)
    const row=data[id]=await p.evaluate(()=>{
      const q=s=>document.querySelector(s),read=s=>q(s)?.innerText
      const box=q('#screenBox').getBoundingClientRect()
      return {frame:+q('#scrub').value,angle:read('#angle'),mode:read('#mode'),cc:read('#subtitles'),
        action:read('#telemetry'),side:read('#side'),chapter:read('[aria-current=step]'),
        fits:box.right<=innerWidth+1&&box.top>=-1&&q('#side').scrollWidth<=q('#side').clientWidth+2}
    })
    const f=record.frames[i]
    row.yaw=f.yaw*180/Math.PI;row.wheel=f.wheel
    writeFileSync(dir+'/moments.json',JSON.stringify(data,null,2))
    console.log(id,row.frame,row.angle,row.action.replaceAll('\n',' '),row.cc.replaceAll('\n',' '),row.fits)
    await shot(id)
    assert.ok(row.fits)
    return row
  }
  for(const i of [275,331,334,349,372,379,380,422,426,427,428,453,475,483,670,677,710,750,762]){
    await seek(i)
    const r=await read('f'+i,i)
    if(!BEFORE){
      if(i>=334&&i<=427){
        assert.doesNotMatch(r.cc,/往左|向左/)
        assert.match(r.action,/向右/)
        assert.match(r.side,/右收|继续向右/)
      }
      if(i>=428&&i<=453){
        assert.match(r.action,/向左/)
        assert.match(r.cc,/回正/)
      }
      if(i>=677&&i<762){
        assert.doesNotMatch(r.side,/现在最靠近柱子|本帧至右柱/)
        assert.match(r.side,/车后/)
      }
    }
  }
  if(!BEFORE){
    await seek(349)
    await action('posture-counter')
    if(process.env.NO_STALE)assert.equal(await p.innerText('.posture [aria-current=time]'),'第一次过正')
    await read('cross-top',380,true)
    for(const [moment,i] of [['counter',380],['straight',474]]){
      if(i===474)await action('posture-straight')
      for(const v of ['wheel','right','top']){
        await action('posture-'+v)
        const row=await read(moment+'-'+v,i,true)
        if(v==='top')assert.match(row.action,i===380?/车头偏右 6.0°/:/接近平行/)
        assert.equal(row.angle,({wheel:'方向盘',right:'右后视镜',top:'正俯视'})[v])
      }
    }
    await click('#next')
    const activeAfterStep=await p.locator('.posture .active').allInnerTexts()
    console.log('after the single step',await frame(),activeAfterStep)
    await read('stepped-top',475,true)
    if(process.env.NO_STALE)assert.deepEqual(activeAfterStep,['俯视'])
    await click('#prev')
    if(process.env.NO_STALE)assert.equal(await p.innerText('.posture [aria-current=time]'),'车身摆直')
    await action('return');await read('back-to-turn',349)
    await event('watch');await read('jump-backup',677)
    await action('lastEvent');await read('jump-clearance',570)
    await action('nextEvent');await read('next-backup',677)
  }
  if(REPLAY){
    for(const rate of ['1×','0.5×']){
      await seek(275);await p.selectOption('#speed',rate)
      await p.evaluate(()=>{
        const $=s=>document.querySelector(s)
        const movie=$('#movie')
        window.trace=[]
        const run=()=>{
          const i=+$('#scrub').value
          if(i!==window.trace.at(-1)?.i){
            window.trace.push({i,t:movie.currentTime,rate:movie.playbackRate,mute:movie.muted,mode:$('#mode').textContent,
              cc:$('#subtitles').textContent,action:$('#telemetry').textContent,card:$('.note')?.textContent})
          }
          if(i<483)requestAnimationFrame(run)
        }
        requestAnimationFrame(run)
      })
      await click('#play')
      await p.waitForFunction(()=>window.trace.at(-1).i>=483)
      await click('#play')
      const t=await p.evaluate(()=>window.trace)
      writeFileSync(dir+'/play-'+rate+'.json',JSON.stringify(t,null,2))
      const rows=t.filter(e=>e.i>=334&&e.i<=427)
      const wrong=rows.filter(e=>/往左|向左/.test(e.cc))
      console.log(rate,'samples',t.length,rows.length,'conflicts',wrong.length)
      if(!BEFORE){
        assert.ok(rows.length)
        assert.equal(wrong.length,0)
        assert.ok(rows.filter(e=>e.i===427).every(e=>e.action.includes('向右转动')))
        if(MUST_FILM)assert.ok(rows.every(e=>e.mode==='高清示范'&&!e.mute))
      }
    }
  }
},{width,height,hasTouch:!!TOUCH,isMobile:!!TOUCH,flags:PLAN?['--disable-webgl']:[]})
