// Run the actual camera, hinged controls, projection and CSS in Chromium.
// Skip only the color pass so every seat can be checked on mobile as well.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const app=await build({stdin:{contents:`
  import * as T from 'three'
  import {createFlight} from './sim/flight.js'
  import {flightdeck} from './render/flightdeck.js'
  import {deckInput} from './ui/deck-input.js'
  import {tipFor} from './ui/deck-tips.js'
  const el=id=>document.getElementById(id)
  const layer=el('deckHits'),app=el('app'),tip=el('deckTip')
  for(const id of ['landing','home','plan','loading','settings','results','pausePanel'])if(el(id))el(id).hidden=true
  document.querySelector('header').hidden=true
  app.dataset.page='flight'
  for(const id of ['flight','deckHits','seats'])el(id).hidden=false
  let a,focus,notice
  const keys=deckInput(layer,tip,()=>a,v=>notice=v,()=>{},()=>true,key=>focus=key)
  const bind=keys.register,all=[]
  keys.register=wide=>{
    const register=bind(wide)
    return (...args)=>{
      let owner=args[0]
      while(owner&&!owner.userData.model)owner=owner.parent
      if(!args[6].startsWith('info:'))all.push({root:args[0],mode:owner?.userData.model,wide,code:args[6]})
      register(...args)
    }
  }
  const deck=flightdeck(el('gauges'),el('cabin'),el('cabin'),keys,(_,options)=>new T.MeshStandardMaterial(options))
  const fake={domElement:app,clearDepth(){},render(scene,camera){
    scene.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
  }}
  // Reuse the actual projected control, but start each action in an eligible
  // flight state. Inspect state before/after, never just a toast or a click.
  let snapshot,station
  const buttons=Array.from(layer.querySelectorAll('button'))
  function signature(){
    return JSON.parse(JSON.stringify({system:a.system,fmc:a.fmc,ap:a.ap,flaps:a.flapTarget,direct:a.direct,trim:a.trim,gear:a.gearTarget,brake:a.brake,focus,axes:keys.axes()}))
  }
  function changes(before,after,path='',out={}){
    if(before===after)return out
    if(before&&after&&typeof before==='object'&&typeof after==='object'){
      for(const name of new Set([...Object.keys(before),...Object.keys(after)]))
        changes(before[name],after[name],path?path+'.'+name:name,out)
    }else out[path]=[before,after]
    return out
  }
  window.prepare=({model,code,id,x,y,index})=>{
    const flight=['cmd','app','gear','ga','direct','manual','disconnect','alt','vs','hdg'].includes(code)
    a=createFlight(flight?'final':'takeoff',{model})
    focus=notice=''
    if(code==='manual'||code==='disconnect')a.ap.cmd=a.ap.at=true
    if(code==='hdg')a.ap.mode='DIR'
    if(code==='fmc:RTE')a.fmc.page='PERF'
    if(code==='fmc:CLR')a.fmc.input='3'
    if(code==='fmc:DEL'||code==='fmc:L3')a.fmc.input='CA748'
    if(code==='fmc:EXEC')a.fmc.pending=['heading',135]
    if(code==='rot:trim')a.direct=true
    if(code==='aux:external')a.system.parking=true
    if(code==='rot:outflow')a.system.overhead.automatic=false
    if(code==='aux:std')a.system.instruments.baro=998
    if(code==='aux:reset')a.system.instruments.chronometer=18
    if(code.startsWith('power:'))a.system.linked=false
    if(code.startsWith('engine:'))a.system.parking=true
    if(code==='reverse'){a.ground.rejected=true;a.vs=43}
    if(station!==model+id){
      deck.lighting('day',model)
      app.dataset.seat=id
      app.classList.toggle('focused',id!=='wide'&&id!=='pilot')
      deck.select(id)
      deck.optics(fake.domElement)
      deck.draw(fake,a)
      station=model+id
    }
    snapshot=signature()
    const b=document.elementFromPoint(x,y)
    if(b!==buttons[index]||b?.dataset.control!==code)throw Error('wrong target '+id+' '+code+' '+b?.dataset.control)
  }
  window.check=()=>{
    const diff=changes(snapshot,signature())
    return {changed:!!Object.keys(diff).length,diff,notice,focus,axes:keys.axes()}
  }
  window.scan=model=>{
    a=createFlight('takeoff',{model})
    deck.lighting('day',model)
    // Prefer an unobstructed, fully visible target in its own station.
    const stations=[
      [/^(screen:|pedal:|yoke|disconnect|aux:tray)/,'wide'],
      [/^fmc:/,'fmc'],[/^(power:|reverse|flaps|spoilers|gear|linked|brake|autobrake)/,'power'],
      [/^(rot:(radio|volume|source)|aux:(radio|monitor|squelch|check))/,'radios'],
      [/^(dial:(?!brightness)|fd$|cmd$|at$|hdg$|alt$|app$|vs$|direct|ga$|manual)/,'modes'],
      [/^(aux:(n1Page|sysPage)|rot:dim)/,'status'],
      [/^rot:.*R$/,'right'],
      [/^(aux:(std|handset|warning)|rot:(nd|range|baro|trim|.*L$)|control)/,'left']
    ]
    const best={},labels={},invalid=new Set(),missing=[],unreachable=[]
    const instances={}
    for(const id of ['pilot','wide','power','fmc','ceiling','modes','left','right','radios','progress','status']){
      app.dataset.seat=id
      app.classList.toggle('focused',id!=='wide'&&id!=='pilot')
      deck.select(id)
      deck.optics(fake.domElement)
      deck.draw(fake,a)
      for(const [index,b] of buttons.entries()){
        if(b.hidden)continue
        const r=b.getBoundingClientRect(),code=b.dataset.control
        const dial=/^(rot|dial):/.test(code)
        for(const [sx,sy] of [[dial?.62:.5,.5],[.23,.5],[.77,.5],[.5,.8],[.5,.2],[.1,.14],[.9,.14],[.89,.43],[.12,.36]]){
          const x=Math.round(r.x+sx*r.width),y=Math.round(r.y+sy*r.height)
          if(document.elementFromPoint(x,y)!==b)continue
          const preferred=stations.find(([re])=>re.test(code))?.[1]||'ceiling'
          const whole=r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth
          const size=Math.min(r.width,r.height)
          const score=(whole?300:0)+(id===preferred?200:0)+(sx===(dial?.62:.5)&&sy===.5?60:0)+Math.min(99,size)
          if(!instances[index]||instances[index].score<score){
            b.dispatchEvent(new PointerEvent('pointermove',{clientX:x,clientY:y,pointerType:'mouse',bubbles:true}))
            const text=tip.innerText
            if(tip.hidden||!/[一-龥]/.test(text)||/undefined|NaN/.test(text))invalid.add(code)
            instances[index]={id,index,code,hint:tipFor(a,code)[1],score,x,y,size:Math.round(size),label:code.startsWith('screen:')?b.getAttribute('aria-label'):text.split('\\n')[0]}
          }
          if(!labels[code]||best[code]<score){
            best[code]=score
            labels[code]=instances[index]
          }
          all[index].seen=true
          break
        }
      }
    }
    for(const obj of all){
      const {code,mode,wide,seen}=obj
      obj.seen=false
      if(mode&&mode!==model)continue
      if(!labels[code])missing.push(code)
      if(!seen)unreachable.push((wide?'wide':'pilot')+' '+code)
      if(!tipFor(a,code)?.[0])invalid.add(code)
    }
    return {missing:[...new Set(missing)],unreachable,invalid:[...invalid],labels,instances:Object.values(instances)}
  }
