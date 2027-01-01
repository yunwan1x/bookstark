import {checkPause} from './pause-ui.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=process.env.REVIEW_DIR||fileURLToPath(new URL('review/boarding',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage({recordVideo:process.env.REVIEW_VIDEO==='1'?{dir,size:{width:1366,height:844}}:undefined})
  await page.context().setOffline(true)
  const errors=[]
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(m.text()))errors.push(m.text())})
  page.setDefaultTimeout(Number(process.env.FLIGHT_TIMEOUT||150000))
  await page.goto(new URL('index.html',base).href)
  await page.evaluate(()=>{
    window.walkFrames=0
    new MutationObserver(()=>window.walkFrames++)
      .observe(document.querySelector('#scene'),{attributes:true,attributeFilter:['data-camera']})
  })
  const click=async selector=>{
    const el=page.locator(selector)
    const all=page.locator('#walkMore')
    if(await el.evaluate(node=>!!node.closest('#walkRow'))&&await all.isVisible()&&
      await all.getAttribute('aria-expanded')==='false')await all.click()
    await el.click()
  }
  const snap=async(name,wait=false)=>{
    if(wait){
      const frame=await page.evaluate(()=>window.walkFrames)
      await page.waitForFunction(n=>window.walkFrames>n&&document.getElementById('scene').dataset.camera==='walk',frame)
      assert.ok(!await page.locator('#app').evaluate(el=>el.classList.contains('clean')))
    }
    await page.screenshot({path:dir+'/'+name+'.png'})
    console.log(name,await page.locator('#where').textContent())
  }
  for(const [width,height] of [[1366,768],[390,844],[320,690],[844,390]]){
    await page.setViewportSize({width,height})
    const bounds=await page.locator('.launch button').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()))
    for(const b of bounds)assert.ok(b.x>=0&&b.right<=width&&b.bottom<=height,JSON.stringify(b))
    await snap('home-'+width)
  }
  console.log('All launch controls fit on desktop, phone and landscape')
  if(!process.env.HOME_ONLY){
    await click('nav [data-page="settings"]')
    await page.selectOption('#quality','0.75')
    await click('nav [data-page="home"]')
    await page.locator('#boarding').click()
    await page.waitForFunction(()=>document.querySelector('#scene').dataset.camera==='walk')
    const check=async text=>assert.equal(await page.locator('#where').textContent(),text)
    await check('登机口 G01')
    await click('#followGuest')
    await check('廊桥跟拍')
    await snap('follow',true)
    await page.keyboard.press('e')
    await check('登机口 G01')
    await click('#walkPause')
    await page.locator('#resume').waitFor({state:'visible'})
    await checkPause(page,{walk:true})
    await snap('paused')
    await click('#resume')
    await check('登机口 G01')
    for(const [place,name] of [['bridge','登机廊桥'],['cabin','主客舱'],['entrance','航站楼入口'],['gate','登机口 G01']]){
      await click('[data-place="'+place+'"]')
      await check(name)
      await snap(place,true)
      await check(name)
    }
    await click('#reboard')
    assert.equal(await page.locator('#meters').textContent(),'已登机 0 / 7')
    await click('#walkAct')
    assert.match(await page.locator('#walkAct').textContent(),/停止步行/)
    await page.keyboard.press('e')
    await click('#walkExit')
    assert.ok(await page.locator('#boarding').isVisible())
    assert.deepEqual(errors,[])
    console.log('Offline 747 gate, follow camera, pause/resume, shortcuts, reboard, E, exit and zero external requests passed')
  }
  await page.close()
}finally{await browser.close()}
