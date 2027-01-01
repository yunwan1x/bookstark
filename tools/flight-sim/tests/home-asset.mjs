// One-shot art build. Run from tools/flight-sim with REVIEW_DIR and CHROMIUM.
// This creates a review artifact, never overwrites a shipped asset and never
// changes the player renderer. Use the companion UI capture to check framing.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {pack} from '../asset-codec.mjs'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const env=process.env,root=resolve(env.SIM_ROOT||'.')
const out=resolve(env.REVIEW_DIR||'../../artifacts/flight-sim/review/home-asset')
const width=Number(env.HOME_WIDTH||2560),height=width*9/16
const quality=Number(env.HOME_WEBP||.95)
assert.ok(Number.isInteger(height)&&width>=2400&&width<=4096&&width%16===0)
assert.ok(quality>=.92&&quality<=.99)
const read=name=>readFile(join(root,name),'utf8')
const changeOnce=(s,match,to)=>{
  assert.equal(s.split(match).length,2,'Expected one source match for '+match)
  return s.replace(match,()=>to)
}

// Only the export bundle omits the real-time width limit. Leave the GPU
// backend, level, geometry, lighting, postprocessing and camera untouched.
// Read the actual drawing buffer in the same JS task as the draw, before
// the browser compositor discards it. No screenshot conversion or resampling.
const view='src/render/view.js'
const limit='const ratio=Math.min(devicePixelRatio,level,(software ? 1360 : 2100)/w)'
const finish='    finishFrame(view,hangar)\n  }\n  function finishFrame'
let source=changeOnce(await read(view),limit,'const ratio=Math.min(devicePixelRatio,level)')
source=changeOnce(source,finish,`    if(hangar&&view==='external'&&a.model==='a380'&&!window.exportedHangar){
      const start=performance.now()
      const url=canvasEl.toDataURL('image/webp',${quality})
      window.exportedHangar={url,encodeMs:performance.now()-start,
        model:a.model,paint:a.livery.id,view,hangar,level,software,
        gpu:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,
        orbit,tilt,radius,fov:camera.fov,aspect:camera.aspect,
        dpr:devicePixelRatio,css:[canvasEl.clientWidth,canvasEl.clientHeight],
        buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        render:{...device.info.render},memory:{...device.info.memory},
        programs:device.info.programs?.length,error:gl.getError(),lost:gl.isContextLost()}
    }
${finish}`)
const bundle=await build({
  absWorkingDir:root,entryPoints:['src/main.js'],bundle:true,write:false,minify:true,target:'es2020',
  alias:{three:resolve(root,'../../static/vendor/three/0.185.1/three.module.min.js')},
  loader:{'.svg':'text','.webp':'dataurl','.bin':'binary','.glb':'binary'},
  plugins:[{name:'native-hangar-export',setup(api){
    api.onLoad({filter:/[\\/]render[\\/]view\.js$/},({path})=>{
      assert.equal(path,resolve(root,view))
      return {contents:source}
    })
  }}]
})
const html=changeOnce(changeOnce(await read('index.html'),'/* bundle */',await read('style.css')),
  '<script>/* application */</script>','<script src="app.js"></script>')
await mkdir(out,{recursive:true})
const scratch=await mkdtemp(join(out,'.native-hangar-'))
const errors=[]
let browser,page
try{
  await writeFile(join(scratch,'index.html'),html)
  await writeFile(join(scratch,'app.js'),bundle.outputFiles[0].contents)
  browser=await chromium.launch({executablePath:env.CHROMIUM,
    args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
  const viewport={width,height}
  page=await browser.newPage({viewport,deviceScaleFactor:1,offline:true,
    recordVideo:env.REVIEW_VIDEO==='1'?{dir:out,size:viewport}:undefined})
  page.setDefaultTimeout(Math.max(Number(env.FLIGHT_TIMEOUT||0),300000))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|CONTEXT_LOST|OUT_OF_MEMORY/.test(m.text()))errors.push(m.text().slice(0,300))})
  await page.goto(pathToFileURL(join(scratch,'index.html')).href)
  await page.locator('#home [data-page="plan"]').click()
  await page.selectOption('#planModel','a380')
  await page.locator('#accept').click()
  assert.equal(await page.locator('#typeName').innerText(),'A380-800')
  const started=Date.now()
  await page.locator('#homePaint').click()
  await page.locator('#loading').waitFor({state:'hidden'})
  await page.locator('#scene[data-camera="external"][data-aircraft="a380"][data-paint="chinasouthernairlines"]').waitFor({state:'visible'})
  await page.locator('#openPaint').waitFor({state:'visible'})
  const loadedMs=Date.now()-started
  await page.screenshot({path:join(out,'hangar-ui.png')})
  const {url,...report}=await page.evaluate(async()=>{
    const data=window.exportedHangar
    if(!data)throw Error('Missing native hangar frame')
    const img=new Image()
    img.src=data.url
    await img.decode()
    const visible=selector=>document.querySelector(selector)?.getClientRects().length>0
    return {...data,decoded:[img.naturalWidth,img.naturalHeight],
      normalUI:visible('header')&&visible('#fleetDock')&&visible('#openPaint')&&!visible('#loading'),
      heap:performance.memory?.usedJSHeapSize}
  })
  assert.deepEqual(errors,[])
  for(const pair of [report.css,report.buffer,report.decoded])assert.deepEqual(pair,[width,height])
  assert.ok(report.normalUI&&report.hangar&&report.view==='external'&&!report.error&&!report.lost)
  assert.ok(report.level===1&&report.dpr===1&&Math.abs(report.aspect-width/height)<1e-8)
  assert.equal(report.model,'a380')
  assert.equal(report.paint,'chinasouthernairlines')
  assert.match(url,/^data:image\/webp;base64,/)
  const bytes=Buffer.from(url.split(',')[1],'base64')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  const before=await readFile(join(root,'assets/home-a380.webp'))
  const cost=b=>({webpBytes:b.length,embeddedBytes:Buffer.byteLength(pack(b,true))})
  Object.assign(report,{loadedMs,quality,prior:cost(before),next:cost(bytes),decodedRGBABytes:width*height*4,
    original:'Full in-game hangar, native WebGL buffer, default external view',errors})
  await writeFile(join(out,'home-a380.webp'),bytes)
  await writeFile(join(out,'home-asset.json'),JSON.stringify(report,null,2))
  console.log(JSON.stringify(report))
}catch(e){
  console.error(errors)
  await page?.screenshot({path:join(out,'failure.png'),timeout:15000}).catch(()=>{})
  throw e
}finally{
  try{await page?.context().close()}finally{
    await browser?.close()
    await rm(scratch,{recursive:true,force:true})
  }
}
