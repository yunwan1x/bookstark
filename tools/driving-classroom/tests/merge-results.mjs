import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const {ROUND,PAGE_PATH,TOUCH,PLAN,BEFORE}=process.env
const touch=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(45000)
  const {event,frame,ready,seek,click,action,wait}=operate(p,{touch})
  const rows={}
  const save=async label=>{
    await wait(4);await p.waitForTimeout(165)
    const r=await p.evaluate(()=>{
      const $=q=>document.querySelector(q)
      const side=$('#side'),rect=side.getBoundingClientRect()
      const h=$('.compare-head')?.getBoundingClientRect()
      const target=$('#compareOutcome')??$('#result')
      const b=target?.getBoundingClientRect()
      const area=b&&[b.top,b.bottom]
      const panel=[h?.bottom??rect.top,Math.min(rect.bottom,innerHeight)]
      return {frame:+$('#scrub').value,angle:$('#angle').innerText,side:side.innerText,
        caption:$('#subtitles').innerText,captionLines:$('#subtitles').offsetHeight,
        size:[innerWidth,innerHeight],bar:$('#branchStrip').innerText,
        numbers:[...document.querySelectorAll('[data-current]')].map(t=>t.innerText),
        summary:target?.innerText,panel,area,scroll:side.scrollTop,
        fits:b&&b.height>2&&area[0]>=panel[0]-.5&&area[1]<=panel[1]+.5,
        overflow:side.scrollWidth>side.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1}
    })
    rows[label]=r
    writeFileSync(dir+'/outcomes.json',JSON.stringify(rows,null,2))
    console.log(label,r.frame,r.numbers.join('/'),r.panel,r.area,r.fits)
    await shot(label)
    assert.ok(!r.overflow)
    return r
  }
  await ready();await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  await event('enter')
  await save('across')
  await seek(735);await save('centered')
  await event('straight');await click('#prev')
  const prev=await save('still-lit')
  if(!BEFORE)assert.doesNotMatch(prev.side,/方向盘仍略向右偏/)
  await click('#next');await save('off')
  await event('enter')
  await action('compare');await action('paired');await action('coverage')
  const at=await save('aligned')
  assert.deepEqual(at.numbers,['83.8 m','0 cm','30.8 m'])
  if(!BEFORE){
    for(const time of ['22.57 秒入道','8.67 秒触及白车','14.27 秒入道'])assert.ok(at.bar.includes(time),at.bar)
    assert.doesNotMatch(at.bar,/198 cm/)
    assert.match(at.side,/相邻车道并排/)
    await action('focus-trailing')
    const silver=await save('rear-aligned')
    assert.deepEqual(silver.numbers,['79.3 m','98.6 m','90.8 m'])
    assert.match(silver.bar,/8\.67 秒触及白车/)
    await action('focus-lead');await action('align-time')
    const atTime=await save('simultaneous')
    assert.deepEqual(atTime.numbers,['83.8 m','0 cm','83.9 m'])
    assert.match(atTime.bar,/22\.57 秒已入道/)
    await action('align-distance');await save('distance')
    await action('paired');assert.equal(await frame(),677)
  }
  await action('finish')
  const end=await save('finish')
  assert.deepEqual(end.numbers,['144.2 m','0 cm','144.2 m'])
  if(!BEFORE){
    assert.ok(end.fits,'complete lesson visible on first frame')
    for(const word of ['等空隙','83.8','抢在前','未汇入','紧跟入','30.8','不足','32 秒'])assert.ok(end.summary.includes(word),word)
    assert.match(end.bar,/汇入时 30\.8 m/)
    await click('#prev');assert.equal(await frame(),959)
    assert.equal(await p.isVisible('#compareOutcome'),false)
    await click('#next');assert.equal(await frame(),960)
    await action('focus-trailing');await action('finish')
    const back=await save('rear')
    assert.ok(back.fits)
    assert.match(back.bar,/汇入时 90\.8 m/)
    assert.match(back.bar,/触及白车，未汇入/)
    await action('focus-lead')
    await action('single-3')
    await action('finish')
    const solo=await save('solo')
    assert.ok(solo.fits)
    if(touch){
      assert.match(solo.caption,/白车片尾 144\.2 m · 汇入时 30\.8 m/)
      await action('focus-trailing')
      const switched=await save('solo-rear')
      assert.match(switched.caption,/银车片尾 66\.2 m · 汇入时 90\.8 m/)
      assert.equal(switched.captionLines,solo.captionLines)
      await action('single-2')
      const stopped=await save('solo-contact')
      assert.match(stopped.caption,/抢在前 .*触及白车，未汇入/)
      assert.doesNotMatch(stopped.caption,/片尾|32\.00 s/)
      await action('focus-lead');await action('single-3')
      assert.equal(await p.innerText('#subtitles'),solo.caption)
      await action('finish')
      await p.setViewportSize({width:844,height:390})
      const wide=await save('rotated')
      assert.ok(wide.fits)
    }
    await action('paired')
    const again=await save('again')
    assert.deepEqual(again.numbers,at.numbers)
    assert.equal(await p.isVisible('#compareOutcome'),false)
  }
  await action('return')
  assert.equal(await frame(),677)
  await save('back')
},{width:touch?320:1340,height:touch?568:872,hasTouch:touch,isMobile:touch,flags:PLAN?['--disable-webgl']:[]})
