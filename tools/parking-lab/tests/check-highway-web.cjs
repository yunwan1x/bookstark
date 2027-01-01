// After npm run preview, use playwright-core and CHROMIUM_PATH to exercise
// the split package with the site's image / connection policy in Chromium.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const path=require('node:path')

const base=path.resolve(__dirname,'../.parking-preview-v3')
const policy="sandbox allow-scripts allow-same-origin; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: 'self'; style-src 'unsafe-inline' 'self'; img-src data: blob: 'self'; font-src data: 'self'; media-src data: blob: 'self'; connect-src 'self'; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
async function check(browser){
  const page=await browser.newPage({viewport:{width:632,height:356}})
  page.setDefaultTimeout(150000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'&&!m.text().includes('test-interrupted-draw'))errors.push(m.text().slice(0,300))
  })
  await page.route('**/*',route=>{
    const name=new URL(route.request().url()).pathname.slice(1)
    if(name==='current.html')return route.fulfill({path:path.join(base,name),headers:{'Content-Security-Policy':policy}})
    if(!/^assets\/[a-f0-9]+\.[a-z0-9]+$/.test(name))return route.abort()
    return route.fulfill({path:path.join(base,name)})
  })
  await page.addInitScript(()=>{
    localStorage.setItem('b2prefs',JSON.stringify({vehicleId:'sealdmi',parkingQuality:1,warningVolume:0}))
    const probe=window.probe={images:0,failed:[],frames:0,interrupt:0,lost:0,restored:0}
    addEventListener('securitypolicyviolation',e=>probe.failed.push(e.effectiveDirective))
    addEventListener('webglcontextlost',()=>probe.lost++,true)
    addEventListener('webglcontextrestored',()=>probe.restored++,true)
    // GLTFLoader creates detached images. Observe successful decodes before
    // it revokes the object URL, independently of the canvas lighting.
    const images=HTMLImageElement.prototype,src=Object.getOwnPropertyDescriptor(images,'src')
    Object.defineProperty(images,'src',{...src,set(url){
      if(String(url).startsWith('blob:')){
        this.addEventListener('load',()=>probe.images++,{once:true})
        this.addEventListener('error',()=>probe.failed.push('blob image'),{once:true})
      }
      src.set.call(this,url)
    }})
    const gl=WebGL2RenderingContext.prototype,sync=gl.fenceSync,draw=gl.drawElements
    const km=()=>document.querySelector('.hwKm').textContent
    gl.fenceSync=function(...args){
      const fence=sync.apply(this,args)
      if(fence){
        probe.frames++
        if(probe.firstError&&!probe.interrupt)probe.firstRecovered??=km()
        if(probe.restored)probe.contextRecovered??=km()
      }
      return fence
    }
    gl.drawElements=function(...args){
      if(probe.interrupt){
        probe.firstError??=km()
        probe.interrupt--
        throw Error('test-interrupted-draw')
      }
      return draw.apply(this,args)
    }
  })
  await page.goto('http://127.0.0.1/current.html#highway',{waitUntil:'domcontentloaded'})
  await page.locator('#loading').waitFor({state:'hidden'})
  const km=()=>page.locator('.hwKm').innerText()
  await page.waitForFunction(()=>probe.frames>=4&&probe.images>=2&&parseFloat(document.querySelector('.hwActual').textContent)>0)
  const start=await page.evaluate(()=>probe)
  assert.deepEqual(start.failed,[])
  assert.ok(start.images>=2,'driver GLB textures did not decode')
  console.log('Driving with embedded images',start)
  await page.evaluate(()=>{probe.interrupt=2})
  await page.waitForFunction(()=>probe.firstRecovered&&document.querySelector('#hwGraphics').hidden)
  const drawn=await page.evaluate(()=>probe)
  assert.equal(drawn.firstRecovered,drawn.firstError)
  assert.ok(await page.locator('#hwStopped').isHidden())
  console.log('Automatic redraw at',drawn.firstRecovered)
  await page.waitForFunction(n=>probe.frames>n,drawn.frames)
  const station=await page.evaluate(()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_lose_context')
    if(!ext)throw Error('WEBGL_lose_context required')
    window.restoreRoad=()=>ext.restoreContext()
    ext.loseContext()
    return document.querySelector('.hwKm').textContent
  })
  await page.waitForFunction(()=>probe.lost===1&&document.querySelector('#hwGraphics').textContent.includes('图形设备'))
  await page.evaluate(()=>restoreRoad())
  await page.waitForFunction(()=>probe.restored===1&&probe.contextRecovered)
  assert.equal(await page.evaluate(()=>probe.contextRecovered),station)
  assert.ok(await page.locator('#hwStopped').isHidden())
  console.log('Context restored at',station)
  await page.waitForFunction(s=>parseFloat(document.querySelector('.hwKm').textContent)>s,parseFloat(station))
  const end=await page.evaluate(()=>probe)
  console.log('Restored WebGL, drove to',await km(),end)
  assert.deepEqual(end.failed,[])
  assert.deepEqual(errors,[])
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:process.env.SOFTWARE_GL?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]})
  try{await check(browser)}finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
