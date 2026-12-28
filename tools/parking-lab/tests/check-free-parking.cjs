// Test the actual distributable, using only a saved position and normal
// controls. Supply playwright-core via NODE_PATH and optionally BROWSER_PATH.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')

async function check(page,url,output){
  const {makeNetwork}=await import('../src/scenes/free/network.js')
  const {addExpress}=await import('../src/scenes/free/express.js')
  const {configureStreets}=await import('../src/scenes/free/streets.js')
  const seed=7,net=configureStreets(makeNetwork(addExpress),seed)
  const {x,y,z,yaw}=net.bays.find(b=>b.road.id==='mallLot'&&b.reserved)
  const car=process.env.PARKING_CAR||'sealdmi',key='parking.free.world.1.'+car
  const errors=[],here=new URL(url)
  here.hash='free'
  page.setDefaultTimeout(180000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>errors.push([r.url().slice(0,110),r.failure()?.errorText]))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|SHADER ERROR|context lost/i.test(m.text()))errors.push(m.text().slice(0,650))
  })
  await page.addInitScript(({key,car,save})=>{
    if(localStorage.getItem(key))return
    localStorage.setItem('b2prefs',JSON.stringify({vehicleId:car,parkingQuality:2,warningVolume:0}))
    localStorage.setItem(key,JSON.stringify(save))
  },{car,key,save:{survey:2,seed,pose:{x,y,z,yaw},seconds:54720,weather:'clear',destination:'mallLot',lights:'low'}})
  const ready=async()=>{
    await page.locator('#loading').waitFor({state:'hidden'})
    await page.locator('#freeRoute').waitFor({state:'visible'})
    assert.deepEqual(errors,[])
    console.log('Loaded',await page.locator('#freeRoute').innerText())
  }
  const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
  const shot=async name=>{
    assert.deepEqual(errors,[])
    console.log('Checked',name)
    if(output){
      fs.mkdirSync(output,{recursive:true})
      await page.screenshot({path:path.join(output,car+'-'+name+'.png'),timeout:180000})
    }
  }
  const until=selector=>page.locator(selector).waitFor({state:'attached'})
  const checkGear=gear=>page.waitForFunction(g=>document.querySelector('#gears .active')?.textContent===g,gear)
  const press=k=>page.keyboard.press(k)
  const checkLampPanel=async()=>{
    // The panel reads the restored switches on open.
    await page.locator('#equipmentToggle').click()
    await page.locator('#equipmentPanel').waitFor({state:'visible'})
    assert.equal(await page.locator('[data-beam="low"]').getAttribute('aria-pressed'),'true')
    await page.locator('#equipmentToggle').click()
  }
  await page.goto(here.href,{waitUntil:'domcontentloaded'})
  await ready()
  await checkGear('P')
  const hint=await page.locator('#freeRoute small').innerText()
  assert.match(hint,/A1 · 12 号位 · 已停妥/)
  assert.equal(await page.locator('#velocity b').innerText(),'0.0')
  await until('[data-view="0"].active')
  await checkLampPanel()
  console.log(car,hint)
  await shot('parked')
  await press('v')
  await until('[data-view="1"].active')
  await press('v')
  await until('[data-view="2"].active')
  await shot('outside')
  await press('y')
  await page.locator('#walkBoard').waitFor({state:'visible'})
  // Wait until both feet are on the ground. During the first two
  // seconds Y merely cancels the dismount and skips the walking camera.
  await until('#walkPanel[data-phase="walk"][data-mode="follow"]')
  assert.equal(await page.locator('#walkBoard span').innerText(),'上车')
  const distance=parseFloat(await page.locator('#walkFind span').innerText())
  assert.ok(distance>0)
  await page.keyboard.down('w')
  await page.waitForFunction(d=>parseFloat(document.querySelector('#walkFind span').textContent)>d+.15,distance)
  await page.keyboard.up('w')
  await shot('walk')
  await press('v')
  await until('#walkPanel[data-mode="eyes"]')
  await shot('eyes')
  await press('y')
  // The board button disappears while the pedestrian is still
  // aligning with the door. Driving keys are owned by the car only
  // after the animation has closed the whole walking panel.
  await until('#walkPanel[hidden]')
  await page.locator('#freeRoute').waitFor({state:'visible'})
  await checkGear('P')
  console.log('Exterior, walk and re-entry passed')
  await press('m')
  const map=page.locator('#freeMap')
  await map.waitFor({state:'visible'})
  await map.locator('[data-key="mallLot"]').click()
  await map.locator('[data-sky="wet"]').click()
  await map.locator('.skyOptions select').selectOption('72000')
  const saved=await save()
  assert.equal(saved.seconds,72000)
  assert.equal(saved.weather,'wet')
  assert.equal(saved.lights,'low')
  await shot('map')
  await map.locator('[data-go]').click()
  await map.waitFor({state:'hidden'})
  for(const [button,mode] of [['Shift+o','high'],['Shift+o','low'],['o','off'],['o','low']]){
    await press(button)
    await until('[data-beam="'+mode+'"][aria-pressed="true"]')
  }
  console.log('Navigation, weather, time and beam selectors passed')
  await shot('night')
  await page.keyboard.down('s')
  await press('r')
  await checkGear('R')
  await press('f')
  await checkGear('D')
  await page.keyboard.up('s')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.querySelector('#velocity b')?.textContent)>.5)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await page.waitForFunction(()=>Number(document.querySelector('#velocity b')?.textContent)===0)
  await press('p')
  await checkGear('P')
  await page.keyboard.up('s')
  await press('m')
  await map.waitFor({state:'visible'})
  await map.locator('[data-sky=wet]').click()
  const after=await save()
  const moved=Math.hypot(after.pose.x-x,after.pose.z-z)
  assert.ok(moved>.003&&moved<3,'travel '+moved)
  assert.equal(after.destination,'mallLot')
  assert.equal(after.lights,'low')
  await page.reload({waitUntil:'domcontentloaded'})
  await ready()
  await checkGear('P')
  await checkLampPanel()
  assert.match(await page.locator('#freeRoute b').innerText(),/商场停车场/)
  assert.match(await page.locator('#freeRoute').innerText(),/20:\d{2}/)
  const restored=await save()
  assert.equal(restored.weather,'wet')
  assert.equal(restored.destination,'mallLot')
  assert.equal(restored.lights,'low')
  assert.ok(Math.hypot(restored.pose.x-after.pose.x,restored.pose.z-after.pose.z)<.01)
  await shot('restored')
  assert.equal(await page.evaluate(()=>document.querySelector('#world').getContext('webgl2').getError()),0)
  assert.deepEqual(errors,[])
  console.log('Forward travel',moved.toFixed(3),'m, brake, Park, reload, WebGL 2 passed')
}

module.exports=check
if(require.main===module)(async()=>{
  const {chromium}=require('playwright-core')
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  try{
    const page=await browser.newPage({viewport:{width:1080,height:640},locale:'zh-CN'})
    const arg=process.argv[2]||path.resolve(__dirname,'../停车练习室.html')
    const url=/^(https?|file):/.test(arg)?arg:pathToFileURL(path.resolve(arg)).href
    try{await check(page,url,process.argv[3])}catch(e){
      console.error(await page.evaluate(()=>['#loading','#freeRoute','#velocity','#notice'].map(s=>document.querySelector(s)?.textContent)))
      if(process.argv[3]){
        fs.mkdirSync(process.argv[3],{recursive:true})
        await page.screenshot({path:path.join(process.argv[3],(process.env.PARKING_CAR||'sealdmi')+'-error.png'),timeout:120000}).catch(()=>{})
      }
      throw e
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
