// Exercise the standalone market entry without exposing the simulator internals.
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=process.env.REVIEW_DIR||fileURLToPath(new URL('review/taxi/',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:[
  '--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const problems=[]
async function run(){
  const page=await browser.newPage({viewport:{width:1032,height:610}})
  page.setDefaultTimeout(190000)
  await page.context().setOffline(true)
  page.on('pageerror',e=>{problems.push(e.message);console.error(e.message)})
  page.on('request',r=>{if(/^https?:/.test(r.url()))problems.push(r.url())})
  page.on('console',e=>{if(e.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY/.test(e.text()))problems.push(e.text().slice(0,170))})
  const key=k=>page.keyboard.press(k)
  const click=async id=>{
    const el=page.locator(id)
    await el.waitFor({state:'visible'})
    await el.evaluate(n=>n.click())
  }
  const shot=async name=>{
    await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'})
    console.log(name)
  }
  const text=id=>page.locator(id).textContent()
  const frame=async mode=>{
    await page.waitForFunction(mode=>document.getElementById('scene').dataset.camera===mode,mode)
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  }
  const entry=new URL(process.env.TAXI_FILE||'index.html',base).href
  if(process.env.GATE_SHOT){
    await page.addInitScript(()=>{
      localStorage.setItem('flightSim.settings',JSON.stringify({id:'circuit',stand:2,quality:1,audio:false}))
      localStorage.setItem('flightSim.fleet',JSON.stringify({model:'b748'}))
    })
    await page.goto(entry)
    await click('#boarding')
    await page.locator('#loading').waitFor({state:'hidden'})
    await frame('walk')
    assert.match(await text('#where'),/G03/)
    await shot('gate-03')
    await click('#worldWalk')
    await frame('world')
    await shot('gate-world')
    await click('#worldReturn')
    await frame('walk')
    assert.match(await text('#where'),/G03/)
    await key('e')
    await frame('walk')
    assert.match(await text('#walkAct'),/停止步行/)
    assert.deepEqual(problems,[])
    console.log('Offline Hong Kong 747 G03, world camera and boarding passed')
    return
  }
  await page.addInitScript(quality=>{
    localStorage.setItem('flightSim.settings',JSON.stringify({id:'circuitJP',stand:5,quality,audio:false,assist:true}))
    localStorage.setItem('flightSim.fleet',JSON.stringify({model:'a380'}))
  },process.env.HQ_SHOT?1:.75)
  await page.goto(entry)
  await shot('home')
  for(const [width,height] of [[390,844],[844,390],[320,640],[1032,610]]){
    await page.setViewportSize({width,height})
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.launch button:not([hidden])')].filter(b=>{
      const r=b.getBoundingClientRect()
      return r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1
    }).map(b=>b.id)),[])
    if(width===390)await shot('mobile')
  }
  await click('#home [data-page=plan]')
  assert.equal(await page.locator('#standChoice option').count(),6)
  assert.equal(await page.locator('#standChoice').inputValue(),'5')
  await shot('stands')
  await click('#plan .back')
  await click('#taxiStart')
  await page.locator('#loading').waitFor({state:'hidden'})
  await frame('cockpit')
  assert.equal(await text('#groundPhase'),'自由滑行')
  assert.equal(await text('#groundMode'),'PARK BRAKE')
  assert.match(await text('#groundData'),/34L/)
  await shot('taxi')
  await click('#speed')
  await key('k')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>parseInt(document.querySelector('#readout b').textContent)>=27)
  await page.keyboard.up('w')
  await page.waitForFunction(()=>parseInt(document.getElementById('groundSpeed').textContent.split(' ')[1])>=4)
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(()=>document.getElementById('steerAngle').textContent.includes('右'))
  await page.keyboard.up('ArrowRight')
  await key('i')
  await page.keyboard.down('Space')
  await page.waitForFunction(()=>document.getElementById('groundSpeed').textContent==='GS 0 kt')
  await page.waitForTimeout(500)
  await page.keyboard.up('Space')
  await key('k')
  await page.locator('#rewind').waitFor({state:'visible'})
  const recovery=await page.locator('#rewind').evaluate(n=>{
    n.click()
    return document.getElementById('groundPhase').textContent
  })
  assert.equal(recovery,'滑行回退')
  await page.waitForFunction(()=>document.getElementById('rewind').hidden||document.getElementById('groundPhase').textContent!=='滑行回退')
  assert.equal(await text('#groundMode'),'PARK BRAKE')
  if(process.env.HQ_SHOT)await page.setViewportSize({width:1392,height:826})
  await key('c')
  await frame('external')
  await shot('external')
  if(process.env.HQ_SHOT){
    await key('h')
    await shot('apron')
    await key('h')
  }
  await key('o')
  await frame('world')
  await shot('stands-world')
  await key('Escape')
  await frame('external')
  assert.equal(await text('#groundPhase'),'自由滑行')
  assert.equal(await text('#groundMode'),'PARK BRAKE')
  assert.deepEqual(problems,[])
  console.log('Offline A380 P6 taxi, tiller, braking, recovery and return passed')
}
try{await run()}finally{await browser.close()}
