import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,PLAN,TOUCH}=process.env,touch=!!TOUCH
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,action,click,seek,frame,tab,view,event,wait}=operate(p,{touch})
  const evidence={}
  const grab=async name=>{
    await wait(3)
    const sample=await p.evaluate(()=>{
      const all=q=>[...document.querySelectorAll(q)].map(b=>b.textContent)
      const $=q=>document.querySelector(q)
      return {i:+$('#scrub').value,angle:$('#angle').textContent,
        models:all('[data-callout="model"]'),cc:$('#subtitles').innerText,rear:all('[data-callout="overhang"]'),wall:all('[data-callout="wall"]'),
        gaps:all('[data-current]'),panel:$('#side').innerText,text:$('#telemetry').textContent,
        fits:document.body.scrollWidth<=innerWidth&&$('#side').scrollWidth<=$('#side').clientWidth+2}
    })
    console.log(name,sample.i,sample.angle,sample.rear.join(','),sample.wall.join(','),sample.fits)
    await shot(name)
    evidence[name]=sample
    writeFileSync(dir+'/results.json',JSON.stringify(evidence,null,2))
    assert.ok(sample.fits)
    return sample
  }
  await ready()
  await click('#courseSwitch');await click('[data-course="overhang"]');await ready()
  for(const [i,answer] of [[746,0],[767,1]]){
    await action('quiz')
    if(await p.getAttribute('#play','aria-label')==='暂停')await click('#play')
    await seek(i)
    const snapshot=await grab('ask'+i)
    assert.deepEqual(snapshot.models,['三厢 · 轩逸 B17','两厢 · Golf 8'])
    assert.equal(snapshot.wall.length+snapshot.rear.length+snapshot.gaps.length,0)
    await action('answer-'+answer)
    const result=await grab('answer'+i)
    assert.match(result.panel,answer?/判断正确/:/再看这个细节/)
    assert.deepEqual(result.rear,['后悬 101.5 cm','后悬 78.1 cm'])
    assert.deepEqual(result.wall,i===746?['距墙 48.0 cm','距墙 71.4 cm']:['距墙 35.5 cm','距墙 58.9 cm'])
    await action('study-near')
    assert.equal(await frame(),744)
    await action('return')
    assert.deepEqual((await grab('return'+i)).wall,result.wall)
    await action('return')
    assert.equal(await frame(),0)
  }
  for(const [id,i,direction] of [['unwind',276,'向左回正'],['counter',345,'向左转动'],['recentre',415,'向右回正']]){
    await event(id)
    const start=await grab(id)
    assert.equal(start.i,i)
    assert.equal(start.angle,'方向盘')
    assert.ok(start.text.includes(direction))
    await click('#prev');await grab(id+'Before')
    await click('#next');await click('#next');await grab(id+'After')
  }
  await seek(348)
  for(let i=348;i<=350;i++){
    if(i>348)await click('#next')
    assert.match((await grab('speed'+i)).text,/1\.4 km\/h/)
  }
  await event('intro')
  await action('study-pause')
  const ruler=await grab('ruler')
  assert.equal(ruler.i,744)
  assert.deepEqual(ruler.rear,['后悬 101.5 cm'])
  assert.deepEqual(ruler.wall,['距墙 50.5 cm'])
  await action('clear')
  assert.deepEqual((await grab('plain')).rear,[])
  await click('[data-check="ruler"]')
  assert.deepEqual((await grab('active')).rear,ruler.rear)
  await action('return')
  assert.equal(await frame(),0)
  await event('measure')
  await action('study-near')
  const pair=await grab('pair')
  assert.equal(pair.i,744)
  assert.deepEqual(pair.gaps,['50.5 cm','50.5 cm','73.9 cm'])
  assert.deepEqual(pair.rear,['后悬 101.5 cm','后悬 101.5 cm','后悬 78.1 cm'])
  assert.match(pair.panel,/23\.4 cm/)
  await action('coverage')
  const roof=await grab('roof')
  assert.deepEqual(roof.rear,[])
  assert.deepEqual(roof.gaps,pair.gaps)
  await action('coverage')
  await action('finish')
  const atRest=await grab('rest')
  assert.deepEqual(atRest.gaps,['35.5 cm','0 cm','13.9 cm'])
  assert.match(atRest.wall[1],/触墙/)
  await action('delta')
  const contact=await grab('contact')
  assert.equal(contact.i,785)
  await click('#prev')
  const before=await grab('before')
  assert.notEqual(before.gaps[1],'0 cm')
  await click('#next');await click('#next')
  assert.equal((await grab('after')).gaps[1],'0 cm')
  await action('align-distance')
  await grab('equal')
  await action('paired')
  await action('single-3')
  const small=await grab('hatch')
  assert.equal(small.rear[0],'后悬 78.1 cm')
  await seek(863)
  await grab('hatch-end')
  await action('inspect')
  await grab('hatch-close')
  await action('inspect')
  await action('single-2')
  await grab('copy')
  await action('single-1')
  await grab('base')
  await action('single-0');await action('focus-guard')
  await grab('post')
  await action('paired')
  assert.deepEqual((await grab('reset')).gaps,pair.gaps)
  await action('return')
  assert.equal(await frame(),744)
  await event('again');await action('study-near')
  assert.equal((await grab('collision')).i,785)
  await action('return');await tab('views')
  await view('side');await seek(378);await grab('turn')
  if(!PLAN){
    await view('orbit');await grab('orbit')
    await view('right');await seek(778);await grab('exit')
  }
  if(touch){
    await p.setViewportSize({width:753,height:374})
    await tab('lesson');await action('compare');await action('paired')
    await grab('horizontal')
  }
},{width:touch?390:1352,height:touch?844:820,isMobile:touch,hasTouch:touch,flags:PLAN?['--disable-webgl']:[]})
