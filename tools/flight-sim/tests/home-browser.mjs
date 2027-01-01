// Product-only, fresh offline browser context. No seeded fleet, synthetic DOM
// click, application state injection or hidden controls. DIAGNOSE=1 is for
// old builds and never constitutes a pass.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const env=process.env,base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const dir=env.REVIEW_DIR||fileURLToPath(new URL('review/home/',base))
const diagnostic=env.DIAGNOSE==='1',phone=env.PHONE!=='0'
const test=env.HOME_CASE||'full'
assert.ok(['full','cancel','no-webgl','stock'].includes(test))
const portrait=[320,690],landscape=[844,390],desktop=[1366,768]
const sizes=[portrait,[390,844],landscape,[690,320],desktop]
sizes.push([320,568],[568,320])
if(test==='stock')sizes.push([768,1024],[1024,768],[960,540],[1920,1080],[800,600],[1280,720],[932,430],[1023,500],[1180,820])
const initial=phone?portrait:desktop
const custom='星港远航国际航空特别涂装'
assert.equal(Array.from(custom).length,12)
const airbus=await readFile(new URL('../assets/home-a380.webp',import.meta.url),'base64')
const sky=await readFile(new URL('../assets/coastal-sky.webp',import.meta.url),'base64')
const apron=await readFile(new URL('../assets/apron.webp',import.meta.url),'base64')
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist',
    ...(test==='no-webgl'?['--disable-webgl','--disable-webgl2']:[])]})
const page=await browser.newPage({viewport:{width:initial[0],height:initial[1]},hasTouch:phone,offline:true,
  recordVideo:env.REVIEW_VIDEO==='1'?{dir,size:{width:1366,height:844}}:undefined})
page.setDefaultTimeout(Number(env.FLIGHT_TIMEOUT||150000))
const errors=[],failures=[],homes=[],plans=[],actions=[],hangar=[]
const report={test,phone,diagnostic,startup:[],custom,homes,plans,actions,hangar,errors,failures,accepted:false}
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|OUT_OF_MEMORY|CONTEXT_LOST/.test(m.text()))errors.push(m.text().slice(0,300))
})
const check=(ok,reason)=>{if(!ok){failures.push(reason);console.warn(reason)}}
const capture=name=>page.screenshot({path:join(dir,name+'.png')})
const settle=()=>page.evaluate(async()=>{
  await document.fonts.ready
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
})
// Observe the actual cold switch independently from screenshot and CDP
// latency. These diagnostics describe this browser only, not GPU memory.
function watchPreview(){
  const node=document.getElementById('landing'),scene=document.getElementById('scene')
  const events=[],longTasks=[],origin=performance.now()
  const at=()=>Math.round(performance.now()-origin)
  const mark=()=>events.push({ms:at(),page:document.getElementById('app').dataset.page,
    pending:node.getAttribute('aria-busy')==='true',width:scene.width,height:scene.height,
    heapMiB:Math.round(performance.memory?.usedJSHeapSize/1048576)})
  const record=entries=>{
    for(const e of entries)longTasks.push({ms:Math.round(e.startTime-origin),duration:Math.round(e.duration)})
  }
  const observer=new MutationObserver(mark)
  observer.observe(node,{attributes:true,attributeFilter:['aria-busy']})
  const tasks=new PerformanceObserver(list=>record(list.getEntries()))
  if(PerformanceObserver.supportedEntryTypes.includes('longtask'))tasks.observe({type:'longtask'})
  mark()
  return ()=>{
    observer.disconnect()
    record(tasks.takeRecords())
    tasks.disconnect()
    mark()
    return {events,longTasks}
  }
}
async function resize([width,height]){
  await page.setViewportSize({width,height})
  await settle()
}
// Start observation before the HTML parser reaches the compressed payload.
await page.addInitScript(()=>{
  const stages=window.bootFrames=[]
  const capture=()=>{
    const id=x=>document.getElementById(x),app=id('app')
    if(app){
      const visible=id('home')?.checkVisibility({visibilityProperty:true})&&!id('home')?.hidden
      const init=!!id('stage')?.options.length
      const record={inert:app.inert,visible:!!visible,init,loading:id('loading')?.innerText||'',
        type:id('typeName')?.innerText,sky:id('skyName')?.innerText,start:id('selected')?.innerText}
      const previous=stages.at(-1)
      if(!previous||JSON.stringify(previous.state)!==JSON.stringify(record))
        stages.push({time:Math.round(performance.now()),state:record})
      if(init&&!app.inert&&visible)return
    }
    requestAnimationFrame(capture)
  }
  requestAnimationFrame(capture)
})
async function ready(type='747-8',section='跑道起飞'){
  await page.waitForFunction(()=>!document.getElementById('app').inert&&document.getElementById('stage').options.length>0)
  await page.locator('#home #start').waitFor({state:'visible'})
  await settle()
  const frames=await page.evaluate(()=>window.bootFrames)
  report.startup.push(frames)
  const first=frames.find(f=>f.state.visible)?.state
  check(first?.init&&!first?.inert&&first?.type===type&&first?.sky&&first?.start?.includes(section),
    'first visible home has stale flight settings '+JSON.stringify(frames))
}
async function press(selector){
  const node=page.locator(selector)
  await node.waitFor({state:'visible'})
  await node.scrollIntoViewIfNeeded()
  const point=await node.evaluate(button=>{
    const r=button.getBoundingClientRect()
    for(const u of [.5,.25,.75,.1,.9])for(const v of [.5,.3,.7]){
      const x=Math.floor(r.left+u*r.width),y=Math.floor(r.top+v*r.height)
      if(button.contains(document.elementFromPoint(x,y)))return {x,y,centre:u===.5&&v===.5}
    }
  })
  assert.ok(point,'No reachable point for '+selector)
  actions.push({selector,...point})
  check(point.centre,selector+' centre intercepted')
  if(phone)await page.touchscreen.tap(point.x,point.y)
  else await page.mouse.click(point.x,point.y)
}
async function choose(id,value){
  const key='#'+id
  await page.locator(key).scrollIntoViewIfNeeded()
  await page.selectOption(key,value)
  assert.equal(await page.locator(key).inputValue(),value)
  actions.push({select:id,value})
}

