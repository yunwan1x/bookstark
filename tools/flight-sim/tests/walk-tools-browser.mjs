import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const read=file=>readFile(new URL('../'+file,import.meta.url),'utf8')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
try{
  const p=await browser.newPage({hasTouch:true})
  p.setDefaultTimeout(4000)
  await p.context().setOffline(true)
  const errors=[]
  p.on('pageerror',error=>errors.push(error.message))
  const html=await read('index.html'),css=await read('style.css')
  await p.setContent('<style>'+css+'</style><main id="app" class="walking" data-page="flight"><section id="flight">'+
    html.slice(html.indexOf('<section id="walkPanel"'),html.indexOf('<section id="worldPanel"'))+'</section></main>')
  await p.addScriptTag({content:(await read('src/ui/walk-tools.js')).replace('export function','function')})
  await p.evaluate(()=>{
    const $=id=>document.getElementById(id)
    $('walkPanel').hidden=$('terminalMap').hidden=$('followGuest').hidden=$('reboard').hidden=false
    $('where').textContent='上层商务舱'
    $('meters').textContent='驾驶舱 48 m'
    window.tools=walkTools($)
  })
  const toggle=p.locator('#walkMore')
  for(const [width,height] of [[320,568],[390,844],[844,390],[576,324],[741,410],[1024,768],[1280,720],[1440,900],[1920,1080]]){
    await p.setViewportSize({width,height})
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const layout=await p.evaluate(()=>{
      const bar=document.querySelector('#walkTools').getBoundingClientRect()
      const info=document.querySelector('#walkInfo').getBoundingClientRect()
      return {fits:bar.bottom<=info.top||bar.right<=info.left,overflow:walkChoices.scrollWidth>walkChoices.clientWidth}
    })
    assert.ok(layout.fits)
    assert.equal(await toggle.isVisible(),layout.overflow)
    if(!layout.overflow)continue
    await p.evaluate(()=>tools.location('cabin'))
    await toggle.tap()
    assert.ok(await p.locator('[data-place=cabin][aria-current=location]').isVisible())
    await p.evaluate(()=>tools.location('upper'))
    assert.equal(await p.locator('[aria-current=location]').count(),1)
    assert.equal(await toggle.getAttribute('aria-expanded'),'true')
    assert.ok(await p.evaluate(()=>walkChoices.scrollWidth<=walkChoices.clientWidth&&
      document.querySelector('#walkTools').getBoundingClientRect().bottom<=innerHeight))
    await p.locator('[data-place=captain]').tap()
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    console.log(width,height,'touch selection OK')
  }
  await p.setViewportSize({width:320,height:568})
  await p.evaluate(()=>{
    app.classList.add('onboard')
    terminalMap.hidden=followGuest.hidden=reboard.hidden=true
    returnSeat.hidden=walkCabin.hidden=false
    tools.reset()
  })
  await toggle.tap()
  assert.deepEqual(await p.locator('[data-place]:visible').evaluateAll(els=>els.map(e=>e.dataset.place)),['cabin','first','landing','upper'])
  await p.touchscreen.tap(220,520)
  assert.equal(await toggle.getAttribute('aria-expanded'),'false')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
