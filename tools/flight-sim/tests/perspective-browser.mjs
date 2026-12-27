import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=process.env.REVIEW_DIR||fileURLToPath(new URL('review/perspective/',base))
await mkdir(dir,{recursive:true})
const browser=process.env.SIM_CDP?await chromium.connectOverCDP(process.env.SIM_CDP):
  await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const page=await browser.newPage({viewport:{width:1280,height:720},offline:true})
page.setDefaultTimeout(135000)
const issues=[]
page.on('pageerror',e=>{issues.push(e.message);console.error(e.message.slice(0,180))})
page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|CONTEXT_LOST/.test(m.text()))issues.push(m.text().slice(0,180))})
page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())})
const key=k=>page.keyboard.press(k)
const text=s=>page.locator(s).textContent()
const click=s=>page.locator(s).click()
const frame=async view=>{
  await page.waitForSelector('#scene[data-camera="'+view+'"]')
  if(view==='walk')await page.evaluate(()=>new Promise(resolve=>{
    const watch=new MutationObserver(()=>{watch.disconnect();requestAnimationFrame(()=>resolve())})
    watch.observe(document.querySelector('#scene'),{attributes:true,attributeFilter:['data-camera']})
  }))
}
const snap=async name=>{
  await page.screenshot({path:join(dir,name+'.png')})
  console.log(name,await page.locator('#app').getAttribute('data-perspective'))
}
const mode=async (target,view)=>{
  await frame(view)
  assert.equal(await page.locator('#app').getAttribute('data-perspective'),target)
  const id=view==='walk'?'#person':'#perspective'
  assert.equal(await text(id),target==='first'?'第一人称':'第三人称')
}
const noOverlap=async ids=>{
  const bad=await page.evaluate(ids=>{
    const el=id=>document.getElementById(id).getBoundingClientRect()
    return ids.flatMap((id,i)=>ids.slice(i+1).filter(other=>{
      const a=el(id),b=el(other)
      return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
    }).map(other=>id+' overlaps '+other))
  },ids)
  assert.deepEqual(bad,[],JSON.stringify(page.viewportSize())+' '+bad)
}
const sizes=[[390,844],[844,390],[768,1024],[1280,720]]
try{
  await page.addInitScript(()=>localStorage.setItem('flightSim.settings',JSON.stringify({quality:1,mobile:false,audio:false})))
  await page.goto(process.env.SIM_URL||new URL('index.html',base).href)
  if(!process.env.SKIP_GROUND){
    await click('nav [data-page=hangar]')
    await mode('third','external')
    await key('v')
    await mode('first','cockpit')
    await key('v')
    await mode('third','external')
    console.log('Hangar views passed')
    await click('nav [data-page=home]')
    await click('#terminalStart')
    await mode('first','walk')
    await snap('terminal-first')
    await key('v')
    await mode('third','walk')
    await snap('terminal-third')
    await key('o')
    await frame('world')
    await click('#worldPerspective')
    await mode('first','walk')
    assert.equal(await text('#where'),'落客平台')
    for(const place of ['gate','bridge','cabin','upper','apron']){
      await click('[data-place='+place+']')
      await mode('first','walk')
      if(place==='bridge')await snap(place+'-first')
      await key('v')
      await mode('third','walk')
      await snap(place+'-third')
      await click('#person')
      await mode('first','walk')
    }
    await click('[data-place=landing]')
    await key('v')
    await key('e')
    await page.waitForFunction(()=>document.querySelector('#where').textContent==='内楼梯')
    await key('e')
    await mode('third','walk')
    await snap('stairs-third')
    await key('v')
    await mode('first','walk')
    await snap('stairs-first')
    await click('#walkExit')
  }
  await click('#routeLink')
  await click('#accept')
  await click('#start')
  await mode('first','cockpit')
  await page.evaluate(()=>{for(let i=0;i<7;i++)document.getElementById('speed').click()})
  assert.equal(await text('#speed'),'128×')
  await page.waitForFunction(()=>['爬升','航路巡航'].includes(document.querySelector('#leg').textContent)&&
    parseInt(document.querySelector('#readout span:nth-child(3) b').textContent)>6000)
  console.log('Climb above 6000 ft, active trip')
  await key('j')
  await mode('first','walk')
  assert.match(await text('#cabinFlight'),/全程辅助/)
  assert.equal(await text('#speed'),'1×')
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await noOverlap(['walkTools','walkInfo','cabinFlight'])
  }
  await key('v')
  await mode('third','walk')
  await snap('route-cockpit-third')
  await key('o')
  await frame('world')
  await key('v')
  await mode('first','walk')
  await key('j')
  await mode('first','cockpit')
  assert.equal(await text('#tripPilot'),'手动接管')
  await key('Shift+v')
  assert.equal(await page.locator('#app').getAttribute('data-seat'),'wide')
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await noOverlap(['controls','actions'])
    if(width===390||width===844)await snap('controls-'+width)
  }
  await key('v')
  await mode('third','external')
  await key('v')
  await mode('first','cockpit')
  await snap('route-resumed')
  assert.deepEqual(issues,[])
  console.log('Managed climb, 1× handover, world view, cockpit, mobile bars and return passed')
}finally{
  await page.context().close()
  await browser.close()
}
