// Ordinary touch controls on the standalone build, without a reference
// pose or a forced simulation clock. Keep the real in-flight overlays.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const env=process.env,model=env.MODEL||'a380',diagnostic=env.DIAGNOSE==='1'
const weather=env.WEATHER||(model==='a380'?'night':'day')
const dir=env.REVIEW_DIR||fileURLToPath(new URL('review/pad-'+model+'/',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const viewport={width:390,height:844}
const page=await browser.newPage({viewport,hasTouch:true,offline:true,
  recordVideo:env.REVIEW_VIDEO?{dir,size:{width:844,height:844}}:undefined})
page.setDefaultTimeout(Number(env.FLIGHT_TIMEOUT||180000))
const client=await page.context().newCDPSession(page)
const defects=[],events=[],errors=[]
const report={model,weather,diagnostic,events,defects,errors}
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|CONTEXT_LOST|OUT_OF_MEMORY/.test(m.text()))errors.push(m.text().slice(0,260))
})
const tap=selector=>page.locator(selector).tap()
const touch=(type,...points)=>client.send('Input.dispatchTouchEvent',{
  type:'touch'+type,touchPoints:points.map(([x,y],i)=>({x,y,id:i+1}))
})
// The cockpit projection is refreshed during a scene submission. After
// rotation, wait for a submission at the new size instead of a timeout.
async function redraw(){
  const n=await page.evaluate(()=>window.submissions)
  await page.waitForFunction(n=>{
    const c=document.getElementById('scene')
    // A new picking map becomes interactive when its camera fence retires.
    return !document.getElementById('deckHits').inert&&window.submissions>n&&c.dataset.camera==='cockpit'&&c.width===c.clientWidth&&c.height===c.clientHeight
  },n)
}
function measure(){
  const el=id=>document.getElementById(id)
  const rect=b=>{
    const r=b.getBoundingClientRect()
    return [Math.max(0,r.left),Math.max(0,r.top),Math.min(innerWidth,r.right),Math.min(innerHeight,r.bottom)]
  }
  const mid=([l,t,r,b])=>[(l+r)/2,(t+b)/2]
  const overlap=([l,t,r,b],[x,y,u,v])=>+(Math.max(0,Math.min(r,u)-Math.max(l,x))*Math.max(0,Math.min(b,v)-Math.max(t,y))).toFixed(2)
  const screens=[],keys={},blocked=[]
  const bars=['seats','source','departurePanel','landingCoach','trimBar','advice','journeyPanel','controls','actions']
    .map(el).filter(b=>b.getClientRects().length)
  const cue=el('cueLine'),throttle=cue.textContent.indexOf('油门＋')
  let throttleLines
  if(throttle>=0&&cue.offsetWidth){
    const span=document.createRange()
    // Measure the glyphs, including when the label is inside a keycap.
    const walker=document.createTreeWalker(cue,NodeFilter.SHOW_TEXT)
    let offset=throttle,node=walker.nextNode()
    while(node&&offset>=node.length){offset-=node.length;node=walker.nextNode()}
    span.setStart(node,offset)
    span.setEnd(node,offset+3)
    throttleLines=span.getClientRects().length
  }
  const message=el('notice'),visible=!!message.getClientRects().length
  const notice=visible?{text:message.textContent,rect:rect(message),blocks:bars.filter(e=>
    !e.contains(message)&&overlap(rect(e),rect(message))).map(e=>e.id),
    catches:getComputedStyle(message).pointerEvents!=='none'}:null
  if(visible&&!bars.some(el=>el.contains(message)))bars.push(message)
  for(const b of document.querySelectorAll('#touch button')){
    const [l,t,r,d]=rect(b)
    const id=b.dataset.code
    const points=[mid(rect(b)),[l+5,t+5],[l+5,d-5],[r-5,t+5],[r-5,d-5]]
    if(points.some(p=>document.elementFromPoint(...p)!==b))blocked.push(id)
    keys[id]={point:points[0],size:[r-l,d-t],overlap:bars.map(el=>overlap(rect(b),rect(el)))}
    bars.push(b)
  }
  for(const screen of document.querySelectorAll('#deckHits [data-control^="screen:"]:not([hidden])')){
    const point=mid(rect(screen)),[x,y,r,b]=rect(screen)
    if(r<=x||b<=y)continue
    const hit=document.elementFromPoint(...point)
    screens.push({id:screen.dataset.control,rect:[x,y,r,b],point,hit:hit===screen,owner:hit?.dataset.control||hit?.id,
      obstacles:bars.filter(e=>overlap(rect(e),[x,y,r,b])).map(e=>e.id||e.dataset.code),
      covered:bars.reduce((n,e)=>n+overlap(rect(e),[x,y,r,b]),0)})
  }
  const gl=el('scene').getContext('webgl2')
  return {mode:el('app').dataset.seat,keys,blocked,screens,notice,throttleLines,viewport:[innerWidth,innerHeight],
    buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],lost:gl.isContextLost(),error:gl.getError(),
    clean:el('app').classList.contains('clean'),ground:el('groundMode').textContent}
}
async function shot(key){
  const row={key,...await page.evaluate(measure)}
  events.push(row)
  assert.equal(row.clean,false)
  assert.equal(row.error,0)
  assert.equal(row.lost,false)
  if(row.throttleLines>1)defects.push(key+' throttle control name split over lines')
  if(row.blocked.length)defects.push(key+' inaccessible touch keys '+row.blocked.join(','))
  if(row.notice&&(row.notice.blocks.length||row.notice.catches))defects.push(key+' overlapping or interactive message')
  for(const [id,{size,overlap}] of Object.entries(row.keys)){
    if(Math.min(...size)<35||overlap.some(Boolean))defects.push(key+' key geometry '+id)
  }
  for(const {id,covered,hit} of row.screens){
    if(covered>0||!hit)defects.push(key+' '+id+' covered '+covered+' px², hit '+hit)
  }
  assert.equal(Object.keys(row.keys).length,7)
  for(const name of ['screen:pfd','screen:nd'])assert.ok(row.screens.some(s=>s.id===name),key+' '+name)
  await page.screenshot({path:join(dir,key+'.png')})
  console.log(key,row.buffer,row.screens.map(s=>[s.id,s.covered,s.hit]),row.blocked)
  return row
}

