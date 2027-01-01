import {coverageScript,compareDeck} from './deck-coverage.mjs'
import {shadowReviewPlugin} from './shadow-review.mjs'
import {arrivalReview} from './arrival-review.mjs'
import {cloudBands,cloudFlight,cloudReferencePlugin,cloudWing} from './cloud-bands.mjs'
import {wiperReview} from './wiper-review.mjs'
import {pilotFrame} from './pilot-frame.mjs'
import {climateReview,portraitClimate} from './climate-review.mjs'
import {holdReplay,holdReview} from './hold-review.mjs'
import {routeSkyReview} from './route-sky-review.mjs'
import {weatherFrameReplay,weatherFrameReview} from './weather-frame-review.mjs'
import {shadeReplay,shadeReview} from './shade-review.mjs'
import {deckLightReview} from './deck-light-review.mjs'
import {wetShellReview} from './wet-shell-review.mjs'
import {coverageReview} from './cloud-coverage.mjs'
import {visitReview} from './visit-review.mjs'
import {surveyReview} from './survey-review.mjs'
import {cabinMemoryReview,cloudMemoryReview,memoryReview} from './memory-review.mjs'
import {fanReview} from './fan-review.mjs'
import {flapReview} from './flap-review.mjs'
import {fieldLightsReview} from './field-lights-review.mjs'
import {paneOrbitReview,lightReview,cumulusReview,sweepReview,hemisphereReview,wetTrackReview,interiorLightReview,glazingReview,fogReview,layerReview,climbReview,skyReview,passengerRain} from './weather-review.mjs'
import {terminalView} from './terminal-view.mjs'
import {gateView} from './gate-view.mjs'
import {panelInteractions} from './panel-interaction.mjs'
import { interactions } from './interactive.mjs'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const base=resolve(process.env.REVIEW_DIR||'../../artifacts/flight-sim/review')
const src=resolve(process.env.SIM_ROOT||'.')
await mkdir(base,{recursive:true})
const read=p=>readFile(p,'utf8')
const scripts=await Promise.all([src+'/src/main.js','tests/replay.js','tests/memory-replay.js',
  'tests/survey-replay.js','tests/visit-replay.js'].map(read))
