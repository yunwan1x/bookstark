// Inspect the real offline page. GL hooks only count commands. Both the
// command counts and the image signatures are recorded for comparison.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {PAGE_PATH,ROUND,CONTROL}=process.env
function measure(){
  const proto=WebGL2RenderingContext.prototype
  window.countGL={draws:0,targets:0,storage:0,deletes:0}
  for(const [name,prop] of Object.entries({drawElements:'draws',drawArrays:'draws',
    createFramebuffer:'targets',deleteFramebuffer:'deletes',renderbufferStorageMultisample:'storage'})){
    const fn=proto[name]
    proto[name]=function(...args){
      window.countGL[prop]++
      return fn.apply(this,args)
    }
  }
}
async function signature(){
  const c=document.querySelector('#world')
  const g=c.getContext('webgl2')
  const pixels=new Uint8Array(c.width*c.height*4)
  g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,pixels)
  const digest=await crypto.subtle.digest('SHA-256',pixels)
  const sha256=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('')
  return {i:+document.querySelector('#scrub').value,key:document.querySelector('#angle').textContent,
    sha256,draws:window.countGL.draws,targets:window.countGL.targets,
    deletes:window.countGL.deletes,storage:window.countGL.storage,error:g.getError()}
}
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,wait,click,tab,view,seek}=operate(p)
  const logs=[]
  const take=async(name,capture=false)=>{
    await wait()
    const snap=await p.evaluate(signature)
    const previous=logs.at(-1)
    if(previous)for(const k of ['draws','storage','targets','deletes'])snap[k+'Delta']=snap[k]-previous[k]
    logs.push({...snap,name})
    console.log(name,snap.i,snap.key,snap.sha256.slice(0,10),snap.drawsDelta,snap.targetsDelta,snap.storageDelta)
    writeFileSync(dir+'/transitions.json',JSON.stringify(logs,null,2))
    assert.equal(snap.error,0)
    if(capture)await shot(name)
    return snap
  }
  await ready()
  await click('#courseSwitch');await click('[data-course="overhang"]');await ready()
  assert.ok(!await p.isVisible('#plan'))
  const opening=await take('first')
  await click('#next');assert.notEqual((await take('second')).sha256,opening.sha256)
  await tab('views');await view('side');await seek(960)
  const still=await take('stop',true)
  for(let i=0;i<4;i++){
    await click('#next')
    const q=await take('stationary'+i)
    assert.equal(q.sha256,still.sha256)
    assert.equal(q.i,961+i)
    if(!CONTROL)assert.equal(q.drawsDelta,0)
  }
  await view('driver');await seek(877)
  const gear=await take('reverse',true)
  await click('#next');assert.notEqual((await take('park',true)).sha256,gear.sha256)
  await seek(603)
  const seen=new Map()
  const start=await take('before',true)
  for(const [index,k] of ['right','left','center','driver','wheel','left','right','center','wheel','driver','right'].entries()){
    await view(k)
    const q=await take(k+index,!seen.has(k)||index===10)
    assert.equal(q.i,603)
    if(seen.has(k))assert.equal(q.sha256,seen.get(k))
    if(!CONTROL)assert.equal(q.targets,start.targets,'allocated framebuffer for '+k)
    seen.set(k,q.sha256)
  }
  assert.equal(new Set(seen.values()).size,5)
  await tab('lesson')
  await click('[data-do="find"]')
  await click('[data-do="hint"]')
  await take('hint',true)
  assert.ok(await p.isVisible('[data-callout="goal"]'))
},{width:1300,height:812,setup:p=>p.addInitScript(measure)})
