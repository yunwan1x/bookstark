// A diagnostic on the unmodified HTML release page. Count draw calls
// by viewport, then fence a *paused* step with a 1-pixel readback.
// This deliberately serializes the GPU. Do not report these samples as fps.
import {writeFileSync} from 'node:fs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,MEASURE='encounter:142,merge:348,overhang:270',COUNT=8,
  CAMERAS='driver,wheel,right,top,orbit,compare'}=process.env
const [width,height]=(process.env.SCREEN||'1920x1080').split('x').map(Number)
function hooks(){
  const proto=WebGL2RenderingContext.prototype
  const before={},viewports=new WeakMap(),main=new WeakMap()
  let active
  function wrap(name,run){
    before[name]=proto[name]
    proto[name]=function(...args){
      if(active)run(this,args)
      return before[name].apply(this,args)
    }
  }
  wrap('viewport',(gl,v)=>viewports.set(gl,v[2]+'x'+v[3]))
  wrap('bindFramebuffer',(gl,v)=>{if(v[0]!==gl.READ_FRAMEBUFFER)main.set(gl,!v[1])})
  function count(gl,kind,n){
    if(!main.has(gl))main.set(gl,!gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING))
    if(!viewports.has(gl))viewports.set(gl,[...gl.getParameter(gl.VIEWPORT)].slice(-2).join('x'))
    if(!active.first)active.first=performance.now()
    const name=(main.get(gl)?'canvas ':'buffer ')+viewports.get(gl)
    const pass=active.scenes[name]??={calls:0,triangles:0}
    pass.calls++;if(kind===gl.TRIANGLES)pass.triangles+=n/3
  }
  wrap('drawElements',(gl,[type,n])=>count(gl,type,n))
  wrap('drawArrays',(gl,[type,x,n])=>count(gl,type,n))
  wrap('texImage2D',()=>active.textures++)
  wrap('bufferData',()=>active.uploads++)
  wrap('renderbufferStorageMultisample',()=>active.msaa++)
  window.inspectStep=()=>{
    const canvas=document.querySelector('#world'),gl=canvas.getContext('webgl2')
    const pixel=new Uint8Array(4),bar=document.querySelector('#scrub')
    const view=gl.getParameter(gl.VIEWPORT),fbo=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
    main.set(gl,!fbo);viewports.set(gl,view[2]+'x'+view[3])
    return new Promise((resolve,reject)=>{
      if(document.hidden){reject(Error('tab hidden'));return}
      const tick=+bar.value
      const observer=new MutationObserver(()=>{
        if(+bar.value===tick)return
        observer.disconnect()
        active.i=+bar.value
        active.cpu=performance.now()
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        active.ready=performance.now()
        const {first,cpu,ready,scenes,textures,uploads,msaa,i}=active
        active=null
        resolve({i,scenes,textures,uploads,msaa,submit:first?cpu-first:0,wait:ready-cpu,latency:ready-start})
      })
      observer.observe(document.querySelector('#time'),{childList:true})
      active={scenes:{},textures:0,uploads:0,msaa:0}
      const start=performance.now()
      document.querySelector('#next').click()
    })
  }
}
const stats=a=>{
  const x=a.slice().sort((a,b)=>a-b)
  return [x[Math.floor(x.length/2)],x[Math.floor(x.length*.95)],x.at(-1)].map(v=>+v.toFixed(2))
}
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,view,tab,seek,wait,frame}=operate(p)
  p.setDefaultTimeout(65000)
  await ready()
  const rows=[]
  let loaded='bay'
  for(const next of MEASURE.split(',')){
    const [id,ref]=next.split(':')
    if(id!==loaded){
      loaded=id
      await click('#courseSwitch');await click('[data-course="'+id+'"]');await ready()
    }
    assert.ok(!await p.isVisible('#plan'))
    for(const lens of CAMERAS.split(',')){
      await tab('views')
      await view(lens==='compare'?'top':lens)
      if(await frame()!==+ref)await seek(+ref)
      if(lens==='compare')await tab('compare')
      await wait(3)
      const start=await frame()
      const title=id+'-'+lens+'-'+start
      const size=await p.evaluate(()=>{
        const gl=document.getElementById('world').getContext('webgl2')
        return [gl.drawingBufferWidth,gl.drawingBufferHeight,gl.getParameter(gl.SAMPLES)]
      })
      console.log('begin',id,lens,size.join(' × '))
      const bounds=await p.locator('#world').boundingBox()
      if(process.env.CANVAS_CAPTURE){
        const png=await p.locator('#world').evaluate(c=>c.toDataURL('image/png').split(',')[1])
        writeFileSync(dir+'/'+title+'-buffer.png',Buffer.from(png,'base64'))
      }
      const samples=await p.evaluate(async n=>{
        const rows=[]
        for(let i=0;i<n;i++)rows.push(await window.inspectStep())
        return rows
      },+COUNT)
      for(let i=0;i<samples.length;i++)assert.equal(samples[i].i,start+i+1)
      const sm=samples[Math.floor(+COUNT/2)]
      const summary={id,lens,size,start,bounds,
        submit:stats(samples.map(d=>d.submit)),gpuWait:stats(samples.map(d=>d.wait)),
        latency:stats(samples.map(d=>d.latency)),passes:sm.scenes,
        first:samples[0].latency}
      console.log('sample',id,lens,JSON.stringify(summary))
      rows.push({title,summary,samples})
      writeFileSync(dir+'/loads.json',JSON.stringify(rows,null,2))
      // The browser may remove the scrollbar for a full-page capture.
      // Keep that layout change out of the timed forward steps.
      await seek(start)
      await shot(title)
    }
  }
},{width,height,setup:p=>p.addInitScript(hooks)})
