// Test the product's actual modal and simulated rollout data at small sizes.
// The packaged browser runs separately check entry, resume and rendering.
import {checkPause} from './pause-ui.mjs'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const root=fileURLToPath(new URL('..',import.meta.url))
const out=process.env.REVIEW_DIR||resolve(root,'../../artifacts/flight-sim/review/pause')
const bundle=await build({
  bundle:true,write:false,loader:{'.bin':'binary','.webp':'dataurl','.svg':'text'},
  alias:{three:resolve(root,'../../static/vendor/three/0.185.1/three.module.min.js')},
  stdin:{resolveDir:root,contents:`
    import {openPause,closePause} from './src/ui/pause.js'
    import {createFlight,step} from './src/sim/flight.js'
    const state={flight:createFlight('takeoff'),approach:createFlight('final',{model:'a380',auto:true,wet:true})}
    state.landing=structuredClone(state.approach)
    for(let i=0;i<18000&&!state.landing.ended;i++)step(state.landing)
    if(state.landing.ended!=='着陆完成')throw Error(state.landing.ended||'no landing')
    window.inspect=mode=>{
      const a=state[mode]||state.flight
      document.getElementById('a380Note').hidden=a.model!=='a380'
      openPause(a,mode==='walk'?{travel:113}:null,mode==='approach')
    }
    window.closeSheet=closePause
  `}
})
await mkdir(out,{recursive:true})
const css=await readFile(resolve(root,'style.css'),'utf8')
const sheet=(await readFile(resolve(root,'index.html'),'utf8')).match(/<dialog id="overlay"[\s\S]+?<\/dialog>/)[0]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
const report=[]
try{
  const page=await browser.newPage({offline:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setContent('<!doctype html><html lang="zh-CN"><style>'+css+'</style><main id="app" data-page="flight"><section id="flight" class="page"><button id="outside">暂停</button>'+sheet+'</section></main></html>')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  assert.deepEqual(errors,[])
  for(const [width,height] of [[320,568],[390,844],[480,320],[568,320],[844,390],[960,540],[1366,768],[2560,1440]]){
    await page.setViewportSize({width,height})
    for(const mode of ['flight','approach','walk','landing']){
      await page.locator('#outside').focus()
      await page.evaluate(m=>window.inspect(m),mode)
      const opts={walk:mode==='walk',open:mode==='approach',ended:mode==='landing'}
      const data=await checkPause(page,opts).catch(async error=>{
        await page.screenshot({path:resolve(out,mode+'-'+width+'x'+height+'.png')})
        throw error
      })
      assert.equal(data.scroll,0)
      report.push({width,height,mode,...data})
      assert.ok(data.body[1]>=38)
      if(mode==='landing'){
        assert.ok(data.shown.some(b=>b.id==='continueTaxi'))
        await page.locator('#landingStats .rollout summary').tap()
        assert.ok(await page.locator('#landingStats .rollout tbody tr').count()>=6)
      }
      if(opts.open||opts.ended){
        const panel=page.locator('#pauseBody')
        await panel.focus()
        if(await panel.evaluate(el=>el.scrollHeight>el.clientHeight)){
          await page.keyboard.press('End')
          await page.waitForFunction(()=>{const b=document.getElementById('pauseBody')
            return b.scrollTop+b.clientHeight>=b.scrollHeight-1})
        }
        await checkPause(page,opts)
      }
      await page.locator('#outside').evaluate(b=>b.focus())
      assert.notEqual(await page.evaluate(()=>document.activeElement.id),'outside')
      await page.evaluate(()=>window.closeSheet())
      assert.equal(await page.evaluate(()=>document.activeElement.id),'outside')
    }
    console.log('Pause, controls, walk and landing',width,height)
  }
  assert.deepEqual(errors,[])
}finally{
  await writeFile(resolve(out,'pause-layout.json'),JSON.stringify(report,null,2))
  await browser.close()
}
