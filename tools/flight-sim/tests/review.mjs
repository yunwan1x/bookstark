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
  const p=await browser.newPage({viewport:{width,height:Math.round(width*9/16)}})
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
    }
  }
  assert.deepEqual(errors,[])
  const previous=ids.length?await read(base+'/conditions.json').then(JSON.parse).catch(()=>({})):{}
  await writeFile(base+'/conditions.json',JSON.stringify({...previous,...records},null,2))
}finally{await browser.close()}
