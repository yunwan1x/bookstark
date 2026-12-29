// Check that the director shows the final straightening, that "passed"
// is not claimed too early, and that the selected side survives rotation.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
await inspect(process.env.ROUND,process.env.PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,action,seek,wait,frame}=operate(p,{touch:true})
  await ready()
  await click('#courseSwitch');await click('[data-course=posts]');await ready()
  const rows=[]
  async function check(name){
    await wait(3)
    const q=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      const bar=$('#branchStrip')
      return {i:+$('#scrub').value,view:$('#angle').textContent,
        steering:$('#telemetry').innerText,caption:$('#subtitles').innerText,
        strip:bar.innerText,controls:Math.ceil($('.transport').getBoundingClientRect().bottom),
        end:innerHeight,overflow:bar.scrollWidth-bar.clientWidth}
    })
    rows.push(q)
    console.log(name,q.i,q.view,q.controls,q.end,q.overflow)
    writeFileSync(dir+'/check.json',JSON.stringify(rows,null,2))
    await shot(name)
    return q
  }
  for(const i of [452,462,474,481,483,500,512,571,629]){
    await seek(i)
    const q=await check('f'+i)
    assert.equal(q.view,i<483?'方向盘':i<570?'正俯视':'车头')
  }
  await action('quiz');await action('answer-0')
  assert.ok(await frame()>=514);await check('quiz')
  await action('compare');await action('single-0');await action('delta')
  const right=await check('right')
  await action('focus-gateL')
  const left=await check('left')
  assert.match(right.strip,/右 33 cm/)
  assert.match(left.strip,/左 33 cm/)
  await p.setViewportSize({width:844,height:390})
  const q=await check('landscape')
  assert.ok(q.controls<=q.end&&q.overflow<2)
  await action('return');await check('back')
},{width:390,height:844,isMobile:true,hasTouch:true,flags:process.env.PLAN?['--disable-webgl']:[]})
