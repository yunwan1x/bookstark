// Pause in the middle of a spoken sentence, then change cameras. The
// subject of the spoken words must remain identifiable and recoverable.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=!!process.env.BEFORE
await inspect(process.env.ROUND||'28/pre',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(44000)
  const {ready,wait,tab,view,seek,click,action,frame}=operate(p)
  const rows=[]
  await ready()
  const snap=async name=>{
    await wait(2)
    const q=await p.evaluate(()=>{
      const $=q=>document.querySelector(q)
      const b=$('#subtitles'),v=$('#screenBox').getBoundingClientRect()
      const back=b.querySelector('button')?.getBoundingClientRect()
      return {i:+$('#scrub').value,mode:$('#mode').innerText,angle:$('#angle').innerText,
        caption:b.innerText,note:$('.note')?.innerText?.slice(0,150),height:b.clientHeight,
        fits:b.scrollWidth<=b.clientWidth&&v.right<=innerWidth+1,back:back?.toJSON(),
        enabled:[...document.querySelectorAll('#side button[data-do]')].filter(e=>!e.disabled).map(e=>e.dataset.do)}
    })
    console.log(name,q.i,q.mode,q.angle,q.caption?.replaceAll('\n',' '))
    rows.push({name,...q});writeFileSync(dir+'/check.json',JSON.stringify(rows,null,2))
    await shot(name);return q
  }
  const movie=()=>p.waitForFunction(()=>{const v=document.querySelector('#movie');return !v.hidden&&!v.seeking&&v.readyState>1})
  await seek(521);await movie();await snap('front')
  await tab('views');await view('right')
  const a=await snap('right')
  assert.equal(a.angle,'右后视镜')
  if(!before){
    assert.match(a.caption,/左前角.*棕车/)
    assert.ok(a.fits&&a.back)
    await click('#subtitles button')
    await movie();assert.equal(await frame(),521);await snap('restored')
  }
  await view('orbit')
  const r=await p.locator('#screenBox').boundingBox()
  const at=[r.x+.64*r.width,r.y+.63*r.height]
  const drag=async(dx,dy)=>{
    await p.mouse.move(...at);await p.mouse.down()
    await p.mouse.move(at[0]+dx,at[1]+dy)
    await p.mouse.up();await wait(2)
  }
  await snap('default')
  await drag(-139,-57);await snap('turned')
  await drag(139,57);await snap('reverse')
  if(!before){await action('orbit-reset');await snap('reset');assert.equal(await frame(),521)}
  await view('film');await tab('lesson');await seek(811)
  const t=await snap('tire')
  if(!before)assert.match(t.note,/右后轮/)
  await seek(854);await snap('driver')
  await seek(823);await snap('tire-alt')
  if(!before){
    await action('tread-top')
    const top=await snap('axles')
    assert.equal(top.i,823);assert.equal(top.angle,'正俯视')
    await action('return');assert.equal(await frame(),823)
    await snap('back')
    await p.setViewportSize({width:360,height:740})
    await tab('views');await view('left');await seek(524)
    const phone=await snap('phone')
    assert.ok(phone.fits&&phone.back.height>=28)
    await click('#subtitles button');await movie();await snap('phone-return')
    assert.equal(await frame(),524)
  }
},{width:1000,height:690})
