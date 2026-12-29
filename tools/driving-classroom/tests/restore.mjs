// One real launch with multiple unavailable sources, then interrupt the
// graphics context in the middle of a picked corner and restore it.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
const log=[]
let missing=true
const setup=async p=>{
  await p.route('**/media/*',route=>{
    const file=route.request().url().split('/').pop()
    if(!missing||!(/\.webm$/.test(file)||['bay.mp3','Floor.jpg'].includes(file)))return route.continue()
    log.push(file)
    return route.fulfill({status:404,body:'missing'})
  })
}
await inspect(process.env.ROUND||'16/restore',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(65000)
  const {ready,action,wait,frame,click,event,tab,view}=operate(p)
  const bar=p.locator('#recovery')
  const retry=async()=>{
    const i=await frame()
    await click('#retry')
    await bar.waitFor({state:'hidden'})
    await wait(3)
    assert.equal(await frame(),i)
  }
  const mode=()=>p.textContent('#mode')
  await ready()
  await bar.waitFor()
  await event('look')
  await shot('missing')
  const notes=await bar.textContent()
  for(const key of ['材质','讲解','影片'])assert.ok(notes.includes(key))
  assert.equal(await mode(),'实时三维')
  missing=false
  await retry()
  await p.locator('#movie').waitFor({state:'visible'})
  await shot('restored')
  await click('#play')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>=193)
  await click('#play')
  const data=await p.evaluate(()=>{
    const v=window.lesson?.audio.tag
    return v?{time:v.currentTime,span:v.duration,ready:v.readyState,video:document.querySelector('#movie').currentTime}:null
  })
  assert.ok(data&&data.time>6&&data.ready>=2)
  await action('find')
  await action('hint')
  const find=await frame()
  const clear=()=>p.waitForFunction(()=>!document.querySelector('#movie').seeking)
  await clear();await wait(3)
  const marker=async()=>p.locator('#ink circle[stroke="#ffd96f"]').boundingBox()
  const before=await marker()
  assert.ok(before)
  await shot('marked')
  await p.locator('#world').evaluate(canvas=>{
    const gl=canvas.getContext('webgl2')
    gl.getExtension('WEBGL_lose_context').loseContext()
  })
  await bar.waitFor()
  await wait(4)
  // The point is projected into the actual director plate. Losing the
  // WebGL context can no longer tear the frame away from the learner.
  assert.equal(await mode(),'高清示范')
  assert.equal(await p.isVisible('#movie'),true)
  assert.equal(await p.isVisible('#plan'),false)
  assert.equal(await frame(),find)
  await shot('lost')
  await retry();await clear();await wait(3)
  assert.equal(await mode(),'高清示范')
  const after=await marker()
  assert.ok(after&&Math.hypot(after.x-before.x,after.y-before.y)<1)
  await shot('returned')
  await p.mouse.click(after.x+after.width/2,after.y+after.height/2)
  await wait()
  assert.match(await p.textContent('.note h3'),/找到了/)
  await action('top')
  assert.equal(await mode(),'实时三维')
  assert.equal(await frame(),find)
  await tab('views');await view('wheel')
  assert.equal(await frame(),find)
  await shot('wheel')
  const result={log,find,before,after,data}
  console.log(JSON.stringify(result))
  writeFileSync(dir+'/summary.json',JSON.stringify(result,null,2))
},{width:1120,height:810,setup})
