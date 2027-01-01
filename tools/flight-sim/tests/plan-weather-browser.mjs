// Offline, no flight or WebGL startup. Exercise the real chart, ranges and
// scrollport, including a chart click that leaves neither range focused.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const {CHROMIUM,REVIEW_DIR,REVIEW_VIDEO,PHONE,SIM_URL}=process.env
const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const out=REVIEW_DIR||fileURLToPath(new URL('review/plan-weather/',base))
const browser=await chromium.launch({executablePath:CHROMIUM,args:['--no-sandbox']})
const errors=[]
async function check(phone){
  const dir=resolve(out,phone?'touch':'mouse')
  await mkdir(dir,{recursive:true})
  const page=await browser.newPage({hasTouch:phone,offline:true,viewport:{width:568,height:320},
    recordVideo:REVIEW_VIDEO==='1'?{dir,size:{width:568,height:568}}:undefined})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  const settle=()=>page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  })
  const records=[]
  async function inspect(name){
    await settle()
    const state=await page.evaluate(()=>{
      const el=id=>document.getElementById(id),rect=n=>n.getBoundingClientRect()
      const list=el('fieldAtmosphere').parentElement,box=rect(list)
      const controls=['weather','qnh','isaOffset']
      if(innerWidth===320)controls.push('wind','crosswind')
      const nodes=controls.flatMap(id=>[el(id).labels[0],el(id)])
      nodes.push(el('fieldConditions'),...document.querySelectorAll('#fieldConditions b'))
      const clipped=nodes.filter(n=>{
        const b=rect(n)
        return !b.height||b.top<box.top||b.bottom>box.bottom||b.left<box.left||b.right>box.right||
          !n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
      }).map(n=>n.id||n.htmlFor)
      const submit=rect(el('accept'))
      const values=['fieldTemp','fieldPA','fieldDA'].map(id=>el(id).textContent)
      return {clipped,values,focus:document.activeElement.id,scroll:list.scrollTop,
        room:[rect(nodes[0]).top-box.top,box.bottom-rect(el('fieldConditions')).bottom],
        confirm:submit.top>=box.bottom&&submit.bottom<=innerHeight&&
          el('accept').contains(document.elementFromPoint(submit.x+submit.width/2,submit.y+submit.height/2))}
    })
    records.push({name,...state})
    await page.screenshot({path:resolve(dir,name+'.png')})
    if(state.clipped.length||!state.confirm)errors.push({phone,name,...state})
    return state
  }
  try{
    await page.goto(SIM_URL||new URL('index.html',base).href)
    await page.waitForFunction(()=>!document.getElementById('app').inert&&document.getElementById('stage').options.length)
    const route=page.locator('#routeLink'),map=page.locator('#map')
    if(phone)await route.tap()
    else await route.click()
    await map.waitFor({state:'visible'})
    await page.locator('#weather').focus()
    await page.keyboard.press('Tab')
    const pressure=await inspect('pressure')
    assert.equal(pressure.focus,'qnh')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowRight')
    const adjusted=await inspect('temperature')
    assert.equal(adjusted.focus,'isaOffset')
    adjusted.values.forEach((v,i)=>assert.notEqual(v,pressure.values[i]))
    const offsets=new Map()
    for(const [name,width,height] of [['upright',320,568],['short',480,320],['return',320,568],['again',480,320]]){
      const b=await map.boundingBox(),k=b.height<170?.7:1
      for(const y of [84,33]){
        const x=b.x+b.width-38*k,cy=b.y+y*k-(k<1?6:0)
        assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,cy]),'map')
        if(phone)await page.touchscreen.tap(x,cy)
        else await page.mouse.click(x,cy)
        await settle()
      }
      const focus=await page.evaluate(()=>document.activeElement.id)
      await page.setViewportSize({width,height})
      const observed=await inspect(name)
      assert.equal(observed.focus,focus)
      assert.deepEqual(observed.values,adjusted.values)
      if(offsets.has(width))assert.ok(Math.abs(observed.scroll-offsets.get(width))<=1,'rotation drift')
      offsets.set(width,observed.scroll)
    }
    // Scroll the margin beside the ranges. Resizing must not rewind the
    // user's chosen position, even if the browser retains range focus.
    await page.locator('#weather').focus()
    await page.keyboard.press('Tab')
    const start=await inspect('refocused')
    assert.equal(start.focus,'qnh')
    if(phone){
      const client=await page.context().newCDPSession(page)
      for(let i=0;i<=8;i++){
        await client.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:10,y:220-i*12}]})
        await page.waitForTimeout(35)
      }
      await page.waitForTimeout(120)
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await client.detach()
    }else{
      await page.mouse.move(10,220)
      await page.mouse.wheel(0,80)
    }
    const list=page.locator('#plan .sidebar')
    await page.waitForFunction(top=>document.querySelector('#plan .sidebar').scrollTop>top+20,start.scroll)
    await settle()
    const before=await list.evaluate(n=>n.scrollTop)
    await page.setViewportSize({width:480,height:328})
    await settle()
    const after=await list.evaluate(n=>n.scrollTop)
    records.push({manual:[before,after]})
    assert.ok(Math.abs(after-before)<=1,'manual scroll lost')
  }finally{
    await page.close()
    await writeFile(resolve(dir,'weather.json'),JSON.stringify(records,null,2))
  }
}
try{
  for(const phone of PHONE===undefined?[false,true]:[PHONE!=='0'])await check(phone)
  assert.deepEqual(errors,[])
  console.log('Plan weather, chart rotation, hit targets and manual scrolling passed')
}finally{await browser.close()}
