// Exercise real pointer capture, touch IDs and small layouts without waiting
// for a software GPU. The full offline build is covered by world-browser.mjs.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const bundle=await build({stdin:{resolveDir:root,contents:`
  import {createFlight} from './src/sim/flight.js'
  import {walkState} from './src/sim/walk.js'
  import {projection} from './src/sim/regions.js'
  import {worldPanel} from './src/ui/world-view.js'
  import {controls} from './src/ui/input.js'
  const $=id=>document.getElementById(id),stage=$('scene')
  const a=createFlight('circuit'),w=walkState(a,'curb')
  const geo={proj:projection(a.region),photo:document.createElement('canvas'),surface:()=>0}
  const panel=worldPanel($,()=>toggle())
  const input=controls($('flight'),key=>{
    if(key==='KeyO'||key==='Escape'){toggle();return true}
    return false
  })
  function toggle(){
    if(panel.active){panel.leave();input.set(true,true)}
    else{panel.enter(a,w,geo);input.set(true,false,true)}
  }
  $('app').dataset.page='flight'
  $('flight').hidden=$('walkPanel').hidden=false
  $('app').classList.add('walking')
  document.querySelector('header').hidden=$('landing').hidden=$('home').hidden=true
  stage.onpointerdown=panel.down
  stage.onpointermove=panel.move
  stage.onwheel=panel.wheel
  const mock={available:()=>true,frame(...args){window.pose=args.at(-1)}}
  window.tick=()=>{
    if(panel.active)panel.tick(.1,input.survey(),mock,a,w)
    return {pose:window.pose,walk:input.walk(),keys:input.survey()}
  }
  toggle();window.tick()
`},bundle:true,write:false})
const html=await readFile(root+'index.html','utf8')
const css=await readFile(root+'style.css','utf8')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
try{
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:860,height:540}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.setContent(html.replace('/* bundle */',()=>css))
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const sample=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(window.tick())))))
  const session=await page.context().newCDPSession(page)
  const touch=(type,...points)=>session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:points.map(([id,x,y])=>({id,x,y}))})
  const initial=(await sample()).pose
  await touch('Start',[1,431,302])
  await touch('Move',[1,510,320])
  await touch('End')
  const moved=(await sample()).pose
  assert.notEqual(moved.x,initial.x)
  assert.equal(moved.heading,initial.heading)
  await touch('Start',[1,351,300],[2,514,300])
  await touch('Move',[1,306,300],[2,564,300])
  await touch('End')
  const zoomed=(await sample()).pose
  assert.ok(zoomed.range<moved.range*.8)
  await page.locator('#worldTurn').tap()
  await touch('Start',[1,326,310])
  await touch('Move',[1,412,314])
  await touch('End')
  assert.notEqual((await sample()).pose.heading,zoomed.heading)
  await page.locator('#worldNorth').tap()
  assert.equal(Math.round((await sample()).pose.heading)%360,0)
  await page.locator('[data-world="airport"]').tap()
  const high=(await sample()).pose
  await page.keyboard.down('q')
  const low=(await sample()).pose
  await page.keyboard.up('q')
  assert.ok(low.y<high.y)
  await page.keyboard.down('w')
  assert.ok((await sample()).keys.ahead)
  await page.keyboard.press('o')
  assert.equal((await sample()).walk.ahead,0)
  await page.keyboard.up('w')
  await page.keyboard.press('o')
  await page.locator('[data-world="airport"]').click()
  for(const [width,height] of [[320,690],[390,844],[844,390],[1024,640]]){
    await page.setViewportSize({width,height})
    await sample()
    const clips=await page.evaluate(()=>['worldBar','worldChart','worldExit','worldTools'].flatMap(id=>{
      const el=document.getElementById(id),r=el.getBoundingClientRect()
      const bad=r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1||el.scrollWidth>el.clientWidth+1
      return bad?[[id,r.left,r.top,r.right,r.bottom,el.scrollWidth,el.clientWidth]]:[]
    }))
    assert.deepEqual(clips,[],'clipped panels at '+width)
  }
  // A full turn and swipe on a phone must move the camera on Earth
  // without resuming the walk or passing inputs to the pilot.
  await page.setViewportSize({width:390,height:844})
  await page.locator('[data-world="earth"]').tap()
  const earth=(await sample()).pose
  assert.equal(earth.mix,1)
  assert.ok(earth.range>30000000)
  await touch('Start',[1,175,420])
  await touch('Move',[1,242,421])
  await touch('End')
  const spin=(await sample()).pose
  assert.ok(Math.abs(spin.fix.lon-earth.fix.lon)>10)
  await touch('Start',[1,127,421],[2,249,421])
  await touch('Move',[1,90,421],[2,301,421])
  await touch('End')
  assert.ok((await sample()).pose.range<spin.range*.72)
  await page.locator('#worldPlace').selectOption({label:'伦敦'})
  const london=(await sample()).pose
  assert.ok(Math.abs(london.fix.lon+.125)<.001&&Math.abs(london.fix.lat-51.509)<.001)
  await page.locator('[data-world="here"]').tap()
  assert.equal((await sample()).pose.mix,0)
  assert.deepEqual(errors,[])
  console.log('World camera touch pan, pinch, one-finger orbit, north, lowering, key release and responsive layout passed')
}finally{await browser.close()}
