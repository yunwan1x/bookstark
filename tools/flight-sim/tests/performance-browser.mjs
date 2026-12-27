// Replay a packaged build in an isolated, GPU-enabled Chromium session.
// SIM_CDP points at an existing browser. SIM_URL is resolved by that machine.
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const env=process.env,dir=resolve(env.REVIEW_DIR||'../../artifacts/flight-sim/performance')
const url=env.SIM_URL||pathToFileURL(resolve('../../artifacts/flight-sim/index.html')).href
const width=Number(env.WIDTH||1920),height=Number(env.HEIGHT||1080),deviceScaleFactor=Number(env.DPR||1)
const warmup=Number(env.WARMUP_MS||4000),duration=Number(env.SAMPLE_MS||12000)
const model=env.MODEL||'b748'
const cases=(env.CASES||'runway:cockpit,runway:external,cruise:external,cruise:cockpit,terminal:walk').split(',')
await mkdir(dir,{recursive:true})
const browser=env.SIM_CDP?await chromium.connectOverCDP(env.SIM_CDP):await chromium.launch({executablePath:env.CHROMIUM})
const context=await browser.newContext({viewport:{width,height},deviceScaleFactor,offline:true})
try{
  const page=await context.newPage()
  page.setDefaultTimeout(110000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message.slice(0,180))})
  page.on('console',e=>{if(e.type()==='error'||/GL_INVALID|OUT_OF_MEMORY|CONTEXT_LOST/.test(e.text()))errors.push(e.text().slice(0,300))})
  const click=id=>page.locator('#'+id).evaluate(e=>e.click())
  await page.goto(url)
  await page.waitForFunction(()=>document.querySelector('#stage').options.length&&!document.querySelector('#app').inert)
  let scenario
  for(const item of cases){
    const [stage,view]=item.split(':'),name=stage+'-'+view
    if(stage!==scenario){
      if(scenario)await click('exit')
      const plan=({runway:'takeoff',roll:'takeoff',terminal:'takeoff',walk:'takeoff',gate:'takeoff',journey:'haneda'})[stage]||stage
      await page.locator('[data-page=plan]').first().evaluate(e=>e.click())
      await page.locator('#stage').selectOption(plan)
      await page.locator('#planModel').selectOption(model)
      await page.locator('#weather').selectOption(env.WEATHER||'day')
      if(plan==='haneda')await page.locator('#routeStart').selectOption('auto')
      await click('accept')
      await click(({terminal:'terminalStart',walk:'terminalStart',gate:'boarding'})[stage]||'start')
      await page.waitForFunction(()=>document.querySelector('#scene').dataset.camera&&document.querySelector('#loading').hidden)
      if(stage==='journey'){
        await page.evaluate(()=>{for(let i=0;i<7;i++)document.querySelector('#speed').click()})
        await page.waitForFunction(()=>document.querySelector('#leg').textContent==='航路巡航')
        await click('speed')
        if(await page.locator('#speed').textContent()!=='1×')throw Error('Cruise speed mismatch')
      }
      scenario=stage
    }
    if(await page.locator('#scene').getAttribute('data-camera')!==view)
      await page.locator('[data-camera="'+view+'"]').first().evaluate(e=>e.click())
    await page.waitForFunction(v=>document.querySelector('#scene').dataset.camera===v,view)
    await page.waitForTimeout(warmup)
    if(stage==='walk')await page.screenshot({path:resolve(dir,name+'-start.png')})
    if(stage==='roll'||stage==='walk')await page.keyboard.down('w')
    const result=await page.evaluate(async duration=>{
      const canvas=document.querySelector('#scene'),gl=canvas.getContext('webgl2')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      const settings={viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,
        buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],quality:document.querySelector('#quality').value,
        antialias:gl.getContextAttributes().antialias,renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        visibility:document.visibilityState,camera:canvas.dataset.camera,version:navigator.userAgent}
      // The renderer sets data-camera after submitting a complete frame, including the deck pass.
      const read=id=>document.getElementById(id).textContent
      const hud=()=>settings.camera==='walk'
        ?{where:read('where'),progress:read('meters'),perspective:read('person')}
        :{instruments:read('readout'),leg:read('leg'),elapsed:read('elapsed'),speed:read('speed')}
      const start=hud()
      // Sample GPU completion at the two endpoints only. A fence on every
      // render could itself change the queuing and pacing being measured.
      const completed=()=>new Promise((resolve,reject)=>{
        const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0),t0=performance.now()
        if(!sync){reject(Error('GPU fence unavailable'));return}
        gl.flush()
        const poll=()=>{
          const result=gl.clientWaitSync(sync,0,0)
          if(result===gl.TIMEOUT_EXPIRED&&performance.now()-t0<5000){setTimeout(poll,1);return}
          gl.deleteSync(sync)
          if(result===gl.ALREADY_SIGNALED||result===gl.CONDITION_SATISFIED)resolve(performance.now())
          else reject(Error('GPU completion timeout'))
        }
        setTimeout(poll,1)
      })
      const checks=[]
      const frames=await new Promise((resolve,reject)=>{
        const stamps=[]
        const timer=setTimeout(()=>{observer.disconnect();reject(Error('No rendered frames'))},duration+15000)
        const observer=new MutationObserver(()=>{
          const t=performance.now()
          stamps.push(t)
          if(stamps.length===1)checks.push(completed().catch(()=>null))
          if(t-stamps[0]>=duration){
            checks.push(completed())
            observer.disconnect()
            clearTimeout(timer)
            resolve(stamps.map(v=>v-stamps[0]))
          }
        })
        observer.observe(canvas,{attributes:true,attributeFilter:['data-camera']})
      })
      const [first,last]=await Promise.all(checks)
      if(!first||last<=first)throw Error('Invalid GPU timestamps')
      const gpuFps=+((frames.length-1)*1000/(last-first)).toFixed(2)
      if(gl.isContextLost()||document.hidden||settings.camera!==canvas.dataset.camera)throw Error('Invalid sample')
      const sorted=frames.slice(1).map((v,i)=>v-frames[i]).sort((a,b)=>a-b)
      const fps=sorted.length*1000/frames.at(-1)
      const bins=Array.from({length:Math.floor(frames.at(-1)/1000)},(_,i)=>frames.filter(v=>v>i*1000&&v<=(i+1)*1000).length)
      const ms=q=>+sorted[Math.ceil(q*sorted.length)-1].toFixed(2)
      return {start,end:hud(),settings,stats:{fps:+fps.toFixed(2),gpuFps,p50:ms(.5),p95:ms(.95),p99:ms(.99),max:ms(1),
        over33ms:sorted.filter(v=>v>1000/30).length,frames:sorted.length,bins,min:Math.min(...bins)},frames}
    },duration)
    if(stage==='roll'||stage==='walk')await page.keyboard.up('w')
    console.log(name,result.settings.buffer.join('x'),JSON.stringify(result.stats))
    await writeFile(resolve(dir,name+'.json'),JSON.stringify({name,model,weather:env.WEATHER||'day',width,height,deviceScaleFactor,warmup,duration,...result,errors},null,2))
    await page.screenshot({path:resolve(dir,name+'.png')})
  }
  if(errors.length)throw Error(errors.slice(0,4).join('\n'))
} finally {
  await context.close()
  await browser.close()
}
