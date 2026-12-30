// Observe the three columns with public controls, without using debug state.
// The middle one stops at the first contact. Only retain that framebuffer
// while its *own* viewport, lens, lighting, car, and framing are identical.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const {PAGE_PATH,ROUND,CONTROL,SCREEN='1920x1080'}=process.env
const [width,height]=SCREEN.split('x').map(Number)
function count(){
  const gl=WebGL2RenderingContext.prototype
  const run=window.stages={on:false}
  const state=new WeakMap()
  for(const name of ['bindFramebuffer','viewport','drawArrays','drawElements']){
    const native=gl[name]
    gl[name]=function(...a){
      if(!state.has(this))state.set(this,{x:0,w:this.drawingBufferWidth,h:this.drawingBufferHeight,off:false})
      const b=state.get(this)
      if(name==='viewport')[b.x,,b.w,b.h]=a
      else if(name==='bindFramebuffer'){if(a[0]!==this.READ_FRAMEBUFFER)b.off=!!a[1]}
      else if(run.on){
        const key=b.off?'buffer '+b.w+'x'+b.h:'column '+b.x
        run.calls[key]=(run.calls[key]||0)+1
      }
      return native.apply(this,a)
    }
  }
}
async function sample(){
  window.stages.on=false
  const canvas=document.querySelector('#world'),gl=canvas.getContext('webgl2')
  const w=canvas.width,h=canvas.height
  const hashes=[]
  for(let j=0;j<3;j++){
    const a=Math.round(w*j/3),b=Math.round(w*(j+1)/3)
    const data=new Uint8Array(4*(b-a)*h)
    gl.readPixels(a,0,b-a,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
    const digest=await crypto.subtle.digest('SHA-256',data)
    hashes.push([...new Uint8Array(digest)].map(i=>i.toString(16).padStart(2,'0')).join(''))
  }
  return {hashes,i:+document.querySelector('#scrub').value,w,h,calls:window.stages.calls,
    dist:[...document.querySelectorAll('[data-current]')].map(n=>n.innerText),error:gl.getError()}
}
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,tab,seek,action,wait}=operate(p)
  const rows=[]
  const observe=()=>p.evaluate(()=>{
    const surface=document.querySelector('#world')
    const entries=window.geometryChanges=[]
    new MutationObserver(()=>{
      entries.push([+document.querySelector('#scrub').value,surface.width,surface.height,
        innerWidth,document.documentElement.clientWidth,document.documentElement.scrollHeight])
    }).observe(surface,{attributes:true,attributeFilter:['width','height']})
  })
  const take=async(label)=>{
    // A full-page CDP screenshot briefly removes the scrollbar. This
    // changes the three viewport widths and invalidates all saved pixels.
    // Read the actual buffer during a transition, then capture a full
    // page once no following measurement depends on that buffer.
    const pixels=await p.locator('#world').evaluate(c=>c.toDataURL().split(',')[1])
    writeFileSync(dir+'/'+label+'-buffer.png',Buffer.from(pixels,'base64'))
  }
  p.setDefaultTimeout(60000)
  const trace=async(label,fn,screenshot=false)=>{
    await p.evaluate(()=>Object.assign(window.stages,{calls:{},on:true}))
    await fn()
    await wait(2)
    const data=await p.evaluate(sample)
    assert.equal(data.error,0)
    rows.push({label,...data})
    writeFileSync(dir+'/columns.json',JSON.stringify(rows,null,2))
    console.log(label,data.i,data.hashes.map(h=>h.slice(0,6)).join('/'),JSON.stringify(data.calls))
    if(screenshot)await take(label)
    return data
  }
  await ready();await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  await tab('compare')
  await observe()
  const prev=await trace('approach',()=>seek(259))
  const crash=await trace('contact',()=>click('#next'),true)
  assert.equal(crash.i,260)
  assert.notEqual(prev.hashes[1],crash.hashes[1])
  assert.equal(crash.dist[1],'0 cm')
  const first=await trace('along',()=>seek(280),true)
  const firstStep=await trace('along-step',()=>click('#next'))
  const later=await trace('far',()=>seek(481),true)
  const after=await trace('far-step',()=>click('#next'),true)
  for(const [a,b] of [[first,firstStep],[later,after]]){
    assert.equal(a.hashes[1],b.hashes[1])
    for(const j of [0,2])assert.notEqual(a.hashes[j],b.hashes[j])
    if(!CONTROL)assert.equal(b.calls['column '+Math.round(b.w/3)]||0,0)
  }
  const most=await trace('full',()=>action('coverage'),true)
  assert.notEqual(most.hashes[1],after.hashes[1])
  const wideStep=await trace('wide-step',()=>click('#next'))
  // Follow both cars at full range. The *shared* metres-per-pixel
  // changes, so even the held panel has to be rendered at its new scale.
  assert.notEqual(wideStep.hashes[1],most.hashes[1])
  assert.ok(wideStep.calls['column '+Math.round(wideStep.w/3)]>0)
  await trace('rear',()=>action('focus-trailing'),true)
  const rear=await trace('rear-all',()=>action('coverage'))
  assert.notEqual(rear.hashes[1],after.hashes[1])
  await trace('front',()=>action('focus-lead'))
  const again=await trace('return',()=>seek(280),true)
  assert.deepEqual(again.hashes,first.hashes)
  await trace('previous',()=>seek(259))
  const back=await trace('recross',()=>click('#next'))
  assert.deepEqual(back.hashes,crash.hashes)
  await trace('aligned',()=>action('paired'),true)
  await trace('by-distance',()=>action('align-distance'),true)
  const before=await p.evaluate(()=>window.geometryChanges.slice())
  // As a control, record actual framebuffer sizes as a screenshot is
  // followed by a click. Any resize must invalidate the held column.
  await shot('distance')
  await click('#next')
  await wait(4)
  const afterShot=await p.evaluate(()=>window.geometryChanges.slice())
  writeFileSync(dir+'/resize.json',JSON.stringify({before,after:afterShot},null,2))
},{width,height,setup:p=>p.addInitScript(count)})
