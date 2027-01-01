// Exercise the offline product, including its normal HUD and touch controls.
// DIAGNOSE=1 records earlier defects without treating that run as acceptance.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const env=process.env,model=env.MODEL||'b748',stage=env.STAGE||'takeoff'
const weather=env.WEATHER||(stage==='final'?'night':'day')
const phone=env.PHONE==='1',diagnostic=env.DIAGNOSE==='1'
const viewport={width:Number(env.WIDTH||(phone?844:960)),height:Number(env.HEIGHT||(phone?390:540))}
const portrait=phone&&viewport.width<viewport.height
const dir=env.REVIEW_DIR||fileURLToPath(new URL('review/tips-'+model+'-'+stage+(portrait?'-portrait':phone?'-touch':'')+'/',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport,hasTouch:phone,offline:true,
  recordVideo:env.REVIEW_VIDEO?{dir,size:viewport}:undefined})
page.setDefaultTimeout(Number(env.FLIGHT_TIMEOUT||150000))
const shots=[],errors=[],failures=[]
const test=portrait?'Portrait display inspection':'Dimmer and read-only controls'
const report={model,stage,weather,phone,viewport,test,diagnostic,shots,errors,failures,accepted:false}
const dial='#deckHits button[data-control="dial:brightness"]:not([hidden])'
const display=key=>'#deckHits button[data-control="screen:'+key+'"]:not([hidden])'
const press=id=>phone?page.locator(id).tap():page.locator(id).click()
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
// A requestAnimationFrame can be skipped by the renderer's GPU fence.
// The app writes data-camera only after a complete draw, including the deck.
const submitted=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
  const observer=new MutationObserver(()=>{observer.disconnect();clearTimeout(timeout);resolve()})
  const timeout=setTimeout(()=>{observer.disconnect();reject(Error('No submitted instrument frame'))},45000)
  observer.observe(document.getElementById('scene'),{attributes:true,attributeFilter:['data-camera']})
}))
const check=(ok,why)=>{if(!ok){failures.push(why);console.warn(why)}}
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|OUT_OF_MEMORY|CONTEXT_LOST/.test(m.text()))errors.push(m.text().slice(0,300))
})

// CSS pixels in the player viewport. Measure the part of each screen that
// the player can actually see, including the page's native scaling.
function observe(selector){
  const el=id=>document.getElementById(id),tip=el('deckTip'),knob=document.querySelector(selector)
  const box=node=>{
    const r=node?.getBoundingClientRect()
    if(!r?.width||!r.height)return null
    return [r.left,r.top,r.right,r.bottom].map(n=>+n.toFixed(2))
  }
  // Retain the original player-capture bounds and also protect the same
  // centreline and flare region when rotation shifts the pilot station.
  const canvas=el('scene').getBoundingClientRect()
  const runway=(canvas.width<canvas.height?[.34,.50,.66,.66]:[.40,.21,.60,.45])
    .map((n,i)=>i%2?canvas.top+n*canvas.height:canvas.left+n*canvas.width)
  const rect=box(tip),screens={},covered={}
  for(const key of ['pfd','nd']){
    const screen=document.querySelector('#deckHits [data-control="screen:'+key+'"]:not([hidden])')
    screens[key]=box(screen)
  }
  const [left,top,right,bottom]=screens.pfd
  const x=n=>left+(n-574)*(right-left)/222,y=n=>top+(n-620)*(bottom-top)/202
  runway[0]=Math.min(runway[0],x(668));runway[1]=Math.min(runway[1],y(178))
  runway[2]=Math.max(runway[2],x(1004));runway[3]=Math.max(runway[3],y(429))
  for(const [key,[x,y,r,b]] of Object.entries({...screens,runway})){
    const width=rect?Math.max(0,Math.min(r,rect[2])-Math.max(x,rect[0])):0
    const height=rect?Math.max(0,Math.min(b,rect[3])-Math.max(y,rect[1])):0
    covered[key]=+(100*width*height/((r-x)*(b-y))).toFixed(4)
  }
  const notice=box(el('notice'))
  const blocked=notice?Object.entries({...screens,runway}).filter(([,r])=>
    Math.min(r[2],notice[2])>Math.max(r[0],notice[0])&&Math.min(r[3],notice[3])>Math.max(r[1],notice[1])).map(([id])=>id):[]
  return {notice,blocked,at:Math.round(performance.now()),camera:el('scene').dataset.camera,seat:el('app').dataset.seat,
    scroll:[el('app').scrollLeft,el('app').scrollTop],
    clean:el('app').classList.contains('clean'),touch:!!box(el('touch').firstElementChild),
    readout:el('readout').textContent,visible:!!rect,rect,screens,canvas:box(el('scene')),runway,covered,knob:box(knob),
    title:rect?tip.querySelector('strong').textContent:'',body:rect?tip.innerText:'',
    badge:rect?tip.querySelector('span').innerText:'',described:knob.getAttribute('aria-describedby'),
    focused:document.activeElement===knob,locked:el('inspectDeck').getAttribute('aria-pressed')==='true'}
}

