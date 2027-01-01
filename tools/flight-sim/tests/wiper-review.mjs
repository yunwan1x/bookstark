// Matched player-camera captures. Only the flight clock and the physical
// selectors are controlled by the replay. No framing or HUD overrides.
import assert from 'node:assert/strict'

export async function wiperReview(page,id,records,snap,viewport){
  const phone=id.includes('380'),model=phone?'a380':'b748',quality=id.includes('low')?.75:1
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const cdp=await page.context().newCDPSession(page)
  async function frame(name,input){
    const key=id+'-'+name
    const data=await page.evaluate(input=>window.wipeReview(input),input)
    assert.equal(data.model,model)
    assert.equal(data.ended,'')
    await snap(key,'seat-pilot')
    Object.assign(records[key],data)
    assert.equal(await page.locator('#app').evaluate(el=>el.classList.contains('clean')),false)
    assert.ok(await page.locator('#seats').isVisible())
    return records[key]
  }
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    await page.evaluate(async({model,phone,quality})=>{
      if(!window.reviewPlayerUI)throw Error('Set REVIEW_PLAYER_UI=1')
      window.fleetReview(model,phone?'chinasouthernairlines':'cola')
      window.reviewQuality(quality)
      await window.setup('takeoff',true,phone,'night')
    },{model,phone,quality})
    const off=await frame('off',{frames:1})
    assert.deepEqual(off.detents,[0,0])
    const running=await frame('stroke',{frames:48,speed:[2,3]})
    assert.deepEqual(running.detents,[2,3])
    assert.ok(running.angles[1]>running.angles[0]&&running.angles[0]>.036)
    await page.evaluate(()=>window.captureDevice())
    try{
      const samples=running.samples=[]
      running.quality=quality
      running.graphics=await page.evaluate(()=>{
        const gl=document.getElementById('scene').getContext('webgl2')
        const ext=gl.getExtension('WEBGL_debug_renderer_info')
        return {renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),agent:navigator.userAgent}
      })
      for(let i=0;i<5;i++){
        const row=await page.evaluate(()=>window.surfaceTiming(0))
        assert.equal(row.error,0)
        assert.equal(row.lost,false)
        assert.equal(row.t,running.time)
        assert.ok(Number.isInteger(row.triangles)&&row.triangles>0&&row.calls>0)
        assert.equal(row.submissions,row.calls)
        if(!process.env.DIAGNOSE)assert.equal(row.copies,+(quality>=1))
        const usage=await cdp.send('Runtime.getHeapUsage')
        row.heapMiB=+(usage.usedSize/1048576).toFixed(2)
        row.backingMiB=+(usage.backingStorageSize/1048576).toFixed(2)
        if(i)for(const key of ['textures','geometries','programs'])assert.equal(row[key],samples[0][key],key)
        samples.push(row)
        console.log(id,'fixed stroke sample',JSON.stringify(row))
      }
    }finally{await page.evaluate(()=>window.surfaceTiming(null))}
    const stopped=await frame('cut',{frames:60,cut:true})
    assert.equal(stopped.bus,false)
    assert.deepEqual(stopped.angles,running.angles)
    assert.deepEqual(stopped.lastSweep,running.lastSweep)
    const back=await frame('resume',{restore:true,frames:36,speed:[0,0]})
    assert.equal(back.bus,true)
    assert.deepEqual(back.detents,[0,0])
    assert.ok(back.angles[0]>stopped.angles[0]&&back.angles[1]<stopped.angles[1])
    await snap(id+'-external','external')
    const park=await frame('park',{frames:140})
    assert.deepEqual(park.angles,[.036,.036])
    const rewetted=await frame('wet',{frames:360})
    assert.deepEqual(rewetted.angles,park.angles)
    assert.deepEqual(rewetted.lastSweep,park.lastSweep)
  }finally{
    await cdp.detach()
    await page.evaluate(p=>{window.showHome();window.weatherDefaults(p)},prefs)
    await page.setViewportSize(viewport)
  }
}
