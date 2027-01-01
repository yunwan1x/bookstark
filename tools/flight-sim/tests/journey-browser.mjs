// Offline product. No replay entry, clock control, app state injection or HUD changes.
// Cases share a context per input device so aircraft swaps exercise the warm renderer.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {checkPause} from './pause-ui.mjs'

const env=process.env,base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const url=env.SIM_URL||new URL('index.html',base).href
assert.equal(new URL(url).protocol,'file:')
const dir=resolve(env.REVIEW_DIR||fileURLToPath(new URL('review/journey/',base)))
const models={b748:'747-8',a380:'A380-800'},skies={day:'多云',sunset:'黄昏',night:'雨夜'}
const desktop={width:960,height:540},upright={width:390,height:844},sideways={width:844,height:390}

// Count actual submissions from the scene's own context. WebGL object counts
// represent creates minus explicit deletes, not VRAM or Three.js geometries.
function observe(){
  const $=id=>document.getElementById(id),scene=$('scene'),app=$('app')
  const audit=window.journeyAudit={frames:[],objects:{},actions:[],lost:0}
  let calls=0,triangles=0
  scene.addEventListener('webglcontextlost',()=>audit.lost++)
  const get=scene.getContext
  scene.getContext=function(...args){
    const gl=get.apply(this,args)
    if(args[0]!=='webgl2'||!gl)return gl
    delete scene.getContext
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    audit.driver={renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      antialias:gl.getContextAttributes().antialias,agent:navigator.userAgent,dpr:devicePixelRatio}
    for(const kind of ['Texture','Program','Buffer','Framebuffer','Renderbuffer','VertexArray']){
      const create=gl['create'+kind],drop=gl['delete'+kind],items=new WeakSet()
      audit.objects[kind]=0
      gl['create'+kind]=function(...args){
        const item=create.apply(this,args)
        if(item){items.add(item);audit.objects[kind]++}
        return item
      }
      gl['delete'+kind]=function(item){
        if(items.delete(item))audit.objects[kind]--
        return drop.call(this,item)
      }
    }
    for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){
      const draw=gl[name]
      gl[name]=function(...args){
        calls++
        const n=args[name==='drawRangeElements'?3:name.startsWith('drawArrays')?2:1]
        const count=args[0]===gl.TRIANGLES?Math.floor(n/3):
          args[0]===gl.TRIANGLE_STRIP||args[0]===gl.TRIANGLE_FAN?Math.max(0,n-2):0
        triangles+=count*(name.endsWith('Instanced')?args.at(-1):1)
        return draw.apply(this,args)
      }
    }
    return gl
  }
  // A click changes #where before the new camera reaches WebGL. For both
  // cabin and gate data-camera is "walk", so record the zone on submission.
  new MutationObserver(()=>{
    const camera=scene.dataset.camera
    if(!camera)return
    audit.frames.push({at:performance.now(),camera,calls,triangles,model:app.dataset.aircraft,
      where:camera==='walk'?$('where').textContent:null,seat:app.dataset.seat,brake:$('groundMode').textContent,
      data:$('groundData').textContent,airbus:!$('a380Note').hidden,
      viewport:[innerWidth,innerHeight],css:[scene.clientWidth,scene.clientHeight],buffer:[scene.width,scene.height]})
    calls=triangles=0
  }).observe(scene,{attributes:true,attributeFilter:['data-camera']})
  document.addEventListener('pointerdown',e=>{
    const b=e.target.closest('button')
    if(b)audit.actions.push({id:b.id||b.dataset.place||b.dataset.page,trusted:e.isTrusted,type:e.pointerType})
  },true)
}

