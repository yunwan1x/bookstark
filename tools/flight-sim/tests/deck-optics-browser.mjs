// Measure normal controls on the standalone file with all player overlays.
// The reference sizes are the original plate cutouts, independent from the
// camera/frustum implementation. DIAGNOSE=1 only records the old baseline.
import {checkPause} from './pause-ui.mjs'
import {attitudePixels} from './deck-attitude.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {basename,dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

// build.mjs writes relative to its working tree. The same test file can
// exercise a baseline and a candidate built in separate offline trees.
const cwd=process.cwd()
const base=basename(cwd)==='flight-sim'&&basename(dirname(cwd))==='tools'?
  pathToFileURL(resolve('../../artifacts/flight-sim')+'/'):new URL('../../../artifacts/flight-sim/',import.meta.url)
const e=process.env,model=e.MODEL||'a380',weather=e.WEATHER||'night',stage=e.STAGE||'takeoff'
const product=e.SIM_URL||new URL('index.html',base).href
const phone=e.PHONE!=='0',quick=e.QUICK==='1',diagnostic=e.DIAGNOSE==='1'
const tapEdge=phone&&e.TAP_EDGE==='1'
const pinch=phone&&e.PINCH==='1',sides=phone&&e.SIDES==='1'
const dir=e.REVIEW_DIR||fileURLToPath(new URL('review/optics-'+model+'/',base))
const sizes=sides?[[844,390],e.PINCH_SHORT==='1'?[320,568]:[390,844],[844,390]]:
  phone?[[390,844],[320,568],[844,390],[390,844]]:[[1366,768],[960,720],[1280,540],[1366,768]]
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:e.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:sizes[0][0],height:sizes[0][1]},hasTouch:phone,offline:true,
  recordVideo:e.REVIEW_VIDEO==='1'?{dir,size:phone?{width:844,height:844}:{width:1366,height:768}}:undefined})
