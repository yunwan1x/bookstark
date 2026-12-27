// Drive the standalone offline build through the same controls as a pilot.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=process.env.REVIEW_DIR||fileURLToPath(new URL('review/cabin-walk/',base))
const models=process.env.CABIN_MODEL?[process.env.CABIN_MODEL]:['b748','a380']
const url=process.env.SIM_URL||new URL('index.html',base).href
assert.ok(models.every(m=>['b748','a380'].includes(m)))
await mkdir(dir,{recursive:true})
const browser=process.env.SIM_CDP?await chromium.connectOverCDP(process.env.SIM_CDP):await chromium.launch({executablePath:process.env.CHROMIUM,args:[
  '--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
async function run(page,model){
  page.setDefaultTimeout(180000)
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message.slice(0,250)))
  page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())})
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY|CONTEXT_LOST/.test(m.text()))issues.push(m.text().slice(0,250))
  })
  await page.addInitScript(model=>{
    localStorage.setItem('flightSim.settings',JSON.stringify({id:'cruise',quality:1,mobile:false,audio:false}))
    localStorage.setItem('flightSim.fleet',JSON.stringify({model}))
    document.addEventListener('DOMContentLoaded',()=>{
      window.drawn=0
      new MutationObserver(()=>window.drawn++).observe(document.querySelector('#scene'),{attributes:true,attributeFilter:['data-camera']})
    })
  },model)
  const click=s=>page.locator(s).click()
  const key=k=>page.keyboard.press(k)
  const text=s=>page.locator(s).textContent()
  const visible=s=>page.locator(s).waitFor({state:'visible'})
  const frame=async view=>{
    // Walking, including perspective changes, can reuse the same camera name.
    const last=await page.evaluate(()=>window.drawn)
    await page.waitForFunction(({view,last})=>window.drawn>last&&document.querySelector('#scene').dataset.camera===view,{view,last})
  }
  const snap=async name=>{
    const png=await page.screenshot({path:join(dir,model+'-'+name+'.png'),animations:'disabled'})
    // A healthy HUD can overlay a blank frame after the world camera exits.
    const painted=await page.evaluate(async data=>{
      const image=new Image()
      image.src='data:image/png;base64,'+data
      await image.decode()
      const sample=document.createElement('canvas')
      sample.width=sample.height=40
      const ctx=sample.getContext('2d')
      ctx.drawImage(image,image.width*.25,image.height*.33,image.width*.5,image.height*.34,0,0,40,40)
      const pixels=ctx.getImageData(0,0,40,40).data
      return pixels.some((v,i)=>Math.abs(v-pixels[i%4])>8)
    },png.toString('base64'))
    assert.ok(painted,name+' has a blank scene')
    console.log(model,name)
  }
  const onboard=async()=>{
    await visible('#app.onboard #cabinFlight')
    await frame('walk')
    assert.equal(await text('#person'),'第一人称')
    assert.match(await text('#where'),/舱|内楼梯/)
    for(const s of ['#terminalMap','[data-place=stairs]','[data-place=apron]','[data-place=hall]','[data-place=gate]']){
      const button=page.locator(s)
      assert.ok(!await button.isVisible()||await button.isDisabled(),s+' should be unavailable in flight')
    }
  }
  const back=async()=>{
    await frame('cockpit')
    assert.equal(await page.locator('#app.onboard').count(),0)
    assert.equal(await page.locator('#walkPanel').isVisible(),false)
    assert.equal(await text('#speed'),'1×')
    assert.equal(await text('#gear'),'轮 ↑')
    await visible('#leave')
  }

  await page.goto(url)
  await click('#start')
  await frame('cockpit')
  await visible('#leave')
  assert.match(await text('#readout'),/ALT\s*32\d{3} ft/)
  const throttle=()=>page.locator('#readout b').first().evaluate(b=>parseInt(b.textContent))
  const power=await throttle()
  await key('v')
  await frame('external')
  for(const view of ['wing','engine','side','tail','terminal','cockpit']){
    await key('c')
    await frame(view)
  }
  await click('#perspective')
  await frame('external')
  await click('#perspective')
  await frame('cockpit')
  await click('button[data-seat=passenger]')
  await visible('#servicePanel')
  await click('button[data-seat=pilot]')
  await click('#leave')
  await onboard()
  assert.equal(await text('#where'),'驾驶舱')
  // At .005 radians per pixel, a 628 px drag turns almost exactly 180°.
  // Reverse the same drag so a straight walk must clear both door jambs.
  const turn=async(from,to)=>{
    await page.mouse.move(from,330)
    await page.mouse.down()
    await page.mouse.move(to,330,{steps:5})
    await page.mouse.up()
    await frame('walk')
  }
  await turn(266,894)
  await snap('cockpit-windscreen')
  await turn(894,266)
  await snap('cockpit-door')
  await page.keyboard.down('w')
  try{
    await page.waitForFunction(()=>document.querySelector('#where').textContent.startsWith('上层'),null,{timeout:30000})
  }finally{await page.keyboard.up('w')}
  await frame('walk')
  await snap('through-door')
  await click('#walkCabin')
  await page.waitForFunction(()=>document.querySelector('#where').textContent==='内楼梯')
  await frame('walk')
  await snap('walk-downstairs')
  await page.waitForFunction(()=>document.querySelector('#where').textContent==='主客舱'&&
    !document.querySelector('#walkAct').textContent.includes('停止步行'))
  await frame('walk')
  await click('[data-place=cabin]')
  await frame('walk')
  assert.equal(await text('#where'),'主客舱')
  const before=await text('#cabinFlight')
  assert.match(before.replaceAll(',',''),/32\d{3}\s*ft/i)
  await snap('cabin-first')
  await key('v')
  await frame('walk')
  assert.equal(await text('#person'),'第三人称')
  await snap('cabin-third')
  await key('c')
  assert.equal(await text('#person'),'第一人称')
  await click('#person')
  assert.equal(await text('#person'),'第三人称')
  await key('m')
  assert.equal(await page.locator('#terminalGuide').evaluate(el=>el.open),false)
  await key('g')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>parseInt(document.querySelector('#meters').textContent.match(/\d+/)?.[0])>=3)
  await page.keyboard.up('w')
  await page.waitForFunction(old=>document.querySelector('#cabinFlight').textContent!==old,before)
  const distance=await text('#meters')
  await key('p')
  await visible('#walkHelp')
  await click('#resume')
  await frame('walk')
  await key('o')
  // The world view only redraws when dirty. Its first frame may already be ready.
  await visible('#scene[data-camera=world]')
  const height=parseInt((await text('#worldHeight')).replaceAll(',',''))
  assert.ok(height>9500&&height<11000,'The world camera must follow the airborne walker')
  await snap('cabin-world')
  await key('Escape')
  await frame('walk')
  assert.equal(await text('#person'),'第三人称')
  assert.equal(await text('#meters'),distance)

  // Crossing a mode boundary with W held must not move the throttle.
  await page.keyboard.down('w')
  await frame('walk')
  await key('j')
  await back()
  await frame('cockpit')
  await page.keyboard.up('w')
  assert.ok(Math.abs(await throttle()-power)<4,'Walk controls leaked into flight')
  await key('j')
  await onboard()
  await click('[data-place=upper]')
  await frame('walk')
  assert.match(await text('#where'),/上层/)
  assert.equal(await page.locator('#notice').isVisible(),false)
  await snap('cabin-upper')
  await key('e')
  await page.waitForFunction(()=>/返回驾驶位/.test(document.querySelector('#walkAct').textContent))
  await key('e')
  await back()
  await key('j')
  await onboard()
  await click('#returnSeat')
  await back()
  await snap('cabin-return')
  await click('#exit')
  await visible('#start')
  const flights=await page.evaluate(()=>JSON.parse(localStorage.getItem('flightSim.history')))
  assert.equal(flights.length,1)
  assert.ok(flights[0].seconds>0&&Number(flights[0].distance)>0)
  const {track}=flights[0]
  assert.equal(track.model,model)
  // Recorder samples at least once a second during this short cruise.
  for(let i=1;i<track.points.length;i++){
    const dt=track.points[i][0]-track.points[i-1][0]
    assert.ok(dt>0&&dt<=120,'Flight record interrupted during cabin walk')
  }
  assert.deepEqual(issues,[])
  console.log(model,'Offline cruise, cabin movement, perspectives, world view and cockpit return passed')
}
try{
  for(const model of models){
    const page=await browser.newPage({viewport:{width:1160,height:660},offline:true})
    try{await run(page,model)}
    finally{await page.context().close()}
  }
}finally{await browser.close()}
