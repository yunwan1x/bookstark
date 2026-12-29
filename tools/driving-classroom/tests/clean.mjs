import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const prefix=process.env.ROUND||'08/clean'
const hide=['#telemetry','#legend','#badge','#subtitles','#ink','#notification','#marks','#chapters','aside','#cc','#mute']
const shown=['#scrub','#next','#prev','#play','#clean','#time']
for(const touch of (process.env.ONLY==='touch'?[true]:process.env.ONLY==='mouse'?[false]:[false,true])){
  await inspect(prefix,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
    p.setDefaultTimeout(48000)
    const {wait,click,action,frame,seek,ready}=operate(p,{touch})
    await ready()
    const verify=async label=>{
      await wait(3)
      await shot(label)
      const data=await p.evaluate(({hide,shown})=>{
        const ok=s=>document.querySelector(s).getClientRects().length>0
        const b=document.querySelector('#screenBox').getBoundingClientRect()
        return {leaks:hide.filter(ok),missing:shown.filter(k=>!ok(k)),y:b.top,w:b.width,h:b.height,
          bottom:document.querySelector('#controls').getBoundingClientRect().bottom,overflow:document.body.scrollWidth-innerWidth,screenH:innerHeight}
      },{hide,shown})
      console.log(label,await frame(),data)
      if(process.env.CAPTURE)return
      assert.deepEqual(data.leaks,[])
      assert.deepEqual(data.missing,[])
      assert.ok(data.bottom<=data.screenH+1&&data.overflow<2)
      assert.equal(await p.getAttribute('#clean','aria-label'),'退出纯画面')
    }
    await action('cleanfilm')
    await p.waitForFunction(()=>+document.querySelector('#scrub').value>2)
    console.log('enter-clean',await frame(),await p.getAttribute('#play','aria-label'))
    if(touch)await click('#play')
    else{await p.keyboard.press('Space');await wait()}
    console.log('pause',await frame(),await p.getAttribute('#play','aria-label'))
    assert.equal(await p.getAttribute('#play','aria-label'),'播放')
    await seek(330)
    await verify(touch?'portrait':'desktop')
    if(touch){
      await p.setViewportSize({width:844,height:390})
      await verify('landscape')
      await click('#next')
      assert.equal(await frame(),331)
      await p.setViewportSize({width:360,height:720})
      await verify('small')
      await click('#clean')
    }else{
      await p.keyboard.press('Escape');await wait()
      assert.equal(await frame(),330)
      assert.ok(await p.isVisible('#chapters'))
      await click('#clean');await seek(264)
      await verify('mirror')
      await click('#clean')
    }
    await wait()
    const i=await frame()
    assert.equal(i,touch?331:264)
    assert.ok(await p.isVisible('#side'))
    assert.ok(await p.isVisible('#cc'))
    assert.equal(await p.getAttribute('#clean','aria-pressed'),'false')
    await shot('normal-'+(touch?'touch':'mouse'))
  },touch?{width:390,height:844,hasTouch:true,isMobile:true}:{width:1440,height:960})
}