page.setDefaultTimeout(Number(e.FLIGHT_TIMEOUT||150000))
const errors=[],failures=[],frames=[]
const report={product,diagnostic,model,weather,stage,phone,quick,tapEdge,pinch,sides,errors,failures,frames,accepted:false}
const check=(condition,text)=>{if(!condition){failures.push(text);console.warn(text)}}
page.on('pageerror',error=>errors.push(error.message))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|CONTEXT_LOST|OUT_OF_MEMORY/.test(m.text()))errors.push(m.text().slice(0,260))
})
const press=selector=>phone?page.locator(selector).tap():page.locator(selector).click()
const at=p=>phone?page.touchscreen.tap(...p):page.mouse.click(...p)
const seat=id=>press('#seats [data-seat="'+id+'"]')
async function redraw(id){
  const n=await page.evaluate(()=>window.submissions)
  await page.waitForFunction(([id,n])=>{
    const scene=document.getElementById('scene')
    // The software-renderer cap can produce a 1360-wide buffer in a
    // 1366-wide window. Wait for the matching aspect, including integer
    // rounding at lower quality, not necessarily a one-to-one raster.
    // Keep observing every submitted frame, and probe buttons only when
    // the displayed station is accepting input again.
    return !document.getElementById('deckHits').inert&&window.submissions>n&&scene.dataset.camera==='cockpit'&&document.getElementById('app').dataset.seat===id&&
      scene.width>0&&scene.height>0&&Math.abs(scene.width*scene.clientHeight-scene.height*scene.clientWidth)<=
      Math.max(scene.clientWidth,scene.clientHeight)
  },[id,n])
}
function geometry(){
  const el=id=>document.getElementById(id),scene=el('scene'),app=el('app'),mode=app.dataset.seat
  const gl=scene.getContext('webgl2')
  const box=el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height]}
  const overlap=([x,y,w,h],[l,t,a,b])=>Math.max(0,Math.min(x+w,l+a)-Math.max(x,l))*Math.max(0,Math.min(y+h,t+b)-Math.max(y,t))
  const walls=['controls','actions','advice','notice','departurePanel','landingCoach','deckTip','seats','source','trimBar']
    .map(el).concat([...document.querySelectorAll('#touch button')]).filter(n=>n.getClientRects().length)
  const visible=[...document.querySelectorAll('#deckHits button:not([hidden])')]
  const targets=id=>visible.filter(n=>n.dataset.control===id)
  const displays=[]
  const reference=mode==='pilot'?{pfd:[222,202],nd:[219,202],engines:[236,202],status:[196,202]}:
    {pfd:[114,109],nd:[111,109],engines:[128,109],status:[115,109]}
  for(const [id,[ref,h]] of Object.entries(reference)){
    for(const node of targets('screen:'+id)){
      const rect=box(node),[x,y,width,height]=rect,mid=[x+width/2,y+height/2]
      const w=id==='pfd'&&mode!=='pilot'&&node===el('deckHits').querySelectorAll('[data-control="screen:pfd"]')[2]?115:ref
      const ratio=width/height*h/w
      const hit=document.elementFromPoint(...mid)
      const edgeHits=[.08,.92].every(v=>[.15,.5,.85].every(u=>document.elementFromPoint(x+u*width,y+v*height)===node))
      const blocked=walls.filter(n=>overlap(rect,box(n))>.15).map(n=>n.id||n.dataset.code)
      // On narrow screens the engine display centre is beyond the right
      // edge. Probe the visible strip separately without treating clipped
      // PFD/ND apertures as full or relaxing any full-display checks.
      const l=Math.max(0,x),t=Math.max(0,y),vw=Math.min(x+width,scene.clientWidth)-l,vh=Math.min(y+height,scene.clientHeight)-t
      const pane={width:vw,height:vh,mid:[l+vw/2,t+vh/2],hits:0}
      if(vw>0&&vh>0)for(const u of [.15,.5,.85])for(const v of [.08,.5,.92]){
        if(document.elementFromPoint(l+u*vw,t+v*vh)===node)pane.hits++
      }
      displays.push({id,rect,mid,pane,ratio:+ratio.toFixed(4),hit:hit===node,edgeHits,owner:hit?.dataset.control||hit?.id,
        full:x>=-.1&&y>=-.1&&x+width<=scene.clientWidth+.1&&y+height<=scene.clientHeight+.1,blocked})
    }
  }
  const disconnect=targets('disconnect').map(n=>{
    const [x,y,w,h]=box(n)
    return {rect:[x,y,w,h],hit:document.elementFromPoint(x+w/2,y+h/2)===n}
  })
  return {mode,displays,disconnect,model:app.dataset.aircraft,viewport:[innerWidth,innerHeight],
    canvas:box(scene),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError(),lost:gl.isContextLost(),
    controls:visible.length,clean:app.classList.contains('clean'),touch:!!el('touch').firstElementChild.getClientRects().length,
    scroll:[el('deckHits').scrollLeft,el('deckHits').scrollTop]}
}

