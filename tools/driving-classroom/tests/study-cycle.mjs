import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {openCourse} from '../src/courses/catalog.js'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,NEXT='posts',PLAN,TOUCH}=process.env
const {record:b}=openCourse(NEXT),q=b.study
const mobile=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {click,wait,seek,ready,frame,action,tab,view,event}=operate(p,{touch:mobile})
  p.setDefaultTimeout(24500)
  const snap=async name=>{
    await wait(3)
    const meta=await p.evaluate(()=>{
      const $=q=>document.querySelector(q),r=$('#screenBox').getBoundingClientRect()
      return {i:+$('#scrub').value,angle:$('#angle').textContent,
        mode:$('#mode').innerText,cc:$('#subtitles').innerText,
        chapter:$('[aria-current=step]')?.innerText,
        goal:$('#ink [data-callout="goal"]')?.dataset.origin,
        side:$('#side').innerText,run:$('#play').getAttribute('aria-label'),
        fits:r.right<=innerWidth+1&&r.top>=-1&&$('#side').scrollWidth<=$('#side').clientWidth+2}
    })
    rows[name]=meta
    console.log(name,meta.i,meta.angle,meta.goal||'-',meta.fits)
    writeFileSync(dir+'/actions.json',JSON.stringify(rows,null,2));await shot(name)
    assert.ok(meta.fits,'viewport '+name)
    return meta
  }
  const rows={}
  await ready()
  if(!mobile&&NEXT==='posts'){
    await action('quiz');await action('answer-right');await seek(315);await action('quiz-mirror')
    assert.equal((await snap('quiz-bay')).angle,'右后视镜')
    await action('return')
    assert.equal(await frame(),315)
    assert.equal((await snap('wheel-bay')).angle,'方向盘')
  }
  await click('#courseSwitch');await click('[data-course="'+NEXT+'"]');await ready()
  assert.equal(await p.isVisible('#plan'),!!PLAN)
  await action('find');const current=await snap('find')
  await action('hint');const hinted=await snap('hint')
  const [x,y]=hinted.goal.split(',').map(Number)
  await action('hint');await wait()
  const rect=await p.locator('#ink').boundingBox()
  const point=(x,y)=>[rect.x+rect.width*x/1280,rect.y+rect.height*y/720]
  const pick=(x,y)=>mobile?p.touchscreen.tap(...point(x,y)):p.mouse.click(...point(x,y))
  await pick(x<640?x+152:x-152,y);await wait()
  assert.doesNotMatch(await p.innerText('.note'),/找到了/)
  await pick(x,y)
  const done=await snap('picked')
  assert.match(done.side,/找到了/)
  await action('top')
  const top=await snap('top');assert.equal(top.i,current.i);assert.ok(top.goal,'same point in plan')
  if(!PLAN){
    await action('orbit')
    const r=await p.locator('#screenBox').boundingBox()
    if(!mobile){
      await p.mouse.move(r.x+r.width*.45,r.y+r.height*.52)
      await p.mouse.down()
      await p.mouse.move(r.x+r.width*.71,r.y+r.height*.41,{steps:6})
      await p.mouse.up()
    }
    await snap('orbit')
    await action('top')
  }
  await action('compare');await action('single-0')
  await action('delta');await snap('delta')
  await action('align-event')
  await action('finish');assert.equal((await snap('finish')).i,b.last)
  await action('single-2');await action('near-1');await action('inspect')
  await snap('near')
  await action('focus-'+q.targets.at(-1)[0]);await action('near-2');await snap('other')
  await action('return')
  assert.equal(await frame(),current.i)
  await action('return')
  assert.equal((await snap('returned')).i,current.i)
  await action('quiz');await wait(3)
  await action('answer-'+(1-q.answer));const wrong=await snap('wrong')
  assert.match(wrong.side,/再看这个细节/)
  await action('study-near');const reveal=await snap('reveal')
  await action('return');assert.equal(await frame(),wrong.i)
  await action('quiz');await action('answer-'+q.answer)
  assert.match((await snap('answer')).side,/判断正确/)
  await action('return')
  await event('turn')
  await tab('views');await view('wheel')
  await p.selectOption('#speed','0.25×')
  // Use actual button dispatches. On software rendering the two animation
  // frames after a click can take longer than the intentional 820 ms wait.
  await p.evaluate(()=>{
    const times=[]
    document.querySelector('#play').addEventListener('click',()=>{
      if(times.length<2)times.push(performance.now())
      document.querySelector('#play').dataset.probe=times.join(',')
    },{capture:true})
  })
  await click('#play')
  await p.waitForTimeout(820)
  await click('#play')
  const slow=await snap('slow')
  const [since,until]=(await p.getAttribute('#play','data-probe')).split(',').map(Number)
  const expected=(until-since)*30*.25/1000
  console.log('quarter-speed playback',slow.i-b.eventIndex.turn,'frames over',Math.round(until-since),'ms')
  assert.ok(slow.i>b.eventIndex.turn&&slow.i<=b.eventIndex.turn+Math.ceil(expected)+1)
  if(process.env.CLASSROOM_WIN11)assert.ok(Math.abs(slow.i-b.eventIndex.turn-expected)<=2)
  await click('#prev');await click('#next');assert.equal(await frame(),slow.i)
  await p.selectOption('#speed','1×')
  if(mobile){
    await p.setViewportSize({width:640,height:360})
    await tab('lesson');await action('find');await snap('landscape')
    await p.setViewportSize({width:360,height:640})
  }else if(!PLAN){
    await seek(reveal.i)
    for(const key of ['driver','left','center','right','backup','tire','front','orbit','top']){
      await view(key);await snap('camera-'+key)
    }
  }
  await tab('lesson');await action('cleanfilm');await wait(3)
  await snap('clean');assert.ok(await p.locator('body.pure').count())
  await click('#clean');await click('#play')
},{width:mobile?360:1320,height:mobile?640:830,flags:PLAN?['--disable-webgl']:[],hasTouch:mobile,isMobile:mobile})
