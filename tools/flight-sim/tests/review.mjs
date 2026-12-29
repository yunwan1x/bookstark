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
const app=await build({
  stdin:{contents:await read(src+'/src/main.js')+'\n'+await read('tests/replay.js'),resolveDir:resolve(src,'src')},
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
  const ids=process.argv.slice(2)
  for(const id of ids.length?ids:['home','hangar','takeoff','cruise','final','bay','city']){
    if(id==='terminal-review'){await terminalView(p,base,records);continue}
    if(id==='boarding-review'){await gateView(p,base,records);continue}
    const snap=async (name,view,action)=>{
      const data=await p.evaluate(params=>window.review(...params),[view,action])
      if(data)records[name]=data
      await p.screenshot({path:base+'/'+name+'.png',timeout:90000,animations:'disabled'})
      console.log(name,data??'',new Date().toTimeString().slice(0,8))
    }
    if(['service','service-small','departure','reject','instruments','manual','automatic','mobile','practice-hk'].includes(id)){
      await interactions(p,id,base)
      continue
    }
    if(id==='panel'||id==='panel-before'||id==='panel-images'||id==='panel-audit'||id==='panel-rain'){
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
      assert.equal((await walkFor(70)).walk.zone,'apron')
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
            await p.locator('[data-control="fmc:'+key+'"]:visible').first().click()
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