async function trim(){
  await page.keyboard.press('m')
  await page.locator('#trimBar').waitFor({state:'visible'})
  const manual=await shot('manual-trim')
  assert.match(manual.notice?.text||'',/手动配平/)
  report.trim=[]
  for(const [id,dir] of [['BracketLeft',-1],['BracketRight',1]]){
    const control=page.locator('#trimBar [data-code='+id+']')
    const point=await control.evaluate(e=>{
      const {x,y,width,height}=e.getBoundingClientRect()
      return [x+width/2,y+height/2]
    })
    const read=()=>page.locator('#trimAngle').evaluate(e=>parseFloat(e.textContent.split(' ')[1]))
    const before=await read()
    await touch('Start',point)
    try{
      assert.ok(await control.evaluate(e=>e.classList.contains('held')),id+' unreachable')
      await page.waitForFunction(([n,d])=>{
        const value=Number.parseFloat(document.getElementById('trimAngle').textContent.split(' ')[1])
        return (value-n)*d>.1
      },[before,dir])
      report.trim.push({id,before,after:await read(),point})
    }finally{await touch('End')}
  }
  await page.keyboard.press('m')
  await page.locator('#trimBar').waitFor({state:'hidden'})
}
try{
  await page.goto(env.SIM_URL||new URL('index.html',base).href)
  await tap('#home [data-page="plan"]')
  await page.selectOption('#planModel',model)
  await page.selectOption('#stage','takeoff')
  await page.selectOption('#weather',weather)
  await tap('#accept')
  await page.evaluate(()=>{
    window.submissions=0
    new MutationObserver(()=>window.submissions++).observe(document.getElementById('scene'),
      {attributes:true,attributeFilter:['data-camera']})
  })
  await tap('#start')
  await page.locator('#loading').waitFor({state:'hidden'})
  await redraw()
  const first=await shot('pilot-390')
  if(!diagnostic){
    const pfd=first.screens.find(s=>s.id==='screen:pfd')
    await page.touchscreen.tap(...pfd.point)
    await redraw()
    assert.equal(await page.locator('#app').getAttribute('data-seat'),'pfd')
    assert.equal(await page.locator('#touch').isVisible(),false)
    await page.screenshot({path:join(dir,'pfd.png')})
    await tap('#deckHits [data-control="screen:pfd"]:visible')
    await redraw()
    assert.equal(await page.locator('#app').getAttribute('data-seat'),'pilot')
  }
  for(const [width,height] of [[320,568],[568,320],[690,320],[844,390],[390,844]]){
    await page.setViewportSize({width,height})
    await redraw()
    const pilot=await shot('pilot-'+(width===390?'restored':width))
    if(width===320&&!diagnostic)await trim()
    if(width===390)assert.deepEqual(pilot.buffer,first.buffer)
    await tap('#seats [data-seat="wide"]')
    await redraw()
    const wide=await shot('wide-'+width)
    assert.equal(wide.mode,'wide')
    assert.ok(wide.screens.some(s=>s.id==='screen:engines')&&wide.screens.some(s=>s.id==='screen:status'))
    await tap('#seats [data-seat="pilot"]')
    await redraw()
  }
  if(!diagnostic){
    await tap('#standControls [data-ground=parking]')
    await page.waitForFunction(()=>document.getElementById('groundMode').textContent==='PARK BRAKE')
    const {KeyW,ArrowRight,Space}=first.keys
    const held=()=>page.locator('#touch button.held').count()
    await touch('Start',KeyW.point,ArrowRight.point)
    await page.waitForFunction(()=>parseInt(document.querySelector('#readout b').textContent)>3)
    assert.equal(await held(),2)
    report.thrust=await page.locator('#readout b').first().textContent()
    await page.screenshot({path:join(dir,'two-fingers.png')})
    await touch('Cancel')
    assert.equal(await held(),0)
    await touch('Start',Space.point)
    assert.equal(await held(),1)
    await page.setViewportSize({width:844,height:390})
    await redraw()
    assert.equal(await held(),0)
    await touch('End')
  }
  await tap('#exit')
  await page.locator('#start').waitFor({state:'visible'})
  report.complete=true
}finally{
  try{
    if(!report.complete)await page.screenshot({path:join(dir,'failure.png')})
    await writeFile(join(dir,'touch.json'),JSON.stringify(report,null,2))
  }finally{
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
if(!diagnostic)assert.deepEqual(defects,[])
console.log(diagnostic?'Diagnostics only':'Visible displays, rotation and touch release passed')
