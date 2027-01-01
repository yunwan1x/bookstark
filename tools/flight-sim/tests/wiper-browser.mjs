// Real controls on the offline product. No replay, clock overrides or hidden HUD.
// DIAGNOSE=1 records a baseline and can never mark it as accepted.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const base=new URL('../../../artifacts/flight-sim/',import.meta.url)
const env=process.env,model=env.MODEL||'b748',phone=env.PHONE==='1',diagnostic=env.DIAGNOSE==='1'
const viewport={width:Number(env.WIDTH||(phone?844:960)),height:Number(env.HEIGHT||(phone?390:540))}
const dir=env.REVIEW_DIR||fileURLToPath(new URL('review/wipers-'+model+(phone?'-touch':'')+'/',base))
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport,hasTouch:phone,offline:true,
  recordVideo:env.REVIEW_VIDEO==='1'?{dir,size:viewport}:undefined})
page.setDefaultTimeout(Number(env.FLIGHT_TIMEOUT||150000))
const errors=[],failures=[],shots=[],turns=[],motion={}
const report={model,phone,viewport,diagnostic,shots,turns,motion,errors,failures,accepted:false}
const press=id=>phone?page.locator(id).tap():page.locator(id).click()
const check=(ok,why)=>{if(!ok){failures.push(why);console.warn(why)}}
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
page.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|OUT_OF_MEMORY|CONTEXT_LOST/.test(m.text()))errors.push(m.text().slice(0,300))
})

// The selected seat changes before its first successful draw. Waiting for a
// submitted frame prevents sampling the old camera under a newly selected tab.
async function frame(seat,camera='cockpit'){
  await page.waitForFunction(([seat,camera])=>{
    const scene=document.getElementById('scene')
    return document.getElementById('app').dataset.seat===seat&&scene.dataset.camera===camera
  },[seat,camera])
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const observer=new MutationObserver(()=>{observer.disconnect();clearTimeout(timer);resolve()})
    const timer=setTimeout(()=>{observer.disconnect();reject(Error('No submitted camera frame'))},45000)
    observer.observe(document.getElementById('scene'),{attributes:true,attributeFilter:['data-camera']})
  }))
}
async function select(seat){
  await press('#seats [data-seat="'+seat+'"]')
  await frame(seat)
  await page.waitForFunction(()=>!document.getElementById('deckHits').inert)
}
async function shot(name){
  const state=await page.evaluate(()=>{
    const el=id=>document.getElementById(id),tip=el('deckTip')
    const {x,y,width,height}=el('scene').getBoundingClientRect()
    const pfd=[...document.querySelectorAll('#deckHits [data-control="screen:pfd"]:not([hidden])')].map(node=>{
      const {x,y,width,height}=node.getBoundingClientRect()
      return {x,y,width,height}
    }).sort((a,b)=>a.x-b.x)
    return {at:Math.round(performance.now()),camera:el('scene').dataset.camera,seat:el('app').dataset.seat,
      canvas:{x,y,width,height},pfd,
      clean:el('app').classList.contains('clean'),touch:!!el('touch').firstElementChild.getClientRects().length,
      brake:el('groundMode').textContent,tip:tip.getClientRects().length?tip.innerText:''}
  })
  shots.push({name,...state})
  check(!state.clean&&state.brake==='PARK BRAKE',name+' expected normal HUD and parking brake')
  if(state.seat==='pilot'&&state.camera==='cockpit')check(state.touch===phone,name+' touch HUD')
  return page.screenshot({path:join(dir,name+'.png')})
}

