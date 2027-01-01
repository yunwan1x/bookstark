import {shadowPairs} from './shadow-review.mjs'
import assert from 'node:assert/strict'
import {rainExposure} from '../src/sim/rain.js'

// Sample the real WebGL context after warm-up. Completion includes readback
// of a single pixel to drain the command queue. These are not display FPS.
export async function renderSample(page,walking=false,pane){
  const cdp=await page.context().newCDPSession(page)
  try{
    const result=await page.evaluate(([walking,pane])=>{
      const gl=document.querySelector('#scene').getContext('webgl2')
      const pixel=new Uint8Array(4)
      const drain=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      window.countDraws(walking,pane)
      drain()
      let copies=0
      const copy=gl.copyTexSubImage2D
      gl.copyTexSubImage2D=function(...args){copies++;return copy.apply(this,args)}
      try{
        const start=performance.now()
        const calls=window.countDraws(walking,pane)
        drain()
        return {calls,copies,ms:Math.round((performance.now()-start)*10)/10,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError()}
      }finally{gl.copyTexSubImage2D=copy}
    },[walking,pane])
    assert.equal(result.error,0)
    result.heapMiB=Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576)
    return result
  }finally{await cdp.detach()}
}

export async function layerReview(page,id,records,snap,viewport){
  const phone=id.includes('phone'),quality=id.includes('low')?.75:1
  await page.setViewportSize(phone?{width:390,height:844}:viewport)
  await page.evaluate(options=>window.layerSetup(options),{phone,quality})
  const views=phone?['external']:['external','wing']
  for(const camera of views){
    await page.evaluate(camera=>window.review(camera),camera)
    for(const h of [620,1100,1575,2600,3800,5500]){
      const key=id+'-'+camera+'-'+h
      const state=await page.evaluate(h=>window.layerSample({h}),h)
      assert.equal(state.weather,'night')
      records[key]=state
      await snap(key)
      if(h===1575){
        state.performance=await renderSample(page)
        console.log(key,state.performance)
      }
    }
  }
  await page.setViewportSize(viewport)
}

export async function climbReview(page,records,snap){
  await page.evaluate(async()=>{
    window.fleetReview('b748','cola')
    await window.setup('city',false,false,'night')
    await window.review('wing')
  })
  let last=-1
  for(const h of [620,900,1140,1330,1560,1800,2200,2650,2950,3140,3310,3470,3680,3900,4370]){
    const state=await page.evaluate(h=>window.weatherClimb(h),h)
    assert.ok(state.h>=h&&state.h<h+1&&state.t>last)
    if(h===620)assert.equal(state.film,1)
    if(h>4200)assert.ok(state.film<.01)
    last=state.t
    const name='through-cloud-'+h
    records[name]=state
    await snap(name)
  }
}

export async function skyReview(page,id,records,snap,viewport){
  const phone=id.includes('phone'),model=phone?'a380':'b748'
  await page.setViewportSize(phone?{width:390,height:844}:viewport)
  await page.evaluate(async([model,phone])=>{
    window.fleetReview(model,phone?'chinasouthernairlines':'cola')
    await window.setup('cruise',false,phone,'sunset')
  },[model,phone])
  for(const camera of ['wing','engine','external']){
    const key=id+'-'+camera
    await snap(key,camera)
    if(camera==='wing')records[key].performance=await renderSample(page)
  }
  if(!phone){
    for(const angle of [0,120,-120]){
      await page.evaluate(angle=>window.solarBearing(angle),angle)
      await snap(id+'-bearing-'+angle)
    }
    await page.evaluate(()=>window.setup('takeoff',true))
    await snap(id+'-day-engine','engine')
    await page.evaluate(()=>window.setup('hangar'))
    await snap(id+'-hangar','engine')
  }
  await page.setViewportSize(viewport)
}