// Measure the inner 76% of each projected display directly in the saved
// screenshots. The live WebGL back buffer can be cleared after presentation.
async function readScreens({png,screens}){
  const img=new Image()
  img.src='data:image/png;base64,'+png
  await img.decode()
  const ctx=new OffscreenCanvas(img.width,img.height).getContext('2d',{willReadFrequently:true})
  ctx.drawImage(img,0,0)
  const rgb={}
  for(const [id,[x,y,r,b]] of Object.entries(screens)){
    const w=r-x,h=b-y
    const area=ctx.getImageData(x+.12*w,y+.12*h,.76*w,.76*h)
    let sum=0
    for(let i=0;i<area.data.length;i+=4)sum+=area.data[i]+area.data[i+1]+area.data[i+2]
    rgb[id]=+(sum/(3*area.width*area.height)).toFixed(2)
  }
  return rgb
}

async function shot(name,level,locked=false,meter=false){
  if(meter)await submitted()
  const screen=typeof level==='string'?level:null
  const s={name,...await page.evaluate(observe,portrait?display(screen||'pfd'):dial)}
  shots.push(s)
  const png=await page.screenshot({path:join(dir,name+'.png')})
  if(meter)s.rgb=await page.evaluate(readScreens,{png:png.toString('base64'),screens:s.screens})
  console.log(name,s.at,s.visible,s.rect,s.badge,s.covered,s.rgb||'')
  assert.ok(!s.clean&&s.camera==='cockpit'&&s.seat==='pilot')
  assert.equal(s.touch,phone)
  check(!s.scroll.some(Boolean)&&!s.canvas[0]&&!s.canvas[1],name+' viewport moved '+s.canvas.slice(0,2).join(','))
  check(s.locked===locked,name+' read-only toggle')
  if(name==='inspect-on')check(s.notice&&s.blocked.length===0,'read-only notice missing or covering '+s.blocked.join(', '))
  check(!s.covered.pfd&&!s.covered.nd,name+' tip covers a flight display')
  check(!s.covered.runway,name+' tip covers the runway centre')
  if(s.rect){
    const [x,y,r,b]=s.rect
    check(x>=0&&y>=0&&r<=viewport.width&&b<=viewport.height,name+' clipped tip')
  }
  if(level==null)check(!s.visible,name+' stale tip')
  else if(screen){
    check(s.visible&&s.title.includes(screen.toUpperCase()),name+' missing screen description')
    check(s.described==='deckTip',name+' missing accessible description')
    check(s.badge.startsWith('只读')&&!s.body.includes('点击切换近景'),name+' invalid read-only help')
  }
  else{
    check(s.visible&&s.title.includes('DISPLAYS'),name+' wrong or missing tooltip')
    check(s.described==='deckTip',name+' missing accessible description')
    check(s.badge===(locked?'只读 · ':'')+level+'%',name+' expected '+level+'%')
  }
  return s
}

async function tabToDimmer(){
  // After a mouse drag Chrome's sequential navigation start can differ
  // from activeElement. Take a real Tab step before measuring the distance.
  await page.keyboard.press('Tab')
  const start=await page.evaluate(selector=>{
    const buttons=[...document.querySelectorAll('button,input,select,a[href],[tabindex]')]
      .filter(b=>!b.disabled&&b.tabIndex>=0&&b.getClientRects().length)
    const index=buttons.indexOf(document.activeElement)
    const goal=buttons.indexOf(document.querySelector(selector))
    return {index,goal,count:buttons.length}
  },dial)
  assert.ok(start.goal>=0,'DISPLAYS missing from keyboard tab order')
  const path=[]
  ;(report.tabPaths??=[]).push({start,path})
  for(let i=0;i<=start.count+2;i++){
    const current=await page.evaluate(s=>{
      const active=document.activeElement,target=document.querySelector(s)
      const app=document.getElementById('app'),canvas=document.getElementById('scene').getBoundingClientRect()
      return {name:active.dataset.control||active.id||active.tagName,reached:active===target,
        scroll:[app.scrollLeft,app.scrollTop],origin:[canvas.left,canvas.top],
        back:!!(target.compareDocumentPosition(active)&Node.DOCUMENT_POSITION_FOLLOWING)}
    },dial)
    path.push(current)
    check(!current.scroll.some(Boolean)&&!current.origin.some(Boolean),
      'Tab to '+current.name+' shifted viewport to '+current.origin.join(','))
    if(current.reached)return
    await page.keyboard.press(current.back?'Shift+Tab':'Tab')
  }
  assert.fail('Dimmer not reached via '+path.map(item=>item.name).join(' → '))
}

