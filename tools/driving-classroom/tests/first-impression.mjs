// No access to course events or private application state. Reviewers see
// their own continuous clean playback first, before consulting a script.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,UNIT}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,action,frame,click,wait,seek}=operate(p)
  p.setDefaultTimeout(48000)
  await ready()
  await click('#courseSwitch')
  await click('button[data-course]:nth-child('+Number(UNIT)+')')
  await ready()
  assert.equal(await p.isVisible('#plan'),false)
  await action('cleanfilm')
  const limit=+(await p.getAttribute('#scrub','max'))
  let last=-99
  const progress=[]
  // With a software rasteriser a screenshot of the live player can
  // take several seconds. Record paused, unannotated frames as a
  // separate inspection path. Never count them as playback timing.
  if(process.env.SEQUENCE){
    const stride=Math.max(10,+process.env.SEQUENCE)
    if(await p.getAttribute('#play','aria-label')==='暂停')await click('#play')
    for(let i=0;i<limit+stride;i+=stride){
      await seek(Math.min(i,limit),false)
      const a=await frame(),id='film-'+String(a).padStart(4,'0')
      const clip=await p.locator('#screenBox').boundingBox()
      await p.screenshot({clip,path:dir+'/'+id+'.jpg',quality:92,type:'jpeg'})
      const b=await frame()
      progress.push({id,before:a,after:b,paused:true})
      writeFileSync(dir+'/moments.json',JSON.stringify(progress))
      assert.equal(b,a)
      console.log(id,a,b)
    }
    assert.ok(await p.locator('body.pure').count())
    return
  }
  while(last<limit){
    await wait(1)
    const i=await frame()
    if(i-last<22&&i!==limit){await p.waitForTimeout(225);continue}
    const id='plain-'+String(i).padStart(4,'0')
    await p.locator('#screenBox').screenshot({path:dir+'/'+id+'.jpg',quality:91,type:'jpeg'})
    last=await frame()
    progress.push({id,before:i,after:last})
    writeFileSync(dir+'/moments.json',JSON.stringify(progress))
    console.log(id,i,last)
  }
  assert.ok(await p.locator('body.pure').count())
},process.env.SEQUENCE?{width:960,height:640,deviceScaleFactor:.95}:{width:1240,height:790})
