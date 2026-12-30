// Exercise the actual release files with the network disabled, including
// copies extracted from ZIP and incomplete hand-copied directories.
import {chromium} from 'playwright-core'
import {execFileSync} from 'node:child_process'
import {mkdir,mkdtemp,readFile,rename,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const dest=resolve('../../artifacts/flight-sim')
const {version,entry}=JSON.parse(await readFile('tool.json','utf8'))
const scratch=await mkdtemp(resolve(tmpdir(),'flight-offline-'))
const base=process.env.REVIEW_DIR
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
try{
  const unpack=resolve(scratch,'install')
  execFileSync('unzip',['-q',resolve(dest,'bookstark-flight-sim-'+version+'.zip'),'-d',unpack])
  const errors=[]
  const context=await browser.newContext({offline:true,viewport:{width:960,height:540}})
  context.on('request',request=>{if(/^https?:/.test(request.url()))errors.push(request.url())})
  if(base)await mkdir(base,{recursive:true})
  for(const [dir,name] of [[dest,'single'],[unpack,'package']]){
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
    await page.goto(pathToFileURL(resolve(dir,entry)).href)
    await page.waitForFunction(()=>!document.querySelector('#app').inert&&document.querySelector('#stage').options.length>0)
    assert.equal(await page.evaluate(()=>Object.hasOwn(window,'__flightPayload')),false)
    await page.click('#routeLink')
    await page.waitForFunction(()=>document.querySelector('#map').width>400)
    assert.equal(await page.locator('#stage').inputValue(),'haneda')
    if(base)await page.screenshot({path:resolve(base,'offline-'+name+'.png')})
    await page.close()
    console.log(name,'loaded the Haneda route offline')
  }
  for(const file of ['scene-data.js','earth-data.js']){
    const path=resolve(unpack,file)
    await rename(path,path+'.absent')
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
    await page.goto(pathToFileURL(resolve(unpack,entry)).href)
    await page.waitForSelector('#loading:visible')
    assert.match(await page.locator('#loading').textContent(),/完整解压/)
    assert.ok(await page.evaluate(()=>document.querySelector('#app').inert))
    await page.close()
    await rename(path+'.absent',path)
    console.log('Detected missing',file)
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await rm(scratch,{recursive:true,force:true})
}
