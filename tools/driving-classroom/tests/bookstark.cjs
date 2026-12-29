'use strict'
const {chromium}=require('playwright')
const path=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')

async function execute(){
  const origin=process.env.BOOKSTARK_TEST_ORIGIN,out=process.env.CLASSROOM_RESULTS
  assert.equal(new URL(origin).hostname,'127.0.0.1','this check must use the isolated fixture')
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-sandbox']})
  const context=await browser.newContext({viewport:{width:1440,height:960},hasTouch:true})
  const page=await context.newPage()
  const errors=[],resources=[]
  const shot=name=>page.screenshot({path:path.join(out,name+'.png'),fullPage:true})
  const url=origin+'/tools/run/9481'
  const event=process.env.LESSON_EVENT||'look'
  const times={look:168,turn:273}
  const start=times[event]
  const embedded=process.env.CLASSROOM_LIVE_ONLY!=='1'
  const logState=async(name)=>{
    const state=await f.locator('#movie').evaluate(v=>({
      src:v.currentSrc.startsWith('blob:')?'blob':v.currentSrc.split('/').pop(),
      size:[v.videoWidth,v.videoHeight],ready:v.readyState,error:v.error?.code,net:v.networkState,
      t:v.currentTime,span:v.duration,seeking:v.seeking,hidden:v.hidden,paused:v.paused,
      ranges:[...Array(v.seekable.length)].map((_,i)=>[v.seekable.start(i),v.seekable.end(i)]),
      i:document.querySelector('#scrub').value,view:document.querySelector('#angle').textContent,
      mode:document.querySelector('#mode').textContent
    }),undefined,{timeout:2000}).catch(()=>null)
    console.log(name,JSON.stringify(state))
  }
  const verifyFrame=async(index=start)=>{
    const movie=f.locator('#movie')
    if(embedded){
      await movie.waitFor({state:'visible',timeout:10000})
      await movie.evaluate(async v=>{if(v.seeking)await new Promise(resolve=>v.addEventListener('seeked',()=>resolve(),{once:true}))})
      await settled()
      await logState('verify')
      const info=await movie.evaluate(v=>({width:v.videoWidth,height:v.videoHeight,ready:v.readyState}))
      console.log('media',info)
      const first=Number(process.env.FILM_START??159)
      const wanted=(index-first)/30
      assert.ok(await movie.evaluate((v,at)=>v.seekable.length>0&&v.seekable.end(0)>v.currentTime&&Math.abs(v.currentTime-at)<.035,wanted))
      assert.equal(info.width,Number(process.env.FILM_WIDTH||1920));assert.ok(info.ready>=2)
    }else assert.equal(await f.locator('#mode').textContent(),'实时三维')
  }
  const f=page.frameLocator('#marketFrameHost iframe')
  page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message.slice(0,145))})
  page.on('response',r=>{
    if(r.url().startsWith(origin))resources.push([new URL(r.url()).pathname,r.status(),r.fromServiceWorker(),r.headers()['content-range']])
  })
  page.on('console',e=>{if(e.type()==='error')console.log('console',e.text().slice(0,185))})
  page.setDefaultTimeout(20000)
  await context.addCookies([{name:'lang',value:'zh',url:origin}])
  const open=async()=>{
    await f.locator('#screenBox').waitFor({state:'visible',timeout:45000})
    await f.locator('#loading').waitFor({state:'hidden',timeout:45000})
    await f.locator('#side h1').waitFor({state:'visible'})
  }
  const settled=()=>f.locator('#scrub').evaluate(()=>new Promise(done=>{
    requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))
  }))
  const click=async target=>{await f.locator(target).first().click();await settled()}
  try{
    const login=await context.request.post(origin+'/api/login',{data:{account:'admin',password:process.env.BOOKSTARK_TEST_PASSWORD}})
    assert.equal(login.status(),200)
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await open();await shot('installed')
    const checkMaterials=async()=>assert.equal(await f.locator('#recovery').isVisible(),false,'no missing media')
    await checkMaterials()
    assert.equal(await f.locator('#side h1').textContent(),'右侧倒车入库')
    await click('[data-do=find]')
    if(embedded)await verifyFrame(264)
    const b=await f.locator('#screenBox').boundingBox()
    await page.mouse.click(b.x+b.width*.652,b.y+b.height*.445)
    await f.getByText(/找到了/).first().waitFor()
    await click('[data-do=top]')
    await shot('webgl')
    assert.equal(await f.locator('#scrub').inputValue(),'264')
    await click('[data-do=return]')
    await click('[data-do=return]')
    await click('[data-tab=views]')
    await click('[data-view=film]')
    await click('[data-event='+event+']')
    await verifyFrame()
    assert.equal(+(await f.locator('#scrub').inputValue()),start)
    if(embedded)await f.locator('#movie').evaluate(v=>{
      window.flashes=[]
      const watch=new MutationObserver(entries=>{if(v.hidden||entries.some(e=>e.oldValue!==null))window.flashes.push(v.currentTime)})
      watch.observe(v,{attributes:true,attributeFilter:['hidden'],attributeOldValue:true})
      window.stopWatch=()=>watch.disconnect()
    })
    await click('#next')
    await page.keyboard.press('ArrowRight')
    await settled()
    assert.equal(+(await f.locator('#scrub').inputValue()),start+2)
    await verifyFrame(start+2)
    if(embedded)assert.deepEqual(await f.locator('#movie').evaluate(()=>{window.stopWatch();return window.flashes}),[])
    await shot('embedded')
    await page.setViewportSize({width:800,height:680})
    await click('[data-tab=lesson]')
    await click('[data-event=straight]')
    await click('[data-do=turn-center]')
    assert.equal(await f.locator('#scrub').inputValue(),'795')
    await click('#mute')
    assert.equal(await f.locator('#mute').getAttribute('aria-pressed'),'true')
    await click('#mute')
    await click('#cc')
    assert.equal(await f.locator('#cc').getAttribute('aria-pressed'),'false')
    await click('#cc')
    await shot('tablet')
    await click('[data-do=return]')
    await page.setViewportSize({width:390,height:844})
    await f.locator('[data-tab=compare]').tap()
    await f.locator('[data-do=single-2]').tap()
    await f.locator('[data-do=focus-blocks]').tap()
    await f.locator('[data-do=near-1]').tap()
    await shot('phone')
    await page.setViewportSize({width:844,height:390})
    await f.locator('[data-do=return]').tap()
    await shot('landscape')
    await page.setViewportSize({width:1440,height:960})
    await page.waitForFunction(()=>navigator.serviceWorker?.controller!=null,null,{timeout:15000}).catch(()=>{})
    console.log('worker',await page.evaluate(()=>!!navigator.serviceWorker?.controller))
    await context.setOffline(true)
    await click('[data-tab=views]')
    await click('[data-view=wheel]')
    await shot('offline')
    await page.reload({waitUntil:'domcontentloaded',timeout:25000})
    await open()
    await shot('reopened')
    const same=fs.readFileSync(path.join(out,'installed.png')).equals(fs.readFileSync(path.join(out,'reopened.png')))
    console.log('offline identical first screenshot',same)
    await checkMaterials()
    await click('[data-event='+event+']')
    await verifyFrame()
    await click('#play')
    await page.waitForTimeout(485)
    await click('#play')
    assert.ok(+(await f.locator('#scrub').inputValue())>start)
    await shot('offline-reload')
    await click('[data-do=find]')
    if(embedded)await verifyFrame(264)
    await shot('offline-find')
    // The authored mirror now stays in 1080p for the exercise. Request
    // the same camera manually to verify the separate offline GL path.
    await click('[data-tab=views]')
    await click('[data-view=right]')
    await shot('offline-reflection')
    assert.equal(await f.locator('#scrub').inputValue(),'264')
    assert.equal(await f.locator('#mode').textContent(),'实时三维')
    await checkMaterials()
    const changed=await f.locator('#world').evaluate(c=>({w:c.width,h:c.height,visible:!c.hidden}))
    console.log('restored 3D',changed)
    assert.ok(changed.visible&&changed.w>800)
    console.log('offline reopen ok')
    assert.deepEqual(errors,[])
  }catch(e){
    await logState('failure')
    await shot('failure').catch(()=>{})
    console.error('top',await page.locator('body').innerText().then(t=>t.slice(-310)).catch(()=>'unavailable'))
    throw e
  }finally{
    fs.writeFileSync(path.join(out,'installed.json'),JSON.stringify({resources,errors},null,2))
    await browser.close()
  }
}
execute().catch(e=>{console.error(e.message.slice(0,640));process.exitCode=1})
