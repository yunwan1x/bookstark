import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
await inspect(process.env.ROUND||'12/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(80000)
  const {wait,click,action,ready,tab,seek,view,frame}=operate(p)
  await ready()
  await tab('views')
  await view('right')
  for(const i of (process.env.QUICK?[424,264]:[424,394,412,430,444,264])){
    await seek(i)
    assert.equal(await frame(),i)
    await shot('right-'+String(i).padStart(4,'0'))
  }
  await view('left');await seek(475);await shot('left-0475')
  if(process.env.QUICK)return
  await seek(883);await shot('left-0883')
  await view('front');await seek(495);await shot('front-0495')
  await view('driver');await seek(152);await shot('driver-0152')
  await view('right');await seek(424)
  await click('#next');await click('#prev');await shot('right-back')
  assert.equal(await frame(),424)
  await p.locator('#speed').selectOption('0.25×');await p.keyboard.press('Escape')
  await seek(386);await click('#play')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>=412)
  await p.keyboard.press('Space');await wait()
  console.log('Paused',await frame())
  await shot('slow')
  await tab('lesson');await action('find')
  const b=await p.locator('#screenBox').boundingBox()
  await p.mouse.click(b.x+b.width*.652,b.y+b.height*.445)
  await wait()
  assert.match(await p.textContent('.note h3'),/找到了/)
  await shot('mark')
},{width:1440,height:960})
