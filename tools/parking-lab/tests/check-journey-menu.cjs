// Optional touchscreen check against the built game. Pass its URL as argv[2].
const assert=require('node:assert/strict')

async function checkMenu(page){
  const tap=async selector=>{
    const el=page.locator(selector)
    await el.waitFor({state:'visible'})
    const {x,y,width,height}=await el.boundingBox()
    await page.touchscreen.tap(x+width/2,y+height/2)
  }
  const check=async selector=>{
    const results=await page.locator(selector).evaluateAll(buttons=>buttons.flatMap(button=>{
      const r=button.getBoundingClientRect()
      if(!r.width||!r.height)return []
      const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return [{label:button.textContent,blockedBy:button.contains(top)?null:top?.id||'outside'}]
    }))
    assert.ok(results.length>0,selector)
    assert.deepEqual(results.filter(r=>r.blockedBy),[])
  }
  await page.locator('#freeRoute').waitFor({state:'visible'})
  await tap('#moreToggle')
  await page.locator('#moreMenu').waitFor({state:'visible'})
  await check('#toolTabs button')
  for(const tab of ['aids','main']){
    await tap('[data-tools='+tab+']')
    assert.equal(await page.locator('[data-tools='+tab+']').getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('#freeMap').getAttribute('open'),null)
  }
  await page.keyboard.press('Escape')
  await tap('#viewToggle')
  await page.locator('#viewMenu').waitFor({state:'visible'})
  await check('#views button')
  await page.keyboard.press('Escape')
  console.log('Free drive route, tool tabs and camera controls passed at',page.viewportSize())
}
async function checkRoutes(page){
  const map=page.locator('#freeMap'),bus=page.locator('#coachPanel')
  const garage=map.locator('[data-key=base]'),handover=map.locator('[data-coach]')
  const open=async()=>{
    await page.keyboard.press('m')
    await map.waitFor({state:'visible'})
  }
  const start=async index=>{
    const button=map.locator('#freeTrips button').nth(index)
    await button.tap()
    const keys=await button.getAttribute('data-trip')
    await map.locator('[data-go]').tap()
    await map.waitFor({state:'hidden'})
    return keys
  }
  const change=async coach=>{
    const label=await handover.textContent()
    assert.ok(label.includes(coach?'Shift+B':'J'))
    await page.keyboard.press(coach?'Shift+b':'j')
    await map.waitFor({state:'hidden'})
    console.log(label,await page.locator('#notice').textContent(),await bus.locator('[data-door]').evaluateAll(list=>list.map(b=>[b.ariaPressed,b.dataset.moving])))
    await bus.waitFor({state:coach?'visible':'hidden'})
    console.log('coach panel visible',coach)
  }
  const checkInterlock=async()=>{
    await page.keyboard.press('m')
    await map.waitFor({state:'hidden'})
    if(!await bus.locator('[data-door][aria-pressed=true]').count())await page.keyboard.press('k')
    await page.locator('#coachPanel[data-locked]').waitFor({state:'visible'})
    await bus.locator('span').waitFor({state:'visible'})
    await open()
    assert.match(await handover.textContent(),/上下客|关前门|关中门|关闭前门|关闭中门/)
    await page.keyboard.press('j')
    await map.waitFor({state:'hidden'})
    assert.equal(await bus.isVisible(),true)
    await bus.locator('span').filter({hasText:/上下客/}).waitFor({state:'hidden'})
    for(const [door,key] of [['front','k'],['middle','l']]){
      if(await bus.locator('[data-door='+door+']').getAttribute('aria-pressed')==='true')await page.keyboard.press(key)
    }
    await page.locator('#coachPanel[data-locked]').waitFor({state:'hidden'})
    await open()
    console.log('Blocked handback until doors closed')
  }
  const check=async(coach,planned)=>{
    await open()
    const trips=await map.locator('#freeTrips [aria-pressed=true]').evaluateAll(list=>list.map(b=>b.dataset.trip))
    assert.equal(await garage.isDisabled(),coach)
    assert.equal(await bus.isVisible(),coach)
    assert.deepEqual(trips,planned?[planned]:[])
    console.log('Route',trips,'garage unavailable',coach)
  }
  await open()
  const personal=await start(0)
  await check(false,personal)
  await change(true)
  await check(true)
  const duty=await start(1)
  await check(true,duty)
  await checkInterlock()
  await change(false)
  await check(false,personal)
  await change(true)
  await check(true,duty)
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Network.setCacheDisabled',{cacheDisabled:true})
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('#loading').waitFor({state:'hidden',timeout:150000})
  await check(false,personal)
  await page.keyboard.press('m')
  console.log('Touch navigation, map handover shortcuts and forced reload passed')
}
module.exports=checkMenu
module.exports.checkRoutes=checkRoutes
if(require.main===module)(async()=>{
  const {chromium}=require('playwright-core')
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH})
  try{
    const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true})
    const url=new URL(process.argv[2])
    url.hash='free'
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.locator('#loading').waitFor({state:'hidden',timeout:150000})
    await checkRoutes(page)
    await checkMenu(page)
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