async function run(browser,phone,legs){
  const out=resolve(dir,phone?'phone':'desktop')
  await mkdir(out,{recursive:true})
  const page=await browser.newPage({viewport:phone?upright:desktop,offline:true,hasTouch:phone,
    recordVideo:{dir:out,size:phone?{width:844,height:844}:desktop}})
  page.setDefaultTimeout(Number(env.FLIGHT_TIMEOUT||180000))
  const cdp=await page.context().newCDPSession(page)
  const report={url,phone,legs,errors:[],captures:[],passed:false}
  page.on('request',r=>{if(/^(https?|wss?):/.test(r.url()))report.errors.push(r.url())})
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE|CONTEXT_LOST/.test(m.text()))
      report.errors.push(m.text().slice(0,300))
  })
  const press=selector=>phone?page.locator(selector).tap():page.locator(selector).click()
  const text=selector=>page.locator(selector).innerText()
  async function visit(zone){
    if(await page.locator('#walkMore').isVisible())await press('#walkMore')
    await press('[data-place='+zone+']')
  }
  const choose=async(id,value)=>{
    const control=page.locator('#'+id)
    await control.scrollIntoViewIfNeeded()
    await control.selectOption(value)
    assert.equal(await control.inputValue(),value)
  }
  let leg='',first=0,powered=false
  async function snap(id,camera,where){
    const label=leg+'-'+id
    let ready
    if(camera){
      const match=await page.waitForFunction(({first,camera,where,powered})=>{
        const a=window.journeyAudit,f=a.frames.at(-1),scene=document.getElementById('scene')
        return a.frames.length>first&&f.camera===camera&&scene.dataset.camera===camera&&
          (where?f.where===where:f.seat==='pilot'&&f.brake==='PARK BRAKE')&&
          (!powered||/^APU (?:[2-9]\d|100)%\s+HYD [1-9]\d*%/.test(f.data))&&
          f.viewport[0]===innerWidth&&f.viewport[1]===innerHeight&&
          f.css[0]===scene.clientWidth&&f.css[1]===scene.clientHeight&&document.getElementById('loading').hidden&&a.frames.length
      },{first,camera,where,powered})
      ready=await match.jsonValue()
      await match.dispose()
      await page.screenshot({path:resolve(out,label+'.png')})
    }
    const sample=await page.evaluate(()=>{
      const a=window.journeyAudit,$=id=>document.getElementById(id)
      const visible=id=>!!$(id).getClientRects().length&&getComputedStyle($(id)).visibility!=='hidden'
      const show=id=>[...$(id).querySelectorAll('button')].some(b=>b.getClientRects().length&&getComputedStyle(b).visibility!=='hidden')
      const card=$('departurePanel').getBoundingClientRect()
      const blocked=[...$('departurePanel').querySelectorAll('button')].filter(node=>{
        const b=node.getBoundingClientRect()
        if(!b.width||!b.height)return false
        return b.bottom>card.bottom+.5||b.top<card.top-.5||
          !node.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
      }).map(node=>node.dataset.ground)
      return {count:a.frames.length,frame:a.frames.at(-1),objects:a.objects,lost:a.lost,page:$('app').dataset.page,
        blocked,push:visible('push'),
        clean:$('app').classList.contains('clean'),seat:$('app').dataset.seat,perspective:$('app').dataset.perspective,
        ui:show('controls')&&show('actions')&&visible('departurePanel'),walk:visible('walkInfo')&&visible('walkAct'),
        pad:show('walkPad'),touch:show('touch'),readout:$('readout').textContent,quality:$('quality').value,
        glError:$('app').dataset.page==='home'?$('scene').getContext('webgl2').getError():null}
    })
    const {usedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage')
    report.captures.push({label,ready,...sample,usedSize,backingStorageSize})
    first=sample.count
    console.log(label,sample.count,sample.frame?.calls,'draws',sample.objects.Texture,'textures')
    assert.deepEqual(report.errors,[])
    assert.ok(!sample.clean&&!sample.lost,label)
    assert.equal(sample.quality,env.QUALITY||'1')
    assert.equal(sample.page,camera?'flight':'home')
    if(camera){
      const {calls,triangles,model,css:[w,h],buffer:[x,y]}=sample.frame
      assert.equal(sample.frame.camera,camera)
      assert.equal(sample.frame.airbus,model==='a380')
      assert.ok(calls>0&&triangles>0&&leg.startsWith(model+'-'),label)
      assert.ok(x>0&&y>0&&Math.abs(x*h-y*w)<=Math.max(w,h),label+' aspect')
      assert.equal(sample.perspective,camera==='external'?'third':'first')
      assert.ok(where?sample.walk:sample.ui,label+' HUD')
      assert.equal(where?sample.pad:sample.touch,phone,label+' controls')
      if(!where){
        assert.match(sample.readout,/IAS.*ALT.*HDG/)
        assert.deepEqual(sample.blocked,[],label+' inaccessible ground control')
        if(powered)assert.ok(sample.push,label+' missing pushback')
      }
    }else{
      const previous=report.captures.at(-2).objects
      assert.equal(sample.glError,0)
      for(const key of ['Texture','Buffer'])assert.ok(sample.objects[key]<previous[key],label+' did not release '+key)
    }
  }
  try{
    await page.goto(url)
    assert.equal(page.url(),new URL(url).href)
    await page.locator('#start').waitFor({state:'visible'})
    await page.evaluate(observe)
    if(env.QUALITY){
      await press('nav [data-page=settings]')
      await choose('quality',env.QUALITY)
      await press('nav [data-page=home]')
    }
    for(const [model,weather] of legs){
      leg=model+'-'+weather
      powered=false
      const airbus=model==='a380'
      await press('#home [data-page=plan]')
      await choose('planModel',model)
      await choose('stage','takeoff')
      await choose('weather',weather)
      await press('#accept')
      assert.equal(await text('#typeName'),models[model])
      assert.equal(await text('#skyName'),skies[weather])
      if(weather==='sunset'){
        await press('#start')
        await page.locator('#loading').waitFor({state:'hidden'})
        await page.locator('#departurePanel').waitFor({state:'visible'})
        const parking='#standControls [data-ground=parking]'
        if(await text(parking)==='设置驻车')await press(parking)
        await page.waitForFunction(()=>document.getElementById('groundMode').textContent==='PARK BRAKE')
      }else{
        await press('#boarding')
        await snap('gate','walk','登机口 G01')
        await visit(airbus?'upper':'cabin')
        await snap('cabin','walk',airbus?'上层客舱':'主客舱')
        // Gate boarding is a full journey on both aircraft. The 747
        // main-cabin shortcut from free exploration does not apply here.
        if(!airbus){
          assert.match(await text('#walkAct'),/沿内梯上楼/)
          await visit('upper')
        }
        assert.match(await text('#walkAct'),/走到驾驶舱/)
        await press('#walkAct')
        await page.waitForFunction(()=>document.getElementById('walkAct').textContent.includes('进入驾驶舱'))
        assert.match(await text('#walkAct'),/进入驾驶舱/)
        await press('#walkAct')
        const apu='#engineControls [data-ground=apu]'
        await page.locator(apu).waitFor({state:'visible'})
        assert.match(await page.locator('#groundData').textContent(),/^APU 0%\s+HYD 0%/)
        await press(apu)
        assert.match(await page.locator('#notice').textContent(),/先接通蓄电池/)
        assert.equal(await page.locator(apu+'.active').count(),0)
        await press('#engineControls [data-ground=battery]')
        await press(apu)
        assert.equal(await page.locator(apu+'.active').count(),1)
        // A nonzero hydraulic reading and >=20% spool validate the
        // response beyond the switch indication, with no game clock edits.
        powered=true
      }
      await snap('cockpit','cockpit')
      await press('#pause')
      await checkPause(page)
      await press('#resume')
      if(phone){
        await page.setViewportSize(sideways)
        await snap('landscape','cockpit')
      }
      await press('#perspective')
      await snap('external','external')
      await press('#exit')
      await page.locator('#start').waitFor({state:'visible'})
      await snap('home')
      if(powered){
        const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('flightSim.history'))?.[0])
        assert.ok(saved?.aircraft?.includes(models[model])&&saved.seconds>=1,leg+' not saved')
        assert.equal(saved.conditions.weather,weather)
        report.captures.at(-1).saved=[saved.aircraft,saved.seconds,saved.conditions.weather]
      }
      if(phone)await page.setViewportSize(upright)
    }
    const inputs=await page.evaluate(()=>window.journeyAudit.actions)
    assert.ok(inputs.length&&inputs.every(x=>x.trusted&&x.type===(phone?'touch':'mouse')))
    assert.deepEqual(report.errors,[])
    report.passed=true
  }catch(error){
    report.errors.push(error.message)
    await page.screenshot({path:resolve(out,'failure.png'),timeout:60000}).catch(()=>{})
    throw error
  }finally{
    report.audit=await page.evaluate(()=>window.journeyAudit).catch(()=>null)
    await writeFile(resolve(out,'journey.json'),JSON.stringify(report,null,2))
    await page.close()
  }
}

const browser=await chromium.launch({executablePath:env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
try{
  const [day,night]=env.SWAP==='1'?['a380','b748']:['b748','a380']
  if(env.PHONE!=='1')await run(browser,false,[[day,'day'],[night,'sunset']])
  if(env.PHONE!=='0')await run(browser,true,[[night,'night']])
}finally{await browser.close()}
