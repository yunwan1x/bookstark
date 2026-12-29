import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=!!process.env.BEFORE,gl=!!process.env.GL
await inspect(process.env.ROUND||'21/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(30000)
  const {ready,frame,click,event,action,view,tab,wait,seek}=operate(p)
  await ready()
  const state=[]
  async function capture(name){
    await wait(2)
    const i=await frame()
    if(!before&&process.env.SWEEP_HD&&i>=273&&i<=Number(process.env.SWEEP_END||434)&&!['peek-overhead','top'].includes(name)){
      // Fast-seek visuals are separately sampled every rAF by early-seek.
      // Compare the returned decoded frame with the initial decoded frame.
      await p.waitForFunction(()=>{
        const v=document.querySelector('#movie')
        return !v.hidden&&!v.seeking&&v.readyState>=2&&document.querySelector('#mode').textContent==='高清示范'
      },undefined,{timeout:4500})
    }
    const info=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      const axle=$('#rackAngles')
      const axis=axle?.getBoundingClientRect()
      return {i:+$('#scrub').value,cc:$('#subtitles').innerText,heading:$('.note h3')?.textContent,side:$('.note p')?.textContent,
        camera:$('#angle').innerText,mode:$('#mode').innerText,gear:$('#telemetry').textContent,
        axle:axle?.textContent,height:axis?.height,font:axle&&getComputedStyle(axle).fontSize,
        motion:$('#swingPlot')?.getAttribute('aria-label'),spec:$('#swingPlot')?.getBoundingClientRect().toJSON(),
        ccY:$('#subtitles').getBoundingClientRect().toJSON(),controlBottom:$('#play').getBoundingClientRect().bottom}
    })
    console.log(name,info.i,info.cc,info.motion,info.axle)
    state.push({name,...info})
    writeFileSync(dir+'/states.json',JSON.stringify(state,null,2))
    await p.screenshot({path:dir+'/'+name+'.png'})
    return info
  }
  await event('turn')
  if(!before){
    await action('turn-peak')
    const held=await capture('hold')
    assert.match(held.gear,/保持/)
    await action('swing-peek')
    await p.waitForTimeout(175)
    const angle=await capture('peek')
    assert.equal(angle.i,414)
    assert.match(angle.motion,/向右移约56厘米.*猜/)
    assert.doesNotMatch(angle.motion,/左前角/)
    await action('swing-marker')
    const revealed=await capture('revealed')
    assert.match(revealed.motion,/向右移约56厘米.*向左移约94厘米/)
    if(process.env.SWEEP_HD)assert.equal(angle.mode,'高清示范')
    await action('swing-top')
    assert.equal(await frame(),414)
    await capture('peek-overhead')
    await action('return');await wait(2)
    await capture('peek-again')
    await action('return');await p.waitForTimeout(130)
    const back=await capture('hold-again')
    assert.equal(back.i,held.i)
    assert.equal(back.mode,held.mode)
    assert.equal(back.gear,held.gear)
    await event('turn')
  }
  for(const i of [321,354,378,386,400,427,441,485]){
    await seek(i);await p.waitForTimeout(105);const m=await capture('cross-'+i)
    if(!before){
      if(i===378)assert.doesNotMatch(m.cc,/车尾/)
      if(i>=386&&i<=434&&process.env.SWEEP_HD)assert.equal(m.mode,'高清示范')
      if(i===400)assert.match(m.cc,/镜|拐角|白线|线角/)
      if(i===427)assert.ok(m.motion)
    }
  }
  if(!before){
    await seek(414);await action('swing-top')
    assert.equal(await frame(),414)
    const top=await capture('top')
    assert.equal(top.camera,'正俯视')
    await action('return');assert.equal(await frame(),414)
    await capture('return')
    await event('turn')
    await p.selectOption('#speed','0.5×')
    await seek(376);await click('#play')
    await p.waitForFunction(()=>+document.querySelector('#scrub').value>389)
    await click('#play');await capture('slow')
  }
  await event('straight');await seek(742)
  await p.setViewportSize({width:320,height:568});await wait(5)
  const small=await capture('small')
  if(!before&&!gl){
    assert.ok(small.height>11&&parseFloat(small.font)>=12&&small.controlBottom<=568)
    assert.match(small.axle,/左前轮.+右前轮/)
    await click('#clean')
    assert.equal(await p.locator('#rackAngles').isVisible(),false)
    await click('#clean')
  }
  await tab('views');await view('wheel');await capture('manual')
  await p.setViewportSize({width:568,height:320});await wait(5)
  const wide=await capture('landscape')
  assert.ok(wide.controlBottom<=320)
  if(!before&&!gl)assert.ok(wide.height>11&&parseFloat(wide.font)>=12)
},{width:1344,height:840,flags:gl?[]:['--disable-webgl']})
