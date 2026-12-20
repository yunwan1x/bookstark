// Optional real-browser regression. Supply the URL of the built parking lab
// and either a Chromium executable or an isolated browser's CDP endpoint.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const sharp=require('sharp')

async function restoredFrame(page){
  return page.evaluate(async()=>{
    const world=document.querySelector('#world')
    const gl=world.getContext('webgl2'),ext=gl?.getExtension('WEBGL_lose_context')
    if(!ext)throw Error('WebGL 2 and WEBGL_lose_context required')
    if(gl.getError())throw Error('GL error before context loss')
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Context restoration timed out')),20000)
      world.addEventListener('webglcontextlost',e=>{
        e.preventDefault()
        setTimeout(()=>ext.restoreContext(),240)
      },{once:true})
      world.addEventListener('webglcontextrestored',()=>{
        clearTimeout(timer)
        requestAnimationFrame(()=>requestAnimationFrame(resolve))
      },{once:true})
      ext.loseContext()
    })
    return gl.getError()
  })
}

async function verify(page,url,id){
  url.searchParams.set('scene',id)
  await page.goto(url.href,{timeout:60000})
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000})
  await page.waitForFunction(()=>document.querySelector('#world')?.width===1280)
  const capture=async()=>sharp(await page.screenshot()).removeAlpha().raw().toBuffer()
  const before=await capture()
  assert.equal(await restoredFrame(page),0)
  const after=await capture()
  assert.equal(before.length,after.length)
  let sum=0
  for(let i=0;i<before.length;i++)sum+=Math.abs(before[i]-after[i])
  const difference=sum/before.length
  assert.ok(difference<1,'Lighting or reflections changed after restoration: '+difference)

  // Starting to drive also exercises resizing of both mirror and monitor
  // targets, which may have survived the loss as JS objects only.
  await page.keyboard.down('s')
  await page.keyboard.press('r')
  await page.keyboard.up('s')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.querySelector('#velocity b')?.textContent)>0)
  await page.keyboard.up('w')
  const result=await page.evaluate(async()=>{
    const canvas=document.querySelector('#world'),gl=canvas.getContext('webgl2')
    const next=()=>new Promise(requestAnimationFrame)
    for(let i=0;i<30;i++)await next()
    const start=performance.now(),dt=[]
    let end=start
    for(let i=0;i<120;i++){
      await next()
      const now=performance.now()
      dt.push(now-end);end=now
    }
    dt.sort((a,b)=>a-b)
    return {fps:1000*dt.length/(end-start),p95:dt[Math.ceil(.95*dt.length)-1],width:canvas.width,
      velocity:Number(document.querySelector('#velocity b').textContent),error:gl.getError()}
  })
  assert.ok(result.velocity>0,'Cannot benchmark a stationary vehicle')
  assert.equal(result.error,0)
  console.log({scene:id,difference,...result})
}

async function main(){
  const url=new URL(process.argv[2])
  const {BROWSER_CDP,BROWSER_PATH}=process.env
  const browser=BROWSER_CDP?await chromium.connectOverCDP(BROWSER_CDP):
    await chromium.launch({executablePath:BROWSER_PATH,args:['--enable-gpu']})
  try{
    const context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN'})
    try{
      const page=await context.newPage(),errors=[]
      page.on('pageerror',error=>errors.push(error.message))
      await page.addInitScript(()=>localStorage.setItem('b2prefs',JSON.stringify({
        vehicleId:'sealdmi',parkingQuality:1,gasPercent:25,warningVolume:0
      })))
      for(const id of [0,14,21])await verify(page,url,id)
      assert.deepEqual(errors,[])
    }finally{await context.close()}
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