// Log the tooltip when it is actually displayed, including short-lived touch
// feedback that may have disappeared by the time a software GPU captures a PNG.
async function turn(side,detent,down=false){
  const drag=!turns.length&&env.DRAG==='1'
  const knob=page.locator('#deckHits button[data-control="rot:wiper'+side+'"]:not([hidden])')
  await knob.waitFor({state:'visible'})
  const point=await knob.evaluate((node,down)=>{
    const r=node.getBoundingClientRect()
    for(const dx of down?[.25,.4,.1]:[.75,.6,.9])for(const dy of [.5,.7,.3]){
      const x=Math.floor(r.x+dx*r.width),y=Math.floor(r.y+dy*r.height)
      if(document.elementFromPoint(x,y)===node)return {x,y,width:r.width,height:r.height}
    }
  },drag||down)
  assert.ok(point,(down?'Counterclockwise':'Clockwise')+' half of wiper '+side+' unreachable')
  const trace=await page.evaluateHandle(()=>{
    const tip=document.getElementById('deckTip'),events=[]
    const observer=new MutationObserver(()=>{
      const r=tip.getBoundingClientRect()
      if(!r.width||!r.height)return
      const title=tip.querySelector('strong').innerText,badge=tip.querySelector('span').innerText
      if(events.at(-1)?.badge===badge&&events.at(-1).title===title)return
      events.push({at:Math.round(performance.now()),title,badge,text:tip.innerText,
        box:[r.left,r.top,r.right,r.bottom],clipped:r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight})
    })
    observer.observe(tip,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
    return {observer,events}
  })
  if(drag){
    // Start on the decrement half. A dropped pointermove would be a
    // no-op at OFF. An unfiltered 10px touch used to skip the first stop.
    const {x,y}=point
    if(phone){
      const session=await page.context().newCDPSession(page)
      const touch=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
      await touch('touchStart',[{id:1,x,y}])
      await touch('touchMove',[{id:1,x,y:y-11}])
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      await touch('touchEnd',[])
      await session.detach()
    }else{
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x,y-10)
      await page.mouse.up()
    }
  }else if(phone)await page.touchscreen.tap(point.x,point.y)
  else await page.mouse.click(point.x,point.y)
  const events=await trace.evaluate(({observer,events})=>{observer.disconnect();return events})
  await trace.dispose()
  const title=(side==='L'?'机长':'副驾驶')+'风挡雨刷'
  const expected={INT:'间歇',LO:'低速',SLOW:'低速',HI:'高速',FAST:'高速'}[detent]
  turns.push({side,detent,down,drag,point,events})
  const last=events.at(-1)
  const matched=detent==='OFF'?['回位中','停止'].includes(last?.badge):last?.badge===expected
  check(last?.title===title&&matched&&!last.clipped,side+' missing '+detent+' feedback')
  if(!diagnostic){
    check(last?.text.includes('选定 '+detent+'。'),side+' commanded detent '+detent)
    if(phone&&model==='a380'&&viewport.width===844&&viewport.height===390&&side==='L'){
      for(const event of events){
        const [x,y,right,bottom]=event.box
        check(right<=261||x>=370||bottom<=104||y>=169,'wiper reading over runway centreline')
      }
    }
  }
  if(!down||detent==='OFF'){
    // The tooltip is a DOM update. The pointer on the actual knob must
    // also reach its detent on a subsequently submitted WebGL frame.
    await shot(side+'-'+detent)
    await frame(side==='L'?'left':'right')
    await shot(side+'-'+detent+'-settled')
  }
}

// Compare unmodified player screenshots, including all overlays, against an
// initially parked view. Search for a coherent dark strip across the wet pane
// on each side of the 1672 x 941 cockpit. The score is a fraction of samples,
// the angle is only a screen-space estimate. Neither measures motor speed.
async function blades({reference,png,pfd,model}){
  async function pixels(data){
    const img=new Image()
    img.src='data:image/png;base64,'+data
    await img.decode()
    const ctx=new OffscreenCanvas(img.width,img.height).getContext('2d',{willReadFrequently:true})
    ctx.drawImage(img,0,0)
    return ctx.getImageData(0,0,img.width,img.height)
  }
  const a=await pixels(reference),b=await pixels(png)
  // Independently register to the two PFD apertures. Their centres are
  // 691.5 plate units apart, each 109 high. The left begins at 432,434.
  // This remains valid with a reserved touch strip or a non-native aspect.
  const [left,right]=pfd
  const sx=(right.x+right.width/2-left.x-left.width/2)/691.5,sy=(left.height+right.height)/218
  const dprX=a.width/innerWidth,dprY=a.height/innerHeight
  const brightness=(im,i)=>(im.data[i]+im.data[i+1]+im.data[i+2])/3
  function detect(x,y,slope,sign){
    let score=0,angle=null
    for(let k=29;k<=145;k++){
      const t=k*.01
      let count=0,dark=0
      for(let r=155;r<=471;r+=4){
        const u=x+sign*r*Math.cos(t),v=y-r*slope*Math.sin(t)
        // Exclude the visor, sill and the departure panel.
        if(v<209||v>317||u<378||u>1310)continue
        const px=Math.floor((left.x+(u-432)*sx)*dprX)
        const py=Math.floor((left.y+(v-434)*sy)*dprY)
        const i=4*(py*a.width+px),now=brightness(b,i)
        if(now<23&&brightness(a,i)-now>8)dark++
        count++
      }
      if(count>=20&&dark/count>score){score=dark/count;angle=k/100}
    }
    return {score:+score.toFixed(3),angle:score>=.25?angle:null}
  }
  const airbus=model==='a380'
  return {L:airbus?detect(732,400,.462,-1):detect(750,384,.444,-1),
    R:airbus?detect(926,407,.477,1):detect(909,391,.453,1),ratio:+(sx/sy).toFixed(4)}
}
let reference
async function sweep(name,active){
  await select('wide')
  const samples=motion[name]=[]
  const moved=side=>{
    const seen=samples.map(s=>s[side].angle).filter(t=>t!==null)
    return seen.length>=2&&Math.max(...seen)-Math.min(...seen)>.13
  }
  const parked=()=>samples.length>=7&&samples.at(-1).at-samples[0].at>1500&&
    samples.slice(-4).every(s=>s.L.angle===null&&s.R.angle===null)
  for(let i=0;i<18;i++){
    await page.waitForTimeout(115)
    await frame('wide')
    const file=name+'-'+i
    const png=await shot(file)
    const {canvas,pfd}=shots.at(-1)
    assert.deepEqual(canvas,shots.find(s=>s.name==='wide-off').canvas)
    assert.equal(pfd.length,2)
    const data=await page.evaluate(blades,{reference,png:png.toString('base64'),pfd,model})
    check(Math.abs(data.ratio-1)<.009,file+' distorted overview')
    samples.push({file,at:shots.at(-1).at,...data})
    if(active.length?i>=4&&active.every(moved):parked())break
  }
  console.log(name,JSON.stringify(samples))
  for(const side of active)check(moved(side),name+' no distinct blade positions on '+side)
  if(active.length===1)check(samples.every(s=>s.R.angle===null),name+' first officer wiper moved while off')
  if(!active.length)check(parked(),name+' blades did not return below the sweep area')
}