export async function passengerRain(page,id,records,snap,viewport){
  const wide=id.includes('380'),high=id.includes('high'),low=id.includes('low')
  const model=wide?'a380':'b748',phase=high?'cruise':wide?'final':'takeoff'
  await page.setViewportSize(viewport)
  await page.evaluate(async([model,phase,wide,low])=>{
    window.reviewQuality(low?.75:1)
    window.fleetReview(model,wide?'chinasouthernairlines':'cola')
    await window.setup(phase,false,false,'night')
    await window.review('seat-pilot',phase==='final'?'impact':'')
  },[model,phase,wide,low])
  await page.locator('[data-seat="passenger"]').click()
  await page.waitForSelector('#servicePanel')
  await page.locator('[data-zone="5"]').click()
  await page.mouse.move(5,5)
  async function record(name,dt,zone){
    const key=id+'-'+name
    assert.equal(await page.locator('[data-zone="'+zone+'"]').getAttribute('aria-pressed'),'true')
    const state=await page.evaluate(dt=>{
      const s=window.simulate(dt)
      return {h:s.h,t:s.time,model:s.model,mode:s.mode,film:s.system.cabin.windowWater??null}
    },dt)
    assert.equal(state.model,model)
    assert.equal(state.mode,'passenger')
    assert.ok(!high||!state.film)
    await snap(key)
    records[key]=state
  }
  await record('left',0,5)
  const stats=records[id+'-left'].performance=await renderSample(page)
  if(process.env.PANE_LENS)assert.equal(stats.copies,high||low?0:1)
  if(!high&&!low){
    await record('drift',1.5,5)
    await page.locator('#swapWindow').click()
    await page.mouse.move(5,5)
    await record('right',0,6)
    if(wide){
      await page.setViewportSize({width:390,height:844})
      await record('portrait',0,6)
      const portrait=records[id+'-portrait'].performance=await renderSample(page)
      if(process.env.PANE_LENS)assert.equal(portrait.copies,1)
    }
  }
  if(low)await page.evaluate(()=>window.reviewQuality(1))
  await page.setViewportSize(viewport)
}

// Sample moving scenery separately from repeated paused frames.
export async function fogReview(page,id,records,snap,viewport){
  const phone=id.includes('phone')
  await page.setViewportSize(phone?{width:390,height:844}:viewport)
  await page.evaluate(options=>window.layerSetup(options),{phone,quality:phone?.75:1})
  for(const view of phone?['external']:['external','wing']){
    await page.evaluate(view=>window.review(view),view)
    for(const h of phone?[1575,3800]:[620,1170,1575,2920,3800]){
      const key=id+'-'+view+'-'+h
      records[key]=await page.evaluate(h=>window.layerSample({h}),h)
      await snap(key)
      if(h===1575){
        const perf=records[key].performance=await renderSample(page)
        const moving=await page.evaluate(()=>window.sceneryStep(5))
        assert.equal(moving.error,0)
        records[key].moving=moving
        console.log(key,{perf,moving})
      }
    }
  }
  await page.setViewportSize(viewport)
}

export async function glazingReview(page,id,records,snap,viewport){
  const phone=id.includes('phone'),model=phone?'a380':'b748'
  await page.setViewportSize(phone?{width:390,height:844}:viewport)
  for(const weather of ['day','sunset','night']){
    await page.evaluate(async([model,weather,phone])=>{
      window.fleetReview(model,phone?'chinasouthernairlines':'cola')
      await window.setup('takeoff',false,phone,weather)
    },[model,weather,phone])
    for(const side of phone?[1]:[1,-1]){
      const key=id+'-'+weather+'-'+(side===1?'right':'left')
      const params=[side,side>0?.42:.76,phone?5.2:side>0?3.6:2.6]
      const shot=await page.evaluate(params=>window.paneView(...params),params)
      assert.equal(shot.model,model)
      assert.equal(shot.weather,weather)
      records[key]=shot
      await snap(key)
      if(weather==='night'&&side===1)shot.performance=await renderSample(page,false,params)
    }
  }
  await page.setViewportSize(viewport)
}

