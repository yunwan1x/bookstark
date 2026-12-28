// Open the shipped file with a fresh browser profile. Use the same
// controls as the driver without injecting any application state.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

async function check(page,url,dir){
  const errors=[]
  for(const key of ['pageerror','requestfailed'])page.on(key,e=>errors.push(String(e).slice(0,300)))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|SHADER ERROR|context lost/i.test(m.text()))errors.push(m.text().slice(0,700))
  })
  page.setDefaultTimeout(180000)
  const click=s=>page.locator(s).click()
  const until=s=>page.locator(s).waitFor({state:'visible'})
  const selected=s=>until(s+'[aria-pressed=true]')
  async function capture(name){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    assert.equal(await page.evaluate(()=>document.querySelector('#world').getContext('webgl2').getError()),0)
    assert.deepEqual(errors,[])
    if(dir){
      fs.mkdirSync(dir,{recursive:true})
      await page.screenshot({path:path.join(dir,name+'.png')})
    }
    console.log('Checked',name)
  }
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.locator('#loading').waitFor({state:'hidden'})
  await click('#moreToggle')
  await click('#fleetBtn')
  await until('body.showroom #detailView')
  if(await page.locator('#lightSwitch').getAttribute('aria-pressed')==='false')await click('#lightSwitch')
  await selected('#lightSwitch')
  for(const car of ['su7','golf','sealdmi']){
    const button='#modelList [data-model="'+car+'"]'
    await click(button)
    await selected(button)
    if(await page.locator('#detailView').getAttribute('aria-pressed')==='true')await click('#detailView')
    await capture(car+'-whole')
    await click('#detailView')
    await selected('#detailView')
    for(const [i,name] of [[2,'wheel'],[3,'tail']]){
      const selector='#carAngles [data-angle="'+i+'"]'
      await click(selector)
      await selected(selector)
      await capture(car+'-'+name)
    }
    await click('#lightSwitch')
    await until('#lightSwitch[aria-pressed=false]')
    await capture(car+'-studio')
    await click('#lightSwitch')
    await selected('#lightSwitch')
  }
  await click('#useCar')
  await page.locator('body.showroom').waitFor({state:'detached'})
  // The view chooser closes on entry. Its selected item stays in
  // the DOM, while the canvas is the visible driving surface.
  await page.locator('#viewMenu [data-view="0"].active').waitFor({state:'attached'})
  await until('#world')
  await capture('driver')
  console.log('PASS showroom, 3 cars, daylight, studio and driver view')
}
async function main(){
  const url=pathToFileURL(path.resolve(process.argv[2]||path.resolve(__dirname,'../停车练习室.html'))).href
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'})
    await check(page,url,process.argv[3])
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