if(process.argv.slice(2).some(id=>id.startsWith('deck-cost')))scripts.push(coverageScript)
if(process.argv.slice(2).some(id=>id.startsWith('weather-frame')))scripts.push(weatherFrameReplay)
if(process.argv.slice(2).some(id=>id.startsWith('route-sky')))scripts.push(await read('tests/route-replay.js'))
if(process.argv.slice(2).some(id=>id.startsWith('hold-')))scripts.push(holdReplay)
if(process.env.CHECK_CLOUD_COLOR)scripts.push("import {cloudEncoding} from './render/cloud-pass.js'; window.reviewEncoding=cloudEncoding")
const inspectWing=process.env.CLOUD_WING_DIR||process.env.CHECK_CLOUD_BANDS
if(process.argv.slice(2).some(id=>id.startsWith('shade-coat')))scripts.push(shadeReplay)
const app=await build({
  plugins:[...(process.env.SHADOW_COMPARE?[shadowReviewPlugin]:[]),
    ...(process.argv.slice(2).includes('cloud-bands')||inspectWing?[cloudReferencePlugin]:[])],
  stdin:{contents:scripts.join('\n'),resolveDir:resolve(src,'src')},
  bundle:true,write:false,target:'es2020',minify:true,
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  loader:{'.svg':'text','.webp':'dataurl','.bin':'binary','.glb':'binary'}
})
const css=await read(src+'/style.css')
const html=(await read(src+'/index.html')).replace('/* bundle */',()=>css)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
try{
  const errors=[],records={}
  const width=Number(process.env.REVIEW_WIDTH||1440)
  const viewport={width,height:Math.round(width*9/16)}
  const recordVideo=process.env.REVIEW_VIDEO?{dir:base,size:viewport}:undefined
  const p=await browser.newPage({viewport,recordVideo})
  p.setDefaultTimeout(100000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',e=>{if(e.type()==='warning')console.warn(e.text().slice(0,300));if(e.type()==='error'||/GL_INVALID|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(e.text())){
    console.error(e.text().slice(0,420))
    errors.push(e.text())
  }})
  await p.route('https://local.test/',route=>route.fulfill({body:html,contentType:'text/html'}))
  await p.goto('https://local.test/')
  await p.addScriptTag({content:app.outputFiles[0].text})
  const playerUI=process.env.REVIEW_PLAYER_UI==='1'
  if(playerUI)await p.evaluate(()=>{window.reviewPlayerUI=true})
  if(process.env.CHECK_CLOUD_COLOR){
    await coverageReview(p,records)
    await coverageReview(p,records,4)
    await coverageReview(p,records,5)
  }
  const ids=process.argv.slice(2)
  for(const id of ids.length?ids:['home','hangar','takeoff','cruise','final','bay','city']){
    if(id.startsWith('deck-cost')){await compareDeck(p,id,records,base,viewport);continue}
    if(id==='terminal-review'){await terminalView(p,base,records);continue}
    if(id==='boarding-review'){await gateView(p,base,records);continue}
    const snap=async (name,view,action)=>{
      const data=await p.evaluate(params=>window.review(...params),[view,action])
      if(data)records[name]=data
      if(playerUI)assert.equal(await p.locator('#app').evaluate(el=>el.classList.contains('clean')),false,name+' hides the interface')
      await p.screenshot({path:base+'/'+name+'.png',timeout:90000,animations:'disabled'})
      console.log(name,data??'',new Date().toTimeString().slice(0,8))
    }
    if(['service','service-small','departure','reject','instruments','manual','automatic','mobile','practice-hk'].includes(id)){
      await interactions(p,id,base)
      continue
    }
    if(/^(papi-path|apron-light|paint-view|light-faces|reverse-entry|bay-shine)/.test(id)){await fieldLightsReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('route-sky')){await routeSkyReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('hold-')){await holdReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('weather-frame')){await weatherFrameReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('wet-shell')){await wetShellReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('shade-coat')){await shadeReview(p,id,records,snap,viewport);continue}
    if(id==='cloud-bands'){await cloudBands(p,records,snap,viewport);continue}
    if(id==='cloud-flight'){await cloudFlight(p,records,snap,viewport);continue}
    if(id.startsWith('pilot-frame')){await pilotFrame(p,id,records,snap,viewport);continue}
    if(id.startsWith('sky-deck')){await deckLightReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('arrival-visit')){await visitReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('survey-cache')){await surveyReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('memory-cabin')){await cabinMemoryReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('memory-cloud')){await cloudMemoryReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('memory-lens')){await memoryReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('fan-air')){await fanReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('trailing')){await flapReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('scatter')){await lightReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('cumulus')){
      const inspect=inspectWing?key=>cloudWing(p,records,snap,base,key):null
      await cumulusReview(p,id,records,snap,viewport,inspect)
      continue
    }
    if(id.startsWith('pane-climate')){await climateReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('pane-tall')){await portraitClimate(p,id,records,snap,viewport);continue}
    if(id.startsWith('wet-seat')){await wiperReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('wet-blade')){await sweepReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('dusk-turn')){await hemisphereReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('track-rain')){await wetTrackReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('roll-ui')){await arrivalReview(p,id,records,base,viewport);continue}
    if(id.startsWith('sky-cabin')){await interiorLightReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('nose-orbit')){await paneOrbitReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('nose-glass')){await glazingReview(p,id,records,snap,viewport);continue}
    if(/^(fog-views|shower-layer)/.test(id)){
      const prefs=await p.evaluate(()=>window.weatherDefaults())
      const inspect=id.startsWith('fog-views')?fogReview:layerReview
      try{await inspect(p,id,records,snap,viewport)}
      finally{
        await p.evaluate(state=>window.weatherDefaults(state),prefs)
        await p.setViewportSize(viewport)
      }
      continue
    }
    if(id==='through-cloud'){await climbReview(p,records,snap);continue}
    if(id.startsWith('coat-sky')){await skyReview(p,id,records,snap,viewport);continue}
    if(id.startsWith('pane-shower')){await passengerRain(p,id,records,snap,viewport);continue}
    if(id==='weather-log'){
      await p.setViewportSize({width:390,height:844})
      await p.evaluate(()=>{window.showHome();window.weatherLog()})
      await snap('weather-record')
      await p.getByRole('button',{name:/将天气带入/}).first().click()
      for(const [key,value] of Object.entries({weather:'night',qnh:977,wind:10,crosswind:-4,shear:12,gust:9,isaOffset:-7}))
        assert.equal(await p.locator('#'+key).inputValue(),String(value))
      await snap('weather-reuse')
      const rect=await p.locator('#accept').boundingBox()
      assert.ok(rect.y+rect.height<=844)
      await p.locator('#accept').click()
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('flightSim.settings')).gust),9)
      continue
    }
    if(id==='stop-review'){
      for(const model of ['b748','a380']){
        await p.setViewportSize(model==='b748'?viewport:{width:390,height:844})
        const state=await p.evaluate(model=>window.stopReview(model),model)
        assert.ok(state.touch&&!state.ended)
        const label=p.locator('#arrivalRange')
        assert.ok(await label.isVisible())
        assert.match(await label.innerText(),/估停/)
        console.log(model,await label.innerText())
        await snap(model+'-stopping')
      }
      continue
    }
    if(id==='fan-cut'){
      for(const model of ['b748','a380']){
        await p.evaluate(async model=>{
          window.fleetReview(model)
          await window.setup('cruise',true)
        },model)
        await snap(model+'-running','seat-engines','clean')
        const coast=await p.evaluate(()=>window.fanFailure(1,true))
        assert.ok(coast.idle>0&&coast.idle<1)
        await snap(model+'-coast','seat-engines','clean')
        const stopped=await p.evaluate(()=>window.fanFailure(7))
        assert.ok(stopped.idle===0&&stopped.windmill>10&&stopped.thrust<0)
        assert.notEqual(coast.phase,stopped.phase)
        console.log(model,coast,stopped)
        await snap(model+'-windmill','seat-engines','clean')
        await snap(model+'-fan','engine')
      }
      continue
    }
    if(id==='ridge-warning'){
      const sample=await p.evaluate(()=>window.ridgeReview())
      assert.ok(sample.ra>50&&sample.risk.urgent)
      console.log(sample)
      await snap('terrain-nd','seat-nd','clean')
      await snap(id,'seat-pfd','clean')
      continue
    }
    if(id==='roll-guidance'||id==='roll-wide'){
      const wide=id==='roll-wide',model=wide?'a380':'b748'
      if(wide)await p.setViewportSize({width:844,height:390})
      for(const stage of ['arm','active','manual']){
        const state=await p.evaluate(args=>window.rolloutReview(...args),[model,stage])
        assert.equal(state.model,model)
        assert.equal(state.flare,stage==='arm')
        assert.equal(state.roll,stage==='active')
        await snap(model+'-'+stage,'seat-pfd','clean')
      }
      await snap(model+'-runway','external','clean')
      const cdp=await p.context().newCDPSession(p)
      console.log(model,await p.evaluate(()=>window.countDraws()),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      continue
    }
    if(id==='wind-before'||id==='wind-plan'){
      await p.setViewportSize({width:390,height:844})
      await p.evaluate(()=>window.showPlan())
      await p.evaluate(newPlan=>{
        for(const [key,v] of Object.entries({wind:newPlan?-6:6,crosswind:-5,shear:12,crossShear:10,gust:5})){
          const el=document.getElementById(key)
          if(el){el.value=v;el.dispatchEvent(new Event('input'))}
        }
        document.getElementById('accept').scrollIntoView()
      },id==='wind-plan')
      await snap(id)
      if(id==='wind-plan'){
        await p.locator('#accept').click()
        const settings=await p.evaluate(()=>JSON.parse(localStorage.getItem('flightSim.settings')))
        assert.equal(settings.wind,-6)
        assert.equal(settings.crossShear,10)
        await p.setViewportSize(viewport)
        await p.evaluate(async()=>{await window.setup('final',true);await window.review('seat-status')})
        for(let i=0;i<5;i++)await p.locator('[data-control="aux:sysPage"]:visible').first().click({timeout:40000})
        assert.equal((await p.evaluate(()=>window.simulate(0,false))).system.instruments.sysPage,5)
        await snap('wind-deck','seat-status','clean')
      }
      continue
    }
    if(id==='return-turn'){
      await p.evaluate(()=>{window.showHome();window.fleetReview('b748','cola')})
      await p.click('#circuit')
      await p.waitForSelector('#walkAct')
      const advance=seconds=>p.evaluate(n=>window.walkFrame('',n),seconds)
      await advance(0)
      for(const duration of [20,44,0]){
        await p.click('#walkAct')
        if(duration)await advance(duration)
      }
      await p.click('#tripPilot')
      const result=await p.evaluate(()=>window.tripFrame('off','cockpit'))
      console.log('arrival',result.phase,result.station,result.ended)
      assert.equal(result.phase,'off')
      await p.click('#leave')
      await p.waitForSelector('#walkAct')
      const initial=await advance(0)
      assert.ok(initial.walk.turn)
      await p.click('#turnPause')
      assert.equal((await advance(2)).walk.turn.seconds,initial.walk.turn.seconds)
      await p.click('#turnPause')
      let last=0
      for(const [time,name] of [[8,'chocks'],[34,'cargo'],[72,'wide'],[94,'stairs'],[118,'bus'],[172,'done']]){
        await advance(time-last)
        last=time
        await snap('return-'+name)
      }
      assert.match(await p.locator('#meters').innerText(),/接送完成/)
      await p.click('#walkAct')
      const end=await advance(96)
      console.log('resumed',end.walk.zone)
      assert.ok(!end.walk.turn)
      assert.equal((await p.evaluate(()=>window.tripFrame())).phase,'done')
      continue
    }
    if(id==='weather-pass'||id==='weather-night'){
      if(id==='weather-pass'){
        await p.evaluate(()=>window.setup('takeoff',true))
        await snap('dry-stand','external')
        await p.evaluate(()=>window.setup('cruise'))
        await snap('sunset-wing','wing')
      }
      await p.evaluate(()=>window.setup('final'))
      await snap('shower-deck','cockpit','descend')
      await p.evaluate(()=>window.review('seat-pilot'))
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      assert.equal((await p.evaluate(()=>window.simulate(0))).mode,'passenger')
      await snap('shower-cabin')
      await snap('shower-strip','tail','land')
      continue
    }
    if(id.startsWith('own-')){
      const wide=id.includes('380'),phone=id.includes('phone')
      await p.setViewportSize(phone?{width:390,height:844}:viewport)
      await p.evaluate(([wide,phone,night])=>window.boardingScene(wide?'a380':'b748',wide?'circuitJP':'circuit',phone||night?'night':'day',phone),[wide,phone,id.includes('night')])
      const click=async button=>{
        if(await p.locator('#walkMore').isVisible()&&await p.locator('#walkMore').getAttribute('aria-expanded')==='false')await p.click('#walkMore')
        await p.click('#'+button,{timeout:20000})
      }
      await click('ownTurn')
      const step=async seconds=>p.evaluate(n=>window.walkFrame('',n),seconds)
      if(id.includes('tug')){
        for(let i=0;i<6;i++)await p.click('#turnView')
        if(id.includes('motion')){
          const samples=[]
          assert.equal((await step(29)).walk.turn.angle,6)
          for(const frames of [120,2,10]){
            const sample=await p.evaluate(n=>window.motionDraws(n),frames)
            assert.equal(sample.error,0)
            samples.push(sample)
          }
          console.log(id,samples)
          records[id+'-motion']=samples
          await snap(id+'-motion')
          await step(19.9)
        }else assert.equal((await step(50)).walk.turn.angle,6)
        const refresh=await p.evaluate(()=>window.refreshTurnMirror())
        console.log(id,refresh,"draws after camera change")
        const cdp=await p.context().newCDPSession(p)
        console.log(id,await p.evaluate(()=>window.countDraws(true)), "draws",Math.round((await cdp.send("Runtime.getHeapUsage")).usedSize/1048576),"MiB")
        await cdp.detach()
        await snap(id)
        await p.click('#turnView')
        await step(0)
        await snap(id+'-handoff')
        continue
      }
      await step(0)
      await p.click('#turnView')
      assert.equal((await step(0)).walk.turn.angle,1)
      for(let i=1;i<7;i++)await p.click('#turnView')
      assert.equal((await step(0)).walk.turn.angle,0)
      let last=0
      for(const [time,title] of [[8,'chocks'],[32,'cargo'],[49,'dolly'],[70,'wide'],[90,'stairs'],[111,'bus'],[171,'done']]){
        await step(time-last)
        last=time
        console.log(await p.locator('#meters').innerText())
        await snap(id+'-'+title)
      }
      assert.match(await p.locator('#meters').innerText(),/接送完成/)
      const cdp=await p.context().newCDPSession(p)
      console.log(id,await p.evaluate(()=>window.countDraws(true)),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      await p.click('#walkAct')
      await step(0)
      continue
    }
    if(id==='stairs'||id==='stairs-night'){
      if(id==='stairs-night')await p.setViewportSize({width:390,height:844})
      assert.equal(await p.evaluate(n=>window.busFinish(n,true),id==='stairs-night'),3)
      await snap(id)
      continue
    }
    if(id==='bus-finish'||id==='bus-finish-night'){
      const night=id==='bus-finish-night'
      if(night)await p.setViewportSize({width:390,height:844})
      assert.deepEqual(await p.evaluate(n=>window.busFinish(n),night),[1,11])
      if(!night){
        await p.evaluate(()=>window.busAxle())
        await snap(id+"-axle")
        await p.evaluate(()=>window.walkFrame())
      }
      await snap(id)
      await p.evaluate(()=>window.walkFrame('',34))
      await snap(id+'-departure')
      const cdp=await p.context().newCDPSession(p)
      console.log(id,await p.evaluate(()=>window.countDraws(true)),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      continue
    }
    if(id==='remote'||id==='remote-night'){
      const night=id==='remote-night'
      if(night)await p.setViewportSize({width:390,height:844})
      await p.evaluate(n=>window.boardingScene(n?'b748':'a380',n?'circuit':'circuitJP',n?'night':'day',n),night)
      const frame=seconds=>p.evaluate(s=>window.walkFrame('',s),seconds)
      const click=async name=>{
        if(await p.locator('#walkMore').isVisible())await p.click('#walkMore')
        await p.locator('#'+name).click({timeout:40000})
      }
      await frame(1)
      await click('spotter')
      await click('arrivalDrill')
      await frame(207)
      assert.equal(await p.locator('#where').innerText(),'OC21')
      await click('bayFollow')
      let previous=208
      for(const [time,name,expected] of [[night?431:303,'turn','进位'],[night?450:321,'stop','关车'],[night?463:334,'chocks','放置轮挡'],[night?492:364,'ready','地勤就位']]){
        await frame(time-previous)
        previous=time
        const state=await p.locator('#meters').innerText()
        console.log(name,state)
        assert.ok(state.includes(expected+' R2'))
        assert.equal(await p.locator('#where').innerText(),'BW73')
        await snap(id+'-'+name)
      }
      await click('bagAction')
      await frame(12)
      await click('bagAction')
      await frame(5)
      assert.match(await p.locator('#meters').innerText(),/卸载暂停/)
      await click('bagAction')
      await frame(21)
      assert.match(await p.locator('#meters').innerText(),/卸载 3\/6/)
      await snap(id+'-belt')
      await frame(30)
      assert.match(await p.locator('#meters').innerText(),/卸载完成/)
      assert.ok(await p.locator('#bagAction').isHidden())
      await snap(id+'-complete')
      await click('stairsAction')
      await frame(7)
      await snap(id+'-docking')
      await frame(24)
      assert.match(await p.locator('#meters').innerText(),/可离机/)
      const busView=async(name,label)=>{
        await click('busView')
        await frame(0)
        assert.equal(await p.locator('#busView').textContent(),label)
        if(name)await snap(id+'-'+name)
      }
      await busView('front','查看车尾')
      await busView(null,'近看客梯')
      await busView('stairs','机位全景')
      await busView(null,'近看摆渡车')
      await click('stairsAction')
      await frame(19)
      await click('stairsAction')
      await frame(5)
      assert.match(await p.locator('#meters').innerText(),/离机暂停/)
      await click('stairsAction')
      await frame(7)
      await snap(id+'-passengers')
      assert.match(await p.locator('#meters').innerText(),/已上车 2\/12/)
      await frame(22)
      await busView('boarding','查看车尾')
      await frame(34)
      await snap(id+'-departed')
      assert.match(await p.locator('#meters').innerText(),/接送完成/)
      assert.ok(await p.locator('#stairsAction').isHidden())
      await busView('rear','近看客梯')
      await busView('withdrawn','机位全景')
      await busView('overview','近看摆渡车')
      const cdp=await p.context().newCDPSession(p)
      console.log(id,await p.evaluate(()=>window.countDraws(true)),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      continue
    }
    if(id==='arrival'||id==='arrival-night'){
      const night=id==='arrival-night'
      if(night)await p.setViewportSize({width:390,height:844})
      await p.evaluate(n=>window.boardingScene(n?'b748':'a380',n?'circuit':'circuitJP',n?'night':'day',n),night)
      const frame=seconds=>p.evaluate(s=>window.walkFrame('',s),seconds)
      const click=async name=>{
        if(await p.locator('#walkMore').isVisible())await p.click('#walkMore')
        await p.locator('#'+name).click({timeout:40000})
      }
      await frame(1)
      await click('spotter')
      if(night){
        await click('rejectDrill')
        await frame(134)
      }
      await click('arrivalDrill')
      assert.ok(await p.locator('#arrivalDrill').isHidden())
      const checks=night?[[10,'final','五边进近'],[27,'missed','复飞']]:
        [[40,'final','获准着陆'],[23,'flare','拉平'],[10,'roll','着陆滑跑'],[83,'exit','脱离 B'],[35,'resume','获准进入跑道']]
      for(const [dt,label,expected] of checks){
        await frame(dt)
        const state=await p.locator('#meters').innerText()
        console.log(label,state)
        assert.ok(state.includes(expected))
        assert.equal(await p.locator('#where').innerText(),label==='resume'?'OC21':'BW73')
        await snap(id+'-'+label)
      }
      const cdp=await p.context().newCDPSession(p)
      console.log(id,await p.evaluate(()=>window.countDraws(true)),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      continue
    }
    if(id==='requeue'||id==='requeue-night'){
      const night=id==='requeue-night'
      if(night)await p.setViewportSize({width:390,height:844})
      await p.evaluate(n=>window.boardingScene(n?'b748':'a380',n?'circuit':'circuitJP',n?'night':'day',n),night)
      const frame=seconds=>p.evaluate(s=>window.walkFrame('',s),seconds)
      const click=async name=>{
        if(await p.locator('#walkMore').isVisible())await p.click('#walkMore')
        await p.locator('#'+name).click({timeout:30000})
      }
      await frame(1)
      await click('spotter')
      for(const armed of [true,false,true]){
        await click('rejectDrill')
        assert.equal(await p.locator('#rejectDrill').getAttribute('aria-pressed'),String(armed))
      }
      let previous=1
      for(const [seconds,phase,label] of [[night?162:131,'reject',/中断起飞/],
        [night?269:178,'exit',night?/脱离 B3/:/脱离 B2/],[night?310:215,'next',/获准进入跑道/]]){
        await frame(seconds-previous)
        previous=seconds
        const info=await p.locator('#meters').innerText(),tag=await p.locator('#where').innerText()
        console.log(seconds,tag,info)
        assert.match(info,label)
        assert.equal(tag,phase==='next'?'MD58':'OC21')
        await snap(id+'-'+phase)
      }
      const cdp=await p.context().newCDPSession(p)
      console.log(id,await p.evaluate(()=>window.countDraws(true)),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      continue
    }
    if(id==='spotter'||id==='spotter-night'){
      const night=id==='spotter-night'
      if(night)await p.setViewportSize({width:390,height:844})
      await p.evaluate(n=>window.boardingScene(n?'b748':'a380',n?'circuit':'circuitJP',n?'night':'day',n),night)
      const frame=seconds=>p.evaluate(s=>window.walkFrame('',s),seconds)
      const start=(await frame(1)).walk
      if(await p.locator('#walkMore').isVisible())await p.click('#walkMore')
      await p.locator('#spotter').click({timeout:6000})
      const turn=await frame(night?111:84)
      assert.equal(turn.walk.spotter,true)
      console.log(id,await p.locator('#meters').innerText())
      await snap(id+'-entry')
      const climb=await frame(night?70:65)
      assert.equal(climb.walk.spotter,true)
      console.log(id,await p.locator('#meters').innerText())
      assert.match(await p.locator('#meters').innerText(),/已离地/)
      await snap(id+'-climb')
      const cdp=await p.context().newCDPSession(p)
      console.log(id,await p.evaluate(()=>window.countDraws(true)),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      await p.click('#walkAct')
      const end=(await frame(0)).walk
      assert.ok(!end.spotter&&end.zone===start.zone&&end.x===start.x&&end.z===start.z)
      continue
    }
    if(id==='departure-hk'||id==='departure-jp'){
      for(const stage of ['entry','lined','climb']){
        const scenario=stage==='entry'?(id==='departure-hk'?'circuit':'circuitJP'):null
        console.log(id,await p.evaluate(([scenario,stage])=>window.departureReview(scenario,stage),[scenario,stage]))
        await snap(id+'-'+stage)
      }
      continue
    }
    if(id==='taxi-hold'){
      await p.evaluate(()=>window.setup('takeoff',true,false,'night'))
      const end=await p.evaluate(()=>window.queueReview(162))
      assert.deepEqual(end.map(t=>t.s),[121,204])
      await snap(id,'external','traffic-hold')
      continue
    }
    if(id==='taxi-traffic'||id==='taxi-night'){
      await p.setViewportSize(viewport)
      await p.evaluate(night=>window.setup('takeoff',true,false,night?'night':'day'),id==='taxi-night')
      const queue=seconds=>p.evaluate(seconds=>window.queueReview(seconds),seconds)
      const first=await queue(1)
      assert.equal(first.length,2)
      await snap(id+'-map','seat-nd','clean')
      await snap(id+'-outside','external','traffic-view')
      const cdp=await p.context().newCDPSession(p)
      console.log(id,await p.evaluate(()=>window.countDraws()),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      const stopped=await queue(161)
      assert.ok(stopped.every(t=>t.phase==='hold'))
      console.log(id,first,stopped)
      await snap(id+'-hold','seat-nd','clean')
      continue
    }
    if(id==='air-data'){
      await p.evaluate(async()=>{
        await window.gustReview()
        await window.review('seat-status')
      })
      for(let i=0;i<4;i++)await p.locator('[data-control="aux:sysPage"]:visible').first().click({timeout:6000})
      assert.equal((await p.evaluate(()=>window.simulate(0,false))).system.instruments.sysPage,4)
      await snap('air-data','seat-status','clean')
      continue
    }
    if(id==='speed-brake'){
      await p.evaluate(()=>window.setup('cruise',false,false,'day'))
      for(const detent of [1,2,0]){
        await p.keyboard.press('d')
        const state=await p.evaluate(()=>window.simulate(1,false))
        assert.equal(state.system.flightBrake,detent)
        console.log(id,detent,state.system.spoiler)
        if(detent===1)await snap('half-brake','seat-power','clean')
        if(detent===2)await snap('flight-brake','wing','clean')
      }
      continue
    }
    if(id==='trajectory'){
      assert.equal(await p.evaluate(()=>window.trajectoryReview()),false)
      await snap(id,'seat-pfd','clean')
      continue
    }
    if(id==='speed-trend'){
      await p.evaluate(()=>window.setup('takeoff',true))
      await snap('accelerate','seat-pfd','speed-up')
      await snap('decelerate','seat-pfd','slow-down')
      continue
    }
    if(id==='standby-cut'){
      for(const model of ['b748','a380']){
        await p.evaluate(async model=>{
          window.fleetReview(model,model==="a380"?"chinasouthernairlines":"lufthansa")
          await window.setup('cruise',true)
        },model)
        await snap(model+'-standby-before','seat-standby','clean')
        const fail=await p.evaluate(()=>window.standbyCut(false))
        assert.equal(fail.bus,false)
        assert.ok(fail.seconds<1800&&fail.seconds>1799)
        await snap(model+'-standby-bat','seat-standby','clean')
        assert.equal((await p.evaluate(()=>window.standbyCut(true))).bus,true)
        await snap(model+'-standby-bus','seat-standby','clean')
      }
      continue
    }
    if(id==='qnh-plan'){
      await p.setViewportSize({width:390,height:844})
      await p.evaluate(()=>window.openPressurePlan())
      await p.selectOption('#stage','takeoff')
      await p.locator('#isaOffset').focus()
      await p.keyboard.press('End')
      assert.equal(await p.locator('#isaValue').innerText(),'+25 °C')
      const q=p.locator('#qnh')
      await q.focus()
      await p.keyboard.press('Home')
      await p.keyboard.press('ArrowRight')
      assert.equal(await p.locator('#qnhValue').innerText(),'971 hPa')
      assert.equal(await p.locator('#fieldTemp').innerText(),'40 °C')
      assert.equal(await p.locator('#fieldPA').innerText(),'1201 ft')
      assert.equal(await p.locator('#fieldDA').innerText(),'4263 ft')
      await p.locator('#shear').focus()
      await p.keyboard.press('End')
      assert.equal(await p.locator('#shearValue').innerText(),'增加逆风 15 kt')
      await snap('pressure-plan')
      await p.locator('#accept').click()
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('flightSim.settings')).qnh),971)
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('flightSim.settings')).isaOffset),25)
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('flightSim.settings')).shear),15)
      await p.setViewportSize(viewport)
      await p.evaluate(()=>window.setup('takeoff',true))
      assert.equal((await p.evaluate(()=>window.simulate(0,false))).system.instruments.baro,971)
      await snap('field-qnh','seat-pfd','clean')
      await snap('field-thermal','seat-engines','clean')
      await p.evaluate(()=>window.pressureSTD())
      await snap('field-std','seat-pfd','clean')
      continue
    }
    if(id==='panel-baro'||id==='panel'||id==='panel-before'||id==='panel-images'||id==='panel-audit'||id==='panel-rain'){
      await panelInteractions(p,snap,id,base)
      continue
    }
    if(id==='airbus-interior'){
      await p.evaluate(()=>{window.fleetReview('a380','chinasouthernairlines');return window.setup('takeoff',true)})
      for(const view of ['wide','pilot','modes','power','fmc'])await snap('a380-'+view,'seat-'+view,'clean')
      await p.evaluate(()=>window.review('seat-pilot'))
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      for(const [zone,name] of [[3,'upper'],[4,'first'],[1,'main']]){
        await p.locator('[data-zone="'+zone+'"]').click()
        await p.evaluate(()=>window.simulate(0))
        await snap('a380-'+name)
      }
      await p.evaluate(()=>window.fleetReview('b748'))
      continue
    }
    if(id==='a380-flight'){
      await p.evaluate(()=>{window.fleetReview('a380','huawei');return window.setup('bay',true)})
      await snap('a380-bay','external')
      await snap('a380-wing','wing')
      await snap('a380-tail','tail')
      await snap('a380-pilot','seat-pilot','clean')
      await p.evaluate(()=>window.fleetReview('b748'))
      continue
    }
    if(id==='airbus'){
      await p.evaluate(()=>{window.fleetReview('a380','chinasouthernairlines');return window.setup('hangar')})
      for(const [name,view,pos] of [['hangar','external'],['profile','external','broadside'],['engine','engine'],['port','external','port']])
        await snap('a380-'+name,view,pos)
      await p.evaluate(()=>window.fleetReview('a380','huawei'))
      await snap('a380-huawei','external')
      await p.evaluate(()=>window.setup('bay',true))
      await snap('a380-bay','external')
      await snap('a380-wing','wing')
      await snap('a380-tail','tail')
      await p.evaluate(()=>window.fleetReview('b748'))
      continue
    }
    if(id==='journey'||id==='a380-trip'){
      const wide=id==='a380-trip'
      await p.evaluate(wide=>{
        window.fleetReview(wide?'a380':'b748',wide?'huawei':'cola')
        window.showHome()
      },wide)
      const capture=async(name,goal,camera,clean=false)=>{
        const report=await p.evaluate(args=>window.tripFrame(...args),[goal,camera,clean])
        console.log(name,report.phase,report.ended,report.reason,report.zone,report.time)
        assert.equal(report.ended,'')
        if(name)await p.screenshot({path:base+'/'+(wide?'a380-':'')+name+'.png',timeout:90000,animations:'disabled'})
        return report
      }
      await p.locator('#circuit').click()
      await p.waitForSelector('#walkAct',{timeout:90000})
      await p.evaluate(()=>window.stopClock())
      const walkFor=async seconds=>p.evaluate(t=>window.walkFrame('',t),seconds)
      const act=()=>p.locator('#walkAct').click()
      const state=await p.evaluate(()=>window.simulate(0,false))
      assert.equal(state.model,wide?'a380':'b748')
      assert.equal(state.livery,wide?'huawei':'cola')
      await capture('boarding-stand')
      await act()
      assert.equal((await walkFor(20)).walk.zone,'cabin')
      await act()
      assert.equal((await walkFor(44)).walk.zone,'upper')
      await act()
      await capture('trip-start')
      await p.setViewportSize({width:390,height:844})
      await capture('trip-mobile')
      await p.setViewportSize({width,height:Math.round(width*9/16)})
      await p.locator('#tripPilot').click()
      await capture('trip-tug','tug','external',true)
      await p.mouse.move(0,0)
      await capture('trip-taxi','taxi','cockpit')
      assert.equal((await capture('trip-turn','taxiing','cockpit')).phase,'taxi')
      await p.locator('#speed').click()
      assert.equal(await p.locator('#speed').innerText(),'2×')
      await capture('trip-cruise','cruise','external')
      await capture('trip-route','','cockpit')
      await p.locator('#returnStand').click()
      await p.mouse.move(0,0)
      await p.evaluate(()=>{document.getElementById('notice').hidden=true})
      await capture('trip-roll','roll','cockpit')
      await capture('trip-exit','exit','external',true)
      await capture('trip-stand','stand-in','external',true)
      const done=await capture('trip-off','off','cockpit')
      assert.equal(done.phase,'off')
      assert.ok(Math.abs(done.station-366)<1)
      assert.ok(done.landing&&done.landing.rate<0)
      await p.locator('#leave').click()
      await p.waitForSelector('#walkAct')
      assert.ok((await walkFor(0)).walk.turn)
      await walkFor(171)
      assert.match(await p.locator('#meters').innerText(),/接送完成/)
      await act()
      assert.ok(['gate','apron'].includes((await walkFor(96)).walk.zone))
      const landed=await capture('trip-end')
      assert.equal(landed.phase,'done')
      assert.equal(landed.time,done.time)
      await p.locator('#walkExit').click()
      await p.locator('nav [data-page=record]').click()
      const record=p.locator('#history p').first()
      assert.match(await record.innerText(),wide?/A380-800 · 华为/:/747-8 · 可口可乐/)
      await record.locator('button').click()
      await p.waitForSelector('.db-credit')
      const phases=p.locator('.db-phases button')
      assert.ok(await phases.count()>6)
      await p.locator('.db-rate').selectOption('32')
      await p.locator('.db-play').click()
      await p.waitForFunction(()=>Number(document.querySelector('.db-seek').value)>120)
      await p.locator('.db-play').click()
      await p.locator('.db-seek').evaluate(el=>{el.value=String(Math.round(el.max*.52));el.dispatchEvent(new Event('input'))})
      await snap(wide?'a380-replay':'replay')
      await phases.filter({hasText:'接地'}).first().click()
      assert.equal(await p.locator('.db-phase').innerText(),'接地')
      await p.setViewportSize({width:390,height:844})
      await snap(wide?'a380-replay-mobile':'replay-mobile')
      await p.setViewportSize({width,height:Math.round(width*9/16)})
      await p.locator('.db-back').click()
      assert.ok(await p.locator('#debrief').isHidden())
      await p.evaluate(()=>{window.fleetReview('b748');window.showHome()})
      console.log(id,'round trip, walk-off, playback and scrubbing verified')
      continue
    }
    if(id==='rain-cruise'||id==='rain-approach'){
      const high=id==='rain-cruise'
      const state=await p.evaluate(async high=>{
        window.fleetReview(high?'b748':'a380',high?'cola':'chinasouthernairlines')
        await window.setup(high?'cruise':'final',false,false,'night')
        return window.glassReadout()
      },high)
      console.log(id,state)
      assert.equal(state.wet,true)
      if(!process.env.SIM_ROOT)assert.equal(state.film,high?0:1)
      const cdp=await p.context().newCDPSession(p)
      await snap(id,'seat-pilot','clean')
      console.log(id,await p.evaluate(()=>window.countDraws()),'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      await cdp.detach()
      continue
    }
    if(id==='cone-calm'||id==='cone-wind'){
      const state=await p.evaluate(strong=>window.coneReview(strong),id==='cone-wind')
      assert.equal(state.walk.zone,'apron')
      await snap(id)
      continue
    }
    if(id==='service-day'||id==='service-night'){
      const night=id==='service-night'
      await p.evaluate(n=>window.boardingScene(n?'b748':'a380',n?'circuit':'circuitJP',n?'night':'day',true),night)
      const state=await p.evaluate(()=>window.walkFrame('service',5,{first:true}))
      assert.equal(state.walk.zone,'apron')
      await snap(id)
      console.log(id,await p.evaluate(()=>window.countDraws()),'draws')
      continue
    }
    if(id==='gate-transfer'||id==='gate-transfer-night'){
      const night=id==='gate-transfer-night',model=night?'b748':'a380'
      const result=await p.evaluate(async({model,night})=>{
        await window.boardingScene(model,night?'circuit':'circuitJP',night?'night':'day',true)
        await window.walkFrame('',1.5)
        return [window.strideReview(),window.strideReview(30),window.strideReview(39)]
      },{model,night})
      for(const sample of result)assert.deepEqual(sample,{strikes:6,pulses:12})
      console.log(model,result)
      const cdp=await p.context().newCDPSession(p)
      const frame=async place=>p.evaluate(place=>window.walkFrame(place,0,{jetway:true,first:true,boardTime:72}),place)
      for(const [w,h,place] of [[390,844,'cabin'],[844,390,'upper'],[width,Math.round(width*9/16),'flightdeck']]){
        await p.setViewportSize({width:w,height:h})
        const state=await frame(place)
        assert.equal(state.walk.zone,place==='flightdeck'?'upper':place)
        assert.ok(await p.locator('#walkAct').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
        assert.ok(await p.locator('#scene').evaluate(canvas=>
          Math.abs(canvas.width/canvas.height-canvas.clientWidth/canvas.clientHeight)<.02))
        assert.ok(await p.locator('#walkPad').isVisible())
        assert.ok(await p.evaluate(()=>{
          const rect=id=>document.getElementById(id).getBoundingClientRect()
          const info=rect('walkInfo'),pad=rect('walkPad'),act=rect('walkAct')
          return info.right<=innerWidth&&info.left>=0&&pad.right<act.left
        }))
        await snap('gate-'+place)
        if(place==='cabin'){
          const toggle=p.locator('#walkMore')
          await toggle.click()
          assert.equal(await toggle.getAttribute('aria-expanded'),'true')
          assert.equal(await p.locator('#walkRow [aria-current=location]').getAttribute('data-place'),'cabin')
          await snap('walk-grid')
          await p.keyboard.press('Escape')
          assert.equal(await toggle.getAttribute('aria-expanded'),'false')
          assert.ok(await p.locator('#overlay').isHidden())
          await toggle.click()
          const upper=p.locator('[data-place=upper]')
          if(night)await upper.press('Enter')
          else await upper.click()
          assert.match(await p.locator('#where').innerText(),/上层/)
          assert.equal(await toggle.getAttribute('aria-expanded'),'false')
          await frame('cabin')
          const read=()=>p.locator('#meters').innerText()
          const preview=await read()
          assert.match(preview,/驾驶舱 [45]\d m/)
          await p.locator('#walkAct').click()
          await p.evaluate(()=>window.walkFrame('',9))
          assert.ok(parseInt((await read()).split(' ')[1])<parseInt(preview.split(' ')[1]))
          assert.match(await p.locator('#walkAct').innerText(),/停止步行/)
          await snap('to-deck')
          await p.locator('#walkAct').click()
          assert.doesNotMatch(await p.locator('#walkAct').innerText(),/停止步行/)
        }
      }
      await p.locator('#walkAct').click()
      await p.waitForSelector('#walkPanel',{state:'hidden'})
      await snap('flightdeck','seat-pilot')
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      const calls=await p.evaluate(()=>window.countDraws())
      console.log(model,'boarded',calls,'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      assert.ok(calls>0)
      await snap('aboard')
      assert.ok(await p.locator('#servicePanel').evaluate(el=>el.scrollHeight<=el.clientHeight+1))
      await snap('stand','external')
      await cdp.detach()
      continue
    }
    if(id==='gate-light'){
      await p.evaluate(()=>window.boardingScene('b748','circuit','night'))
      const shots=[
        ['sill',['cabin',-.56,-27.23,-4.12,-27.78,-.07,20.77]],
        ['threshold',['cabin',-.56,-27.23,-4.12,-27.78,-.07,21.51]],
        ['pass',['bridge',-12.1,-44.82,-11.11,-44.87,-.45,.31]],
        ['aisle',['cabin',-1.11,-26.6,-1.82,-25.26,-.325,72]]
      ]
      for(const setting of [3,1]){
        assert.equal(await p.evaluate(n=>window.gateLight(n),setting),setting)
        for(const [name,pose] of shots){
          if(setting===1&&name==='pass')continue
          await p.evaluate(pose=>window.boardingFrame(pose),pose)
          await snap(name+'-'+setting)
        }
      }
      continue
    }
    if(id==='gate-seats'){
      await p.evaluate(()=>window.boardingScene('b748','circuit','day'))
      for(const [place,time,name] of [['upper',0,'upper-first'],['cabin',0,'queue'],['cabin',72,'seated'],['upper',72,'upper-last']]){
        const state=await p.evaluate(([place,boardTime])=>window.walkFrame(place,0,{first:true,jetway:true,boardTime}),[place,time])
        assert.equal(state.walk.zone,place)
        assert.ok(state.walk.jetway)
        await snap(name)
      }
      continue
    }
    if(id==='audit-day'||id==='audit-night'){
      const day=id==='audit-day',model=day?'b748':'a380'
      const cdp=await p.context().newCDPSession(p)
      await p.evaluate(async ({model,day})=>{
        window.fleetReview(model)
        await window.setup(day?'takeoff':'final',day)
      },{model,day})
      if(day)await snap('airport','terminal')
      await snap('pilot','seat-pilot',day?undefined:'impact')
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      const visit=async(zone,name)=>{
        await p.evaluate(zone=>{
          const b=document.querySelector('[data-zone="'+zone+'"]')
          const fold=document.querySelector('#foldService')
          if(!b.offsetWidth)fold.click()
          b.click()
          if(fold.getAttribute('aria-expanded')==='true')fold.click()
        },zone)
        assert.equal(await p.locator('[data-zone="'+zone+'"]').getAttribute('aria-pressed'),'true')
        const calls=await p.evaluate(()=>window.countDraws())
        assert.ok(calls>0)
        await snap(name)
        console.log(name,calls,'draws',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576),'MiB')
      }
      await visit(1,'main')
      await visit(3,'upper')
      await p.locator('#foldService').click()
      await p.locator('[data-station="crew"]').click()
      await p.locator('[data-cabin="upperLight:1"]').click()
      await p.locator('#foldService').click()
      assert.equal((await p.evaluate(()=>window.simulate(0))).system.cabin.upperLight,1)
      const half=await p.evaluate(()=>window.simulate(.75))
      assert.ok(Math.abs(half.system.cabin.output[3]-.5)<1e-8)
      assert.match(await p.locator('.serviceTitle small').innerText(),/50%/)
      await snap('upper-half')
      const settled=await p.evaluate(()=>window.simulate(.75))
      assert.equal(settled.system.cabin.output,null)
      assert.match(await p.locator('.serviceTitle small').innerText(),/夜间/)
      await snap('upper-dim')
      await visit(5,'window')
      if(!day){
        await p.locator('#swapWindow').click()
        await p.locator('#foldService').click()
        for(const [width,height] of [[390,844],[844,390]]){
          await p.setViewportSize({width,height})
          await p.evaluate(()=>window.simulate(0))
          assert.ok(await p.locator('[data-zone]').evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth&&b.getBoundingClientRect().right<=innerWidth)))
          await snap('mobile-'+width)
        }
        await p.setViewportSize({width,height:Math.round(width*9/16)})
      }
      await snap('external','external')
      await snap('return','seat-pilot')
      assert.ok(await p.locator('#servicePanel').isHidden())
      await cdp.detach()
      continue
    }
    if(id==='cabin-return'){
      await p.evaluate(()=>window.setup('takeoff',true))
      await snap('terminal','terminal')
      await snap('flightdeck','seat-pilot')
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      for(const zone of [1,5,6,1]){
        await p.evaluate(zone=>{
          const b=document.querySelector('[data-zone="'+zone+'"]')
          if(!b.offsetWidth)document.querySelector('#foldService').click()
          b.click()
        },zone)
        const calls=await p.evaluate(()=>window.countDraws())
        assert.ok(calls>0)
        console.log('cabin',zone,'WebGL draws',calls)
      }
      await snap('outside','external')
      await snap('return','seat-pilot')
      assert.ok(await p.locator('#servicePanel').isHidden())
      continue
    }
    if(id==='cabin-ride'||id==='cabin-night'){
      const night=id==='cabin-night'
      await p.evaluate(night=>{window.fleetReview(night?'a380':'b748');return window.setup('final',!night)},night)
      await p.evaluate(()=>window.review('seat-pilot','impact'))
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      const cdp=await p.context().newCDPSession(p)
      const inside=async (zone,name)=>{
        if(zone===6)await p.locator('#swapWindow').click()
        else await p.locator('[data-zone="'+zone+'"]').click()
        assert.equal(await p.locator('[data-zone="'+zone+'"]').getAttribute('aria-pressed'),'true')
        if(zone<5)await p.locator('#foldService').click()
        await p.mouse.move(5,5)
        await p.evaluate(()=>window.simulate(0))
        await snap(name)
        if(zone===1&&process.env.RIDER_SEQUENCE){
          for(let i=1;i<=6;i++){
            await p.evaluate(()=>window.rideBrake())
            await snap('brake-'+i)
          }
        }
        console.log('heap MiB',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576))
        if(zone!==5)await p.locator('#foldService').click()
      }
      await inside(0,'business')
      await inside(1,'premium')
      await inside(2,'rear')
      await inside(5,'left-window')
      await inside(6,'right-window')
      await cdp.detach()
      if(night){
        for(const [w,h] of [[390,844],[844,390]]){
          await p.setViewportSize({width:w,height:h})
          await p.evaluate(()=>window.simulate(0))
          assert.ok(await p.locator('[data-zone]').evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth)))
          await snap('zones-'+w)
        }
        await p.setViewportSize({width,height:Math.round(width*9/16)})
      }
      await p.evaluate(()=>window.fleetReview('b748'))
      continue
    }
    if(id==='cabindecks'){
      await p.evaluate(()=>window.setup('cruise',true))
      await p.evaluate(()=>window.review('seat-pilot'))
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      const frame=async (name,zone)=>{
        await p.locator('[data-zone="'+zone+'"]').click()
        assert.equal(await p.locator('[data-zone="'+zone+'"]').getAttribute('aria-pressed'),'true')
        await p.evaluate(()=>window.simulate(0))
        await snap(name)
      }
      await frame('inspect-upper',3)
      await p.locator('[data-station="crew"]').click()
      await p.locator('[data-cabin="upperLight:1"]').click()
      const state=await p.evaluate(()=>window.simulate(12))
      assert.equal(state.system.cabin.upperLight,1)
      assert.deepEqual(state.system.cabin.levels,[3,3,3])
      await snap('upper-dim')
      await frame('inspect-first',4)
      await frame('inspect-economy',2)
      continue
    }
    if(id==='nightdeck'){
      await p.evaluate(()=>window.setup('final'))
      await snap('finish-night','seat-pilot','clean')
      const glass=async offset=>{
        await p.evaluate(t=>window.glassFrame(t),offset)
        const {width:w,height:h}=p.viewportSize()
        return p.screenshot({clip:{x:Math.round(w*.18),y:Math.round(h*.2),width:Math.round(w*.64),height:Math.round(h*.29)},timeout:90000})
      }
      const paused=await glass(0)
      assert.ok(paused.equals(await glass(0)),'stationary clock should freeze the windshield')
      assert.ok(!paused.equals(await glass(.72)),'running clock should move the beads')
      assert.ok(paused.equals(await glass(0)),'replaying the same instant should restore identical droplets')
      console.log('windshield clock and replay verified')
      await snap('finish-night-power','seat-power','clean')
      continue
    }
    if(id==='finishes'){
      await p.evaluate(()=>window.setup('takeoff',true))
      for(const id of ['modes','power','wide','ceiling','pilot','fmc'])await snap('finish-'+id,'seat-'+id,'clean')
      continue
    }
    if(id==='labels'){
      await p.evaluate(()=>window.setup('final',true))
      const found=new Set()
      for(const name of ['wide','modes','power','ceiling','fmc','left','right','radios','pilot']){
        await p.evaluate(name=>window.review('seat-'+name),name)
        if(name==='fmc'){
          const page=async()=>p.evaluate(()=>window.simulate(0,false).fmc.page)
          assert.equal(await page(),'RTE')
          for(const [key,expected] of [['NEXT','PERF'],['PREV','RTE']]){
            await p.locator('[data-control="fmc:'+key+'"]:visible').first().click({timeout:6000})
            assert.equal(await page(),expected)
          }
          await p.mouse.move(0,0)
          await snap('flight-computer','seat-fmc','clean')
          await p.evaluate(()=>window.review('seat-fmc'))
        }
        const {ok,failed}=await p.evaluate(()=>{
          const ok=[],failed=[],tip=document.getElementById('deckTip')
          for(const b of document.querySelectorAll('#deckHits button:not([hidden])')){
            const r=b.getBoundingClientRect(),x=r.x+.5*r.width,y=r.y+.5*r.height
            if(document.elementFromPoint(x,y)!==b)continue
            b.dispatchEvent(new PointerEvent('pointermove',{clientX:x,clientY:y,pointerType:'mouse',bubbles:true}))
            if(tip.hidden||!/[一-龥]/.test(tip.innerText)||/undefined|NaN/.test(tip.innerText))failed.push(b.dataset.control)
            else ok.push(b.dataset.control)
          }
          return {ok,failed}
        })
        assert.deepEqual(failed,[])
        ok.forEach(key=>found.add(key))
      }
      const missing=await p.evaluate(keys=>[...new Set(Array.from(document.querySelectorAll('[data-control]'),b=>b.dataset.control).filter(c=>!c.startsWith('aux:tray')&&!keys.includes(c)))],[...found])
      console.log('Verified Chinese hover hints for',found.size,'distinct controls. Missing:',missing)
      assert.deepEqual(missing,[])
      const r=await p.locator('[data-control="disconnect"]:visible').first().boundingBox()
      await p.mouse.move(r.x+r.width/2,r.y+r.height/2)
      assert.match(await p.locator('#deckTip').innerText(),/驾驶盘断开按钮/)
      await p.screenshot({path:base+'/explain-disconnect.png',timeout:90000})
      await p.mouse.move(width*172/1672,Math.round(width*9/16)*694/941)
      assert.match(await p.locator('#deckTip').innerText(),/肩部加热|脚部加热|通风量/)
      continue
    }
    if(id==='trim'){
      await p.evaluate(()=>window.setup('bay',true))
      await p.keyboard.press('m')
      await p.keyboard.down('ArrowRight')
      await p.evaluate(()=>window.simulate(1,false))
      await p.keyboard.up('ArrowRight')
      await p.evaluate(()=>window.simulate(5,false))
      await p.keyboard.down('BracketRight')
      await p.evaluate(()=>window.simulate(.8))
      await p.keyboard.up('BracketRight')
      assert.ok(await p.locator('#trimBar').isVisible())
      await p.screenshot({path:base+'/manual-trim.png',timeout:90000})
      const trim=await p.locator('#trimAngle').textContent()
      console.log('trim',trim)
      await p.keyboard.press('m')
      assert.ok(await p.locator('#trimBar').isHidden())
      continue
    }
    if(id==='exit-plane'){
      await p.evaluate(()=>window.setup('final',true))
      await p.evaluate(()=>window.simulate())
      assert.ok(await p.locator('#leave').isHidden())
      await p.keyboard.press('l')
      const landed=await p.evaluate(()=>window.simulate(110))
      assert.equal(landed.ended,'着陆完成')
      console.log(landed.ended,landed.s,landed.throttle,await p.locator('#leaveAfter').isVisible())
      await p.locator('#leaveAfter').click()
      await p.locator('#walkAct').waitFor({state:'visible'})
      const frame=seconds=>p.evaluate(time=>window.walkFrame('',time),seconds)
      const descending=await frame(5)
      assert.equal(descending.walk.zone,'stairs')
      await p.screenshot({path:base+'/disembark.png',timeout:90000})
      const outside=await frame(17)
      assert.equal(outside.walk.zone,'apron')
      assert.equal(outside.s,landed.s)
      await p.keyboard.press('e')
      const cabin=await frame(18)
      assert.equal(cabin.walk.zone,'cabin')
      await p.keyboard.press('e')
      const ready=await frame(0)
      assert.equal(ready.view,'cockpit')
      assert.equal(ready.s,landed.s)
      assert.ok(await p.evaluate(()=>!document.querySelector('#seats').inert&&!document.querySelector('#servicePanel').inert))
      await p.locator('[data-seat="passenger"]').click()
      await p.locator('#servicePanel').waitFor({state:'visible'})
      await p.locator('[data-zone="2"]').click()
      assert.equal(await p.locator('[data-zone="2"]').getAttribute('aria-pressed'),'true')
      await p.locator('[data-seat="pilot"]').click()
      await p.keyboard.press('j')
      await p.locator('#walkAct').waitFor({state:'visible'})
      await p.keyboard.press('p')
      assert.ok(await p.locator('#overlay').isVisible())
      await p.keyboard.press('p')
      await frame(0)
      await p.locator('[data-place="cabin"]').click()
      await p.locator('#walkAct').click()
      const parked=await p.evaluate(()=>window.simulate(0,false))
      assert.ok(parked.system.parking&&parked.system.idle.every(n=>n===0))
      await p.locator('[data-ground="startup"]').click()
      await frame(40)
      await p.keyboard.press('k')
      await p.keyboard.down('w')
      const taxi=await frame(6)
      await p.keyboard.up('w')
      assert.ok(taxi.s>landed.s)
      console.log('Landed, left via stairs, boarded, left with J, resumed and taxied',landed.s,taxi.s)
      continue
    }
    if(id==='home'){
      await snap('home')
      await p.evaluate(()=>window.showPlan())
      await snap('plan')
      continue
    }
    if(['walk','interior','boarding','hall','character','boarding-detail','upper','materials'].includes(id)){
      await p.evaluate(()=>window.prepareExplore())
      const frame=async (name='',place='',time=0,settings={})=>{
        const state=await p.evaluate(args=>window.walkFrame(...args),[place,time,settings])
        if(name){
          await p.screenshot({path:base+'/'+name+'.png',timeout:90000,animations:'disabled'})
          console.log(name,state.walk?.zone||state.view,new Date().toTimeString().slice(0,8))
        }
        return state
      }
      const key=code=>p.keyboard.press(code)
      if(id==='materials'){
        await key('h')
        await frame('finish-pair','upper',0,{first:true,z:-26.9,yaw:2.235,pitch:-.373})
        await frame('finish-upper','upper',0,{first:true,pitch:-.172})
        await frame('finish-first','first',0,{first:true})
        await frame('finish-economy','cabin',0,{first:true,z:8.31,yaw:2.24,pitch:-.32})
        await frame('finish-stairs','landing',0,{first:true})
      }else if(id==='upper'){
        await key('h')
        await frame('nose-suite','first',0,{first:true})
        await frame('first-back','first',0,{first:true,z:-33.18,yaw:Math.PI})
        await frame('lower-business','cabin',0,{first:true,z:-26.43,yaw:Math.PI,pitch:-.151})
        await frame('upper','upper',0,{first:true,pitch:-.172})
        await frame('upper-pair','upper',0,{first:true,z:-26.9,yaw:2.235,pitch:-.373})
        await frame('upper-back','upper',0,{first:true,z:-13.05,yaw:0,pitch:-.125})
        await frame('stairs-inside','landing',0,{first:true})
        await frame('upper-walk','upper',0,{first:false,z:-22.56,pitch:-.02,blend:1,phase:.46})
        await frame('main-stairs','cabin',0,{first:true,z:-5.44,yaw:.409})
      }else if(id==='boarding-detail'){
        await key('h')
        await frame('climb-side','stairs',0,{x:-8.92,z:-27.7,height:2.657,zone:'stairs',yaw:2.87,pitch:-.12,blend:1,phase:.76})
        await frame('gate-room','hall',0,{first:false})
        await frame('gate-desks','hall',0,{first:true,x:-347,yaw:-1.02,pitch:-.065})
        await frame('finish-first','first',0,{first:true})
        await frame('finish-economy','cabin',0,{first:true,z:8.31,yaw:2.24,pitch:-.32})
        await frame('finish-stairs','landing',0,{first:true})
      }else if(id==='character'){
        await key('h')
        await frame('climb-side','stairs',0,{x:-8.92,z:-27.7,height:2.657,zone:'stairs',yaw:2.87,pitch:-.12,blend:1,phase:.76})
        await frame('captain','captain')
        await frame('cabin-back','cabin',0,{z:7.38,yaw:0,pitch:-.191,first:true})
        await frame('gate-room','hall',0,{first:false})
        await frame('aisle','cabin',0,{first:true})
        await frame('galley','cabin',0,{first:true,z:-18.07,yaw:0})
        await key('h')
        await p.keyboard.down('w')
        await frame('cabin-walk','cabin',6.08,{first:false})
        await p.keyboard.up('w')
      }else if(id==='walk'){
        await frame('walk-start')
        await key('h')
        await p.locator('[data-place="captain"]').evaluate(el=>el.click())
        await frame('captain')
        await frame('captain-full','apron',0,{yaw:2.2-Math.PI,distance:2.47,pitch:-.082})
        await frame('stride','apron',0,{yaw:2.15,facing:1.147,distance:3.29,pitch:-.009,blend:1,phase:1.42})
        await frame('stairs','stairs',0,{distance:4.26})
        await key('e')
        const w=await frame('climbing','',6.75)
        assert.equal(w.walk.zone,'stairs')
        await frame('climb-side','',.27,{yaw:2.87,pitch:-.12})
        await frame('threshold','',6.7,{yaw:1.57,pitch:.034})
      }else if(id==='interior'){
        await key('h')
        await frame('passenger','cabin')
        await key('c')
        await frame('aisle','cabin')
        await frame('galley','cabin',0,{z:-18.07,yaw:0})
        await frame('cabin-back','cabin',0,{z:7.38,yaw:0,pitch:-.191})
      }else if(id==='hall'){
        await key('h')
        await frame('gate-room','hall')
        await frame('gate-desks','hall',0,{first:true,x:-347,yaw:-1.02,pitch:-.065})
        await frame('gate-door','hall',0,{first:false,x:-324,pitch:.1,zone:'apron'})
      }else{
        await p.locator('[data-place="stairs"]').click()
        await key('e')
        const seated=await frame('inside','',18)
        assert.equal(seated.walk.zone,'cabin')
        await p.keyboard.down('w')
        const moved=await frame('cabin-walk','',6)
        await p.keyboard.up('w')
        assert.ok(moved.walk.z> -21)
        await key('e')
        await key('e')
        const back=await frame('back-seat')
        assert.equal(back.view,'cockpit')
        await p.keyboard.down('w')
        assert.ok((await frame('','',.5)).throttle>0)
        await p.keyboard.up('w')
        console.log('Boarding, walking and pilot takeover passed')
      }
      continue
    }
    if(id==='rollout-log'){
      await p.evaluate(()=>window.reviewRollout())
      const live=p.locator('#landingStats .rollout')
      await live.locator('summary').click()
      const rows=await live.locator('tbody tr').allTextContents()
      assert.ok(rows.length>=8&&rows.at(-1).includes('停稳'))
      await snap('rollout-report')
      await p.evaluate(()=>window.showHome())
      await p.setViewportSize({width:390,height:844})
      await p.locator('[data-page="record"]').first().click()
      const saved=p.locator('#history .rollout').first()
      await saved.locator('summary').click()
      assert.deepEqual(await saved.locator('tbody tr').allTextContents(),rows)
      assert.ok(await saved.evaluate(el=>el.scrollWidth<=el.clientWidth))
      await snap('rollout-history')
      await p.setViewportSize({width,height:Math.round(width*9/16)})
      continue
    }
    if(id==='seat-motion'){
      await p.evaluate(()=>window.setup('final',true))
      await snap('impact','cockpit','impact')
      if(process.env.SEAT_SEQUENCE){
        const cdp=await p.context().newCDPSession(p)
        for(let i=1;i<=7;i++){
          await snap('response-'+i,'cockpit','response')
          console.log('heap MiB',Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576))
        }
        await cdp.detach()
      }
      for(const action of ['nose','rollout'])await snap(action,'cockpit',action)
      await p.emulateMedia({reducedMotion:'reduce'})
      await snap('still','cockpit')
      await p.emulateMedia({reducedMotion:'no-preference'})
      await snap('runway-side','side')
      continue
    }
    if(id==='wing-response'||id==='wing-response-a380'){
      const model=id.endsWith('a380')?'a380':'b748'
      await p.evaluate(model=>{window.fleetReview(model);return window.setup('final',true)},model)
      await snap(model+'-contact','tail','main')
      for(let index=0;index<7;index++){
        await p.evaluate(()=>window.simulate(.2,false))
        await snap(model+'-unload-'+index,'wing')
      }
      await snap(model+'-settle','tail')
      await snap(model+'-mount','engine')
      await p.evaluate(()=>window.fleetReview('b748'))
      continue
    }
    if(id==='tyres'){
      const cdp=await p.context().newCDPSession(p)
      await p.evaluate(()=>{
        const gl=document.querySelector('#scene').getContext('webgl2')
        const draw=gl.drawArrays
        window.pointCounts=[]
        gl.drawArrays=function(mode,first,count){
          if(mode===gl.POINTS)window.pointCounts.push(count)
          return draw.call(this,mode,first,count)
        }
        return window.setup('final',true)
      })
      for(let i=0;i<9;i++){
        if(i)await p.evaluate(()=>window.simulate(.1,false))
        const start=Date.now()
        await snap('contact-'+i,'side',i?'':'main')
        const heap=await cdp.send('Runtime.getHeapUsage')
        console.log('capture ms',Date.now()-start,'JS heap MiB',Math.round(heap.usedSize/1048576),'points',await p.evaluate(()=>window.pointCounts.splice(0)))
      }
      await p.evaluate(()=>{delete document.querySelector('#scene').getContext('webgl2').drawArrays})
      await cdp.detach()
      continue
    }
    if(id==='tyres-a380'||id==='wing-wet'){
      const wet=id==='wing-wet'
      await p.evaluate(day=>{window.fleetReview('a380');return window.setup('final',day,true)},!wet)
      await snap('a380-contact','side','main')
      if(wet){
        await p.evaluate(()=>window.simulate(.4,false))
        await snap('a380-wet-wing','wing')
      }
      for(const [width,height] of [[390,844],[844,390]]){
        await p.setViewportSize({width,height})
        await snap('a380-mobile-'+width,'seat-pilot')
      }
      await p.setViewportSize({width,height:Math.round(width*9/16)})
      await p.evaluate(()=>window.review('seat-pilot'))
      await p.locator('[data-seat="passenger"]').click()
      await p.waitForSelector('#servicePanel')
      await p.evaluate(()=>window.simulate(0))
      assert.ok(await p.locator('#deckTip').isHidden())
      await snap('a380-cabin')
      await p.evaluate(()=>window.fleetReview('b748'))
      continue
    }
    if(id==='hardware'){
      await p.evaluate(()=>window.setup('final',true))
      await snap('main-contact','side','main')
      await snap('reverser','engine','reverse')
      await snap('spoilers','tail')
      await snap('flaps','wing')
      continue
    }
    if(id==='airport'||id==='airport-night'){
      await p.evaluate(id=>window.setup(id),id==='airport'?'takeoff':'final')
      if(id==='airport'){
        await snap('tower','terminal')
        await snap('gates','terminal','gates')
      }else await snap('tower-night','terminal')
      continue
    }
    if(id==='controls'||id==='lessons'){
      await p.evaluate(()=>window.setup('final'))
      if(id==='controls')for(const seat of ['pilot','wide','modes','power','ceiling','fmc'])await snap('seat-'+seat,'seat-'+seat)
      else{
        await snap('arrival','seat-pilot','descend')
        await snap('landing-roll','tail','land')
      }
      continue
    }
    await p.evaluate(id=>window.setup(id),id==='engine'?'hangar':id)
    if(id==='engine'){await snap('engine','engine');continue}
    if(id==='hangar'){await snap('engine','engine');await snap('hangar','external');await snap('deck','cockpit');continue}
    if(id==='takeoff'){
      await snap('runway','cockpit')
      await snap('follow','external','taxi')
      await snap('liftoff','side','rotate')
    }
    if(id==='city'){
      await snap('city-wing','wing')
      await snap('city-external','external')
    }
    if(id==='bay'){
      await snap('bay','cockpit','bank')
      await snap('bay-wing','wing','level')
      await snap('bay-external','external')
    }
    if(id==='cruise'){
      await snap('cruise','external')
      await snap('aero','external','aero')
    }
    if(id==='final'){
      await snap('approach','cockpit','descend')
      await snap('touchdown','tail','land')
      await p.evaluate(()=>window.simulate(1.4,false))
      await snap('wet-roll','side')
    }
  }
  assert.deepEqual(errors,[])
  if(recordVideo){
    const video=p.video()
    await p.close()
    console.log('Recording',await video.path())
  }
  const previous=ids.length?await read(base+'/conditions.json').then(JSON.parse).catch(()=>({})):{}
  await writeFile(base+'/conditions.json',JSON.stringify({...previous,...records},null,2))
}finally{await browser.close()}
