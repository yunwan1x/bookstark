// A real offline takeoff setup. This exercises the two physical line keys
// around L2 on a phone; no replay, camera hooks, or flight-state injection.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const e=process.env,model=e.MODEL||'a380',weather=e.WEATHER||'night',diagnostic=e.DIAGNOSE==='1'
const product=e.SIM_URL||new URL('index.html',base).href
const dir=e.REVIEW_DIR||fileURLToPath(new URL('review/precision-'+model+'/',base))
const viewport={width:Number(e.WIDTH||320),height:Number(e.HEIGHT||568)}
const errors=[],shots=[],taps=[],failures=[]
const report={model,weather,viewport,product,diagnostic,shots,taps,errors,failures,accepted:false}
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:e.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({hasTouch:true,viewport,offline:true,
  recordVideo:e.REVIEW_VIDEO==='1'?{dir,size:viewport}:undefined})
page.setDefaultTimeout(Number(e.FLIGHT_TIMEOUT||150000))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|OUT_OF_MEMORY|CONTEXT_LOST/.test(m.text()))errors.push(m.text().slice(0,260))
})
const tap=selector=>page.locator(selector).tap()
const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
const keys=['L1','L2','L3']
const control=key=>'#deckHits [data-control="'+(key.includes(':')?key:'fmc:'+key)+'"]:not([hidden])'

