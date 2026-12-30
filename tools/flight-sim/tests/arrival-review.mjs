// Supplemental deterministic images for arrival-browser.mjs. This path
// explicitly advances the simulator clock and cannot measure playback FPS.
import assert from 'node:assert/strict'
import {join} from 'node:path'

export async function arrivalReview(page,id,records,base,viewport){
  const phone=id.includes('phone'),model=id.includes('380')?'a380':'b748'
  const weather=id.includes('day')?'day':id.includes('dusk')?'sunset':'night'
  const timing=Number(process.env.ROLL_TIMING||0)
  const diagnostic=process.env.DIAGNOSE==='1'
  await page.setViewportSize(phone?{width:390,height:844}:viewport)
  const cdp=await page.context().newCDPSession(page)
  // Same simulation tick and untouched player camera through a rotation.
  // A separate product test checks that resizing cancels active gestures.
  async function rotate(key,time){
    if(!process.env.ROLL_VIEWPORTS)return
    const restore=page.viewportSize()
    const redraw=async size=>{
      await page.setViewportSize(size)
      const result=await page.evaluate(()=>window.simulate(0))
      assert.equal(result.time,time)
    }
    for(const screen of process.env.ROLL_VIEWPORTS.split(',')){
      const [width,height]=screen.split('x').map(Number)
      await redraw({width,height})
      const name=key+'-'+screen
      const sample=records[name]=await page.evaluate(()=>{
        const el=id=>document.getElementById(id)
        const b=el('landingCoach').hidden?el('departurePanel'):el('landingCoach')
        const box=b.getBoundingClientRect()
        const inaccessible=[]
        for(const button of b.querySelectorAll('button,input')){
          const r=button.getBoundingClientRect()
          if(!r.width||!r.height)continue
          if(!button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
            inaccessible.push(button.id||button.dataset.code||button.dataset.ground)
        }
        return {camera:el('scene').dataset.camera,panel:b.id,rect:[box.x,box.y,box.right,box.bottom],
          hidden:el('app').classList.contains('clean'),clipped:b.scrollHeight-b.clientHeight,inaccessible}
      })
      assert.equal(sample.hidden,false)
      assert.equal(sample.camera,'side')
      await page.screenshot({path:join(base,name+'.png'),timeout:120000})
      console.log(name,sample.rect,sample.clipped,sample.inaccessible)
      if(!diagnostic){
        assert.deepEqual(sample.inaccessible,[])
        assert.ok(sample.clipped<=1)
      }
    }
    await redraw(restore)
  }
  try{
    const queue=id.includes('queue')
    await page.evaluate(async({model,weather,phone,timing,queue})=>{
      const state=window.weatherDefaults()
      Object.assign(state.config,{view:'cockpit',quality:1,lesson:'auto',route:false,crosswind:0,wind:0})
      window.weatherDefaults(state)
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      await window.setup(queue?'takeoff':'final',true,phone,weather)
      if(timing)window.captureDevice()
    },{model,weather,phone,timing,queue})
    // setup stops the animation clock before the first tick. A reused
    // page must already describe this flight when the loading veil lifts.
    const opening=records[id+'-opening']=await page.evaluate(()=>{
      const el=id=>document.getElementById(id)
      return {approach:!el('landingCoach').hidden,departure:!el('departurePanel').hidden,
        trip:!el('journeyPanel').hidden,phase:el('phase').textContent,altitude:el('readingA').textContent,
        flaps:el('flaps').textContent}
    })
    if(!diagnostic){
      assert.equal(opening.approach,!queue)
      assert.equal(opening.departure,queue)
      assert.ok(!opening.trip)
      if(!queue){
        assert.equal(opening.phase,'辅助着陆')
        assert.ok(Number(opening.altitude)>500)
        assert.equal(opening.flaps,'襟翼 30°')
      }
    }
    if(queue){
      const sample=records[id]=await page.evaluate(()=>window.runwayQueue())
      assert.equal(sample.airport,'hk')
      assert.equal(sample.view,'side')
      assert.equal(sample.traffic[1],116)
      assert.ok(Math.abs(sample.traffic[2]+23-sample.s-149)<.1)
      assert.ok(await page.locator('#controls').isVisible())
      await page.screenshot({path:join(base,id+'.png'),timeout:120000})
      console.log(id,sample)
      await rotate(id,sample.t)
      return
    }
    async function shot(name,mode,goal){
      const key=id+'-'+name
      const info=records[key]=await page.evaluate(([mode,goal])=>window.arrivalFrame(mode,goal),[mode,goal])
      assert.equal(info.model,model)
      assert.equal(info.view,mode)
      assert.equal(!!info.wet,weather==='night')
      const ui=info.ui=await page.evaluate(()=>{
        const el=id=>document.getElementById(id)
        const positions={}
        for(const name of ['controls','actions','advice','landingCoach','departurePanel','journeyPanel','deckTip','exitTaxi','seats','readout']){
          const r=el(name).getBoundingClientRect()
          if(r.width&&r.height)positions[name]=[r.left,r.top,r.right,r.bottom]
        }
        return {positions,hidden:el('app').classList.contains('clean'),touch:!el('touch').hidden,
          camera:el('scene').dataset.camera,tip:el('deckTip').hidden?'':el('deckTip').textContent}
      })
      assert.ok(!ui.hidden&&ui.positions.controls&&ui.positions.actions&&ui.positions.advice)
      assert.equal(ui.touch,phone)
      assert.equal(ui.camera,mode)
      await page.screenshot({path:join(base,key+'.png'),timeout:120000})
      console.log(key,info.t,info.s,info.loads,ui.tip)
      if(name==='side')await rotate(key,info.t)
      if(!diagnostic){
        const {positions:r}=ui
        if(name==='armed')assert.equal(r.deckTip,undefined)
        for(const other of ['controls','actions','journeyPanel','landingCoach','departurePanel']){
          const b=r[other],a=r.advice
          if(b)assert.ok(a[0]>=b[2]||b[0]>=a[2]||a[1]>=b[3]||b[1]>=a[3],key+' guidance overlaps '+other)
        }
      }
      if(name==='armed'&&timing){
        const frames=info.timing=[]
        await page.evaluate(()=>window.surfaceTiming(0))
        for(let i=0;i<timing;i++){
          const result=await page.evaluate(()=>window.surfaceTiming(0))
          result.heapMiB=Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576)
          frames.push(result)
          assert.equal(result.error,0)
          assert.equal(result.lost,false)
          assert.equal(result.t,info.t)
        }
        console.log(key,frames.map(f=>[f.calls,f.ms,f.heapMiB]))
        await page.evaluate(()=>window.surfaceTiming(null))
      }
    }
    if(!process.env.ROLL_QUICK)await shot('short','cockpit','short')
    await shot('contact','tail',58)
    await page.locator('#exitTaxi').click()
    await shot('armed','tail',58)
    assert.ok(records[id+'-armed'].armed)
    await shot('side','side',226)
    await shot('spray','external',360)
    if(!process.env.ROLL_QUICK){
      await shot('decel','cockpit',840)
      await shot('exit','external','exit')
      await shot('link','cockpit','link')
      await shot('parallel','external','parallel')
      assert.ok(records[id+'-parallel'].guide&&records[id+'-parallel'].x>120)
    }
  }finally{
    await cdp.detach()
    await page.setViewportSize(viewport)
  }
}