export async function interiorLightReview(page,id,records,snap,viewport){
  const wide=id.includes('380'),model=wide?'a380':'b748'
  const cross=id.includes('cross')
  const profile=id.includes('profile')
  for(const weather of cross?['sunset']:wide||profile?['night']:['night','sunset']){
    await page.setViewportSize(viewport)
    await page.evaluate(async([model,weather])=>{
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      await window.setup('bay',false,false,weather)
      await window.review('seat-pilot')
    },[model,weather])
    const probe=params=>page.evaluate(opts=>window.cabinLightPose(opts),params)
    const {light}=await probe({height:1575,dim:true})
    assert.deepEqual(light.slice(0,4),[1,1,1,1])
    await page.locator('[data-seat="passenger"]').click()
    await page.waitForSelector('#servicePanel')
    await page.locator('[data-zone="'+(wide?3:2)+'"]').click()
    await page.locator('#foldService').click()
    await page.mouse.move(5,5)
    if(cross){
      const views=[]
      for(const h of [2800,4100]){
        const pair=[]
        for(const angle of [90,-90]){
          const key=id+'-'+h+'-'+angle
          const state=records[key]=await probe({height:h,yaw:angle*Math.PI/180,meter:true})
          assert.equal(state.error,0)
          assert.deepEqual(state.light,light)
          await snap(key)
          pair.push(state)
          console.log(key,state.sky,state.ray,state.wall)
        }
        assert.equal(pair[0].t,pair[1].t)
        views.push(pair)
      }
      if(process.env.CHECK_CABIN_LIGHT==='1'){
        const [shade,direct]=views
        for(const side of [0,1]){
          const dim=shade[side],lit=direct[side]
          assert.ok(Math.abs(lit.reference-(.69-.17)*1.33)<1e-6,id+' clear reference')
          assert.ok(dim.ray[3]<.1&&lit.ray[3]>.99,id+' cloud transmission')
          // Both observation seats face aft. Port is screen right.
          assert.ok(lit.sky[side]>lit.sky[1-side]+.35,id+' body-relative sun')
          assert.ok(direct[1-side].wall[side]>lit.wall[side]+2,id+' visible side lighting')
          assert.ok(Math.abs(dim.wall[side]-shade[1-side].wall[side])<
            Math.abs(lit.wall[side]-direct[1-side].wall[side]),id+' aircraft in shade')
        }
      }
      continue
    }
    const heights=profile?[1575]:wide?[1575,3900]:[620,1575,3150,3900]
    for(const seat of ['passenger','wide']){
      if(seat==='wide'){
        await page.setViewportSize(viewport)
        await page.evaluate(()=>window.review('seat-wide','clean'))
      }
      for(const at of weather==='sunset'?[90,-90]:heights){
        const key=id+'-'+weather+'-'+seat+'-'+at
        const pose=weather==='sunset'?{height:2800,yaw:at*Math.PI/180}:{height:at}
        const state=records[key]=await probe(pose)
        assert.deepEqual(state.light,light)
        assert.equal(state.seat,seat)
        await snap(key)
        if(at===1575)state.performance=await renderSample(page)
        if(profile){
          // Warm and drain between measurements. Retain all samples in
          // capture order, including slow frames on a shared renderer.
          const frames=state.frames=[state.performance]
          while(frames.length<5){
            const frame=await renderSample(page)
            assert.equal(frame.calls,frames[0].calls,key+' unstable draw count')
            assert.deepEqual(frame.buffer,frames[0].buffer)
            frames.push(frame)
          }
          const after=await probe(pose)
          assert.equal(after.t,state.t)
          assert.deepEqual(after.light,state.light)
          assert.equal(after.seat,state.seat)
          console.log(key,frames[0].calls,frames.map(s=>s.ms))
        }
        if(wide&&at===3900&&seat==='passenger'){
          await page.setViewportSize({width:390,height:844})
          await probe(pose)
          await snap(key+'-portrait')
        }
      }
    }
    await page.setViewportSize(viewport)
  }
}

export async function wetTrackReview(page,id,records,snap,viewport){
  const wide=id.includes('380'),model=wide?'a380':'b748'
  await page.setViewportSize(wide?{width:390,height:844}:viewport)
  await page.evaluate(async([model,wide])=>{
    window.fleetReview(model,wide?'chinasouthernairlines':'cola')
    await window.setup('final',false,wide,'night')
  },[model,wide])
  if(process.env.WET_PROFILE)await page.evaluate(()=>window.captureDevice())
  await snap(id+'-approach','cockpit','descend')
  await snap(id+'-touchdown','tail','land')
  const info=await page.evaluate(()=>{
    const s=window.simulate(0,false)
    return {model:s.model,elapsed:s.time-s.touch.time,ended:s.ended}
  })
  assert.equal(info.model,model)
  assert.ok(!info.ended&&info.elapsed>.48&&info.elapsed<.49)
  records[id+'-touchdown'].performance=await renderSample(page)
  if(process.env.WET_PROFILE){
    if(process.env.SHADOW_COMPARE){
      await shadowPairs(page,id,records,snap)
      await page.evaluate(()=>window.surfaceTiming(null))
      await page.setViewportSize(viewport)
      return
    }
    const frames=records[id+'-moving']=[]
    for(let k=0;k<5;k++){
      const sample=await page.evaluate(()=>window.surfaceTiming(.05))
      assert.equal(sample.error,0)
      frames.push(sample)
    }
    await page.evaluate(()=>window.surfaceTiming(null))
    console.log(id,frames)
    await snap(id+'-after')
    await page.setViewportSize(viewport)
    return
  }
  for(const dt of [.32,.58,.5]){
    await page.evaluate(dt=>window.simulate(dt),dt)
    await snap(id+'-'+dt)
  }
  await snap(id+'-roll','side')
  await page.setViewportSize(viewport)
}

