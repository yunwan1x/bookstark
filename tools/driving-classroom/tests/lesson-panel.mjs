// No locator auto-scroll for the action under test. A control can exist in
// the DOM while still being entirely out of sight at the next observation.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'

const {PLAN,BEFORE,ROUND,PAGE_PATH,ALSO,TINY,ADJUST}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,action,tab,click,event,wait,frame}=operate(p,{touch:true})
  const out=[]
  p.setDefaultTimeout(30000)
  const set=async(width,height)=>{
    await p.setViewportSize({width,height})
    await wait(5)
    await p.waitForTimeout(180)
  }
  async function note(label){
    await wait(4)
    await p.waitForTimeout(320)
    const record=await p.evaluate(()=>{
      const $=id=>document.querySelector(id)
      const side=$('#side'),r=side.getBoundingClientRect()
      function item(selector){
        const el=side.querySelector(selector)
        if(!el)return
        const b=el.getBoundingClientRect()
        const x=b.left+b.width/2,y=b.top+b.height/2
        const hit=el.contains(document.elementFromPoint(x,y))
        const visible=hit&&b.height>4&&b.top>=Math.max(0,r.top)-.5&&b.bottom<=Math.min(innerHeight,r.bottom)+.5
        return {text:el.textContent.trim().slice(0,24),x,y,top:b.top,bottom:b.bottom,hit,visible}
      }
      const buttons={}
      for(const key of ['turn-pass','turn-center','return','top','find','hint','near-1','inspect','single-2'])
        buttons[key]=item('[data-do="'+key+'"]')
      return {frame:+$('#scrub').value,angle:$('#angle').textContent,mode:$('#mode').textContent,
        scroll:side.scrollTop,max:side.scrollHeight-side.clientHeight,side:[r.top,r.bottom],
        size:[innerWidth,innerHeight],page:[scrollX,scrollY],overflow:document.documentElement.scrollWidth>innerWidth+1,
        h:item('.note h3'),prompt:item('#returnTransition+p'),short:item('.turn-cue'),wheels:item('#frontRow'),...buttons}
    })
    out.push({label,...record})
    writeFileSync(dir+'/positions.json',JSON.stringify(out,null,2))
    console.log(label,record.frame,record.scroll,record.angle,
      Object.keys(record).filter(k=>record[k]?.visible).join(','))
    await shot(label)
    return record
  }
  async function tap(row,id){
    if(BEFORE&&!row[id]?.visible)return action(id)
    assert.ok(row[id]?.visible,id+' outside the visible panel on F'+row.frame)
    const {x,y}=row[id]
    await p.touchscreen.tap(x,y)
    await wait(3)
  }
  async function wheel(delta){
    const side=await p.locator('#side').boundingBox()
    await p.mouse.move(side.x+side.width*.5,side.y+side.height*.49)
    await p.mouse.wheel(0,delta)
    await p.waitForTimeout(270)
  }
  await ready()
  if(ADJUST){
    const {view}=operate(p,{touch:true})
    await set(1024,768)
    await tab('views');await view('top')
    if(!await p.isChecked('[data-check=lock]'))await click('[data-check=lock]')
    await tab('lesson');await event('straight');await set(320,568)
    const locked=await note('locked')
    assert.equal(locked.frame,716)
    if(!BEFORE){
      assert.ok(locked.short?.visible)
      assert.match(locked.short.text,/还差约一圈/)
      assert.doesNotMatch(locked.short.text,/下一镜/)
    }
    await click('#next')
    const lockedStep=await note('locked-step')
    assert.equal(lockedStep.angle,'正俯视')
    if(!BEFORE){
      assert.ok(lockedStep.short?.visible)
      assert.ok(lockedStep['turn-pass']?.visible)
      assert.ok(lockedStep['turn-center']?.visible)
    }
    await set(1024,768);await tab('views');await view('film')
    const slider='[data-value=eyeY]'
    if(!await p.isVisible(slider))await click('summary')
    await p.locator(slider).scrollIntoViewIfNeeded()
    const b=await p.locator(slider).boundingBox()
    await p.touchscreen.tap(b.x+b.width*.83,b.y+b.height/2)
    await wait(7)
    const change=+(await p.inputValue(slider))
    console.log('eye offset cm',change)
    assert.ok(change>0)
    await tab('lesson');await event('straight')
    await set(320,568)
    await note('edited-entry')
    await click('#next')
    async function verify(name,at){
      const result=await note(name)
      assert.equal(result.frame,at)
      if(!BEFORE){
        assert.ok(result.short?.visible,name)
        for(const k of ['wheels','turn-pass','turn-center'])assert.ok(result[k]?.visible,k+' '+name)
      }
      return result
    }
    await tap(await verify('edited',717),'turn-pass')
    await tap(await verify('edited-mark',744),'turn-center')
    await verify('edited-center',795)
    await action('return');await verify('edited-back',717)
    return
  }
  if(TINY){
    for(const dims of TINY.split(',')){
      const [w,h]=dims.split('x').map(Number)
      await set(w,h)
      await event('straight')
      const inspect=async(name,i)=>{
        const row=await note(dims+'-'+name)
        assert.equal(row.frame,i)
        if(!BEFORE){
          assert.ok(row.prompt?.visible||row.short?.visible,'driver cue in view '+dims+' at '+i)
          if(i===716)assert.match((row.short?.visible?row.short:row.prompt).text,/下一镜.*白色标记/)
          for(const k of ['wheels','turn-pass','turn-center'])assert.ok(row[k]?.visible,k+' '+dims+' at '+i)
          assert.ok(!row.overflow)
        }
        return row
      }
      await tap(await inspect('entry',716),'turn-pass')
      await tap(await inspect('mark',744),'turn-center')
      await inspect('center',795)
      await wheel(405)
      await action('return')
      await inspect('back',716)
      await event('intro')
    }
    return
  }
  await event('straight')
  const first=await note('at716')
  assert.equal(first.frame,716)
  await tap(first,'turn-pass')
  const pass=await note('at744')
  assert.equal(pass.frame,744)
  await tap(pass,'turn-center')
  assert.equal(await frame(),795)
  await note('at795')
  await wheel(360)
  await note('before-return')
  await action('return')
  const home=await note('after-return')
  assert.equal(home.frame,716)
  if(!BEFORE)for(const id of ['wheels','turn-pass','turn-center'])assert.ok(home[id]?.visible,id+' after returning')
  await tab('compare');await action('single-2');await action('focus-blocks');await action('near-1')
  const frozen=await note('narrow')
  assert.equal(frozen.frame,933)
  await set(844,390)
  const rotated=await note('rotated')
  assert.equal(rotated.frame,933)
  await tap(rotated,'return')
  const back=await note('back')
  assert.equal(back.frame,716)
  assert.equal(back.angle,'正俯视')
  await set(320,568)
  await action('find')
  const exercise=await note('question')
  assert.equal(exercise.frame,264)
  const b=await p.locator('#screenBox').boundingBox()
  await p.touchscreen.tap(b.x+b.width*.653,b.y+b.height*.446)
  await p.getByText(/找到了/).first().waitFor()
  const ok=await note('found')
  await tap(ok,'top')
  const top=await note('top')
  assert.equal(top.frame,264)
  assert.equal(top.angle,'正俯视')
  await action('return')
  const restored=await note('found-again')
  assert.equal(restored.frame,264)
  if(!BEFORE)assert.ok(restored.top.visible)
  if(ALSO){
    for(const unit of ALSO.split(',')){
      await set(360,690)
      await click('#courseSwitch');await click('[data-course="'+unit+'"]');await ready()
      await action('find');await action('hint')
      const goal=p.locator('[data-callout="goal"]')
      const [x,y]=(await goal.getAttribute('data-origin')).split(',').map(Number)
      const box=await p.locator('#ink').boundingBox()
      await p.touchscreen.tap(box.x+box.width*x/1280,box.y+box.height*y/720)
      await p.getByText(/找到了/).first().waitFor()
      const selected=await note(unit+'-hit')
      await tap(selected,'top')
      assert.equal(await frame(),selected.frame)
      await note(unit+'-top')
    }
  }
  for(const row of out)assert.ok(!row.overflow)
},{width:390,height:844,hasTouch:true,isMobile:true,deviceScaleFactor:1,flags:PLAN?['--disable-webgl']:[]})
