// Fixed focal lengths. This also checks that free navigation after a
// cut resolves to the same frame and that cutaway markers still track it.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const report=process.env.ROUND||'08/coat'
await inspect(report,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  p.setDefaultTimeout(40000)
  const {ready,wait,click,action,tab,view,frame,event,seek}=operate(p)
  let programError
  p.on('console',e=>{if(e.type()==='error'||/INVALID_|incompatible|Shader Error|NaN/i.test(e.text()))programError=e.text()})
  await ready()
  const save=async tag=>{
    await wait()
    const details=await p.evaluate(()=>[+document.querySelector('#scrub').value,document.querySelector('#angle').textContent,window.lesson?.debug?.triangles,window.lesson?.debug?.calls])
    console.log(tag,details)
    if(programError)throw Error(programError.slice(0,1500))
    await shot(tag)
  }
  await tab('views')
  await view('front');await seek(494)
  await save('front-0494')
  await click('#prev');await save('front-0493')
  await click('#next');await click('#next');await save('front-0495')
  if(process.env.ONLY==='columns')return
  await seek(835);await view('tire')
  await save('tire-0835')
  for(const j of [836,837]){await click('#next');await save('tire-0'+j)}
  await view('film');await seek(1070)
  await save('end-1070')
  await view('orbit');await seek(461);await save('orbit-a')
  const b=await p.locator('#screenBox').boundingBox()
  await p.mouse.move(b.x+.604*b.width,b.y+.427*b.height)
  await p.mouse.down()
  for(const [j,x] of [[1,.409],[2,.374]]){
    await p.mouse.move(b.x+x*b.width,b.y+.453*b.height)
    await save('orbit-'+j)
    assert.equal(await frame(),461)
  }
  await p.mouse.up()
  await p.locator('#speed').selectOption('0.25×')
  await p.keyboard.press('Escape')
  await click('#play')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>=471)
  await p.keyboard.press('Space');await wait()
  await save('orbit-slow')
  await seek(461)
  await save('orbit-return')
  await view('top');await seek(495);await save('top-0495')
  await view('right');await seek(264);await save('right-0264')
  await view('driver');await seek(475);await save('driver-0475')
  await view('wheel');await seek(416);await save('wheel-0416')
  await event('intro');await save('intro-0000')
  await tab('lesson');await action('find')
  await p.mouse.click(b.x+b.width*.652,b.y+b.height*.445)
  await wait()
  assert.match(await p.textContent('.note h3'),/找到了/)
  await save('hit')
},{width:1440,height:960})
