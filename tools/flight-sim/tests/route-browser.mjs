// Smoke test the actual standalone entry, with the network disabled.
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const dir=resolve(process.env.REVIEW_DIR||'../../artifacts/flight-sim/review/airway')
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage({viewport:{width:1180,height:695}})
  page.setDefaultTimeout(290000)
  const errors=[]
  page.on('pageerror',e=>{console.log(e.stack?.slice(0,640));errors.push(e.message)})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  page.on('console',e=>{
    if(e.type()==='error'||/GL_INVALID|OUT_OF_MEMORY/.test(e.text())){
      errors.push(e.text().slice(0,440))
      console.warn(errors.at(-1))
    }
  })
  await page.context().setOffline(true)
  const shot=async name=>{
    await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'})
    console.log(name)
  }
  const click=async id=>{
    const button=page.locator('#'+id)
    await button.waitFor({state:'visible'})
    await button.evaluate(b=>b.click())
  }
  await page.goto(pathToFileURL(resolve('../../artifacts/flight-sim',process.env.ROUTE_FILE||'index.html')).href)
  await page.waitForFunction(()=>document.getElementById('stage').options.length>0&&!document.getElementById('app').inert)
  for(const [width,height] of [[390,844],[844,390],[1180,695]]){
    await page.setViewportSize({width,height})
    await shot('menu-'+width)
  }
  await click('routeLink')
  await page.waitForFunction(()=>document.getElementById('map').width>400)
  await page.waitForTimeout(950)
  assert.equal(await page.locator('#stage').inputValue(),'haneda')
  await shot('plan')
  await page.setViewportSize({width:390,height:844})
  const map=page.locator('#map')
  await map.waitFor({state:'visible'})
  assert.ok((await map.boundingBox()).height>=150)
  await page.waitForTimeout(450)
  const submit=await page.locator('#accept').boundingBox()
  assert.ok(submit.y>0&&submit.y+submit.height<=844)
  await shot('plan-mobile')
  await page.setViewportSize({width:1180,height:695})
  await page.locator('#accept').click()
  assert.match(await page.locator('.places').textContent(),/RJTT/)
  await page.locator('#start').click()
  console.log('Launching route from saved plan')
  await page.locator('#loading').waitFor({state:'hidden'})
  assert.deepEqual(errors,[])
  await page.waitForFunction(()=>document.getElementById('scene').dataset.camera==='cockpit')
  console.log('Flight deck ready')
  await shot('start')
  await click('routeToggle')
  await page.waitForFunction(()=>document.getElementById('routeMetrics').textContent.includes('km/h'))
  assert.equal(await page.locator('#tripPilot').textContent(),'手动接管')
  await page.waitForTimeout(1000)
  await shot('map')
  await click('routeToggle')
  await page.evaluate(()=>{for(let i=0;i<7;i++)document.getElementById('speed').click()})
  assert.equal(await page.locator('#speed').textContent(),'128×')
  await page.waitForFunction(()=>['爬升','航路巡航'].includes(document.getElementById('leg').textContent)
    &&parseInt(document.querySelector('#readout span:nth-child(3) b').textContent)>6000)
  await page.keyboard.press('c')
  await page.waitForFunction(()=>document.getElementById('scene').dataset.camera==='external')
  await shot('departure')
  await page.keyboard.press('x')
  await page.waitForFunction(()=>document.getElementById('speed').textContent==='1×')
  await shot('takeover')
  assert.equal(await page.locator('#tripPilot').textContent(),'恢复全程辅助')
  await click('tripPilot')
  await page.waitForFunction(()=>document.getElementById('tripPilot').textContent==='手动接管',null,{timeout:15000})
  await click('routeToggle')
  await page.waitForFunction(()=>document.getElementById('routeETA').textContent.includes('分'))
  assert.match(await page.locator('#routeTrack').textContent(),/°T \/ .*°T/)
  assert.match(await page.locator('#routeFuel').textContent(),/t/)
  const overlapping=await page.evaluate(()=>{
    const mode=document.getElementById('modeLine'),button=document.getElementById('routeToggle')
    const a=mode.getBoundingClientRect(),b=button.getBoundingClientRect()
    return !mode.hidden&&a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom
  })
  assert.ok(!overlapping,'Route toggle hides active autopilot modes')
  await shot('resumed')
  await page.keyboard.press('o')
  await page.locator('#worldPanel').waitFor({state:'visible'})
  await page.waitForFunction(()=>document.getElementById('scene').dataset.camera==='world')
  await shot('world')
  await page.keyboard.press('o')
  await page.locator('#worldPanel').waitFor({state:'hidden'})
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#routeToggle').getAttribute('aria-expanded'),'false')
  assert.equal(await page.locator('#overlay').isVisible(),false)
  assert.deepEqual(errors,[])
  console.log('Standalone VHHH to RJTT offline, takeoff, accelerated climb, manual takeover passed, route resumed and inspection returned')
}finally{await browser.close()}
