import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=process.env.REVIEW_DIR||fileURLToPath(new URL('review/orbit/',base))
await mkdir(dir,{recursive:true})
const mode=process.env.ORBIT_SCENE||'day'
const viewport={width:1280,height:760}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:[
  '--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const errors=[]
try{
  const page=await browser.newPage({viewport,hasTouch:true})
  await page.context().setOffline(true)
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(m.text())){
      console.log(m.text().slice(0,1400));errors.push(m.text().slice(0,300))
    }
  })
  const walk=mode==='walk',route=mode==='route'
  await page.addInitScript(({mode,route})=>{
    localStorage.setItem('flightSim.settings',JSON.stringify({id:route?'circuit':mode==='night'?'final':'takeoff',route,routeStart:'manual',quality:1,audio:false,mobile:false,weather:mode==='night'||mode==='sunset'?mode:'day'}))
    localStorage.setItem('flightSim.fleet',JSON.stringify({model:mode==='night'||route?'a380':'b748'}))
    document.addEventListener('DOMContentLoaded',()=>{
      window.framesDrawn=0
      new MutationObserver(()=>window.framesDrawn++).observe(document.querySelector('#scene'),{attributes:true,attributeFilter:['data-camera']})
    })
  },{mode,route})
  page.setDefaultTimeout(150000)
  await page.goto(new URL(process.env.WORLD_FILE||'index.html',base).href)
  const click=async sel=>{
    const el=page.locator(sel)
    await el.waitFor({state:'visible'})
    await el.evaluate(b=>b.click())
  }
  const read=s=>page.locator(s).textContent()
  const frame=async(action,v='world')=>{
    const count=await page.evaluate(()=>window.framesDrawn)
    await action()
    await page.waitForFunction(([v,n])=>document.querySelector('#scene').dataset.camera===v&&window.framesDrawn>n,[v,count])
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done())))
    assert.deepEqual(errors,[])
  }
  const shot=async name=>{
    await page.screenshot({path:dir+'/'+mode+'-'+name+'.png',animations:'disabled'})
    console.log(mode,name,await read('#worldCoord'),await read('#worldHeight'))
  }
  const preset=id=>frame(()=>click('[data-world="'+id+'"]'))
  const wheel=dy=>frame(()=>page.mouse.wheel(0,dy))
  const key=k=>page.keyboard.press(k)
  console.log(mode,'launch')
  await click(walk?'#terminalStart':'#start')
  await page.locator('#loading').waitFor({state:'hidden'})
  const initial=await read(walk?'#where':'#gear')
  await frame(()=>key('o'))
  await preset('earth')
  await shot('earth')
  assert.match(await read('#worldHeight'),/km$/)
  assert.ok(await page.isVisible('#scene[data-globe=true]'))
  if(mode==='day'){
    await page.mouse.move(625,380)
    await page.mouse.down()
    await frame(()=>page.mouse.move(328,414,{steps:9}))
    await page.mouse.up()
    await shot('turn')
    await frame(()=>page.mouse.dblclick(608,371))
    await shot('focus')
    await frame(()=>page.locator('#worldPlace').selectOption({label:'上海'}))
    await shot('shanghai')
    await wheel(-460)
    await shot('downtown')
    await wheel(-520)
    await wheel(-520)
    assert.equal(await page.isVisible('#worldResolution'),true)
    await preset('airport')
    await frame(()=>click('#worldNorth'))
    await page.mouse.move(640,360)
    await shot('north')
    for(const [name,d] of [['low',397],['transition',173],['coast',345],['regional',461],['country',475],['limb',514],['orbit',335]]){
      await wheel(d)
      await shot(name)
    }
    await preset('earth')
    await frame(()=>page.setViewportSize({width:390,height:844}))
    await shot('phone')
    await frame(()=>page.setViewportSize(viewport))
  }
  if(mode==='night'||mode==='sunset'){
    await frame(()=>page.locator('#worldPlace').selectOption({label:'东京'}))
    await shot('tokyo')
    await page.mouse.move(622,372)
    await wheel(518)
    await wheel(518)
    await shot('japan')
  }
  await preset('plane')
  assert.ok(!await page.isVisible('#scene[data-globe=true]'))
  await frame(()=>key('Escape'),walk?'walk':'cockpit')
  assert.equal(await read(walk?'#where':'#gear'),initial)
  assert.equal(await page.locator('#worldPanel').isVisible(),false)
  await shot('return')
  assert.deepEqual(errors,[])
  console.log('Offline scene, globe, and return passed')
}finally{await browser.close()}