// Include the text ink boxes and actual pointer hit targets. A button can
// remain inside the viewport even as its text collides with another button.
async function layout({sky,apron,airbus}){
  const el=id=>document.getElementById(id),round=x=>+x.toFixed(2)
  const rect=r=>[r.left,r.top,r.right,r.bottom].map(round)
  const box=n=>rect(n.getBoundingClientRect())
  const overlap=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*
    Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]))
  const outside=([x,y,r,b])=>x<-.5||y<-.5||r>innerWidth+.5||b>innerHeight+.5
  const entries=[],issues=[]
  const nodes=document.querySelectorAll('header,#typeName,#maker,#homePaint,#routeLink,.places,.weather,#selected,.launch button:not([hidden])')
  for(const node of nodes){
    const id=node.id||node.dataset.page||node.className||node.tagName
    const bounds=box(node),button=node.tagName==='BUTTON'
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
    const lines=[],range=document.createRange()
    while(walker.nextNode()){
      if(!walker.currentNode.textContent.trim())continue
      range.selectNodeContents(walker.currentNode)
      for(const r of range.getClientRects())if(r.width&&r.height)lines.push(rect(r))
    }
    if(!node.getClientRects().length||outside(bounds)||lines.some(outside))issues.push(id+' outside viewport')
    if(button&&node.scrollWidth>node.clientWidth+1)issues.push(id+' label wider than button')
    let hits=0
    if(button){
      for(const u of [.15,.5,.85])for(const v of [.28,.5,.72]){
        const x=bounds[0]+u*(bounds[2]-bounds[0]),y=bounds[1]+v*(bounds[3]-bounds[1])
        if(node.contains(document.elementFromPoint(x,y)))hits++
      }
      if(hits!==9)issues.push(id+' reachable at '+hits+'/9 points')
    }
    for(const prev of entries){
      const area=overlap(prev.bounds,bounds)
      if(area<1)continue
      if(button&&prev.button||prev.lines.some(line=>overlap(line,bounds)>1)||lines.some(line=>overlap(line,prev.bounds)>1))
        issues.push(prev.id+' overlaps '+id+' by '+round(area)+' CSS px²')
    }
    entries.push({id,bounds,lines,button,hits:button?hits:undefined,text:node.innerText})
  }
  const model=el('app').dataset.aircraft,node=el('landing')
  const bg=getComputedStyle(node).backgroundImage+getComputedStyle(node,'::before').backgroundImage
  const cache=JSON.parse(localStorage.getItem('flightSim.preview.'+model)||'null')
  const picture={default747:bg.includes(apron),default380:bg.includes(airbus),skyOnly:bg.includes(sky),
    cacheKey:cache?.key,showsCachedFrame:!!cache?.url&&bg.includes(cache.url),
    buffer:[el('scene').width,el('scene').height],heapMiB:Math.round(performance.memory?.usedJSHeapSize/1048576)}
  if(picture.default747&&innerWidth>innerHeight){
    // Landmarks in the existing factory 747 photo. Read the actual
    // rendered background box, including its vertical translation.
    const css=getComputedStyle(node,'::before'),w=parseFloat(css.width),h=parseFloat(css.height)
    const x=innerWidth-w-parseFloat(css.right)
    const y=parseFloat(css.top)+new DOMMatrix(css.transform).m42
    const item=id=>entries.find(e=>e.id.startsWith(id))
    const right=id=>Math.max(...item(id).lines.map(l=>l[2]))
    picture.frame=[x,y,w,h].map(round)
    picture.clearance={
      nose:round(x+.288*w-right('places')),fan:round(x+.228*w-right('weather')),
      fin:round(y+.262*h-item('routeLink').bounds[3])
    }
    for(const [landmark,gap] of Object.entries(picture.clearance))
      if(!(gap>=7))issues.push(landmark+' too close to labels, gap '+gap)
    for(const key of ['routeLink','homePaint']){
      const {bounds:b}=item(key)
      if(b[3]-b[1]<31.99)issues.push(key+' too short')
    }
  }
  if(picture.default380){
    // Normalized limits measured in the full, default external hangar view.
    // Reserve the outer wing too, not just the fan behind the local runway.
    const css=getComputedStyle(node,'::before'),w=parseFloat(css.width),h=parseFloat(css.height)
    const shift=new DOMMatrix(css.transform)
    const x=parseFloat(css.left)+shift.m41,y=parseFloat(css.top)+shift.m42
    const item=id=>entries.find(e=>e.id.startsWith(id))
    const right=id=>Math.max(...item(id).lines.map(l=>l[2]))
    const route=item('routeLink').bounds,places=item('places').bounds,portrait=innerWidth<=innerHeight
    const [tip,nose,tail,gear]=[x+.042*w,x+.812*w,y+.226*h,y+.678*h]
    picture.frame=[x,y,w,h].map(round)
    picture.fill=round((nose-tip)/innerWidth)
    picture.clearance={
      wing:round(tip-(portrait?0:places[2])),nose:round(innerWidth-nose),
      tail:round(portrait?tail-item('homePaint').bounds[3]:Math.max(route[0]-x-.425*w,tail-route[3])),
      gear:round((portrait?places[1]:item('start').bounds[1])-gear)
    }
    if(portrait){
      if(!(picture.fill>=.93))issues.push('A380 uses less than 93% of portrait width')
    }else{
      picture.clearance.fan=round(x+.222*w-right('places'))
      picture.clearance.fin=round(x+.350*w-right('typeName'))
    }
    for(const [spot,gap] of Object.entries(picture.clearance))
      if(!(gap>=7))issues.push('A380 '+spot+' too close to edge or labels, gap '+gap)
    if(!(Math.abs(w-h*16/9)<1))issues.push('A380 background aspect mismatch')
  }
  if(picture.showsCachedFrame||picture.default380||picture.default747){
    const frame=new Image()
    frame.src=picture.showsCachedFrame?cache.url:'data:image/webp;base64,'+(picture.default380?airbus:apron)
    await frame.decode()
    picture.natural=[frame.naturalWidth,frame.naturalHeight]
    const c=new OffscreenCanvas(96,54).getContext('2d')
    c.drawImage(frame,0,0,96,54)
    const {data}=c.getImageData(0,0,96,54)
    let dark=255,bright=0
    for(let i=0;i<data.length;i+=4){
      const intensity=(data[i]+data[i+1]+data[i+2])*data[i+3]/(3*255)
      dark=Math.min(dark,intensity)
      bright=Math.max(bright,intensity)
    }
    picture.range=Math.round(bright-dark)
    if(picture.range<30)issues.push('empty or flat preview image')
  }
  return {model,viewport:[innerWidth,innerHeight],entries,issues,picture,type:el('typeName').innerText,
    symbols:[...document.querySelectorAll('[data-sky]')].filter(x=>x.getClientRects().length).map(x=>x.dataset.sky),
    localRunway:!!document.querySelector('.places .route svg')?.getClientRects().length,
    link:el('routeLink').innerText,paint:el('homePaint').innerText,selected:el('selected').innerText,sky:el('skyName').innerText,
    airports:[...document.querySelectorAll('.places b')].map(n=>n.innerText),
    launch:[...document.querySelectorAll('.launch button:not([hidden])')].map(n=>n.id||n.dataset.page)}
}
const states={
  takeoff:{codes:['VHHH','07R'],labels:['香港','跑道起飞','07R'],sky:'多云'},
  final:{codes:['RJTT','34L'],labels:['羽田','海上进近','偏航挑战'],sky:'雨夜'},
  haneda:{codes:['VHHH','RJTT'],labels:['香港','东京羽田','07R','34L'],sky:'黄昏'},
  circuitJP:{codes:['RJTT','RJTT'],labels:['羽田','全程飞行','34L'],sky:'多云'}
}
async function home(tag,size,model,paint,stage){
  await page.locator('#home #start').waitFor({state:'visible'})
  const wait=Date.now()
  const pending=await page.locator('#landing').getAttribute('aria-busy')==='true'
  if(pending)await capture(tag+'-pending')
  await page.waitForFunction(()=>document.getElementById('landing').getAttribute('aria-busy')!=='true')
  const settledMs=Date.now()-wait
  await resize(size)
  const name=tag+'-'+size[0]+(size[0]===320&&size[1]===568?'x568':''),s={name,pending,settledMs,...await page.evaluate(layout,{sky,apron,airbus})}
  homes.push(s)
  await capture(name)
  const state=states[stage]
  for(const issue of s.issues)check(false,name+' '+issue)
  check(s.model===model&&s.type===(model==='b748'?'747-8':'A380-800'),name+' wrong aircraft')
  check(s.paint.includes(paint)&&s.paint.includes('换机换装'),name+' incomplete livery or action')
  check(s.airports.join()===state.codes.join()&&s.sky===state.sky,name+' stale airport or weather')
  check(s.symbols.join()===({'多云':'day','黄昏':'sunset','雨夜':'night'})[state.sky],name+' mismatched weather icon')
  check(s.localRunway===['takeoff','final'].includes(stage),name+' mismatched runway or route symbol')
  check(s.link.includes(stage==='haneda'?'编辑航线':'规划跨场航线'),name+' route shortcut confused with current flight')
  if(stage==='haneda')check(s.selected.includes('步行登机')&&s.selected.includes('P1'),name+' wrong starting point')
  check(state.labels.every(text=>s.selected.includes(text)),name+' stale selected flight')
  check(s.launch.length===(['haneda','circuitJP'].includes(stage)?7:8),name+' launch control count')
  if(model==='b748'||tag==='reloaded'||tag==='after-flight')check(!pending,name+' needless rendering')
  check(!s.picture.skyOnly,name+' only the sky asset is shown for '+model)
  if(model==='b748')check(s.picture.default747,name+' default 747 art not restored')
  if(model==='a380'){
    check(!s.picture.default747,name+' 747 image on A380 home')
    if(paint===custom){
      check(s.picture.cacheKey===JSON.stringify([model,'custom'])&&s.picture.showsCachedFrame&&!s.picture.default380,
        name+' missing custom hangar frame')
    }else{
      check(s.picture.default380&&s.picture.natural?.join()==='2560,1440',name+' stock A380 unavailable')
      check(!pending,name+' charged a second scene for the preset')
    }
  }
  console.log(name,s.type,s.paint,s.airports,s.picture,s.issues)
}