try{
  await page.goto(env.SIM_URL||new URL('index.html',base).href)
  if(env.QUALITY){
    await press('nav [data-page="settings"]')
    await page.selectOption('#quality',env.QUALITY)
    await press('nav [data-page="home"]')
  }
  await press('#home [data-page="plan"]')
  for(const [id,value] of Object.entries({planModel:model,stage:'takeoff',weather:'night'})){
    await page.selectOption('#'+id,value)
    assert.equal(await page.locator('#'+id).inputValue(),value)
  }
  await press('#accept')
  report.aircraft=await page.locator('#typeName').innerText()
  report.sky=await page.locator('#skyName').innerText()
  assert.equal(report.aircraft,model==='a380'?'A380-800':'747-8')
  assert.equal(report.sky,'雨夜')
  await press('#start')
  await page.locator('#loading').waitFor({state:'hidden'})
  await page.locator('#departurePanel').waitFor({state:'visible'})
  const park='#standControls [data-ground="parking"]'
  if(await page.locator(park).innerText()==='设置驻车')await press(park)
  await page.waitForFunction(()=>document.getElementById('groundMode').textContent==='PARK BRAKE')
  await frame('pilot')
  await shot('pilot-off')
  await select('wide')
  reference=(await shot('wide-off')).toString('base64')
  report.overhead=await page.evaluate(()=>{
    const switches=[...document.querySelectorAll('#deckHits button[data-control^="rot:wiper"]:not([hidden])')]
    return switches.map(el=>{
      const {x,y,width,height}=el.getBoundingClientRect()
      const blocked=[]
      for(const u of [.1,.5,.9])for(const v of [.12,.5,.88]){
        const hit=document.elementFromPoint(x+width*u,y+height*v)
        if(hit!==el)blocked.push(hit?.id||hit?.dataset.control||hit?.nodeName)
      }
      return {key:el.dataset.control,x,y,width,height,blocked}
    })
  })
  if(!diagnostic&&viewport.width>=808&&viewport.height>=372&&viewport.width>viewport.height){
    check(report.overhead.length===2,'both overhead controls should be projected')
    for(const {key,blocked} of report.overhead)
      check(!blocked.length,key+' in full deck blocked by '+blocked.join('/'))
  }
  await select('left')
  await shot('L-start')
  const airbus=model==='a380',slow=airbus?'SLOW':'LO',fast=airbus?'FAST':'HI'
  if(!airbus)await turn('L','INT')
  await turn('L',slow)
  await sweep('left-low',['L'])
  await select('right')
  await shot('R-start')
  if(!airbus)await turn('R','INT')
  await turn('R',slow)
  await turn('R',fast)
  await press('#perspective')
  await frame('pilot','external')
  await shot('external')
  await press('#perspective')
  await frame('pilot')
  await shot('pilot-both')
  await sweep('both',['L','R'])
  await select('right')
  await turn('R',slow,true)
  if(!airbus)await turn('R','INT',true)
  await turn('R','OFF',true)
  await select('left')
  if(!airbus)await turn('L','INT',true)
  await turn('L','OFF',true)
  await sweep('returned',[])
  await select('pilot')
  await shot('pilot-returned')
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
    await writeFile(join(dir,'wipers.json'),JSON.stringify(report,null,2))
    await page.context().close()
    await browser.close()
  }
}
assert.deepEqual(errors,[])
if(!diagnostic)assert.deepEqual(failures,[])
console.log(diagnostic?'Diagnostics only':'Wiper control and visible motion checks passed',model,viewport)