async function redraw(seat){
  const start=await page.evaluate(()=>window.precision.frames)
  await page.waitForFunction(([n,seat])=>{
    const c=document.getElementById('scene')
    return !document.getElementById('deckHits').inert&&window.precision.frames>n&&c.dataset.camera==='cockpit'&&
      document.getElementById('app').dataset.seat===seat&&c.width&&c.height&&
      Math.abs(c.width*c.clientHeight-c.height*c.clientWidth)<=Math.max(c.clientWidth,c.clientHeight)
  },[start,seat])
}
async function shot(name,seat='fmc'){
  await redraw(seat)
  const sample=await page.evaluate(()=>{
    const el=id=>document.getElementById(id),app=el('app'),scene=el('scene')
    const gl=scene.getContext('webgl2')
    return {model:app.dataset.aircraft,seat:app.dataset.seat,camera:scene.dataset.camera,
      clean:app.classList.contains('clean'),controls:!!el('controls').getClientRects().length,
      seats:!!el('seats').getClientRects().length,locked:el('deckHits').classList.contains('inspecting'),
      time:Math.round(performance.now()),brake:el('groundMode').textContent,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
      lost:gl.isContextLost(),error:gl.getError(),frame:window.precision.frames}
  })
  shots.push({name,...sample})
  await page.screenshot({path:join(dir,name+'.png')})
  console.log(name,sample)
  assert.ok(sample.model===model&&!sample.clean&&sample.controls&&sample.seats&&
    !sample.error&&!sample.lost&&sample.brake==='PARK BRAKE',name+' unexpected aircraft, HUD, brake or WebGL state')
}
// Page through the actual seat strip before tapping. A locator's automatic
// scroll cannot substitute for reaching the station with a thumb.
async function station(id){
  const selector='#seats [data-seat="'+id+'"]'
  for(let i=0;i<=10;i++){
    const direction=await page.locator(selector).evaluate(button=>{
      const r=button.getBoundingClientRect(),pane=button.parentElement.getBoundingClientRect()
      if(r.left<pane.left-1)return 'Prev'
      if(r.right>pane.right+1)return 'Next'
      return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===button?'hit':'blocked'
    })
    if(direction==='hit'){
      await tap(selector)
      return
    }
    assert.notEqual(direction,'blocked',id+' blocked by HUD')
    await tap('#seat'+direction)
    await settle()
  }
  assert.fail('Station unreachable '+id)
}
async function lock(active){
  await tap('#inspectDeck')
  assert.equal(await page.locator('#inspectDeck').getAttribute('aria-pressed'),String(active))
  assert.equal(await page.locator('#deckHits').evaluate(n=>n.classList.contains('inspecting')),active)
}
async function target(key){
  const rect=await page.locator(control(key)).evaluate(node=>{
    const r=node.getBoundingClientRect()
    const x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2)
    return {x,y,w:r.width,h:r.height,full:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,
      hit:document.elementFromPoint(x,y)===node}
  })
  assert.ok(rect.hit&&rect.full,'Unreachable '+key+' '+JSON.stringify(rect))
  return rect
}
// Capture transient feedback synchronously. Software graphics can take
// longer than the help timeout to present even one composited screenshot.
async function keyTap(key,badge){
  const {x,y}=await target(key)
  const start=await page.evaluate(()=>window.precision.tips.length)
  await page.touchscreen.tap(x,y)
  const readings=await page.evaluate(i=>window.precision.tips.slice(i),start)
  const last=readings.at(-1)
  taps.push({key,x,y,readings})
  assert.ok(last&&!last.clipped,key+' missing or clipped help '+JSON.stringify(readings))
  assert.equal(last.badge,badge,key+' did not produce the expected flight-computer state')
  if(!diagnostic){
    assert.deepEqual(last.covered,[],key+' covers toolbar')
    assert.deepEqual(last.masked,[],key+' covers a flight-computer key')
  }
  return last
}
async function spread(){
  const cdp=await page.context().newCDPSession(page)
  const original=await Promise.all(keys.map(target))
  const [first,,last]=original
  const centre={x:(first.x+last.x)/2,y:(first.y+last.y)/2}
  const end={x:viewport.width*.32,y:viewport.height*.45}
  const record=report.spread={original,centre,end}
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
  const pair=fraction=>[first,last].map((p,i)=>{
    const at=k=>Math.round(centre[k]+(end[k]-centre[k])*fraction+(p[k]-centre[k])*(1+1.6*fraction))
    return {x:at('x'),y:at('y'),id:i+1}
  })
  const from=await page.evaluate(()=>window.precision.contacts.length)
  // The A380 keeps the first contact, the 747 the second. Each must be
  // able to move the magnified key without taking another pinch.
  const lift=model==='a380'?1:0
  const held=pair(1)[1-lift]
  record.lifted=keys[2*lift]
  try{
    await touch('Start',...pair(0))
    try{
      for(const step of [.35,.7,1]){
        await touch('Move',...pair(step))
        await settle()
      }
      await shot('spread')
      record.after=await Promise.all(keys.map(target))
      await touch('End',pair(1)[lift])
      for(const dx of [36,72]){
        await touch('Move',{...held,x:held.x+dx})
        await settle()
      }
    }finally{await touch('End')}
  }finally{await cdp.detach()}
  record.contacts=await page.evaluate(i=>window.precision.contacts.slice(i),from)
  const after=record.after
  const ratios=record.ratios=after.map((r,i)=>[r.w/original[i].w,r.h/original[i].h])
  const starts=record.contacts.filter(c=>c.type==='pointerdown')
  assert.deepEqual(starts.map(c=>c.control).sort(),['fmc:L1','fmc:L3'])
  assert.ok(starts.every(c=>c.trusted&&c.inspect)&&starts[0].id!==starts[1].id)
  const releases=record.contacts.filter(c=>c.type==='pointerup')
  assert.deepEqual(releases.map(c=>c.id).sort(),starts.map(c=>c.id).sort(),'one of the pinch contacts was lost')
  assert.equal(releases[0].id,starts.find(c=>c.control==='fmc:'+record.lifted).id,'wrong pinch contact released first')
  assert.ok(!record.contacts.some(c=>c.type==='pointercancel'),'pinch was cancelled')
  if(!ratios.flat().every(s=>s>=2.4&&s<=2.8))failures.push('wrong projected scale '+JSON.stringify(ratios))
  if(Math.min(after[1].w,after[1].h)<32)failures.push('L2 did not become a usable touch target')
  if(Math.hypot(end.x-after[1].x,end.y-after[1].y)>14)failures.push('L2 drifted from the pinch midpoint')
  console.log('Line key magnification',ratios)
  await shot('after-lift')
  record.panned=await target('L2')
  checkPan(after[1],record.panned,60,'remaining finger')
}
function checkPan(before,after,dx,label){
  if(Math.abs(after.x-before.x-dx)>3||Math.abs(after.y-before.y)>3||
     Math.abs(after.w-before.w)>1||Math.abs(after.h-before.h)>1)
    failures.push(label+' changed scale or missed the expected pan '+JSON.stringify({before,after,dx}))
}
async function dragKey(){
  const start=await target('L2')
  const record=report.drag={start}
  const from=await page.evaluate(()=>window.precision.contacts.length)
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{
    type:'touch'+type,touchPoints:type==='End'?[]:[{x:start.x+dx,y:start.y,id:1}]
  })
  try{
    await touch('Start',0)
    try{
      await touch('Move',-8)
      await redraw('fmc')
      record.held=await target('L2')
      checkPan(start,record.held,0,'held explanation')
      assert.equal(await page.locator('#deckTip span').innerText(),'只读 · 高度')
      assert.ok(await page.locator('#deckTip').isVisible(),'held explanation disappeared')
      for(const dx of [-36,-72]){
        await touch('Move',dx)
        await settle()
      }
    }finally{await touch('End')}
  }finally{await cdp.detach()}
  record.contacts=await page.evaluate(i=>window.precision.contacts.slice(i),from)
  const [down,up]=record.contacts
  assert.ok(down?.type==='pointerdown'&&down.trusted&&down.inspect&&down.control==='fmc:L2')
  assert.ok(up?.type==='pointerup'&&up.id===down.id&&up.trusted&&up.inspect)
  await shot('drag-key')
  record.after=await target('L2')
  checkPan(start,record.after,-60,'key drag')
}
async function holdAcrossChange(point){
  const client=await page.context().newCDPSession(page)
  const send=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
  const {x,y}=point,from=await page.evaluate(()=>window.precision.contacts.length)
  try{
    await send('Start',{x,y,id:10})
    await redraw('modes')
    const name='dial:altitude',first=await target(name)
    await send('Move',{x:x+71,y:y-48,id:10})
    await settle()
    await redraw('modes')
    const moved=await target(name)
    // The stale finger may neither pan the panel nor arm another finger
    // to move the altitude selector. Its actual setting is read below.
    await send('Start',{x:x+71,y:y-48,id:10},{x:first.x+4,y:first.y,id:11})
    await send('Move',{x:x+71,y:y-48,id:10},{x:first.x+4,y:first.y-45,id:11})
    await settle()
    await send('End')
    const events=await page.evaluate(i=>window.precision.contacts.slice(i),from)
    report.hold={first,moved,events}
    if(events[0]?.waiting){
      assert.ok(events[0].trusted&&events.some(e=>e.type==='pointerup'&&!e.waiting))
      assert.deepEqual(moved,first,'a held finger from a pending camera panned the new view')
    }
  }finally{await client.detach()}
}

