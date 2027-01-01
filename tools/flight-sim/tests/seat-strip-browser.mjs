// The default path opens the packaged player offline. LAYOUT_ONLY=1
// exercises the real markup, seat module and CSS without building WebGL.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const e=process.env,src=e.SIM_ROOT||fileURLToPath(new URL('..',import.meta.url))
const samples=e.EVIDENCE_ROOT||resolve(src,'../../artifacts/flight-sim')
const dir=e.REVIEW_DIR||resolve(src,'../../artifacts/flight-sim/review/seat-strip')
const layout=e.LAYOUT_ONLY==='1',model=e.MODEL||'a380',phone=e.PHONE!=='0'
const product=e.SIM_URL||pathToFileURL(resolve(src,'../../artifacts/flight-sim/index.html')).href
const sizes=phone?[[390,844],[320,568],...(layout?[[480,320],[544,320],[545,320]]:[]),[568,320],[844,390],[390,844]]:
  [[1366,768],[960,540],[640,360],[320,568],[1366,768]]
const errors=[],failures=[],frames=[]
const report={layout,phone,model,product:layout?null:product,errors,failures,frames,accepted:false}
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:e.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:sizes[0][0],height:sizes[0][1]},hasTouch:phone,offline:true,
  recordVideo:e.REVIEW_VIDEO==='1'?{dir,size:{width:phone?844:1366,height:844}}:undefined})
page.setDefaultTimeout(Number(e.FLIGHT_TIMEOUT||150000))
page.on('pageerror',error=>errors.push(error.message))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|CONTEXT_LOST|OUT_OF_MEMORY/.test(m.text()))errors.push(m.text().slice(0,220))
})
const press=selector=>phone?page.locator(selector).tap():page.locator(selector).click()
const seat=id=>'#seats [data-seat="'+id+'"]'
const settled=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
const check=(ok,why)=>{if(!ok){failures.push(why);console.warn(why)}}

async function start(){
  if(layout){
    const source=async file=>readFile(resolve(src,file),'utf8')
    const html=await source('index.html')
    await page.setContent(html.replace('/* bundle */',await source('style.css')))
    await page.addScriptTag({content:(await source('src/ui/seat-strip.js')).replace('export function seatStrip','function seatStrip')})
    await page.addScriptTag({content:(await source('src/ui/input.js')).replace('export function controls','function controls')})
    await page.evaluate(phone=>{
      const el=id=>document.getElementById(id),app=el('app')
      for(const n of document.querySelectorAll('.page,header,#loading,#landing'))n.hidden=true
      el('flight').hidden=el('seats').hidden=el('scene').hidden=el('source').hidden=false
      app.dataset.page='flight'
      window.inputs=controls(el('flight'),()=>false)
      window.inputs.set(true)
      const select=seatStrip(el('seats'),visit)
      function visit(id){
        const close=!['pilot','wide'].includes(id)
        app.dataset.seat=id
        app.classList.toggle('focused',close)
        app.classList.toggle('touchDeck',phone&&!close)
        el('inspectDeck').hidden=id==='passenger'
        el('leave').hidden=id!=='ceiling'
        el('leave').textContent='起身去客舱'
        el('touch').hidden=!phone
        select(id)
      }
      el('inspectDeck').onclick=function(){
        const lock=this.getAttribute('aria-pressed')!=='true'
        this.setAttribute('aria-pressed',String(lock))
        this.classList.toggle('current',lock)
        this.textContent=lock?'只读':'说明'
      }
      window.arrangeStation=visit
      visit('pilot')
    },phone)
    return
  }
  await page.goto(product)
  assert.equal(page.url(),new URL(product).href)
  await press('#home [data-page="plan"]')
  await page.selectOption('#planModel',model)
  await page.selectOption('#stage','takeoff')
  await page.selectOption('#weather','night')
  await press('#accept')
  await page.evaluate(()=>{
    window.draws=0
    new MutationObserver(()=>window.draws++).observe(document.getElementById('scene'),
      {attributes:true,attributeFilter:['data-camera']})
  })
  await press('#start')
  await page.locator('#loading').waitFor({state:'hidden'})
}