// Independent pixel check on the saved product image. Separate blue sky
// and brown ground from the grey scale tapes. The A380 atlas cuts a
// circle, the Boeing atlas a 114 × 112 rectangle. A stale stretched
// WebGL frame cannot pass simply because the DOM buttons have resized.
async function shot(name,mode,overview=false,framed=false){
  await redraw(mode)
  const data={name,...await page.evaluate(geometry)}
  frames.push(data)
  const png=await page.screenshot({path:join(dir,name+'.png')})
  if(overview||mode==='pfd'){
    data.horizon=await page.evaluate(attitudePixels,{png:png.toString('base64'),displays:data.displays,model})
    check(data.horizon.length&&data.horizon.every(m=>m.readable),name+' distorted or missing horizon pixels '+JSON.stringify(data.horizon))
  }
  check(data.model===model&&data.error===0&&!data.lost&&!data.clean&&data.scroll.every(v=>v===0),name+' wrong aircraft, HUD, scroll or GL error')
  check(data.touch===(phone&&overview),name+' unexpected touch controls')
  if(overview&&!framed){
    for(const id of ['pfd','nd']){
      const matching=data.displays.filter(s=>s.id===id&&s.full)
      check(matching.length===(mode==='pilot'?1:2),name+' clipped '+id)
    }
    if(mode==='pilot'){
      const pane=data.displays.find(s=>s.id==='engines')?.pane
      check(pane&&pane.width>=24&&pane.height>=24&&pane.hits===9,name+' engine display strip inaccessible')
    }
    if(mode==='wide'&&model==='a380')check(data.disconnect.length===2&&data.disconnect.every(d=>
      d.rect[2]>=23.9&&d.rect[3]>=23.9&&d.hit),name+' inaccessible sidestick disconnect')
  }
  for(const s of data.displays){
    check(Math.abs(s.ratio-1)<=.009,name+' '+s.id+' projected ratio '+s.ratio)
    if(overview&&s.full)check(s.hit&&s.edgeHits&&!s.blocked.length,name+' blocked '+s.id+' by '+[s.owner,...s.blocked].join(','))
  }
  console.log(name,data.canvas.slice(2),data.displays.map(s=>[s.id,s.ratio,s.hit]))
  return data
}
async function pauseRotation(){
  await press('#pause')
  await page.locator('#overlay').waitFor({state:'visible'})
  const info=()=>page.evaluate(()=>{
    const canvas=document.getElementById('scene'),gl=canvas.getContext('webgl2')
    const w=canvas.clientWidth,h=canvas.clientHeight
    return {clock:document.getElementById('event').textContent,elapsed:document.getElementById('elapsed').textContent,
      fresh:Math.abs(canvas.width*h-canvas.height*w)<=Math.max(w,h),error:gl.getError(),lost:gl.isContextLost(),
      paused:!document.getElementById('overlay').hidden,view:canvas.dataset.camera,frame:window.submissions,
      size:[canvas.width,canvas.height],layout:[w,h],active:document.querySelectorAll('#deckHits button:not([hidden])').length}
  })
  const first=await info()
  if(!diagnostic)first.actions=await checkPause(page)
  assert.ok(first.paused&&!first.active&&first.fresh)
  const phase=report.paused=[first]
  for(const [tag,[width,height]] of [['turn',sizes[1]],['back',sizes[0]]]){
    const previous=phase.at(-1)
    await page.setViewportSize({width,height})
    if(diagnostic)await page.waitForTimeout(1800)
    else await page.waitForFunction(n=>{
      const c=document.getElementById('scene'),w=c.clientWidth,h=c.clientHeight
      return window.submissions>n&&Math.abs(c.width*h-c.height*w)<=Math.max(w,h)
    },previous.frame)
    await page.screenshot({path:join(dir,'paused-'+tag+'.png')})
    const now=await info()
    if(!diagnostic)now.actions=await checkPause(page)
    console.log('paused-'+tag,JSON.stringify(now))
    phase.push(now)
    check(now.paused&&!now.active&&now.clock===first.clock&&now.elapsed===first.elapsed,'paused controls or time advanced')
    check(now.view===first.view&&!now.error&&!now.lost&&now.fresh&&now.frame>previous.frame,'frozen frame did not refit to '+width)
  }
  if(!diagnostic){
    await press('#keys summary')
    const expanded=await checkPause(page,{open:true})
    assert.equal(expanded.scroll,0)
    await page.screenshot({path:join(dir,'paused-instructions.png')})
    await page.locator('#pauseBody').focus()
    await page.keyboard.press('End')
    await page.waitForFunction(()=>document.getElementById('pauseBody').scrollTop>0)
    await checkPause(page,{open:true})
  }
  await press('#resume')
  await page.locator('#overlay').waitFor({state:'hidden'})
  const resumed=await shot('resume-wide','wide',true)
  check(resumed.controls>0,'cockpit input did not recover')
}

