// Fly the retail, offline build. Observe only the DOM and WebGL context.
// Unlike the fast review scenes there is no camera pose, clock override,
// scripted simulation state or hidden player UI in this recording.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const env=process.env,model=env.MODEL||'b748',weather=env.WEATHER||'night'
const phone=env.PHONE==='1',side=env.SIDE==='1',diagnostic=env.DIAGNOSE==='1'
const viewport={width:Number(env.WIDTH||(phone?390:960)),height:Number(env.HEIGHT||(phone?844:540))}
const dir=env.REVIEW_DIR||fileURLToPath(new URL('review/arrival-'+model+'-'+weather+'/',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport,hasTouch:phone,offline:true,
  recordVideo:env.REVIEW_VIDEO?{dir,size:viewport}:undefined})
page.setDefaultTimeout(Number(env.FLIGHT_TIMEOUT||240000))
const errors=[],shots=[],failures=[],report={model,weather,phone,side,viewport,errors,shots,failures,diagnostic}
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('console',msg=>{
  if(msg.type()==='error'||/GL_INVALID|OUT_OF_MEMORY|CONTEXT_LOST/.test(msg.text()))errors.push(msg.text().slice(0,400))
})
const press=id=>phone?page.locator(id).tap():page.locator(id).click()
const waitView=mode=>page.waitForFunction(name=>document.querySelector('#scene').dataset.camera===name,mode)
// A slow GPU can still show the flare while faster DOM feedback has moved
// on to rollout. Wait for a new submission, without pausing the simulation.
async function nextView(){
  const before=await page.evaluate(()=>window.arrivalSamples.frames.length)
  await page.waitForFunction(n=>window.arrivalSamples.frames.length>n,before)
}
const camera=async(count,mode)=>{
  for(let i=0;i<count;i++)await (phone?press('#camera'):page.keyboard.press('c'))
  await waitView(mode)
}
const shot=async name=>{
  const sample=await page.evaluate(()=>{
    const el=id=>document.getElementById(id)
    const fields=['arrival','phase','arrivalRange','readingA','readingB','groundPhase','groundData','groundMode',
      'advice','readout','camera','speed','exitTaxi','deckTip']
    return {t:Math.round(performance.now()),mode:el('scene').dataset.camera,clean:el('app').classList.contains('clean'),
      ...Object.fromEntries(fields.map(id=>[id,el(id).textContent.trim()])),
      visible:fields.filter(id=>el(id).getClientRects().length>0)}
  })
  shots.push({name,...sample})
  console.log(name,sample.t,sample.mode,sample.phase,sample.readingA,sample.readingB,sample.groundData,sample.readout)
  assert.equal(sample.clean,false)
  if(['approach','short-final','roll','taxi'].includes(name)&&sample.visible.includes('deckTip'))
    failures.push(name+' has unintended help over the scene')
  await page.screenshot({path:join(dir,name+'.png')})
  return sample
}
async function plan(model){
  await press('#home [data-page="plan"]')
  for(const [key,value] of Object.entries({planModel:model,stage:'final',lesson:'auto',weather})){
    await page.selectOption('#'+key,value)
    assert.equal(await page.locator('#'+key).inputValue(),value)
  }
  assert.match(await page.locator('.itinerary').textContent(),/RJTT[\s\S]*34L/)
  await press('#accept')
}
try{
  await page.goto(env.SIM_URL||new URL('index.html',base).href)
  if(env.QUALITY){
    await press('nav [data-page="settings"]')
    await page.selectOption('#quality',env.QUALITY)
    await press('nav [data-page="home"]')
  }
  await plan(model)
  await shot('home')
  await press('#start')
  await page.locator('#loading').waitFor({state:'hidden'})
  await waitView('cockpit')
  await page.locator('#landingCoach').waitFor({state:'visible'})
  await page.evaluate(()=>{
    // Timestamp the displayed controls separately from the submitted
    // scene. On a software GPU, several UI updates can share one frame.
    const el=id=>document.getElementById(id),scene=el('scene')
    const review=window.arrivalSamples={frames:[],hud:[],lost:false}
    scene.addEventListener('webglcontextlost',()=>review.lost=true)
    const now=()=>Math.round(performance.now())
    const observer=new MutationObserver(()=>{
      if(scene.dataset.camera)review.frames.push([now(),scene.dataset.camera])
    })
    observer.observe(scene,{attributes:true,attributeFilter:['data-camera']})
    new MutationObserver(()=>{
      const row=[now(),el('phase').textContent,el('readingA').textContent,el('readingB').textContent,
        el('readout').textContent,el('groundData').textContent,el('exitTaxi').textContent]
      const prev=review.hud.at(-1)
      if(!prev||row[0]-prev[0]>=240||prev[1]!==row[1]||prev[6]!==row[6])review.hud.push(row)
    }).observe(el('readout'),{childList:true})
  })
  const start=await shot('approach')
  assert.match(start.arrival,/RJTT\s+34L/)
  assert.equal(start.phase,'辅助着陆')
  assert.ok(start.visible.includes('advice')&&start.visible.includes('readingA'))
  const descend=h=>page.waitForFunction(limit=>Number(document.getElementById('readingA').textContent)<=limit||
    !document.getElementById('exitTaxi').hidden, h)
  await descend(315)
  await shot('short-final')
  // Use ordinary player controls. Allow time to change seats on slower
  // devices. The actual phase and altitude of each image are in the log.
  await descend(side?240:180)
  await camera(side?4:5,side?'side':'tail')
  await shot('near-final')
  await page.locator('#exitTaxi').waitFor({state:'visible'})
  await press('#exitTaxi')
  await page.waitForFunction(()=>document.getElementById('exitTaxi').textContent==='取消自动脱离')
  await nextView()
  const contact=await shot('roll')
  assert.ok(Number(contact.readingB)>0&&contact.visible.includes('exitTaxi'))
  if(side)await camera(1,'tail')
  else await camera(3,'external')
  await shot('brake')
  await press('#perspective')
  await waitView('cockpit')
  await shot('roll-deck')
  await press('#speed')
  await press('#speed')
  assert.equal(await page.locator('#speed').textContent(),'4×')
  await page.waitForFunction(()=>document.getElementById('groundMode').textContent.includes('TAXI')&&
    document.getElementById('groundData').textContent.includes('→ P'))
  await nextView()
  await shot('taxi')
  await camera(1,'external')
  // Haneda turns right onto the connector. Check heading and continued
  // guidance before returning to the captain's seat.
  await page.waitForFunction(()=>{
    const h=parseInt(document.querySelectorAll('#readout b')[3].textContent)
    return h>=46&&h<=95
  })
  await nextView()
  const link=await shot('exit')
  assert.match(link.groundData,/A\d+ → P\d+/)
  await press('#perspective')
  await waitView('cockpit')
  await shot('exit-deck')
  // Confirm the second turn to the parallel lane. A heading change alone
  // at the first turn does not mean the aft wheels have cleared the strip.
  await page.waitForFunction(()=>{
    const h=parseInt(document.querySelectorAll('#readout b')[3].textContent)
    return h>=150&&h<=174
  })
  const clear=await shot('parallel')
  assert.match(clear.groundData,/A\d+ → P\d+/)
  assert.match(clear.groundMode,/TAXI/)
  await press('#pause')
  await press('#quit')
  await page.locator('#start').waitFor({state:'visible'})
  if(env.CHECK_RESTART==='1'){
    const other=model==='b748'?'a380':'b748'
    await plan(other)
    // Read the actual first UI at the loading boundary. Waiting for a
    // fresh render first would miss stale guidance from the prior taxi.
    await page.evaluate(()=>{
      const el=id=>document.getElementById(id)
      const observer=new MutationObserver(()=>{
        if(!el('loading').hidden||el('app').dataset.page!=='flight')return
        window.restartGuidance={taxi:!el('departurePanel').hidden,trip:!el('journeyPanel').hidden,
          approach:!el('landingCoach').hidden,phase:el('phase').textContent,altitude:el('readingA').textContent,
          flaps:el('flaps').textContent,airbus:!el('a380Note').hidden}
        observer.disconnect()
      })
      observer.observe(el('loading'),{attributes:true,attributeFilter:['hidden']})
    })
    await press('#start')
    await page.waitForFunction(()=>window.restartGuidance)
    report.restart=await page.evaluate(()=>window.restartGuidance)
    await waitView('cockpit')
    const renewed=await shot('reopen-'+other)
    const g=report.restart
    assert.equal(g.airbus,other==='a380')
    if(g.taxi||g.trip||!g.approach||g.phase!=='辅助着陆'||!(Number(g.altitude)>500)||g.flaps!=='襟翼 30°')
      failures.push('Invalid opening guidance '+JSON.stringify(g))
    assert.equal(renewed.phase,'辅助着陆')
    assert.ok(!renewed.visible.includes('groundData'))
    await press('#pause')
    await press('#quit')
    await page.locator('#start').waitFor({state:'visible'})
  }
  report.complete=true
}finally{
  try{
    report.samples=await page.evaluate(()=>{
      const gl=document.querySelector('#scene').getContext('webgl2')
      if(!gl||!window.arrivalSamples)return null
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      return {...window.arrivalSamples,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        quality:document.querySelector('#quality').value,renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        error:gl.getError(),version:navigator.userAgent}
    })
    if(!report.complete)await page.screenshot({path:join(dir,'failure.png')})
  }finally{
    await writeFile(join(dir,'arrival.json'),JSON.stringify(report,null,2))
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
assert.equal(report.samples.lost,false)
assert.equal(report.samples.error,0)
assert.ok(report.samples.frames.length>3)
if(!diagnostic)assert.deepEqual(failures,[])
console.log(diagnostic?'Diagnostics only':'Offline approach, landing and exit passed',report.samples.frames.length,'scene submissions')