export async function hemisphereReview(page,id,records,snap,viewport){
  const phone=id.includes('phone')
  await page.setViewportSize(phone?{width:390,height:844}:viewport)
  await page.evaluate(async phone=>{
    window.fleetReview(phone?'a380':'b748',phone?'chinasouthernairlines':'cola')
    await window.setup('takeoff',false,phone,'sunset')
  },phone)
  await snap(id+'-metal','engine')
  records[id+'-metal'].performance=await renderSample(page)
  await snap(id+'-deck','seat-wide','clean')
  await page.evaluate(()=>window.review('external'))
  for(const offset of phone?[0,120]:[0,60,120,180,240,300,360]){
    const key=id+'-bearing-'+offset
    records[key]=await page.evaluate(offset=>window.domeView({offset}),offset)
    await snap(key)
  }
  if(!phone){
    await page.evaluate(()=>window.setup('bay',false,false,'sunset'))
    await page.evaluate(()=>window.review('wing'))
    for(const h of [620,1770,3200,4700,6200,9900]){
      const key=id+'-high-'+h
      records[key]=await page.evaluate(h=>window.layerSample({h}),h)
      await snap(key)
    }
  }
  await page.setViewportSize(viewport)
}

export async function sweepReview(page,id,records,snap,viewport){
  const wide=id.includes('380'),model=wide?'a380':'b748'
  await page.setViewportSize(viewport)
  await page.evaluate(async model=>{
    window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
    await window.setup('takeoff',false,false,'night')
    await window.review('external')
  },model)
  const right=[1,.42,3.6],left=[-1,.48,3.45]
  const inspect=async(key,params,opts)=>{
    const result=await page.evaluate(opts=>window.wipeReview(opts),{params,...opts})
    assert.equal(result.model,model)
    assert.ok(!result.ended)
    assert.ok(result.film>.98)
    if(params){
      assert.equal(result.view,'external')
      if(opts?.cut)assert.doesNotMatch(result.cue,/按住.*加速/)
      records[id+'-'+key]=result
      await snap(id+'-'+key)
    }
    return result
  }
  const parked=await inspect('parked',right,{frames:1})
  assert.deepEqual(parked.detents,[0,0])
  if(process.env.GLASS_LAMPS==='1'){
    const dim=await inspect('dim',right,{dimmers:[.15,.15,.15,.15,.15]})
    assert.deepEqual(dim.dimmers,[.15,.15,.15,.15,.15])
    const restored=await inspect('relit',right,{dimmers:parked.dimmers})
    assert.deepEqual(restored.dimmers,parked.dimmers)
    assert.equal(dim.time,restored.time)
    assert.equal(parked.time,restored.time)
  }
  const out=await inspect('out',right,{speed:[2,3],frames:25})
  assert.deepEqual(out.detents,[2,3])
  out.performance=await renderSample(page,false,right)
  await inspect('left',left)
  await snap(id+'-pilot','seat-pilot','clean')
  const turn=await inspect('tip',right,{frames:25})
  const paused=await inspect('cut',right,{frames:330,cut:true})
  assert.equal(paused.bus,false)
  const restore=await inspect('return',right,{frames:25,restore:true,speed:[0,0]})
  assert.deepEqual(restore.detents,[0,0])
  assert.equal(restore.bus,true)
  if(wide)await page.setViewportSize({width:390,height:844})
  const stop=await inspect('stop',right,{frames:105})
  if(out.angles||process.env.CHECK_WIPERS){
    assert.ok(out.angles[1]>out.angles[0]&&out.angles[0]>.036)
    assert.ok(turn.angles[1]>1.44)
    assert.deepEqual(paused.angles,turn.angles)
    assert.deepEqual(paused.lastSweep,turn.lastSweep)
    assert.ok(restore.angles[1]<turn.angles[1]&&restore.angles[1]>.036)
    assert.deepEqual(stop.angles,[.036,.036])
  }
  await page.setViewportSize(viewport)
}

