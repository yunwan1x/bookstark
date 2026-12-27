// Render an actual uninterrupted flight with real obstacle and elevation data.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const read=file=>readFile(file,'utf8')
const out=resolve(process.env.REVIEW_DIR||'../../artifacts/flight-sim/review/route')
await mkdir(out,{recursive:true})
const bundle=await build({stdin:{contents:await read('src/main.js')+'\n'+await read('tests/route-replay.js'),resolveDir:resolve('src')},
  bundle:true,write:false,minify:true,target:'es2020',
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  loader:{'.webp':'dataurl','.bin':'binary','.glb':'binary','.svg':'text'}})
const css=await read('style.css'),html=(await read('index.html')).replace('/* bundle */',()=>css)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const online=process.env.ROUTE_ONLINE==='1'
const list={
  departure:{time:340,tilt:28},coast:{time:511,tilt:68,yaw:35},climb:{time:810,tilt:38},
  mountains:{time:1380,tilt:96,yaw:45},cruise:{time:2500,tilt:41},horizon:{time:2750,tilt:-7},airway:{time:3400,mode:'cockpit',ui:true},
  navigation:{remaining:1800000,tilt:-6,chart:true,ui:true},
  islands:{remaining:1430000,tilt:89,yaw:44},sea:{remaining:936000,tilt:39,yaw:-20},
  japan:{remaining:515000,tilt:96},descent:{remaining:149000,tilt:76},
  before:{remaining:120080,tilt:67},after:{remaining:119905,tilt:67},
  approach:{remaining:15200,tilt:49},final:{remaining:3550,tilt:18},
  ...(process.env.ROUTE_GO_AROUND==='1'?{rejoin:{goAround:true,ui:true,tilt:12}}:{}),
  landed:{phase:'roll'},arrive:{phase:'off',tilt:11},gate:{phase:'off',mode:'gate',ui:true}
}
const targets=process.argv.slice(2)
try{
  const page=await browser.newPage({viewport:{width:1280,height:752}})
  page.setDefaultTimeout(240000)
  const errors=[],records={}
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',msg=>{
    if(online&&msg.text().startsWith('Failed to load resource:'))return
    if(msg.type()==='error'||/GL_INVALID|OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(msg.text())){
      errors.push(msg.text().slice(0,610));console.error(errors.at(-1))
    }
  })
  await page.route('https://local.test/',r=>r.fulfill({body:html,contentType:'text/html'}))
  await page.goto('https://local.test/')
  if(online){
    await page.route('**/*',r=>/^https:\/\/(tiles\.maps\.eox\.at\/wmts\/|s3\.amazonaws\.com\/elevation-tiles-prod\/)/.test(r.request().url())?r.continue():r.abort())
  }else await page.context().setOffline(true)
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  await page.evaluate(args=>window.flyCheck(...args),[process.env.ROUTE_MODEL||'b748',process.env.WEATHER||'day',online])
  for(const key of targets.length?targets:Object.keys(list)){
    records[key]=await page.evaluate(test=>window.flyUntil(test),list[key])
    const r=records[key]
    console.log(key,Math.round(r.t),Math.round(r.h),r.phase,r.airport,Math.round(r.rem))
    await writeFile(out+'/flight.json',JSON.stringify(records,null,2))
    await page.screenshot({path:out+'/'+key+'.png',animations:'disabled'})
    if(key==='rejoin')assert.ok(r.auto&&r.toFix<5000)
    if(key==='arrive')assert.ok(r.atStand&&r.airport==='RJTT'&&r.landing&&!r.strike)
    if(key==='gate')assert.match(await page.locator('#where').textContent(),/登机口/)
  }
  if(online){
    const {tiles}=Object.values(records).at(-1)
    console.log(tiles)
    assert.ok(tiles.loaded+tiles.cached>0&&tiles.demRevision>1&&tiles.imagery>77)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
