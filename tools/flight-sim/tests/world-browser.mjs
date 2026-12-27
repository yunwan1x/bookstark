import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=process.env.REVIEW_DIR||fileURLToPath(new URL('review/world/',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:[
  '--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const issues=[]
async function run(id,mode){
  const viewport=process.env.WORLD_SMALL?{width:900,height:534}:{width:1280,height:760}
  const page=await browser.newPage({viewport,hasTouch:true})
  await page.context().setOffline(true)
  page.on('pageerror',e=>{console.error(e);issues.push(e.message)})
  page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())})
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(m.text())){
      console.log(m.text().slice(0,230));issues.push(m.text().slice(0,230))
    }
  })
  await page.addInitScript(({id,quality})=>{
    localStorage.setItem('flightSim.settings',JSON.stringify({id,quality,audio:false,mobile:false,weather:id==='final'?'night':'day'}))
    localStorage.setItem('flightSim.fleet',JSON.stringify({model:['final','circuitJP'].includes(id)?'a380':'b748'}))
    document.addEventListener('DOMContentLoaded',()=>{
      window.framesDrawn=0
      new MutationObserver(()=>window.framesDrawn++).observe(document.querySelector('#scene'),{attributes:true,attributeFilter:['data-camera']})
    })
  },{id,quality:Number(process.env.WORLD_QUALITY||1)})
  page.setDefaultTimeout(240000)
  const click=async s=>{
    const b=page.locator(s)
    await b.waitFor({state:'visible'})
    await b.evaluate(el=>el.click())
  }
  const key=k=>page.keyboard.press(k)
  const read=s=>page.locator(s).textContent()
  const frame=async(view,action)=>{
    const count=await page.evaluate(()=>window.framesDrawn)
    if(action)await action()
    await page.waitForFunction(([v,n])=>document.querySelector('#scene').dataset.camera===v&&window.framesDrawn>n,[view,count])
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done())))
  }
  const shot=async name=>{
    const png=await page.screenshot({path:dir+'/'+id+'-'+name+'.png',animations:'disabled'})
    if(name==='phone'||name==='return'){
      // A resized WebGL canvas can be empty even when all HUD checks pass.
      // Sample the visible scene between the toolbars, including the first
      // frame after switching back from the world camera.
      const visible=await page.evaluate(async data=>{
        const image=new Image()
        image.src='data:image/png;base64,'+data
        await image.decode()
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=32
        const ctx=canvas.getContext('2d')
        const {width:w,height:h}=image
        ctx.drawImage(image,.28*w,.35*h,.44*w,.30*h,0,0,32,32)
        const pixels=ctx.getImageData(0,0,32,32).data
        return pixels.some((v,i)=>Math.abs(v-pixels[i%4])>4)
      },png.toString('base64'))
      assert.ok(visible,id+' '+name+' scene is blank')
    }
    console.log(id,name,await read('#worldHeading'),await read('#worldHeight'))
  }
  await page.goto(new URL(process.env.WORLD_FILE||'index.html',base).href)
  const walk=mode==='terminalStart',original=walk?'walk':'cockpit'
  console.log(id,'loading',mode)
  await click('#'+mode)
  await page.locator('#loading').waitFor({state:'hidden'})
  if(walk)assert.equal(await read('#person'),'第一人称')
  else if(id==='city')await click('button[data-seat="wide"]')
  if(!process.env.WORLD_SMALL)await shot('start')
  const before=await read(walk?'#where':'#gear')
  await frame('world',()=>walk?click('#worldWalk'):key('o'))
  await shot(walk?'here':'open')
  assert.equal(await page.locator('#worldHere').isVisible(),walk)
  const brief=process.env.WORLD_BRIEF
  for(const name of brief?['airport']:['plane','airport','region']){
    await frame('world',()=>click('[data-world="'+name+'"]'))
    await shot(name)
  }
  await frame('world',()=>click('#worldNorth'))
  assert.equal(await read('#worldHeading'),'000°')
  await shot('north')
  if(!brief){
    const tile=await page.locator('#worldMap').boundingBox()
    const tokyo=id==='final'||id==='circuitJP'
    await frame('world',()=>page.locator('#worldMap').click({position:{x:tile.width*(tokyo?.6:.34),y:tile.height*(tokyo?.71:.4)}}))
    console.log(id,'locator moved the camera')
    await page.mouse.move(610,395)
    await frame('world',()=>page.mouse.wheel(0,-380))
    console.log(id,'wheel zoom')
    const h=await read('#worldHeight')
    await page.keyboard.down('e')
    await frame('world')
    await page.keyboard.up('e')
    assert.notEqual(await read('#worldHeight'),h)
    console.log(id,'elevator keys')
  }
  await key('g')
  await key('c')
  await key('m')
  assert.equal(await page.locator('#terminalGuide').evaluate(el=>el.open),false)
  await key('h')
  assert.equal(await page.locator('#worldBar').isVisible(),false)
  await key('h')
  await frame('world',()=>click('[data-world="airport"]'))
  await frame('world',()=>page.setViewportSize({width:390,height:844}))
  await shot('phone')
  for(const width of brief?[390]:[390,320,844]){
    await page.setViewportSize({width,height:width>500?390:690})
    assert.deepEqual(await page.evaluate(()=>['worldBar','worldChart','worldExit','worldTools'].flatMap(id=>{
      const el=document.getElementById(id),r=el.getBoundingClientRect()
      const bad=r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1||el.scrollWidth>el.clientWidth+1
      return bad?[[id,r.left,r.top,r.right,r.bottom,el.scrollWidth,el.clientWidth]]:[]
    })),[],'world controls fit at '+width)
  }
  if(!brief)await page.setViewportSize(viewport)
  await frame(original,()=>key('Escape'))
  assert.equal(await read(walk?'#where':'#gear'),before)
  assert.equal(await page.locator('#worldPanel').isVisible(),false)
  if(walk&&!brief){
    await key('m')
    await click('[data-stop="gate"]')
    await click('#jumpTo')
    await frame('walk')
    await frame('world',()=>key('o'))
    await shot('gate')
    await frame('walk',()=>click('#worldReturn'))
    assert.match(await read('#where'),/登机口/)
    await key('e')
    await frame('walk')
    assert.match(await read('#walkAct'),/停止步行/)
    await frame('world',()=>key('o'))
    await frame('walk',()=>key('o'))
    assert.match(await read('#walkAct'),/停止步行/)
    await key('e')
  }else if(!walk&&!brief){
    if(id==='city')assert.equal(await page.locator('#app').getAttribute('data-seat'),'wide')
    await frame('world',()=>click('#worldFlight'))
    await key('p')
    await click('#resume')
    await frame('cockpit')
  }
  await shot('return')
  await click(walk?'#walkExit':'#exit')
  await page.locator('#start').waitFor({state:'visible'})
  await page.close()
}
try{
  for(const scenario of (process.env.WORLD_CASES||'circuit,city,final').split(','))
    await run(scenario,scenario.startsWith('circuit')?'terminalStart':'start')
  assert.deepEqual(issues,[])
  console.log('World view offline presets, resize, return and state isolation passed')
}finally{await browser.close()}
