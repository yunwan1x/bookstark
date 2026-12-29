// A wheel index at 12 o'clock can mean neutral or a full turn. Read
// both from the normal film and test the public comparison controls.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync,readFileSync} from 'node:fs'
import {production} from '../scripts/dirs.mjs'
const reference=JSON.parse(readFileSync(production+'/bay/frames.json')).frames
const before=process.env.BEFORE==='1'
await inspect(process.env.ROUND||'20/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(18000)
  const {ready,wait,event,seek,frame,action,click,tab,view}=operate(p)
  await ready()
  const data=[]
  async function visible(tag,plate=true){
    if(plate)await p.waitForFunction(()=>{
      const v=document.querySelector('#movie')
      return !v.hidden&&!v.seeking&&v.readyState>1
    })
    await wait(3)
    const m=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      const plot=$('#frontRow')?.getBoundingClientRect()
      const bounds=$('#side').getBoundingClientRect()
      const buttons=$('.turn-marks')?.getBoundingClientRect()
      return {id:+$('#scrub').value,mode:$('#mode').innerText,view:$('#angle').innerText,
        read:$('#telemetry').innerText,note:$('.note h3')?.textContent,cc:$('#subtitles').textContent,
        axle:$('#frontRow')?.getAttribute('aria-label'),height:plot?.height,
        margins:plot&&[plot.top-bounds.top,Math.min(innerHeight,bounds.bottom)-buttons.bottom],
        overflow:document.documentElement.scrollWidth-innerWidth}
    })
    console.log(tag,m.id,m.axle,m.margins)
    data.push({tag,...m});writeFileSync(dir+'/data.json',JSON.stringify(data,null,2))
    await p.screenshot({path:dir+'/'+tag+'.png'})
    if(!before&&tag!=='manual'&&m.id>=273&&m.id<=385){
      const ref=reference[m.id]
      for(const th of ref.front)assert.ok(m.axle?.includes(Math.abs(th*180/Math.PI).toFixed(1)+'°'))
      assert.ok(m.overflow<=1)
      assert.ok(m.margins.every(n=>n>=-1)&&m.height>40)
    }
    return m
  }
  await event('turn');await visible('initial')
  await seek(323);await visible('after-one')
  await seek(355);await visible('held')
  if(before&&!process.env.ROUNDTRIP)return
  await action('turn-peak')
  const holding=await visible('hold')
  if(!before)assert.match(holding.read,/保持/)
  await action('turn-wound')
  const prior=await visible('one-turn')
  await action('top');await shot('above')
  await action('return')
  await p.waitForTimeout(310)
  const returned=await visible('from-above',false)
  console.log('from above',prior.id,prior.mode,returned.id,returned.mode)
  if(before)return
  assert.equal(returned.id,prior.id);assert.equal(returned.mode,prior.mode)
  assert.equal(returned.read,prior.read)
  for(const [id,n] of [['start',273],['wound',323],['peak',352]]){
    await action('turn-'+id)
    const m=await visible('show-'+id)
    assert.equal(m.id,n)
    if(id==='peak')assert.ok(Math.abs(reference[m.id].wheel-508.3)<.1)
  }
  await action('return');assert.equal(await frame(),355)
  await visible('restored')
  await p.setViewportSize({width:390,height:844});await wait(3)
  await action('turn-wound');await visible('phone')
  await p.setViewportSize({width:320,height:568});await wait(3)
  await action('turn-start');await visible('tiny-start')
  await action('turn-wound');await visible('tiny-wound')
  await p.setViewportSize({width:844,height:390});await wait(3)
  await action('turn-peak');await visible('rotated')
  await click('#clean');assert.equal(await p.isVisible('#frontRow'),false)
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:1280,height:852});await wait()
  await event('look')
  await p.selectOption('#speed','0.5×')
  await seek(265);await click('#play')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>=321)
  await click('#play')
  await visible('slow')
  await seek(270);await visible('back')
  assert.equal(await p.locator('#frontRow').count(),0)
  await seek(323);await visible('seek')
  await tab('views');await view('wheel')
  assert.equal(await p.isVisible('#movie'),false)
  await visible('manual',false)
  await tab('lesson')
  await action('turn-wound');await visible('again')
  await seek(397);await wait()
  assert.equal(await p.locator('#frontRow').count(),0)
},{width:1280,height:852,flags:process.env.GL?[]:['--disable-webgl']})
