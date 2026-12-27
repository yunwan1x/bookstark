import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=process.env.REVIEW_DIR||fileURLToPath(new URL('review/terminal-ui',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage({viewport:{width:1112,height:660}})
  await page.context().setOffline(true)
  const errors=[]
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(m.text())){
    console.warn(m.text().slice(0,300));errors.push(m.text())
  }})
  page.setDefaultTimeout(150000)
  await page.goto(new URL(process.env.TERMINAL_FILE||'index.html',base).href)
  const click=async selector=>{
    const el=page.locator(selector)
    await el.waitFor({state:'visible'})
    await el.evaluate(node=>node.click())
  }
  const snap=async name=>{
    await page.screenshot({path:dir+'/'+name+'.png'})
    console.log(name,await page.locator('#where').textContent())
  }
  const check=async text=>assert.equal(await page.locator('#where').textContent(),text)
  // On software WebGL several animation frames may pass without drawing
  // while the previous GPU fence is pending. Wait for renderer.frame's
  // data-camera write and the next compositor cycle before capturing.
  const wait=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
    const canvas=document.querySelector('#scene')
    const observer=new MutationObserver(()=>{
      if(canvas.dataset.camera!=='walk')return
      observer.disconnect()
      clearTimeout(deadline)
      requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))
    })
    const deadline=setTimeout(()=>{observer.disconnect();reject(Error('No new walking frame'))},110000)
    observer.observe(canvas,{attributes:true,attributeFilter:['data-camera']})
  }))
  await click('nav [data-page="settings"]')
  await page.selectOption('#quality','0.75')
  await click('nav [data-page="home"]')
  await click('#terminalStart')
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.camera==='walk')
  await check('落客平台')
  await snap('start')
  await page.keyboard.press('m')
  await snap('directory')
  for(const [width,height] of [[390,844],[320,690],[844,390],[1112,660]]){
    await page.setViewportSize({width,height})
    assert.ok(await page.locator('#terminalGuide').evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1))
    if(width===390)await snap('phone')
  }
  await click('[data-stop="kiosk"]')
  await click('#jumpTo')
  await check('自助值机')
  await wait()
  await page.keyboard.press('e')
  assert.match(await page.locator('#terminalNotice').textContent(),/已领取登机牌/)
  await snap('ticket')
  await click('#terminalMap')
  await click('[data-stop="bag"]')
  await click('#walkTo')
  assert.match(await page.locator('#walkAct').textContent(),/停止步行/)
  await page.keyboard.press('e')
  assert.doesNotMatch(await page.locator('#walkAct').textContent(),/停止步行/)
  for(const [level,key,where] of [[1,'reclaim','行李提取 01'],[1,'cab','出租车问讯'],
    [1,'rank','出租车候车区'],[1,'bus','机场巴士站'],[0,'carpark','地下停车场'],[0,'rail','机场快线'],[2,'gate','登机口 G01']]){
    await click('#terminalMap')
    await click('[data-floor="'+level+'"]')
    await click('[data-stop="'+key+'"]')
    await click('#jumpTo')
    await wait()
    await check(where)
    if(key==='cab'){
      await page.keyboard.press('e')
      assert.match(await page.locator('#terminalNotice').textContent(),/已取号/)
      assert.match(await page.locator('#walkAct').textContent(),/出租车候车区/)
    }
    await snap(key)
  }
  await page.keyboard.press('m')
  await page.keyboard.press('Escape')
  assert.ok(!await page.locator('#terminalGuide').isVisible()&&!await page.locator('#overlay').isVisible())
  await click('#walkPause')
  await click('#resume')
  await click('#walkExit')
  await page.locator('#terminalStart').waitFor({state:'visible'})
  assert.deepEqual(errors,[])
  console.log('Offline standalone entry, map, mobile, receipt, routing, transfers, G01, resume and exit OK')
} finally {await browser.close()}