async function enterFlight(){
  await page.goto(env.SIM_URL||new URL('index.html',base).href)
  if(env.QUALITY){
    await press('nav [data-page="settings"]')
    await page.selectOption('#quality',env.QUALITY)
    await press('nav [data-page="home"]')
  }
  await press('#home [data-page="plan"]')
  for(const [id,value] of Object.entries({planModel:model,stage,weather,...(stage==='final'?{lesson:'auto'}:{})})){
    await page.selectOption('#'+id,value)
    assert.equal(await page.locator('#'+id).inputValue(),value)
  }
  await press('#accept')
  await press('#start')
  await page.locator('#loading').waitFor({state:'hidden'})
  await page.locator(stage==='final'?'#landingCoach':'#departurePanel').waitFor({state:'visible'})
  await page.locator(portrait?display('pfd'):dial).waitFor({state:'visible'})
  await paint()
}

// In portrait the dimmer is outside the default forward crop. Inspect the
// actual visible displays while keeping the runway and both instruments clear.
async function inspectScreens(){
  await shot('entry')
  await press('#inspectDeck')
  await shot('inspect-on',null,true)
  for(const key of ['pfd','nd']){
    await press(display(key))
    await shot('read-'+key,key,true)
  }
  await press('#inspectDeck')
  await shot('inspect-off')
}

async function dimmer(){
  const bright=await shot('entry',null,false,true)
  const point=await page.locator(dial).evaluate(node=>{
    const r=node.getBoundingClientRect()
    for(const dx of [.75,.6,.9])for(const dy of [.5,.7,.3]){
      const x=Math.floor(r.x+dx*r.width),y=Math.floor(r.y+dy*r.height)
      if(document.elementFromPoint(x,y)===node)return {x,y}
    }
  })
  assert.ok(point,'No reachable clockwise half of DISPLAYS in the forward view')
  report.point=point
  const {x,y}=point
  const cdp=phone?await page.context().newCDPSession(page):null
  const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,
    touchPoints:type==='End'?[]:[{id:1,x:x+dx,y}]})
  async function drag(dx,measure){
    if(phone){
      await touch('Start',0)
      try{
        await touch('Move',dx)
        // Keep the finger on the live control while waiting for the GPU.
        // A slow software renderer can take longer than the touch timeout.
        if(measure){await paint();return await measure()}
      }finally{await touch('End')}
    }else{
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x+dx,y,{steps:2})
      await page.mouse.up()
      await page.mouse.move(x,y)
      if(measure)return measure()
    }
  }
  if(phone){
    await page.touchscreen.tap(x,y)
    await shot('tap',105)
  }else{
    await page.mouse.move(x,y)
    await shot('hover',100)
    await page.mouse.wheel(0,80)
    await paint()
    await shot('wheel',95)
  }
  const dim=await drag(phone?-57:-47,()=>shot('dimmed',50,false,true))
  if(!phone){
    await page.mouse.move(2,Math.round(viewport.height*.25))
    await shot('away')
    await tabToDimmer()
    const focused=await shot('keyboard',50)
    check(focused.focused&&focused.body.includes('Shift + Enter'),'keyboard guidance absent')
    await page.keyboard.press('Shift+Enter')
    await shot('decrease',45)
    await page.keyboard.press('Enter')
    await shot('increase',50)
    await page.keyboard.press('Space')
    await shot('space',55)
    await page.keyboard.press('Shift+Enter')
  }
  await press('#inspectDeck')
  await shot('inspect-on',null,true)
  if(phone){
    await page.touchscreen.tap(x,y)
    await shot('locked-tap',50,true)
    await touch('Start',0)
    await page.waitForTimeout(3400)
    await shot('locked-held',50,true)
    await touch('End')
    await drag(22,()=>shot('locked',50,true,true))
  }else{
    await page.mouse.move(2,2)
    await page.locator('#inspectDeck').hover()
    check((await page.locator('#deckTip').innerText()).includes('已开启'),'HUD help did not return on re-entry')
    await page.mouse.click(x,y)
    await page.mouse.wheel(0,-80)
    await drag(22)
    await tabToDimmer()
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.press('Enter')
    await shot('locked',50,true,true)
  }
  await press('#inspectDeck')
  await shot('inspect-off')
  const restored=await drag(52,()=>shot('restored',100,false,true))
  for(const key of ['pfd','nd']){
    check(dim.rgb[key]+1<Math.min(bright.rgb[key],restored.rgb[key]),key+' did not dim and recover')
  }
}

try{
  await enterFlight()
  if(portrait)await inspectScreens()
  else await dimmer()
  report.complete=true
}finally{
  try{
    if(!report.complete)await page.screenshot({path:join(dir,'failure.png')})
    report.gl=await page.evaluate(()=>{
      const gl=document.getElementById('scene').getContext('webgl2')
      return gl&&{lost:gl.isContextLost(),error:gl.getError(),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
    })
    check(report.gl&&!report.gl.error&&!report.gl.lost,'WebGL context')
    report.accepted=!!report.complete&&!diagnostic&&!failures.length&&!errors.length
  }finally{
    await writeFile(join(dir,'deck-tips.json'),JSON.stringify(report,null,2))
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
if(!diagnostic)assert.deepEqual(failures,[])
console.log(diagnostic?'Diagnostics only':test+' passed',model,stage,weather,viewport)
