import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
const before=!!process.env.BEFORE,gl=!!process.env.GL
const width=+(process.env.W||1440),height=+(process.env.H||960),touch=width<520
await inspect(process.env.ROUND||'19/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {ready,wait,event,action,click,seek,frame,tab,view}=operate(p,{touch})
  p.setDefaultTimeout(22000)
  const rows=[]
  async function state(id,still=true){
    if(still)await wait(3)
    const o=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      return {i:+$('#scrub').value,speed:parseFloat($('#speed').value),playing:$('#play').getAttribute('aria-label'),note:$('.note h3')?.textContent,
        detail:$('.note p')?.textContent,voice:$('#subtitles').innerText,
        mode:$('#mode').innerText,angle:$('#angle').innerText,video:!$('#movie').hidden,tc:$('#movie').currentTime,
        ring:!!$('#ink circle[stroke="#ffd96f"]'),width:innerWidth,scroll:scrollY}
    })
    console.log(id,o.i,o.note,o.voice)
    rows.push({id,...o})
    writeFileSync(dir+'/record.json',JSON.stringify(rows,null,2))
    await p.screenshot({path:dir+'/'+id+'.png'})
    return o
  }
  await ready();await event('look')
  await p.waitForTimeout(220)
  await click('#play')
  const reached=async i=>p.waitForFunction(f=>+document.querySelector('#scrub').value>=f,i)
  for(const i of [177,207,228,250,267,277]){
    await reached(i)
    await state('live-'+i,false)
  }
  await click('#play')
  await event('look')
  for(const i of [182,226,228,244,248,260,264,272]){
    await seek(i);await p.waitForTimeout(125)
    const s=await state('at-'+i)
    if(!before){
      assert.ok(!s.ring)
      if(i<=228)assert.doesNotMatch(s.note,/找库口|点出|看清了/)
      if(i>=260)assert.match(s.note,/内角|拐角|折角/)
    }
  }
  await action('find')
  await seek(228)
  await state('find-228')
  await action('return')
  if(before)return
  await action('arrival')
  await reached(223);await state('again-partial',false)
  await reached(246);await state('again-emerging',false)
  await reached(264);await wait()
  const t=await state('finish')
  assert.equal(t.i,264);assert.equal(t.speed,1);assert.equal(t.playing,'播放')
  assert.match(t.note,/点出/);assert.equal(t.ring,false)
  await action('hint');assert.ok((await state('hint')).ring)
  await action('arrival');await reached(219)
  await click('#play');await wait()
  const paused=await frame()
  await p.waitForTimeout(250);assert.equal(await frame(),paused)
  await click('#play');await reached(264);await wait()
  assert.equal((await state('second-finish')).i,264)
  await action('return');assert.equal(await frame(),272)
  await state('origin')
  await p.selectOption('#speed','0.25×')
  await action('arrival');await reached(216)
  await tab('views');await view('left');await wait()
  assert.equal(await p.inputValue('#speed'),'0.25×')
  await state('left')
  await tab('lesson')
  await action('arrival');await reached(215)
  await seek(194,false);await wait()
  assert.equal(await p.inputValue('#speed'),'0.25×')
  await state('interrupt')
},{width,height,isMobile:touch,hasTouch:touch,flags:gl?[]:['--disable-webgl']})
