// Exercise recovery from the same URLs as a packaged tool. No debug API.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const before=process.env.BEFORE==='1'
const page=process.env.PAGE_PATH||'dist/'
const round=process.env.ROUND||'07/recover'
const delay=ms=>new Promise(r=>setTimeout(r,ms))
for(const kind of (process.env.CASES||'missing,disabled,maps,sound,lost').split(',')){
  const offline=kind==='disabled'
  let fail=true
  const failed=[]
  const filter={missing:'garage.glb',maps:'Floor.jpg',upper:'upper.png',sound:'bay.mp3',movie:'.webm'}[kind]
  const setup=async p=>{
    p.setDefaultTimeout(35000)
    await p.addInitScript(()=>{
      const key=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML')
      window.invalidSVG=[]
      Object.defineProperty(Element.prototype,'innerHTML',{...key,set(value){
        if(this.id==='ink'&&/NaN|Infinity/.test(value)){
          const row={frame:document.querySelector('#scrub').value,shot:document.querySelector('#angle').textContent,mode:document.querySelector('#mode').textContent,
            plan:[document.querySelector('#plan').width,document.querySelector('#plan').height],src:value.slice(0,382)}
          window.invalidSVG.push(row)
          if(window.invalidSVG.length===1)console.warn('invalid SVG',JSON.stringify(row))
        }
        return key.set.call(this,value)
      }})
    })
    if(!filter)return
    await p.route('**/media/*',async r=>{
      if(fail&&r.request().url().endsWith(filter)){
        failed.push(r.request().url())
        return r.fulfill({status:404,body:'missing'})
      }
      return r.continue()
    })
  }
  await inspect(round+'/'+kind,page,async(p,shot)=>{
    const {wait,click,action,tab,view,event,frame,ready}=operate(p)
    const bar=p.locator('#recovery')
    const mode=()=>p.textContent('#mode')
    const state=async()=>({kind,mode:await mode(),frame:await frame(),loading:await p.isVisible('#loading'),msg:(await p.textContent('#loading')).trim(),failures:failed.length})
    if(['lost'].includes(kind)){
      await ready();await event('swing');await tab('views');await view('driver')
      await p.evaluate(()=>document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
    }
    if(before){
      if(kind!=='lost')await p.waitForFunction(()=>document.querySelector('#loading').hidden||document.querySelector('#loading button'))
      await delay(480)
      await shot('initial')
      await p.locator('#play').click()
      await delay(620)
      await shot('play')
      console.log('Before recovery',await state())
      return
    }
    await ready()
    await bar.waitFor({state:'visible'})
    if(filter)assert.ok(failed.length>0)
    await shot('initial')
    console.log('Recovery',await state(),(await bar.textContent()).trim())
    const video=await p.locator('#movie').evaluate(v=>v.videoWidth)
    const plan=['lost','missing','disabled'].includes(kind)
    if(plan){
      await tab('lesson');await action('find')
      assert.equal(await mode(),'镜面示意')
      assert.equal(await frame(),264)
      await action('hint');await wait()
      await shot('reference')
      const target=await p.locator('#ink circle').last().boundingBox()
      assert.ok(target)
      await p.mouse.click(target.x+target.width/2,target.y+target.height/2)
      await wait()
      assert.match(await p.textContent('.note h3'),/找到了/)
      await action('top');assert.equal(await frame(),264)
      assert.equal(await mode(),'平面解析')
      await shot('analysis')
      await tab('compare');await action('focus-blocks');await action('near-1')
      await shot('compare')
      await action('return')
      await tab('views');await view('wheel')
      await event('turn');await view('wheel')
      await click('#play')
      await p.waitForFunction(()=>document.querySelector('#scrub').valueAsNumber>=337)
      await click('#play')
      await shot('wheel')
      await p.keyboard.press('ArrowLeft')
      await wait()
      if(offline){
        await p.setViewportSize({width:390,height:844})
        await tab('lesson');await action('find');await action('hint')
        await shot('portrait')
        await action('return')
      }
    }else{
      await event('turn');await click('#play')
      await p.waitForFunction(()=>document.querySelector('#scrub').valueAsNumber>=308)
      await p.keyboard.press('Space');await wait()
      await shot('playing')
    }
    const i=await frame()
    fail=false
    await click('#retry')
    await p.locator('#retry:enabled').waitFor({state:'attached'})
    if(offline){
      await bar.waitFor({state:'visible'})
      assert.notEqual(await mode(),'实时三维')
    }else{
      await bar.waitFor({state:'hidden',timeout:30000})
      await wait(3)
      if(!video||plan)assert.equal(await mode(),'实时三维')
      if(kind==='movie')await p.locator('#movie').waitFor({state:'visible'})
    }
    assert.equal(await frame(),i)
    await shot('restored')
    console.log('After retry',await state())
    await click('#next')
    assert.equal(await frame(),i+1)
    assert.deepEqual(await p.evaluate(()=>window.invalidSVG.slice(0,1)),[])
  },{setup,flags:offline?['--disable-webgl']:[]})
}
