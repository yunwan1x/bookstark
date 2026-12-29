// Independent observation of the second pass. All operations click the
// shipped controls, including pause, interruption, and the return stack.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=!!process.env.BEFORE,gl=!!process.env.GL
await inspect(process.env.ROUND||'23/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(19000)
  const {event,ready,action,click,frame,seek,wait,tab}=operate(p)
  const data=[]
  async function capture(name,clip=true){
    if(clip)await p.waitForFunction(()=>{
      const tag=document.querySelector('#movie')
      return !tag.hidden&&!tag.seeking&&tag.readyState>=2
    })
    await wait()
    const state=await p.evaluate(()=>{
      const $=s=>document.querySelector(s)
      const rect=s=>$(s)?.getBoundingClientRect().toJSON()
      return {i:+$('#scrub').value,mode:$('#mode').textContent,shot:$('#angle').innerText,voice:$('#subtitles').textContent,
        heading:$('.note h3')?.textContent,info:$('#telemetry').textContent,play:$('#play').getAttribute('aria-label'),
        text:$('.note p')?.textContent,speed:$('#speed').value,marker:$('#turnTransition')?.textContent,
        view:rect('#screenBox'),playRect:rect('[data-do=swing-watch]'),topRect:rect('[data-do=swing-top]'),
        rewind:rect('[data-do=swing-marker]'),plot:rect('#swingPlot'),panel:rect('#side'),screen:[innerWidth,innerHeight],mismatch:Math.abs(159+Math.floor(30*$('#movie').currentTime+.001)-Number($('#scrub').value))}
    })
    console.log(name,state.i,state.mode,state.play,state.speed,state.voice,state.marker||'')
    await p.screenshot({path:dir+'/'+name+'.png'})
    data.push({name,...state})
    writeFileSync(dir+'/run.json',JSON.stringify(data,null,2))
    if(clip&&state.play==='播放')assert.equal(state.mismatch,0)
    if(['mobile','mobile-end','last','wide'].includes(name)){
      const base=state.panel
      assert.ok(state.plot.top>=base.top-2&&state.topRect.bottom<=base.bottom+2,
        'Card clipped '+JSON.stringify([name,state.plot.top,base.top,state.topRect.bottom,base.bottom]))
      assert.ok(state.view.y>=-2)
    }
    return state
  }
  const rate=v=>p.selectOption('#speed',{label:v+'×'})
  const finish=()=>p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='播放')
  const reached=i=>p.waitForFunction(i=>+document.querySelector('#scrub').value>=i,i)
  await ready();await event('turn')
  await action('turn-wound')
  const a=await capture('round')
  await action('turn-peak')
  const b=await capture('hold')
  if(!before){
    assert.match(a.voice,/一圈/);assert.doesNotMatch(b.voice,/一圈/)
    assert.match(b.voice,/前轮/)
    assert.match(a.marker,/继续/);assert.match(b.marker,/保持/)
    assert.match(b.info,/148°/)
    await rate(2)
  }
  await action('swing-peek')
  const q=await capture('marker')
  assert.equal(q.i,414)
  if(before){await p.waitForTimeout(868);await capture('frozen');return}
  assert.ok(q.playRect)
  await action('swing-watch')
  const first=await capture('initial')
  assert.ok(first.i>=386&&first.i<401)
  assert.equal(first.speed,'0.5×')
  await reached(402)
  await click('#play')
  const middle=await capture('mid')
  assert.equal(middle.play,'播放')
  assert.ok(middle.i<434)
  await click('#play')
  await finish()
  const end=await capture('end')
  assert.equal(end.i,434)
  assert.equal(end.speed,'2×')
  assert.ok(end.rewind)
  await action('swing-marker')
  assert.equal(await frame(),414)
  await action('swing-top')
  const top=await capture('external',false)
  assert.equal(top.i,414)
  await action('return')
  const back=await capture('mirror')
  assert.equal(back.i,414)
  await action('return')
  const held=await capture('held')
  assert.equal(held.i,b.i)
  assert.equal(held.info,b.info)
  await action('swing-peek');await action('swing-watch')
  await reached(393)
  await action('swing-top')
  const interrupted=await capture('brief',false)
  assert.ok(interrupted.i>=393&&interrupted.i<430)
  assert.equal(interrupted.speed,'2×')
  await action('return')
  assert.equal(await frame(),interrupted.i)
  await action('swing-watch')
  await click('#next')
  const left=await capture('step')
  assert.equal(left.speed,'2×')
  await action('swing-watch')
  await rate(.25);await click('#play')
  const changed=await capture('explicit-rate')
  assert.equal(changed.speed,'0.25×')
  await action('swing-watch')
  await event('turn')
  const cut=await capture('chapter')
  assert.equal(cut.speed,'0.25×')
  await action('turn-peak')
  await p.setViewportSize({width:320,height:568})
  await action('swing-peek');const tiny=await capture('mobile')
  assert.ok(tiny.playRect.x>=0&&tiny.topRect.right<=321)
  await action('swing-watch');await finish()
  const done=await capture('mobile-end')
  assert.equal(done.i,434)
  assert.equal(done.speed,'0.25×')
  await p.setViewportSize({width:720,height:360})
  await action('swing-marker')
  await capture('wide')
  await action('swing-top')
  assert.equal(await frame(),414)
  await action('return');await capture('last')
},{width:1344,height:840,flags:gl?[]:['--disable-webgl']})