async function plan(name,stage,model,paint){
  await page.locator('#plan #planModel').waitFor({state:'visible'})
  await settle()
  const route=stage==='haneda'
  if(route||await page.locator('#map').isVisible())await page.waitForFunction(()=>{
    const map=document.getElementById('map')
    return map.clientHeight&&map.width>map.clientWidth&&map.getAttribute('aria-busy')!=='true'
  })
  const s=await page.evaluate(()=>{
    const el=id=>document.getElementById(id),side=document.querySelector('#plan .sidebar')
    const rect=node=>{
      const {x,y,width,height}=node.getBoundingClientRect()
      return {x,y,width,height}
    }
    const clipped=[]
    const map=el('map')
    let colours=0
    if(map.clientHeight){
      const pixels=map.getContext('2d').getImageData(0,0,map.width,map.height)
      const rgb=new Uint32Array(pixels.data.buffer),palette=new Set()
      for(let i=0;i<rgb.length;i+=19)palette.add(rgb[i])
      colours=palette.size
    }
    for(const node of side.querySelectorAll('label,.itinerary>div,#planPaint,#fieldConditions,#routePlan,#accept')){
      if(node.getClientRects().length&&node.scrollWidth>node.clientWidth+1)clipped.push(node.id||node.innerText)
    }
    const r=rect(el('accept')),model=rect(el('planModel'))
    return {width:innerWidth,height:innerHeight,model:el('planModel').value,paint:el('planPaint').innerText,
      stage:el('stage').value,itinerary:[...document.querySelectorAll('.itinerary>div')].map(n=>n.innerText),
      route:!el('routePlan').hidden,map:rect(map),buffer:[map.width,map.height],colours,sidebar:rect(side),scroll:side.scrollTop,
      overflow:side.scrollWidth-side.clientWidth,clipped,
      modelVisible:model.y>=rect(side).y&&model.y+model.height<=innerHeight,
      confirmTop:r.y,confirmVisible:r.y>=rect(side).y&&r.y+r.height<=innerHeight&&
        el('accept').contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}
  })
  plans.push({name,...s})
  await capture(name)
  check(s.stage===stage&&s.route===route&&s.model===model&&s.paint===paint,name+' wrong plan or livery')
  check(s.itinerary.every((line,i)=>line.includes(states[stage].codes[i])),name+' wrong airport pair')
  check(s.overflow<=1&&!s.clipped.length,name+' horizontal clipping '+s.clipped.join(','))
  check(s.confirmVisible&&s.sidebar.y+s.sidebar.height<=s.confirmTop,'plan scroll area covers confirmation')
  if(s.map.height)check(s.colours>500,name+' satellite layer missing')
  else check(s.buffer.join()==='1,1',name+' hidden map kept a backing store')
  if(route){
    check(s.itinerary[0].includes('07R')&&s.itinerary[1].includes('34L'),name+' missing runway codes')
    check(s.confirmVisible&&s.map.height>=150,name+' route map or confirm hidden')
  }
  console.log(name,s.itinerary,s.scroll,s.modelVisible,s.confirmVisible)
}
// On the smallest landscape map, hit the real zoom and north buttons.
// Compare samples across the full canvas before, during and after zoom.
async function zoomRoute(tag=''){
  const map=page.locator('#map'),box=await map.boundingBox()
  const sample=()=>map.evaluate(n=>{
    const rgba=n.getContext('2d').getImageData(0,0,n.width,n.height).data
    const pixels=new Uint32Array(rgba.buffer),points=[]
    for(let i=0;i<pixels.length;i+=137)points.push(pixels[i])
    return points
  })
  const initial=await sample()
  const compact=box.height<170,factor=compact?.7:1
  for(const y of [84,33]){
    const x=box.x+box.width-38*factor,v=box.y+y*factor-(compact?6:0)
    assert.ok(await page.evaluate(([x,y])=>document.elementFromPoint(x,y).id==='map',[x,v]))
    if(phone)await page.touchscreen.tap(x,v)
    else await page.mouse.click(x,v)
    await settle()
    const now=await sample(),changed=now.filter((rgb,i)=>rgb!==initial[i]).length/initial.length
    actions.push({map:y===84?'zoom':'reset',changed})
    if(y===84){
      check(changed>.4,'route zoom did not move the chart')
      await capture('route-magnified'+tag)
    }else check(changed<.01,'north control did not restore the planned route')
  }
}