function observe(){
  const el=id=>document.getElementById(id),tip=el('deckTip')
  const p=window.precision={tips:[],contacts:[],notices:[],changes:[],frames:0}
  const change=()=>p.changes.push({time:performance.now(),inert:el('deckHits').inert,
    busy:el('seats').getAttribute('aria-busy'),seat:el('app').dataset.seat,frame:p.frames})
  new MutationObserver(change).observe(el('deckHits'),{attributes:true,attributeFilter:['inert']})
  new MutationObserver(()=>p.frames++).observe(el('scene'),{attributes:true,attributeFilter:['data-camera']})
  new MutationObserver(()=>{
    if(tip.hidden)return
    const badge=tip.querySelector('span'),r=tip.getBoundingClientRect()
    const covered=['controls','actions','seats'].filter(id=>{
      const b=el(id).getBoundingClientRect()
      return Math.min(b.right,r.right)>Math.max(b.left,r.left)&&Math.min(b.bottom,r.bottom)>Math.max(b.top,r.top)
    })
    const masked=[...el('deckHits').querySelectorAll('[data-control^="fmc:"]:not([hidden]),[data-control="screen:cdu"]:not([hidden])')].filter(n=>{
      if(el('app').dataset.seat!=='fmc')return false
      const b=n.getBoundingClientRect()
      return Math.min(b.right,r.right)>Math.max(b.left,r.left)&&Math.min(b.bottom,r.bottom)>Math.max(b.top,r.top)
    }).map(n=>n.dataset.control)
    p.tips.push({title:tip.querySelector('strong').innerText,badge:badge.hidden?'':badge.innerText,covered,masked,
      detail:tip.querySelector('div').innerText,box:[r.left,r.top,r.right,r.bottom],
      clipped:r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight})
  }).observe(tip,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
  new MutationObserver(()=>{
    const n=el('notice')
    if(!n.hidden&&p.notices.at(-1)!==n.innerText)p.notices.push(n.innerText)
  }).observe(el('notice'),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
  for(const type of ['pointerdown','pointerup','pointercancel']){
    document.addEventListener(type,event=>{
      if(event.pointerType==='touch')p.contacts.push({type,id:event.pointerId,trusted:event.isTrusted,
        waiting:el('deckHits').inert,control:event.target.dataset.control,x:event.clientX,y:event.clientY,inspect:el('deckHits').classList.contains('inspecting')})
    },true)
  }
}
try{
  await page.goto(product)
  assert.equal(page.url(),new URL(product).href)
  if(e.QUALITY){
    await tap('nav [data-page="settings"]')
    await page.selectOption('#quality',e.QUALITY)
    await tap('nav [data-page="home"]')
  }
  await tap('#home [data-page="plan"]')
  await page.selectOption('#planModel',model)
  await page.selectOption('#stage','takeoff')
  await page.selectOption('#weather',weather)
  await tap('#accept')
  assert.equal(await page.locator('#typeName').innerText(),model==='a380'?'A380-800':'747-8')
  await page.evaluate(observe)
  await tap('#start')
  await page.locator('#loading').waitFor({state:'hidden'})
  await page.locator('#departurePanel').waitFor({state:'visible'})
  const park='#standControls [data-ground="parking"]'
  if(await page.locator(park).innerText()==='设置驻车')await tap(park)
  await page.waitForFunction(()=>document.getElementById('groundMode').textContent==='PARK BRAKE')
  await shot('pilot','pilot')
  await station('fmc')
  await shot('initial')
  // RTE L2 copies the selected altitude into a blank scratchpad. Read it
  // back through the live key hint; inspecting CLR must not clear anything.
  await keyTap('L2','高度')
  await lock(true)
  await keyTap('CLR','只读 · 输入 5000')
  await lock(false)
  await keyTap('CLR','')
  let entry=''
  for(const digit of '2400'){
    entry+=digit
    await keyTap(digit,'输入 '+entry)
  }
  await lock(true)
  await keyTap('CLR','只读 · 输入 2400')
  await shot('armed')
  const n=await page.evaluate(()=>window.precision.notices.length)
  await spread()
  await dragKey()
  await keyTap('L2','只读 · 高度')
  assert.deepEqual(await page.evaluate(n=>window.precision.notices.slice(n),n),[],
    'the read-only gesture must not send an invalid line selection')
  await lock(false)
  const staged=await keyTap('L2','高度')
  if(viewport.width<=440&&!diagnostic)assert.match(staged.detail,model==='a380'?/已暂存，按 INSERT/:/已暂存，按 EXEC/)
  await shot('staged')
  // Re-selecting the active station should restore the original camera
  // without clearing the change. Both the model-specific key label and
  // the confirmed target are checked independently.
  await station('fmc')
  await shot('recentered')
  report.restored=await Promise.all(keys.map(target))
  for(const [i,r] of report.restored.entries()){
    for(const k of ['x','y','w','h'])assert.ok(Math.abs(r[k]-report.spread.original[i][k])<3,'recenter failed '+keys[i])
  }
  await lock(true)
  const pending=await keyTap('EXEC','只读 · 修改待执行')
  assert.ok(pending.title.includes(model==='a380'?'INSERT':'EXEC'))
  await lock(false)
  await keyTap('EXEC','')
  assert.ok(await page.evaluate(()=>window.precision.notices.includes('已写入飞行目标')))
  await keyTap('L2','高度')
  await lock(true)
  await keyTap('CLR','只读 · 输入 2400')
  await shot('readback')
  await lock(false)
  await keyTap('CLR','')
  await lock(true)
  await keyTap('CLR','只读')
  await lock(false)
  await shot('cleared')
  // Cross-check the independent altitude selector after clearing the pad.
  const old=await target('L2')
  await station('modes')
  if(await page.locator('#deckHits').evaluate(n=>n.inert)){
    const i=await page.evaluate(()=>window.precision.contacts.length)
    await page.touchscreen.tap(old.x,old.y)
    report.duringChange=await page.evaluate(i=>window.precision.contacts.slice(i),i)
    for(const t of report.duringChange)if(t.waiting)assert.ok(!t.control,'a pending instrument was actionable')
    if(await page.locator('#deckHits').evaluate(n=>n.inert))await holdAcrossChange(old)
  }
  await redraw('modes')
  report.changes=await page.evaluate(()=>window.precision.changes)
  if(!diagnostic){
    const pending=report.changes.find(item=>item.seat==='modes'&&item.inert)
    const ready=report.changes.find(item=>item.seat==='modes'&&!item.inert)
    assert.ok(pending?.busy==='true'&&ready?.busy===null&&ready.frame>pending.frame,
      'the new picking map must follow a camera submission')
  }
  await lock(true)
  const selected=await keyTap('dial:altitude','只读 · 2400 英尺')
  assert.match(selected.title,/预选高度/)
  assert.deepEqual(selected.covered,[],'read-only altitude covers a toolbar')
  await shot('autopilot','modes')
  await lock(false)
  await station('pilot')
  await shot('return','pilot')
  if(e.WORLD_CHECK==='1'){
    await page.keyboard.press('o')
    await page.waitForFunction(()=>document.getElementById('scene').dataset.camera==='world')
    await page.screenshot({path:join(dir,'world.png')})
    if(model==='a380'){
      await page.keyboard.press('p')
      await page.locator('#overlay').waitFor({state:'visible'})
      await page.screenshot({path:join(dir,'world-paused.png')})
      await tap('#resume')
    }else await page.keyboard.press('o')
    await shot('returned-from-world','pilot')
    const check=await page.evaluate(()=>{
      const p=window.precision,el=id=>document.getElementById(id)
      return {changes:p.changes.slice(-2),world:el('worldPanel').hidden,controls:!el('deckHits').inert,
        pfd:[...el('deckHits').querySelectorAll('[data-control="screen:pfd"]:not([hidden])')].some(n=>{
          const r=n.getBoundingClientRect()
          return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n
        })}
    })
    report.world=check
    const [begin,end]=check.changes
    assert.ok(check.world&&check.controls&&check.pfd&&begin?.inert&&!end?.inert&&end.frame>begin.frame,
      'cockpit controls did not recover on return from the world view')
  }
  await tap('#exit')
  await page.locator('#home #start').waitFor({state:'visible'})
  report.complete=true
}catch(error){
  report.failure=error.stack
  throw error
}finally{
  try{
    if(!report.complete)await page.screenshot({path:join(dir,'failure.png')})
    report.notices=await page.evaluate(()=>window.precision?.notices||[])
    report.accepted=!!report.complete&&!diagnostic&&!errors.length&&!failures.length
  }finally{
    await writeFile(join(dir,'precision.json'),JSON.stringify(report,null,2))
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
if(!diagnostic)assert.deepEqual(failures,[])
console.log(diagnostic?'Diagnostics only':'Two-button inspection pinch, handoff, key drag, altitude entry, readback, clear and restore passed',model,viewport)
