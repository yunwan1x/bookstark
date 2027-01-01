// Optional Chromium regression, run against the actual offline HTML. The
// 2D renderer keeps input/audio timing independent of software WebGL speed.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')

async function check(browser,mobile){
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:mobile,hasTouch:mobile})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(mobile=>{
    // No radar, contact sounds, radio or external assets in this reading.
    if(!localStorage.getItem('b2prefs'))localStorage.setItem('b2prefs',
      JSON.stringify({vehicleId:mobile?'su7':'sealdmi',warningVolume:0}))
    const start=AudioScheduledSourceNode.prototype.start
    window.activeSources=0
    AudioScheduledSourceNode.prototype.start=function(...args){
      window.activeSources++
      this.addEventListener('ended',()=>window.activeSources--,{once:true})
      return start.apply(this,args)
    }
    const connect=AudioNode.prototype.connect,meters=[]
    AudioNode.prototype.connect=function(to,...args){
      if(to===this.context.destination){
        const meter=this.context.createAnalyser()
        meter.fftSize=2048;meters.push(meter);connect.call(this,meter)
      }
      return connect.call(this,to,...args)
    }
    const samples=new Float32Array(2048)
    window.driveRms=()=>Math.max(0,...meters.map(m=>{
      m.getFloatTimeDomainData(samples)
      return Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length)
    }))
  },mobile)
  await page.goto(pathToFileURL(resolve(process.argv[2]||'停车练习室.html')).href)
  const ready=()=>page.locator('#loading').waitFor({state:'hidden'})
  await ready()
  const cdp=await page.context().newCDPSession(page)
  async function pedal(name,down){
    if(!mobile)return page.keyboard[down?'down':'up'](name==='gas'?'w':'s')
    const {x,y,width,height}=await page.locator('[data-action='+name+']').boundingBox()
    await cdp.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',
      touchPoints:down?[{x:x+width/2,y:y+height/2}]:[]})
  }
  assert.equal(await page.evaluate(()=>driveRms()),0)
  assert.equal(await page.evaluate(()=>activeSources),0)
  await pedal('gas',true)
  await page.waitForFunction(()=>Number(document.querySelector('#velocity b').textContent)>1&&driveRms()>.002)
  const rms=await page.evaluate(()=>driveRms())
  if(!mobile){
    await page.keyboard.press('Shift+m')
    await page.waitForTimeout(280)
    assert.ok(await page.evaluate(()=>driveRms()<.0001))
    await page.keyboard.press('Shift+m')
    await page.waitForFunction(()=>driveRms()>.002)
  }
  await pedal('gas',false)
  await pedal('brake',true)
  await page.waitForFunction(()=>Number(document.querySelector('#velocity b').textContent)===0)
  await pedal('brake',false)
  await page.waitForTimeout(280)
  assert.ok(await page.evaluate(()=>driveRms()<.0001))
  await page.waitForFunction(()=>activeSources===0,null,{timeout:6000})
  const click=selector=>page.locator(selector)[mobile?'tap':'click']()
  await click('#moreToggle')
  await click('[data-tools=aids]')
  const slider=page.locator('#roadVolume')
  assert.equal(await slider.inputValue(),'60')
  await slider.press('Home')
  assert.equal(await page.locator('#warningVolume').inputValue(),'0')
  await page.reload();await ready()
  await pedal('gas',true)
  await page.waitForFunction(()=>Number(document.querySelector('#velocity b').textContent)>1.5)
  assert.equal(await page.evaluate(()=>driveRms()),0)
  await pedal('gas',false)
  assert.deepEqual(errors,[])
  console.log({mobile,rms,mutedAfterReload:true})
  await page.close()
}
async function main(){
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,
    args:['--disable-webgl','--autoplay-policy=user-gesture-required']})
  try{await check(browser,false);await check(browser,true)}
  finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