async function feedback(id){
  const r=await page.evaluate(id=>{
    const el=document.getElementById(id),title=document.querySelector('label[for="'+id+'"]')
    const side=el.closest('.sidebar').getBoundingClientRect(),values=document.getElementById('fieldConditions')
    const boxes=[title,el,values].map(n=>n.getBoundingClientRect())
    const weather=document.querySelector('label[for="weather"]').getBoundingClientRect()
    const weatherFits=boxes[2].bottom-weather.top+4<=side.height
    if(weatherFits)boxes.push(weather)
    return {id,values:values.innerText,weatherFits,weatherTop:weather.top-side.top,
      inside:boxes.every(b=>b.top>=side.top&&b.bottom<=side.bottom),
      temperature:document.getElementById('fieldTemp').textContent,
      density:document.getElementById('fieldDA').textContent,
      focused:document.activeElement===el}
  },id)
  check(r.inside&&r.focused,'field feedback clipped or focus lost at '+id)
  return r
}

async function dragPressure(){
  const slider=page.locator('#qnh')
  await page.locator('#weather').focus()
  await page.keyboard.press('Tab')
  await settle()
  const initial=Number(await slider.inputValue()),field=await feedback('qnh')
  const {x,y,width,height}=await slider.boundingBox(),cy=Math.round(y+height/2)
  const start=Math.round(x+.6*width),end=Math.round(x+.42*width)
  if(phone){
    const client=await page.context().newCDPSession(page)
    for(let i=0;i<=6;i++)await client.send('Input.dispatchTouchEvent',{
      type:i?'touchMove':'touchStart',touchPoints:[{x:Math.round(start+(end-start)*i/6),y:cy}]})
    await settle()
    check(Math.abs((await slider.boundingBox()).y-y)<1,'range shifted during touch drag')
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await client.detach()
  }else{
    await page.mouse.move(start,cy)
    await page.mouse.down()
    await page.mouse.move(end,cy,{steps:6})
    await settle()
    check(Math.abs((await slider.boundingBox()).y-y)<1,'range shifted during mouse drag')
    await page.mouse.up()
  }
  await settle()
  const final=Number(await slider.inputValue()),readings=await feedback('qnh')
  check(final<initial-5&&readings.values!==field.values,'QNH drag did not change field feedback')
  check(readings.weatherFits&&readings.weatherTop>=1,'weather heading cropped at compact planning height')
  await capture('route-qnh-drag')
  actions.push({initial,final,readings})
  for(let i=0;i<Math.abs(initial-final);i++)await page.keyboard.press(initial>final?'ArrowRight':'ArrowLeft')
  await settle()
  check((await feedback('qnh')).values===field.values,'field feedback after pressure drag and reset')
}