export async function cumulusReview(page,id,records,snap,viewport,inspect){
  const phone=id.includes('380'),short=id.endsWith('quick')
  const preferences=await page.evaluate(()=>window.weatherDefaults())
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    const setup=(scenario,weather,view)=>page.evaluate(async({scenario,weather,phone,view})=>{
      window.reviewQuality(phone?.75:1)
      window.fleetReview(phone?'a380':'b748',phone?'chinasouthernairlines':'cola')
      await window.setup(scenario,false,phone,weather)
      await window.review(view)
    },{scenario,weather,phone,view})
    await setup('cruise','sunset','wing')
    const wing=id+'-cruise'
    await snap(wing,'wing')
    records[wing].performance=await renderSample(page)
    records[wing].moving=await page.evaluate(()=>window.sceneryStep(12))
    assert.equal(records[wing].moving.error,0)
    await snap(wing+'-external','external')
    if(short)return
    for(const weather of ['day','sunset']){
      await setup('bay',weather,'wing')
      for(const h of phone?[1920,3850]:[620,1420,2110,3100,4000,6520]){
        const key=id+'-'+weather+'-'+h
        const pose=records[key]=await page.evaluate(h=>window.layerSample({h}),h)
        assert.equal(pose.weather,weather)
        await snap(key)
        if(phone&&h===3850&&inspect)await inspect(key)
        if(h===4000)pose.performance=await renderSample(page)
      }
      if(!phone)await snap(id+'-'+weather+'-flightdeck','seat-pilot','clean')
    }
  }finally{
    await page.evaluate(state=>window.weatherDefaults(state),preferences)
    await page.setViewportSize(viewport)
  }
}

export async function lightReview(page,id,records,snap,viewport){
  const phone=id.includes('380'),model=phone?'a380':'b748'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    await page.evaluate(async phone=>{
      await window.layerSetup({phone,quality:phone?.75:1})
      await window.review('wing')
    },phone)
    async function sample(tag,opts,view){
      if(view)await page.evaluate(view=>window.review(view,view.startsWith('seat-')?'clean':undefined),view)
      const key=id+'-'+tag
      const s=records[key]=await page.evaluate(data=>window.lightSequence(data),opts)
      assert.equal(model,s.model)
      const expected=rainExposure({wet:true,h:s.h})
      assert.ok(!s.ended&&expected>.9&&Math.abs(s.water-expected)<.01,key)
      await snap(key)
      return s
    }
    const first=await sample('pulse',{landing:false})
    assert.ok(first.bus&&first.nav&&first.beacon)
    first.performance=await renderSample(page)
    const off=await sample('between',{ticks:11})
    assert.ok(off.phase>.065&&off.phase<.14)
    const second=await sample('second',{ticks:10})
    assert.ok(Math.abs(second.phase-.175)<.003)
    const out=await sample('cut',{power:false})
    assert.equal(out.bus,false)
    const restored=await sample('restored',{power:true,landing:true},'external')
    assert.ok(restored.bus&&restored.landing)
    if(!phone){
      await sample('flightdeck',{ticks:22},'seat-pilot')
      await sample('flightdeck-off',{landing:false})
      await sample('behind',{landing:true},'tail')
      records[id+'-behind'].performance=await renderSample(page)
      await sample('behind-off',{landing:false})
    }
  }finally{
    await page.evaluate(state=>window.weatherDefaults(state),prefs)
    await page.setViewportSize(viewport)
  }
}

export async function paneOrbitReview(page,id,records,snap,viewport){
  const wide=id.endsWith('380'),model=wide?'a380':'b748'
  await page.setViewportSize(viewport)
  for(const weather of ['day','night']){
    await page.evaluate(async([m,weather])=>{
      window.fleetReview(m,m==='b748'?'cola':'chinasouthernairlines')
      await window.setup('takeoff',false,false,weather)
    },[model,weather])
    const sample=async(key,params)=>{
      const label=id+'-'+weather+'-'+key
      const data=records[label]=await page.evaluate(state=>window.paneOrbit(state),params)
      assert.equal(data.error,0)
      assert.equal(data.weather,weather)
      assert.equal(data.model,model)
      await snap(label)
      return data
    }
    const off=await sample('front',{})
    if(weather==='day'){
      await sample('quarter',{angle:.64})
      await sample('side',{angle:1.32})
    }else{
      const on=await sample('dome',{top:1})
      assert.ok(on.bus&&on.dome===1)
      const cut=await sample('dark',{top:1,power:false})
      assert.ok(!cut.bus&&cut.dome===1)
      assert.equal(on.time,cut.time)
      if(process.env.CHECK_PANES){
        assert.ok(on.avg>off.avg+.3,JSON.stringify([on.avg,off.avg]))
        assert.ok(on.avg>cut.avg+.3,JSON.stringify([on.avg,cut.avg]))
      }
    }
  }
}