async function gesture(before){
  const start=await page.evaluate(()=>{
    const scene=document.getElementById('scene')
    for(const v of [.44,.4,.49,.35])for(const u of [.15,.22,.11]){
      const x=Math.floor(scene.clientWidth*u),y=Math.floor(scene.clientHeight*v)
      if(document.elementFromPoint(x,y)===scene)return {x,y,width:scene.clientWidth}
    }
  })
  assert.ok(start,'No free window surface')
  const {x,y,width}=start
  if(phone){
    const cdp=await page.context().newCDPSession(page)
    const send=(action,at)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+action,
      touchPoints:action==='End'?[]:[{x:at,y,id:1}]})
    await send('Start',x)
    try{
      await send('Move',Math.floor(width*.44))
      await send('Move',Math.floor(width*.87))
    }finally{await send('End');await cdp.detach()}
  }else{
    await page.mouse.move(x,y)
    await page.mouse.wheel(0,-220)
  }
  const after=await shot(phone?'pilot-pan':'pilot-zoom','pilot',true,true)
  const pfd=f=>f.displays.find(s=>s.id==='pfd')
  report.gesture={start,before:pfd(before).rect,after:pfd(after).rect}
  if(phone){
    const dial=await page.evaluate(()=>{
      const node=document.querySelector('#deckHits [data-control="dial:brightness"]:not([hidden])')
      if(!node)return false
      const r=node.getBoundingClientRect()
      return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===node
    })
    check(dial&&pfd(after).mid[0]-pfd(before).mid[0]>width*.28,'touch pan did not expose pilot dimmer')
  }else check(pfd(after).rect[2]>1.15*pfd(before).rect[2],'wheel did not magnify displays')
  await seat('pilot')
  await redraw('pilot')
  const centred=await page.evaluate(geometry)
  check(pfd(before).rect.every((v,i)=>Math.abs(v-pfd(centred).rect[i])<3),'reselecting the pilot seat did not recenter')
}
async function open(from,id){
  const target=from.displays.find(s=>s.id===id&&(id==='engines'?s.pane.hits===9:s.full&&s.hit))
  assert.ok(target,from.name+' cannot open '+id)
  await at(id==='engines'?target.pane.mid:target.mid)
  const focus=await shot(from.name+'-'+id,id)
  const enlarged=focus.displays.find(s=>s.id===id&&s.full&&s.hit)
  assert.ok(enlarged,id+' close up inaccessible')
  check(enlarged.rect[2]>target.rect[2]*1.1,id+' did not enlarge')
  await at(enlarged.mid)
  await redraw(from.mode)
}
async function ceilingGesture(){
  const cdp=await page.context().newCDPSession(page)
  const control=id=>page.locator('#deckHits [data-control="'+id+'"]:not([hidden])').boundingBox()
  const gen='aux:gen1',temp='rot:cabinSet'
  const original={gen:await control(gen),temp:await control(temp)}
  assert.ok(original.gen&&original.temp,'both ends of overhead required')
  const {width}=page.viewportSize()
  const audit=report.overhead={original,strokes:[],brows:[]}
  // At 320 × 568 the old 29% line runs through the switches themselves.
  // Check all three original points for a HUD obstruction, and spread on
  // the actual clear brow, remeasuring it after zooming and panning.
  async function brow(){
    const row=await page.evaluate(()=>{
      const bar=id=>document.getElementById(id).getBoundingClientRect()
      const buttons=[...document.querySelectorAll('#deckHits [data-control]:not([hidden])')]
      const first=Math.min(...buttons.map(b=>b.getBoundingClientRect().top))
      const top=Math.max(bar('controls').bottom,bar('actions').bottom)
      const original=Math.round(innerHeight*.29),y=Math.min(original,Math.floor(first-16))
      const owners=line=>[.68,.83,.09].map(u=>{
        const node=document.elementFromPoint(Math.round(innerWidth*u),line)
        return node?.id||(node?.closest('#deckHits')&&node.dataset.control)||''
      })
      return {first,top,y,prior:owners(original),current:owners(y),
        covered:[.68,.83,.09].some(u=>{
          const node=document.elementFromPoint(innerWidth*u,original)
          return node!==document.getElementById('scene')&&!node?.closest('#deckHits button')
        })}
    })
    audit.brows.push(row)
    assert.ok(!row.covered&&row.y>=row.top+10&&row.current.every(id=>id==='scene'),
      'Overhead brow covered by HUD '+JSON.stringify(row))
    return row.y
  }
  await press('#inspectDeck')
  await page.evaluate(()=>{
    window.deckTouches=[]
    window.navStates=[]
    // The first read-only contact transfers its subsequent events to
    // the camera. Read its description on down, and live toggles on up.
    for(const type of ['pointerdown','pointerup'])document.addEventListener(type,e=>{
      if(e.target.dataset?.control!=='nav')return
      const read=!!e.target.closest('.inspecting')
      if(read===(type==='pointerdown'))window.navStates.push(document.querySelector('#deckTip span').textContent)
    })
    window.deckStrokes=[]
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
      document.addEventListener(type,e=>{
        if(e.pointerType==='touch'&&e.target.id==='scene')
          window.deckStrokes.push({type,id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now(),submission:window.submissions})
      },true)
    }
    document.addEventListener('pointerdown',e=>{
      if(e.target.closest('#deckHits.inspecting button'))
        window.deckTouches.push([e.target.dataset.control,document.getElementById('deckTip').innerText])
    })
  })
  async function clearance(codes){
    const result=await page.evaluate(codes=>{
      const bar=id=>document.getElementById(id).getBoundingClientRect()
      const top=bar('controls'),actions=bar('actions'),seats=bar('seats')
      const rows=codes.map(code=>{
        const el=document.querySelector('#deckHits [data-control="'+code+'"]:not([hidden])')
        if(!el)return {code}
        const {x,y,width,height}=el.getBoundingClientRect()
        const mid=[x+width/2,y+height/2]
        return {code,x,y,width,height,mid,hit:document.elementFromPoint(...mid)===el,
          clear:y>=actions.bottom&&y+height<=seats.top&&x>=0&&x+width<=innerWidth}
      })
      return {bars:[top.bottom,actions.top,actions.bottom,seats.top],rows}
    },codes)
    const [a,b,c,d]=result.bars
    assert.ok(a<=b&&c<=d,JSON.stringify(result))
    assert.ok(result.rows.every(r=>r.clear&&r.hit),JSON.stringify(result))
    return result
  }
  async function drag(steps){
    const y=await brow()
    const send=(type,xs)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,
      touchPoints:xs.map((u,i)=>({x:Math.round(width*u),y,id:i+1}))})
    await send('Start',steps[0])
    try{
      for(const step of steps.slice(1)){
        await send('Move',step)
        // Distinct contacts need a browser input frame. An immediate
        // touchEnd can otherwise arrive before the final coalesced move.
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      }
    }finally{
      await send('End',[])
      audit.strokes.push(await page.evaluate(()=>window.deckStrokes.splice(0)))
    }
    const events=audit.strokes.at(-1)
    for(const u of steps.at(-1)){
      const target=Math.round(u*width)
      assert.ok(events.some(t=>t.type==='pointerup'&&Math.abs(t.x-target)<2),'last finger position lost '+target)
    }
    await redraw('ceiling')
  }
  try{
    await drag([[.68,.83],[.46,.69],[.15,.49]])
    const right=await control(temp)
    audit.right=right
    assert.ok(right&&right.width>original.temp.width*1.9,'temperature knob is not magnified')
    await at([right.x+right.width/2,right.y+right.height/2])
    await shot('ceiling-pinch','ceiling')
    audit.rightClear=await clearance([temp,'aux:windowHeat','nav','pa'])
    const nav=audit.rightClear.rows.find(r=>r.code==='nav')
    // Read the live state, operate the projected lower switch with a
    // real fingertip and restore its original setting before panning.
    await at(nav.mid)
    await press('#inspectDeck')
    await at(nav.mid)
    await shot('ceiling-nav','ceiling')
    await at(nav.mid)
    await press('#inspectDeck')
    const lights=audit.lights=await page.evaluate(()=>window.navStates)
    assert.equal(lights.length,3)
    assert.match(lights[0],/只读/)
    const states=lights.map(s=>s.match(/已开启|已关闭/)?.[0])
    assert.ok(states.every(Boolean)&&states[0]!==states[1]&&states[0]===states[2],JSON.stringify(lights))
    for(let i=0;i<2;i++)await drag([[.09],[.45],[.89]])
    const left=await control(gen)
    audit.left=left
    audit.leftClear=await clearance([gen,'aux:external','battery','belts'])
    assert.ok(left&&left.width>original.gen.width*1.9,'generator not reachable by pan')
    await at([left.x+left.width/2,left.y+left.height/2])
    await shot('ceiling-pan','ceiling')
    const taps=await page.evaluate(()=>window.deckTouches)
    audit.taps=taps
    assert.deepEqual(taps.map(t=>t[0]),[temp,'nav',gen])
    assert.match(taps[0][1],/客舱温控/)
    assert.match(taps[1][1],/航行灯/)
    assert.match(taps[2][1],/1 号发电机/)
    await press('#inspectDeck')
    await seat('ceiling')
    await redraw('ceiling')
    const restored=await control(temp)
    assert.ok(restored&&Math.abs(restored.x-original.temp.x)<1&&Math.abs(restored.y-original.temp.y)<1,'overhead failed to recenter')
  }finally{await cdp.detach()}
}
try{
  console.log('Offline product',product)
  await page.goto(product)
  assert.equal(page.url(),new URL(product).href,'incorrect player entry')
  await press('#home [data-page="plan"]')
  await page.selectOption('#planModel',model)
  await page.selectOption('#stage',stage)
  if(stage==='final')await page.selectOption('#lesson','auto')
  await page.selectOption('#weather',weather)
  await press('#accept')
  await page.evaluate(()=>{
    window.submissions=0
    new MutationObserver(()=>window.submissions++).observe(document.getElementById('scene'),{attributes:true,attributeFilter:['data-camera']})
  })
  await press('#start')
  await page.locator('#loading').waitFor({state:'hidden'})
  // Record the transition itself, not just the eventual frame. The old
  // canvas may remain on screen while a GPU fence is outstanding.
  await page.evaluate(()=>{
    window.rotations=[]
    const scene=document.getElementById('scene')
    const mismatch=()=>Math.abs(scene.width*scene.clientHeight-scene.height*scene.clientWidth)>
      Math.max(scene.clientWidth,scene.clientHeight)
    new MutationObserver(()=>{
      const current=window.rotations.at(-1)
      if(current&&current.submitMs==null&&!mismatch()){
        current.submitMs=+(performance.now()-current.at).toFixed(1)
        current.next=[scene.width,scene.height]
        current.lockedOnSubmit=document.getElementById('deckHits').inert
      }
    }).observe(scene,{attributes:true,attributeFilter:['data-camera']})
    window.addEventListener('resize',()=>{
      window.rotations.push({at:performance.now(),viewport:[innerWidth,innerHeight],canvas:[scene.clientWidth,scene.clientHeight],
        previous:[scene.width,scene.height],fit:getComputedStyle(scene).objectFit,stale:mismatch(),
        paused:!document.getElementById('overlay').hidden,locked:document.getElementById('deckHits').inert,
        active:document.querySelectorAll('#deckHits button:not([hidden])').length})
    })
  })
  for(const [i,[width,height]] of sizes.entries()){
    if(i){
      await seat('pilot')
      await redraw('pilot')
      await page.setViewportSize({width,height})
    }
    const label=i===sizes.length-1?'return':String(width)
    const pilot=await shot('pilot-'+label,'pilot',true)
    if(e.GESTURES==='1'&&i===0)await gesture(pilot)
    if(!quick&&i===0)await open(pilot,'pfd')
    if(tapEdge&&i===1)await open(pilot,'engines')
    await seat('wide')
    const wide=await shot('wide-'+label,'wide',true)
    if(!quick&&i===2)await open(wide,'nd')
    const testPinch=pinch&&i===(sides?1:0)
    if(testPinch||!quick&&(i===0||i===2)){
      await seat('ceiling')
      await shot('ceiling-'+label,'ceiling')
      if(testPinch)await ceilingGesture()
    }
    if(i===sizes.length-1)for(const row of [pilot,wide]){
      const before=frames.find(f=>f.mode===row.mode)
      check(row.buffer.join()===before.buffer.join(),row.name+' failed to restore buffer')
      check(row.displays.length===before.displays.length&&row.displays.every((s,n)=>
        s.rect.every((v,j)=>Math.abs(v-before.displays[n].rect[j])<4)),row.name+' position drift after rotation')
    }
  }
  if(e.PAUSE_ROTATE==='1')await pauseRotation()
  report.rotations=await page.evaluate(()=>window.rotations)
  for(const [w,h] of sizes.slice(1))check(report.rotations.some(r=>r.viewport.join()===w+','+h),'missing rotation '+w+'x'+h)
  for(const r of report.rotations)if(!r.paused)check(r.locked,'live picks during viewport change '+r.viewport.join('x'))
  for(const r of report.rotations)if(r.stale)check(!r.active&&r.fit==='contain'&&r.next&&r.submitMs>=0,
    'stale picking, stretched or unrefreshed canvas during rotation '+r.viewport.join('x'))
  await press('#exit')
  await page.locator('#home #start').waitFor({state:'visible'})
  report.complete=true
}finally{
  try{
    if(!report.complete){
      report.rotations=await page.evaluate(()=>window.rotations||[])
      await page.screenshot({path:join(dir,'failure.png')})
    }
    report.accepted=!!report.complete&&!diagnostic&&!errors.length&&!failures.length
  }finally{
    await writeFile(join(dir,'optics.json'),JSON.stringify(report,null,2))
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
if(!diagnostic)assert.deepEqual(failures,[])
console.log(diagnostic?'Diagnostics only':'Unstretched cockpit and display picks passed')
