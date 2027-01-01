// Real offline UI. The two faults are deliberately injected: a transient
// hidden document during cabin loading, then one WEBGL_lose_context cycle.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url),env=process.env
const product=new URL(env.SIM_URL||'index.html',base)
assert.equal(product.protocol,'file:')
const dir=env.REVIEW_DIR||fileURLToPath(new URL('review/recovery/',base))
const viewport={width:844,height:390},errors=[],expected=[],shots=[]
const report={product:product.href,viewport,model:env.MODEL||'b748',quality:env.QUALITY||'0.75',
  weather:env.WEATHER||'day',pauseOnRestore:env.PAUSE_ON_RESTORE==='1',errors,expected,shots}
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport,hasTouch:true,offline:true,
  recordVideo:env.REVIEW_VIDEO==='1'?{dir,size:viewport}:undefined})
page.setDefaultTimeout(Number(env.FLIGHT_TIMEOUT||180000))
let injecting=false
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{
  const text=m.text().slice(0,350)
  if(/GL_INVALID|INVALID_(?:ENUM|VALUE|OPERATION)|OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/i.test(text))errors.push(text)
  else if(/CONTEXT_LOST|context (?:lost|restored)/i.test(text))(injecting?expected:errors).push(text)
  else if(m.type()==='error')errors.push(text)
})
const tap=selector=>page.locator(selector).tap()
async function station(id){
  const button=page.locator('#seats [data-seat="'+id+'"]')
  for(let i=0;i<10;i++){
    const dir=await button.evaluate(b=>{
      const r=b.getBoundingClientRect(),pane=b.parentElement.getBoundingClientRect()
      return r.left<pane.left-1?'Prev':r.right>pane.right+1?'Next':''
    })
    if(!dir)return button.tap()
    await tap('#seat'+dir)
  }
  assert.fail('Unreachable station '+id)
}
async function frame(seat){
  const n=await page.evaluate(()=>window.recovery.frames)
  await page.waitForFunction(([n,seat])=>{
    const el=id=>document.getElementById(id)
    return window.recovery.frames>n&&el('scene').dataset.camera==='cockpit'&&el('app').dataset.seat===seat&&
      !el('deckHits').inert&&!el('seats').inert&&el('overlay').hidden&&el('loading').hidden
  },[n,seat])
}
async function shot(name){
  const row=await page.evaluate(()=>{
    const el=id=>document.getElementById(id),gl=el('scene').getContext('webgl2')
    return {seat:el('app').dataset.seat,model:el('app').dataset.aircraft,frame:window.recovery.frames,
      ui:!el('app').classList.contains('clean')&&!!el('controls').offsetWidth&&!!el('seats').offsetWidth,
      buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],lost:gl.isContextLost(),error:gl.getError()}
  })
  shots.push({name,...row})
  console.log(name,row)
  assert.ok(row.ui&&row.model===report.model&&!row.lost&&!row.error)
  return page.screenshot({path:join(dir,name+'.png')})
}
try{
  await page.goto(product.href)
  await page.locator('#app:not([inert]):not([data-starting]) #home #start').waitFor()
  await tap('nav [data-page="settings"]')
  await page.selectOption('#quality',report.quality)
  await tap('nav [data-page="home"]')
  await tap('#home [data-page="plan"]')
  await page.selectOption('#planModel',report.model)
  await page.selectOption('#stage','takeoff')
  await page.selectOption('#weather',report.weather)
  await tap('#accept')
  await page.evaluate(()=>{
    window.recovery={frames:0,losses:0,restores:0}
    new MutationObserver(()=>window.recovery.frames++).observe(document.getElementById('scene'),
      {attributes:true,attributeFilter:['data-camera']})
  })
  await tap('#start')
  await frame('pilot')
  if(await page.locator('#groundMode').textContent()!=='PARK BRAKE')await page.keyboard.press('k')
  await page.waitForFunction(()=>document.getElementById('groundMode').textContent==='PARK BRAKE')
  await page.evaluate(()=>{
    const loading=document.getElementById('loading')
    const watcher=new MutationObserver(()=>{
      if(loading.hidden)return
      watcher.disconnect()
      const event=new Event('visibilitychange')
      const info=window.recovery.visibility={injected:true,trusted:event.isTrusted,loading:!loading.hidden}
      Object.defineProperty(document,'hidden',{configurable:true,value:true})
      try{document.dispatchEvent(event)}finally{delete document.hidden}
      info.deferred=!document.hidden&&document.getElementById('overlay').hidden
    })
    watcher.observe(loading,{attributes:true,attributeFilter:['hidden']})
  })
  await station('passenger')
  await page.waitForFunction(()=>window.recovery.visibility&&document.getElementById('loading').hidden)
  assert.deepEqual(await page.evaluate(()=>window.recovery.visibility),
    {injected:true,trusted:false,loading:true,deferred:true})
  assert.ok(await page.locator('#overlay:modal').isVisible(),'missing pause after cabin load')
  assert.ok(await page.locator('#servicePanel').evaluate(el=>!el.hidden&&el.inert))
  await shot('paused-after-load')
  await tap('#resume')
  await frame('passenger')
  await tap('#servicePanel [data-zone="2"]')
  assert.equal(await page.locator('[data-zone="2"]').getAttribute('aria-pressed'),'true')
  await frame('passenger')
  await shot('cabin')
  await station('pilot')
  await frame('pilot')
  if(report.weather==='night'){
    // Allocate the wet apron reflection, then detach its sampler before loss.
    await tap('#perspective')
    await page.waitForFunction(()=>document.getElementById('scene').dataset.camera==='external')
    await page.screenshot({path:join(dir,'external.png')})
    await tap('#perspective')
    await frame('pilot')
  }
  await shot('pilot-before')

  injecting=true
  await page.evaluate(pauseOnRestore=>{
    const scene=document.getElementById('scene'),hits=document.getElementById('deckHits'),r=window.recovery
    const gl=scene.getContext('webgl2'),ext=gl.getExtension('WEBGL_lose_context')
    if(!ext)throw Error('WEBGL_lose_context unavailable')
    scene.addEventListener('webglcontextlost',e=>{
      r.losses++
      r.lost={prevented:e.defaultPrevented,frame:r.frames,inert:hits.inert}
    })
    scene.addEventListener('webglcontextrestored',()=>{
      r.restores++
      const status=document.getElementById('graphicsStatus')
      r.restored={frame:r.frames,inert:hits.inert,status:!status.hidden&&status.textContent}
      // Deliberately cancel the live loop before its next RAF.
      if(pauseOnRestore)document.getElementById('pause').click()
    })
    window.restoreRecovery=()=>ext.restoreContext()
    r.injected='WEBGL_lose_context'
    ext.loseContext()
  },report.pauseOnRestore)
  await page.waitForFunction(()=>window.recovery.lost)
  const stopped=report.stopped=await page.evaluate(async()=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    const hits=document.getElementById('deckHits'),gl=document.getElementById('scene').getContext('webgl2')
    const r=window.recovery
    return {lost:gl.isContextLost(),prevented:r.lost.prevented,inert:r.lost.inert&&hits.inert,
      buttons:hits.querySelectorAll('button:not([hidden])').length,draws:r.frames-r.lost.frame}
  })
  assert.deepEqual(stopped,{lost:true,prevented:true,inert:true,buttons:0,draws:0})
  const status=page.locator('#graphicsStatus')
  assert.ok(await status.isVisible())
  assert.match(await status.innerText(),/等待恢复/)
  await page.screenshot({path:join(dir,'lost.png')})
  await page.evaluate(()=>window.restoreRecovery())
  await page.waitForFunction(()=>window.recovery.restored)
  if(report.pauseOnRestore){
    await page.locator('#overlay:modal').waitFor()
    await status.waitFor({state:'hidden'})
    assert.ok(await page.locator('#deckHits').evaluate(el=>el.inert))
    await page.screenshot({path:join(dir,'paused-restored.png')})
    await tap('#resume')
  }
  await frame('pilot')
  assert.match(await page.evaluate(()=>window.recovery.restored.status),/正在恢复/)
  assert.ok(await status.isHidden())
  injecting=false
  const png=await shot('pilot-restored')
  // Sample the presented image between the HUD bars. Preserve the full PNG.
  report.sceneVisible=await page.evaluate(async data=>{
    const image=new Image(),canvas=document.createElement('canvas')
    image.src='data:image/png;base64,'+data
    await image.decode()
    canvas.width=64
    canvas.height=32
    const ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0,64,32)
    const pixels=ctx.getImageData(16,10,32,12).data
    return pixels.some((v,i)=>Math.abs(v-pixels[i%4])>12)
  },png.toString('base64'))
  assert.ok(report.sceneVisible,'blank scene after restoring WebGL')
  await tap('#inspectDeck')
  await page.evaluate(()=>{
    const tip=document.getElementById('deckTip')
    new MutationObserver(()=>{
      if(!tip.hidden&&tip.innerText.includes('只读'))window.recovery.reading=tip.innerText
    }).observe(tip,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true})
  })
  await tap('#deckHits [data-control="screen:pfd"]:visible')
  assert.match(await page.evaluate(()=>window.recovery.reading||''),/只读/)
  await shot('inspection')
  await tap('#inspectDeck')
  await tap('#exit')
  await page.locator('#home #start').waitFor()
  const trace=await page.evaluate(()=>window.recovery)
  assert.ok(trace.losses===1&&trace.restores===1&&trace.restored.inert&&trace.frames>trace.restored.frame)
  assert.deepEqual(errors,[])
  report.complete=true
}catch(error){
  report.failure=error.stack
  await page.screenshot({path:join(dir,'failure.png')}).catch(()=>{})
  throw error
}finally{
  report.trace=await page.evaluate(()=>window.recovery).catch(()=>null)
  await page.context().close()
  await browser.close()
  report.accepted=!!report.complete&&!errors.length
  await writeFile(join(dir,'recovery.json'),JSON.stringify(report,null,2))
}
assert.deepEqual(errors,[])
console.log('Deferred pause, passenger controls, WebGL loss, recovery and PFD inspection passed')