async function checkPlanInputs(){
  const sidebar=page.locator('#plan .sidebar'),sheet=await sidebar.boundingBox()
  const submit=page.locator('#accept'),before=await submit.boundingBox()
  if(phone){
    // A slow drag on the itinerary scrolls the form. Avoid touching a
    // range control and verify scrolling does not accept the plan.
    const client=await page.context().newCDPSession(page)
    const x=Math.round(sheet.x+sheet.width*.62)
    for(let i=0;i<10;i++){
      const y=Math.round(sheet.y+sheet.height*(.78-i*.065))
      await client.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y}]})
      await page.waitForTimeout(27)
    }
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await client.detach()
  }else{
    await page.mouse.move(sheet.x+100,sheet.y+sheet.height*.5)
    await page.mouse.wheel(0,155)
  }
  await page.waitForFunction(()=>document.querySelector('#plan .sidebar').scrollTop>=30)
  await settle()
  const after=await submit.boundingBox()
  check(before.y===after.y,'confirmation moved under the finger')
  const offset=await sidebar.evaluate(n=>n.scrollTop)
  await capture('route-scrolled')
  await choose('routeStart','walk')
  // Tab to the pressure control and verify both the value and computed
  // field conditions. Restore the original QNH before confirming.
  await page.locator('#weather').focus()
  await page.keyboard.press('Tab')
  const qnh=page.locator('#qnh'),field=page.locator('#fieldPA')
  assert.equal(await qnh.evaluate(n=>n===document.activeElement),true)
  const initial=await qnh.inputValue(),current=await field.textContent()
  await page.keyboard.press('ArrowRight')
  await settle()
  const changed=await qnh.inputValue(),newPA=await field.textContent()
  check(Number(changed)===Number(initial)+1&&newPA!==current,'QNH did not affect field altitude')
  const {x,y,width,height}=await qnh.boundingBox()
  check(y>=sheet.y&&y+height<=sheet.y+sheet.height&&
    await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id==='qnh',[x+width/2,y+height/2]),
  'pressure control got focus behind another element')
  const pressure=await feedback('qnh')
  await capture('route-pressure')
  await page.keyboard.press('ArrowLeft')
  check(await qnh.inputValue()===initial&&await field.textContent()===current,'QNH restoration failed')
  // #plan has only absolutely positioned children, so its own layout
  // rectangle can be empty even with the whole form visible. Check the
  // active page, retained keyboard focus and the button's real hit point.
  const state=await submit.evaluate(n=>{
    const {x,y,width,height}=n.getBoundingClientRect()
    return {page:document.getElementById('app').dataset.page,hidden:n.closest('#plan').hidden,
      focus:document.activeElement.id,y,reachable:n.contains(document.elementFromPoint(x+width/2,y+height/2))}
  })
  check(state.page==='plan'&&!state.hidden&&state.focus==='qnh','unexpected submit or focus loss while tabbing')
  check(state.y===before.y&&state.reachable,'confirmation moved or became unreachable while tabbing')
  await page.keyboard.press('Tab')
  const normal=await feedback('isaOffset')
  await page.keyboard.press('ArrowRight')
  await settle()
  const warm=await feedback('isaOffset')
  check(warm.density!==normal.density&&warm.temperature!==normal.temperature&&
    await field.textContent()===current,'ISA adjustment changed the wrong altitude')
  await capture('route-temperature')
  await page.keyboard.press('ArrowLeft')
  await settle()
  const reset=await feedback('isaOffset')
  check(reset.values===normal.values,'ISA restoration failed')
  actions.push({scroll:offset,confirmY:state.y,state,qnh:[initial,changed],fieldPA:[current,newPA],pressure,normal,warm})
}