function measure(){
  const el=id=>document.getElementById(id),bar=el('seats'),list=el('seatChoices')
  const rect=n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}
  const bound=rect(bar),pane=rect(list),bad=[],items=[],visible=[]
  const overlap=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>.5&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>.5
  const inspect=el('inspectDeck'),source=el('source'),credit=rect(source)
  if(!source.querySelector('a')||credit[2]===credit[0])bad.push('missing credit')
  if(overlap(bound,credit))bad.push('credit over station bar')
  if(el('app').dataset.seat==='ceiling'){
    const controls=el('controls'),actions=el('actions')
    if(overlap(rect(controls),rect(actions)))bad.push('overlapping toolbars')
    for(const tool of [controls,actions]){
      if(overlap(rect(tool),bound)||overlap(rect(tool),credit))bad.push('toolbar over '+tool.id)
      for(const key of tool.querySelectorAll('button:not([hidden])')){
        const [l,t,r,b]=rect(key)
        if(document.elementFromPoint((l+r)/2,(t+b)/2)!==key)bad.push(key.id+' covered')
      }
    }
  }
  if(bound[0]<-.3||bound[1]<-.3||bound[2]>innerWidth+.3||bound[3]>innerHeight+.3)bad.push('bar clipped')
  if(bar.scrollLeft||el('app').scrollLeft||el('app').scrollTop)bad.push('outer viewport scrolled')
  if(!inspect.hidden&&overlap(pane,rect(inspect)))bad.push('inspection button occludes the strip')
  const touch=[...document.querySelectorAll('#touch button')].filter(n=>n.getClientRects().length)
  for(const n of touch){
    if(overlap(bound,rect(n)))bad.push('overlaps '+n.dataset.code)
    if(overlap(credit,rect(n)))bad.push('credit over '+n.dataset.code)
  }
  for(const b of bar.querySelectorAll('button:not([hidden])')){
    const id=b.dataset.seat||b.id,r=rect(b),view=b.dataset.seat?pane:bound
    if(!overlap(r,view))continue
    if(matchMedia('(pointer:coarse)').matches&&(r[2]-r[0]<30||r[3]-r[1]<30))bad.push(id+' small touch target')
    const range=document.createRange()
    range.selectNodeContents(b)
    const text=rect(range)
    if(r[0]<view[0]-.75||r[2]>view[2]+.75)bad.push(id+' partial button')
    if(text[2]&&(text[0]<r[0]-.25||text[2]>r[2]+.25||text[0]<view[0]-.25||text[2]>view[2]+.25))
      bad.push(id+' clipped text')
    if(b.dataset.seat)visible.push(id)
    const hits=[.12,.5,.88].filter(x=>document.elementFromPoint(r[0]+x*(r[2]-r[0]),(r[1]+r[3])/2)===b)
    if(hits.length!==3)bad.push(id+' covered')
    items.push({id,r,text,hits:hits.length})
  }
  const focus=document.activeElement.dataset.seat
  if(focus&&document.activeElement.matches(':focus-visible')&&!visible.includes(focus))bad.push('focus outside '+focus)
  const compact=list.scrollWidth>list.clientWidth+1
  if(compact===el('seatNext').hidden||compact===el('seatPrev').hidden)bad.push('paging state')
  if(visible.length<2)bad.push('too few controls')
  return {viewport:[innerWidth,innerHeight],mode:el('app').dataset.seat,compact,visible,items,bad,bound,pane,credit,focus,
    scroll:[list.scrollLeft,list.scrollWidth,list.clientWidth],prev:!el('seatPrev').disabled,next:!el('seatNext').disabled,
    lock:inspect.getAttribute('aria-pressed')==='true',label:inspect.textContent}
}
async function shot(name,mode,picture=true){
  if(!layout&&picture){
    const count=await page.evaluate(()=>window.draws)
    await page.waitForFunction(([n,id])=>window.draws>n&&document.getElementById('app').dataset.seat===id,[count,mode])
  }
  await settled()
  const frame={name,...await page.evaluate(measure)}
  frames.push(frame)
  check(frame.mode===mode,name+' unexpected mode '+frame.mode)
  for(const issue of frame.bad)check(false,name+' '+issue)
  if(picture){
    console.log(name,frame.visible,frame.scroll)
    await page.screenshot({path:resolve(dir,(layout?'layout-':'')+name+'.png')})
  }
  return frame
}
async function swipeBack(frame){
  const cdp=await page.context().newCDPSession(page)
  const [l,t,r,b]=frame.pane
  const send=(type,f)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,
    touchPoints:type==='End'?[]:[{x:l+(r-l)*f,y:(t+b)/2,id:1}]})
  try{
    for(let n=0;n<5&&frame.prev;n++){
      await send('Start',.09)
      try{for(const f of [.24,.55,.75,.91])await send('Move',f)}
      finally{await send('End')}
      await page.waitForFunction(old=>document.getElementById('seatChoices').scrollLeft<old-2,frame.scroll[0])
      await page.evaluate(()=>new Promise(resolve=>{
        const list=document.getElementById('seatChoices')
        let last=list.scrollLeft,stable=0
        function watch(){
          stable=last===list.scrollLeft?stable+1:0
          last=list.scrollLeft
          if(stable>6)resolve()
          else requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
      }))
      frame=await shot('swipe-'+n,'pilot',false)
    }
  }finally{await cdp.detach()}
  check(frame.visible.includes('pilot'),'swipe did not restore first page')
}

