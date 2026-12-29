// Read only the public player and track requests. Run through the
// learner's paths using the actual controls, including back navigation.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const round=process.env.ROUND||'07/sight'
const before=process.env.BEFORE==='1'
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  p.setDefaultTimeout(38000)
  const {ready,wait,tab,view,event,action,seek,frame,click}=operate(p)
  await ready()
  for(const [id,settings] of [['standard',{}],['inner',{mirrorYaw:-6}],['moved',{startX:25,startZ:20}]]){
    if(process.env.ONLY&&!process.env.ONLY.split(',').includes(id))continue
    if(id!=='standard'){
      await tab('views')
      if(!await p.locator('details').getAttribute('open').then(x=>x!=null))await click('summary')
      await action('defaults')
      for(const [k,v] of Object.entries(settings)){
        await p.locator('[data-value="'+k+'"]').fill(String(v))
        await wait(3)
      }
    }
    const expect=id==='standard'?/能看到库口内角/:/看不到库口内角/
    await tab('lesson')
    await event('look')
    await seek(264)
    const note=()=>p.textContent('.note')
    const cc=()=>p.textContent('#subtitles')
    console.log(id,'watch',await frame(),await note(),await cc())
    await shot(id+'-guide')
    if(id!=='standard'&&!before){
      assert.match(await note(),expect)
      assert.doesNotMatch(await note(),/找黑黄/)
      assert.match(await cc(),/还能找到/)
      assert.ok(await p.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('bay-adjusted.mp3'))))
    }
    await action('find')
    await wait()
    await shot(id+'-find')
    if(!before)assert.match(await note(),id==='standard'?/点出/:/看不到/)
    await action('return')
    for(const answer of (process.env.RESET_ONLY?[]:['left','right'])){
      await action('quiz')
      await action('answer-'+answer)
      await seek(264)
      console.log(id,answer,await frame(),await note())
      await shot(id+'-'+answer)
      if(!before){
        assert.match(await note(),expect)
        assert.match(await note(),answer==='left'?/判断正确/:/留意左前角/)
      }
      await action('reveal')
      await wait()
      console.log(id,'near',await frame(),await p.textContent('#frontGap'))
      await shot(id+'-'+answer+'-near')
      await action('return')
      assert.equal(await frame(),264)
      if(!before)assert.match(await note(),expect)
      await action('return')
      assert.equal(await frame(),264)
    }
    if(id!=='standard'&&!before){
      await action('resetViewAndFind');await wait()
      assert.match(await note(),/点出/)
      await shot(id+'-reset')
      await action('return')
      assert.equal(await frame(),264)
      await shot(id+'-reset-back')
    }
  }
},{width:1440,height:960})