async function hangarFrame(name,model,paint){
  await page.locator('#openPaint').waitFor({state:'visible'})
  await page.locator('#loading').waitFor({state:'hidden'})
  await page.waitForFunction(([model,paint])=>{
    const scene=document.getElementById('scene').dataset
    return document.getElementById('app').dataset.page==='hangar'&&
      scene.camera==='external'&&scene.aircraft===model&&scene.paint===paint
  },[model,paint])
  await settle()
  const s=await page.evaluate(()=>{
    const scene=document.getElementById('scene'),gl=scene.getContext('webgl2')
    return {...scene.dataset,paintName:document.getElementById('paintName').textContent,
      selected:document.querySelector('#models [aria-pressed="true"]')?.dataset.model,
      buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],lost:gl.isContextLost(),error:gl.getError()}
  })
  hangar.push({name,...s})
  check(s.selected===model&&!s.lost&&!s.error&&s.buffer.every(n=>n>0),name+' model or WebGL mismatch')
  if(paint==='custom')check(s.paintName===custom,name+' wrong custom livery')
  await capture(name)
}

async function exercise(){
  await page.goto(env.SIM_URL||new URL('index.html',base).href)
  await ready()
  if(env.QUALITY){
    await press('nav [data-page="settings"]')
    await choose('quality',env.QUALITY)
    await press('nav [data-page="home"]')
  }
  for(const size of test==='full'||test==='stock'?sizes:[initial])await home('initial',size,'b748','可口可乐','takeoff')
  await resize(initial)
  await press('#home [data-page="plan"]')
  await choose('planModel','a380')
  await choose('stage','final')
  await plan('tokyo-approach','final','a380','中国南方航空')
  await choose('lesson','challenge')
  await choose('weather','night')
  const settings=await page.locator('nav [data-page="settings"]').boundingBox()
  const preview=await page.evaluateHandle(watchPreview)
  await press('#accept')
  if(test==='cancel'){
    // The first visit must be cheap enough to leave immediately. Return,
    // enter the real cockpit and verify the selected aircraft and runway.
    check(await page.locator('#landing').getAttribute('aria-busy')!== 'true','unexpected preview scene')
    const x=settings.x+settings.width/2,y=settings.y+settings.height/2
    if(phone)await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
    await page.locator('#settings #quality').waitFor({state:'visible'})
    await settle()
    check(await page.locator('#landing').getAttribute('aria-busy')!=='true','stale thumbnail still pending')
    check(await page.evaluate(()=>!localStorage.getItem('flightSim.preview.a380')),'cancelled image was saved')
    await capture('cancelled')
    await press('nav [data-page="home"]')
  }
  await home('first-a380',initial,'a380','中国南方航空','final')
  report.preview=await preview.evaluate(stop=>stop())
  await preview.dispose()
  console.log('Preview diagnostics',report.preview)
  if(test==='stock'){
    for(const size of sizes)await home('airbus',size,'a380','中国南方航空','final')
    // Editing is provisional. A utility in the header must not restore
    // the committed aircraft, and Back must not commit a partial plan.
    await resize(initial)
    await press('#routeLink')
    await choose('planModel','b748')
    await choose('stage','takeoff')
    await choose('weather','sunset')
    for(const enabled of [false,true]){
      await press('#sound')
      check(await page.locator('#sound').getAttribute('aria-pressed')===String(enabled),'sound state feedback')
      check(await page.locator('#planModel').inputValue()==='b748'&&
        await page.locator('#planPaint').innerText()==='可口可乐'&&
        await page.locator('#weather').inputValue()==='sunset','utility reset a pending plan')
    }
    await plan('draft','takeoff','b748','可口可乐')
    await press('#plan .back')
    await home('discarded',initial,'a380','中国南方航空','final')
    check(await page.locator('#map').evaluate(n=>n.width*n.height===1&&n.getAttribute('aria-busy')==='false'),
      'cancelled plan kept an active map or backing store')
    await press('#routeLink')
    await plan('route-stock','haneda','a380','中国南方航空')
    await resize(landscape)
    await plan('route-stock-rotated','haneda','a380','中国南方航空')
    await checkPlanInputs()
    await resize([568,320])
    await plan('route-stock-short','haneda','a380','中国南方航空')
    await feedback('isaOffset')
    await zoomRoute()
    await resize([320,568])
    await plan('route-stock-short-portrait','haneda','a380','中国南方航空')
    await zoomRoute('-portrait')
    await resize([480,320])
    await plan('route-stock-480','haneda','a380','中国南方航空')
    await zoomRoute('-480')
    await dragPressure()
    check(await page.locator('#routeStart').inputValue()==='walk','departure mode lost on rotation')
    await resize(landscape)
    await choose('weather','sunset')
    await press('#accept')
    for(const size of [landscape,[568,320],[320,568],portrait])
      await home('route',size,'a380','中国南方航空','haneda')
    await page.reload()
    await ready('A380-800','东京羽田')
    await home('reloaded',portrait,'a380','中国南方航空','haneda')
    return
  }
  if(test==='no-webgl'){
    check(await page.evaluate(()=>!document.getElementById('scene').getContext('webgl2')),'WebGL was not disabled')
    await press('#home [data-page="plan"]')
    await choose('planModel','b748')
    await choose('stage','takeoff')
    await press('#accept')
    await home('no-gl-return',landscape,'b748','可口可乐','takeoff')
    return
  }
  if(test==='cancel'){
    check(homes.at(-1).picture.buffer.join()==='300,150','first home allocated WebGL backing storage')
    await press('#start')
    await page.locator('#scene[data-camera="cockpit"]').waitFor({state:'visible'})
    await page.locator('#loading').waitFor({state:'hidden'})
    await page.locator('#landingCoach').waitFor({state:'visible'})
    await capture('flight')
    const gl=await page.evaluate(()=>{
      const gl=document.getElementById('scene').getContext('webgl2')
      return {error:gl.getError(),lost:gl.isContextLost(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
        arrival:document.getElementById('arrival').innerText,phase:document.getElementById('phase').innerText,
        airbus:!document.getElementById('a380Note').hidden}
    })
    report.flight=gl
    check(!gl.lost&&!gl.error&&gl.width>200&&gl.height>200,'flight did not reacquire the canvas')
    check(gl.airbus&&/^RJTT\s+34L$/.test(gl.arrival)&&gl.phase==='偏航挑战','flight does not match selected plan')
    await press('#exit')
    await home('after-flight',initial,'a380','中国南方航空','final')
    return
  }

  // Open via the real livery button, not the always-available navigation tab.
  await press('#homePaint')
  await hangarFrame('hangar-first','a380','chinasouthernairlines')
  await press('#models [data-model="b748"]')
  await hangarFrame('hangar-boeing','b748','cola')
  await press('#models [data-model="a380"]')
  await hangarFrame('hangar-airbus','a380','chinasouthernairlines')
  await press('#openPaint')
  await press('#editBrand')
  await page.locator('#brandName').fill(custom)
  await press('#applyBrand')
  await page.locator('#customPaint').waitFor({state:'hidden'})
  await press('#closePaint')
  await hangarFrame('hangar-custom','a380','custom')
  await resize(landscape)
  await hangarFrame('hangar-rotated','a380','custom')
  await press('nav [data-page="home"]')
  for(const size of sizes)await home('custom',size,'a380',custom,'final')
  await resize(initial)
  await page.reload()
  await ready('A380-800','海上进近')
  await home('reloaded',initial,'a380',custom,'final')
  await press('#routeLink')
  await plan('route-open','haneda','a380',custom)
  await resize(landscape)
  await plan('route-rotated','haneda','a380',custom)
  await choose('routeStart','walk')
  await choose('weather','sunset')
  await press('#accept')
  for(const size of [landscape,[690,320],portrait])await home('route',size,'a380',custom,'haneda')
  await press('#home [data-page="plan"]')
  await plan('route-return','haneda','a380',custom)
  check(await page.locator('#routeStart').inputValue()==='walk','route start selection lost')
  await choose('planModel','b748')
  await choose('stage','takeoff')
  await plan('hong-kong','takeoff','b748','可口可乐')
  await press('#accept')
  await home('revert',landscape,'b748','可口可乐','takeoff')
  await press('#home [data-page="plan"]')
  await choose('planModel','a380')
  await choose('stage','circuitJP')
  await plan('tokyo-local','circuitJP','a380',custom)
  await press('#accept')
  await home('local',portrait,'a380',custom,'circuitJP')
}

try{
  await exercise()
  report.complete=true
}finally{
  try{
    if(!report.complete)await capture('failure')
    report.accepted=!!report.complete&&!diagnostic&&!errors.length&&!failures.length
  }finally{
    await writeFile(join(dir,'home.json'),JSON.stringify(report,null,2))
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
if(!diagnostic)assert.deepEqual(failures,[])
console.log(diagnostic?'Diagnostics only':'Offline home, fleet and flight plan passed',homes.length,plans.length)