// Use exactly the saved canvas orientations and active subviews from the
// product run. Only CSS and keyboard behaviour are rechecked here.
async function matchOptics(){
  assert.ok(layout,'MATCH_OPTICS is a layout replay only')
  report.sources=[]
  for(const key of (e.BATCHES||(model==='b748'?'pre748,first748':'pre380,first380')).split(',')){
    const path=resolve(samples,'r116-optics-'+key,'optics.json')
    const source=JSON.parse(await readFile(path,'utf8'))
    assert.ok(source.complete&&source.model===model&&source.phone===phone)
    report.sources.push({path,frames:source.frames.length})
    for(const {name,mode,viewport:[width,height]} of source.frames){
      const id=key+'-'+name
      await page.setViewportSize({width,height})
      await page.evaluate(id=>window.arrangeStation(id),mode)
      const first=await shot(id,mode)
      await press('#inspectDeck')
      const locked=await shot(id+'-locked',mode,false)
      check(locked.lock&&locked.label==='只读'&&first.visible.join()===locked.visible.join(),id+' lost seats')
      await press('#inspectDeck')
      await page.locator(seat('pilot')).focus()
      await page.keyboard.press('Tab')
      const tab=await shot(id+'-focus',mode,false)
      check(tab.focus==='wide'&&!tab.lock&&tab.label==='说明',id+' keyboard or unlock')
    }
  }
  await page.evaluate(()=>window.arrangeStation('pilot'))
}
try{
  await start()
  if(e.MATCH_OPTICS==='1')await matchOptics()
  let first
  for(const [n,[width,height]] of sizes.entries()){
    await page.setViewportSize({width,height})
    let frame=await shot(n===sizes.length-1?'restored':'pilot-'+width,'pilot')
    first??=frame
    if(width===320){
      assert.ok(frame.compact)
      const head=frame.visible
      for(let i=0;i<6&&frame.next;i++){
        await press('#seatNext')
        frame=await shot('more-'+i,'pilot',false)
      }
      check(frame.visible.includes('right')&&frame.visible.includes('passenger'),'last seats unreachable')
      await press('#inspectDeck')
      const lock=await shot('read-only','pilot')
      check(lock.lock&&lock.label==='只读'&&lock.visible.join()===frame.visible.join(),'inspect stole current page')
      await press('#inspectDeck')
      if(phone)await swipeBack(frame)
      else for(let i=0;i<6&&frame.prev;i++){
        await press('#seatPrev')
        frame=await shot('back-'+i,'pilot',false)
      }
      frame=await shot('first-page','pilot')
      check(!frame.lock&&head.join()===frame.visible.join(),'paging did not restore first seats')
      if(layout&&!phone){
        await press(seat('pilot'))
        await page.keyboard.down('Space')
        check(await page.evaluate(()=>window.inputs.read().brake===1),'mouse selection stole wheel brakes')
        await page.keyboard.up('Space')
      }
      // Establish the first keyboard focus, then traverse with real Tab.
      await page.locator(seat('pilot')).focus()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      await shot('enter-wide','wide',false)
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.down('Space')
      if(layout)check(await page.evaluate(()=>window.inputs.read().brake===0),'keyboard selection activated brakes')
      await page.keyboard.up('Space')
      await shot('space-pilot','pilot',false)
      for(const id of ['wide','modes','power','ceiling','fmc','radios','left','right']){
        await page.keyboard.press('Tab')
        const step=await shot('tab-'+id,'pilot',false)
        check(step.focus===id&&step.visible.includes(id),'Tab skipped '+id)
      }
      await page.keyboard.press('Enter')
      frame=await shot('right','right')
      check(frame.visible.includes('right'),'selected station outside strip')
      await press(seat('pilot'))
      await shot('recenter','pilot')
    }
    if(layout){
      for(const mode of ['left','right','passenger','ceiling']){
        await page.evaluate(mode=>window.arrangeStation(mode),mode)
        await shot(mode+'-'+width,mode,false)
      }
      await page.evaluate(()=>window.arrangeStation('pilot'))
    }
    if(n===sizes.length-1)check(frame.visible.join()===first.visible.join(),'layout drift after rotation')
  }
  if(!layout){
    await press('#exit')
    await page.locator('#home #start').waitFor({state:'visible'})
  }
  report.complete=true
}finally{
  try{
    if(!report.complete)await page.screenshot({path:resolve(dir,'failure.png')})
    report.passed=!!report.complete&&!errors.length&&!failures.length
    report.accepted=report.passed&&!layout
    await writeFile(resolve(dir,'seat-strip.json'),JSON.stringify(report,null,2))
  }finally{
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
assert.deepEqual(failures,[])
console.log(layout?'Seat bar layout passed, no GL':'Offline seat bar passed')
