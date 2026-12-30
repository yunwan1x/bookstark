// Check what the compositor actually showed during a portrait comparison
// and its return to the saved film chapter after rotating to landscape.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,PLAN,BEFORE}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(46000)
  const {click,ready,tab,action,event,frame,wait}=operate(p,{touch:true})
  await ready()
  const rows=[]
  async function visible(label){
    const bounds=await p.locator('#screenBox').boundingBox()
    const img=await p.screenshot({clip:bounds})
    writeFileSync(dir+'/'+label+'.png',img)
    const row=await p.evaluate(async encoded=>{
      const $=s=>document.querySelector(s)
      const bin=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
      const pixels=await createImageBitmap(new Blob([bin],{type:'image/png'}))
      const c=document.createElement('canvas')
      c.width=60;c.height=30
      const ctx=c.getContext('2d',{willReadFrequently:true})
      const analyze=source=>{
        ctx.drawImage(source,0,0,60,30)
        const samples=ctx.getImageData(5,6,50,17).data
        const luma=[]
        for(let j=0;j<samples.length;j+=4)luma.push(.213*samples[j]+.715*samples[j+1]+.072*samples[j+2])
        const mean=luma.reduce((s,t)=>s+t,0)/luma.length
        const sigma=Math.sqrt(luma.reduce((s,t)=>s+(t-mean)**2,0)/luma.length)
        return {mean:+mean.toFixed(2),sigma:+sigma.toFixed(2)}
      }
      const view=analyze(pixels)
      const v=$('#movie')
      return {frame:+$('#scrub').value,angle:$('#angle').innerText,mode:$('#mode').innerText,
        movie:!v.hidden,ready:v.readyState,still:!!$('#still')&&!$('#still').hidden,
        time:v.currentTime,seeking:v.seeking,view,decoded:v.readyState>=2?analyze(v):null}
    },img.toString('base64'))
    rows.push({label,...row})
    console.log(label,JSON.stringify(row))
    writeFileSync(dir+'/shots.json',JSON.stringify(rows,null,2))
    return row
  }
  await tab('lesson');await event('straight')
  const origin=await frame()
  for(let j=0;j<3;j++){
    await p.setViewportSize({width:390,height:844})
    await tab('compare');await action('single-2')
    await action('focus-blocks');await action('near-1')
    await visible('vertical-'+j)
    await p.setViewportSize({width:844,height:390})
    await p.locator('[data-do="return"]').tap()
    await visible('first-'+j)
    await wait(2)
    await visible('second-'+j)
    await p.waitForFunction(()=>{const v=document.querySelector('#movie');return !v.hidden&&v.readyState>=2&&!v.seeking})
    await wait(3)
    const q=await visible('settled-'+j)
    assert.equal(q.frame,origin)
    await click('#next');await wait(4);await visible('next-'+j)
    await click('#prev');await wait(4);await visible('previous-'+j)
  }
  await click('#play');await p.waitForTimeout(610);await click('#play');await wait(6)
  assert.ok(await frame()>origin)
  await visible('resume')
  if(!BEFORE)assert.deepEqual(rows.filter(r=>r.view.sigma<4||r.view.mean<15),[])
},{width:800,height:680,hasTouch:true,isMobile:true,flags:PLAN?['--disable-webgl']:[]})