`,resolveDir:resolve('src')},bundle:true,write:false,alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},loader:{'.webp':'dataurl','.svg':'text'}})

// Require a change in the intended subsystem even if a secondary effect,
// such as the cabin chime, also changes during the operation.
function expectedPath(code){
  const [kind,key]=code.split(':')
  if(kind==='screen')return 'focus'
  if(kind==='fmc')return key==='EXEC'?'ap.heading':'fmc.'
  if(kind==='dial')return key==='brightness'?'system.lamps':'ap.'+key
  if(kind==='engine')return 'system.idle.'+key
  if(kind==='power')return 'system.levers.'+key
  if(kind==='feed')return 'system.feed.'+key
  if(kind==='call')return 'system.cabin.calls.'
  if(kind==='pedal'||kind==='yoke')return 'axes'
  if(code==='rot:trim')return 'trim'
  if(/^aux:(gen|bleed|pack)\d$/.test(code)){
    const group={gen:'generators',bleed:'bleeds',pack:'packs'}[key.slice(0,-1)]
    return 'system.overhead.'+group+'.'+(Number(key.at(-1))-1)
  }
  if(/^(aux:(apuGen|apuBleed|external|crossfeed|automatic)|rot:(cockpitSet|cabinSet|outflow))$/.test(code))return 'system.overhead.'+key
  if(kind==='rot'||kind==='aux'){
    const alias={taskLampL:'readL',taskLampR:'readR',std:'baro',warning:'testUntil',handset:'monitor',
      clock:'running',reset:'chronometer',check:'receive'}
    return 'system.instruments.'+(key.startsWith('radio')?'radio.'+(Number(key[5])-1)+'.':alias[key]||key)
  }
  if(['fd','at','cmd','app','hdg','direct','alt','vs','ga','manual','disconnect'].includes(code))return 'ap.'
  if(['gear','flaps'].includes(code))return code
  if(code==='control')return 'direct'
  if(['belts','emergency','pa'].includes(code))return 'system.cabin.'+(code==='pa'?'message':code)
  return 'system.'+({brake:'manualBrake',spoilers:'spoilerArm'}[code]||code)
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
try{
  const page=await browser.newPage()
  const errors=[],results={}
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  const css=await readFile('style.css','utf8')
  const html=(await readFile('index.html','utf8')).replace('/* bundle */',()=>css)
  await page.setContent(html)
  await page.addScriptTag({content:app.outputFiles[0].text})
  for(const [width,height] of [[1366,768],[844,390],[390,844]]){
    await page.setViewportSize({width,height})
    for(const model of ['b748','a380']){
      const key=model+'-'+width
      const result=results[key]=await page.evaluate(m=>window.scan(m),model)
      result.events={}
      if(width===1366)assert.deepEqual(result.unreachable,[])
      for(const pt of result.instances.sort((a,b)=>a.id.localeCompare(b.id))){
        const code=pt.code
        await page.evaluate(v=>window.prepare(v),{...pt,model})
        const hold=/^(pedal:|yoke|power:)/.test(code)
        if(hold){
          await page.mouse.move(pt.x,pt.y)
          await page.mouse.down()
          await page.mouse.move(pt.x+10,pt.y-20,{steps:2})
        }else await page.mouse.click(pt.x,pt.y)
        const reply=await page.evaluate(()=>window.check())
        if(hold)await page.mouse.up()
        pt.response=reply
        if(result.labels[code].index===pt.index)result.events[code]=reply
        if(!reply.changed)console.error(key,code,pt.id,pt.index,'unchanged',reply)
      }
      console.log(key,Object.keys(result.labels).length,'commands,',result.instances.length,'targets, unreachable',result.unreachable.join(','),'missing',result.missing,'invalid',result.invalid)
    }
  }
  if(process.env.PANEL_RESULTS)await writeFile(process.env.PANEL_RESULTS,JSON.stringify(results,null,2))
  assert.deepEqual(errors,[])
  for(const {missing,invalid,labels,events,instances} of Object.values(results)){
    assert.equal(Object.keys(events).length,Object.keys(labels).length)
    for(const {code,response:s,size} of instances){
      if(code==='disconnect')assert.ok(size>=24)
      const target=expectedPath(code)
      assert.ok(Object.keys(s.diff).some(key=>target.endsWith('.')?key.startsWith(target):key===target),code+' did not change '+target)
      if(code.startsWith('screen:'))assert.equal(s.focus,code.slice(7))
      if(code.startsWith('pedal:'))assert.equal(Math.sign(s.axes.rudder),code==='pedal:1'?1:-1)
      if(code==='yoke')assert.ok(s.axes.turn>0&&s.axes.pull<0)
    }
    assert.deepEqual(missing,[])
    assert.deepEqual(invalid,[])
  }
}finally{await browser.close()}
