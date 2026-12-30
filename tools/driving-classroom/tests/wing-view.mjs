// Exterior mirror inspection through the same orbit and time controls
// as a learner. The lens must not remember a different camera's eye.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,BRIEF}=process.env
const [width,height]=(process.env.SCREEN||'1920x1080').split('x').map(Number)
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(65000)
  const {ready,click,tab,view,seek,wait}=operate(p)
  const rows={}
  async function capture(key,at){
    await wait(3)
    const entry=await p.evaluate(()=>{
      const q=id=>document.querySelector('#'+id)
      const c=q('world'),gl=c.getContext('webgl2')
      return {frame:+q('scrub').value,mode:q('mode').innerText,angle:q('angle').innerText,
        size:[c.width,c.height,gl.getParameter(gl.SAMPLES)],error:gl.getError(),image:c.toDataURL().split(',')[1]}
    })
    const data=Buffer.from(entry.image,'base64');delete entry.image
    entry.sum=createHash('sha256').update(data).digest('hex')
    rows[key]=entry
    writeFileSync(dir+'/'+key+'.png',data)
    writeFileSync(dir+'/views.json',JSON.stringify(rows,null,2))
    console.log(key,entry.frame,entry.mode,entry.angle,entry.size.join('/'),entry.sum.slice(0,7))
    assert.equal(entry.frame,at)
    assert.equal(entry.mode,'实时三维')
    assert.equal(entry.error,0)
    return entry.sum
  }
  await ready();await click('#courseSwitch');await click('[data-course="merge"]');await ready()
  await tab('views')
  await seek(955)
  const end=await capture('trailing',955)
  await shot('page')
  await click('#prev');await capture('previous',954)
  await click('#next');assert.equal(await capture('again',955),end)
  const b=await p.locator('#catch').boundingBox()
  const x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2)
  async function arc(dx,dy,label,i=955){
    await p.mouse.move(x,y);await p.mouse.down()
    await p.mouse.move(x+dx,y+dy,{steps:BRIEF?1:3});await p.mouse.up()
    await capture(label,i)
  }
  await view('orbit')
  await p.mouse.move(x,y);await p.mouse.wheel(0,-422);await p.waitForTimeout(300)
  await arc(201,-18,'right')
  await arc(16,0,'right-near')
  await arc(51,0,'back')
  if(process.env.REAR){
    const direct=rows.back.sum
    // Pause on both halves of the simulated indicator cycle.
    for(const i of [676,677,689,690,703,713,955]){
      await seek(i)
      const value=await capture('back-'+i,i)
      if(i===955)assert.equal(value,direct)
    }
    await arc(0,25,'above')
    await arc(0,-37,'below')
    await arc(0,12,'level')
  }
  await arc(69,0,'left')
  await arc(15,2,'left-near')
  if(!BRIEF){
    await arc(55,12,'side')
    await arc(74,-8,'nose')
    await click('[data-do="orbit-reset"]')
  }
  await view('film')
  assert.equal(await capture('restored',955),end)
  await seek(211)
  const left=await capture('left-glass',211)
  await view('driver')
  const drive=await capture('seated',211)
  await view('orbit')
  await arc(214,-24,'outside',211)
  await view('driver');assert.equal(await capture('back-inside',211),drive)
  await view('left')
  assert.equal(await capture('glass-again',211),left)
  await view('film')
  await seek(955)
  assert.equal(await capture('finish',955),end)
},{width,height})
