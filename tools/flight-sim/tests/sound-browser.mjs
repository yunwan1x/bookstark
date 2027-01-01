// Render identical input samples in a real browser without using a speaker.
import {writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('..',import.meta.url))
const bundle=await build({stdin:{resolveDir:root,contents:`
  import {serviceRoad} from './src/sim/service-road.js'
  import {sound} from './src/ui/sound.js'
  import {stepGlass} from './src/sim/rain.js'
  import {movePanel} from './src/sim/panel.js'
  import {command} from './src/sim/systems.js'
  import {createFlight,step} from './src/sim/flight.js'
  import {cabinView} from './src/sim/cabin-views.js'
  import {walkState,walkStep} from './src/sim/walk.js'
  // Schedule the same event stream as the HUD on a virtual audio clock.
  function timeline(seconds,channels=1){
    const ctx=new OfflineAudioContext(channels,24000*seconds,24000)
    let time=0
    const clock=new Proxy(ctx,{get(target,key){
      if(key==='currentTime')return time
      const value=target[key]
      return typeof value==='function'?value.bind(target):value
    }})
    window.AudioContext=class {constructor(){return clock}}
    return {ctx,seek:t=>{time=t}}
  }
  function unlock(audio,seed){
    const random=Math.random
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    try{audio.unlock()}finally{Math.random=random}
  }
  window.sweepAudio=async model=>{
    // Subtract two phase-identical real mixes with and without the wipers.
    // This preserves fan, ventilation and rainfall paths through the bus.
    async function render(enabled){
      const {ctx,seek}=timeline(6,2),audio=sound()
      unlock(audio,47)
      const a=createFlight('takeoff',{model,wet:true})
      for(let i=0;i<720;i++){
        seek(i/120)
        if(i===300||i===372){if(i===300)command(a,'gen');command(a,'battery')}
        if(enabled){
          if(i===0)movePanel(a,'wiperL',model==='a380'?1:2)
          if(i===108)movePanel(a,'wiperL',-3)
          if(i===228)movePanel(a,'wiperR',3)
          if(i===408)movePanel(a,'wiperR',-3)
          if(i===552)movePanel(a,'wiperL',3)
        }
        stepGlass(a,1/120)
        if(i%3===0)audio.update(a,i<672,i>=552&&i<612?'cabin':'cockpit')
      }
      return ctx.startRendering()
    }
    const control=await render(false),active=await render(true)
    return [[.19,.79],[1,1.33],[1.72,1.86],[2.05,2.47],[2.75,3.01],
      [3.16,3.36],[3.45,3.74],[4.32,4.54],[4.84,5.04],[5.17,5.48],[5.81,6]].map(([lo,hi])=>[0,1].map(channel=>{
      const x=control.getChannelData(channel),y=active.getChannelData(channel)
      let sum=0
      for(let i=Math.round(lo*24000);i<Math.round(hi*24000);i++)sum+=(x[i]-y[i])**2
      return +Math.sqrt(sum/((hi-lo)*24000)).toFixed(7)
    }))
  }
  window.terrainSound=async()=>{
    const {ctx,seek}=timeline(5)
    const a=createFlight('start'),audio=sound()
    unlock(audio,43)
    for(let i=0;i<100;i++){
      const t=i/20
      seek(t)
      a.system.bus=t<3
      a.terrainRisk=t>=4?null:{urgent:t>=1}
      audio.update(a,true,t>=2&&t<3?'cabin':'cockpit')
    }
    const pcm=(await ctx.startRendering()).getChannelData(0)
    return [0,1,2,3,4].map(t=>{
      const part=pcm.subarray(t*24000,(t+.9)*24000)
      return Math.sqrt(part.reduce((s,x)=>s+x*x,0)/part.length)
    })
  }
  window.tugPass=async model=>{
    const {ctx,seek}=timeline(8)
    const a=createFlight('circuit',{model}),w=walkState(a,'service'),bar=[],audio=sound()
    serviceRoad(-1,[],bar)
    unlock(audio,23)
    for(let i=0;i<960;i++){
      if(i%6===0){
        seek(i/120)
        audio.walk(a,true,w,220,i<720?bar:undefined)
      }
      walkStep(w,a,{},1/120,bar)
    }
    const pcm=(await ctx.startRendering()).getChannelData(0)
    return [1.5,5,7.5].map(t=>{
      const part=pcm.subarray(t*24000,(t+.3)*24000)
      return Math.sqrt(part.reduce((s,x)=>s+x*x,0)/part.length)
    })
  }
  window.startup=async (model,save)=>{
    const {ctx,seek}=timeline(15)
    const a=createFlight('start',{model}),audio=sound()
    unlock(audio,27)
    for(let i=0;i<1800;i++){
      if(i===120){movePanel(a,'external');command(a,'apu')}
      if(i===1440)command(a,'engine',0)
      if(i%12===0){
        seek(i/120)
        audio.update(a,true,'cabin',0,-16)
      }
      step(a)
    }
    const pcm=(await ctx.startRendering()).getChannelData(0)
    if(save)window.startupSamples=Array.from(pcm)
    return [0,5,11,12].map(t=>{
      const part=pcm.subarray((t+.6)*24000,(t+1)*24000)
      return Math.sqrt(part.reduce((s,x)=>s+x*x,0)/part.length)
    })
  }
  window.shower=async (model,save)=>{
    const {ctx,seek}=timeline(6)
    const a=createFlight('start',{model,wet:true}),audio=sound()
    unlock(audio,31)
    const w=walkState(a,'apron')
    for(const [second,zone,x,z] of [[0,'apron',-12,-26],[2,'bridge',-10,-27.7],[4,'cabin',0,-25]]){
      seek(second)
      Object.assign(w,{jetway:true,time:second,zone,x,z})
      audio.walk(a,true,w,30)
    }
    const pcm=(await ctx.startRendering()).getChannelData(0)
    if(save)window.rainSamples=Array.from(pcm)
    return [1,3,5].map(i=>{
      const part=pcm.subarray(i*24000,(i+1)*24000)
      return Math.sqrt(part.reduce((s,x)=>s+x*x,0)/part.length)
    })
  }
  window.footsteps=async (model,surface,interval=10)=>{
    const {ctx,seek}=timeline(4)
    const a=createFlight('start',{model}),w=walkState(a,'cabin'),audio=sound()
    w.first=true
    unlock(audio,10)
    audio.walk(a,true,w,5)
    let hits=0
    for(let i=1;i<=480;i++){
      walkStep(w,a,{ahead:i<=360?1:0},1/120)
      if(w.footTime===w.time)hits++
      if(i%interval===0||i===480){
        seek(w.time)
        // Isolate the floor material while keeping identical gait data.
        w.footZone=surface
        audio.walk(a,true,w,5)
      }
    }
    const samples=(await ctx.startRendering()).getChannelData(0)
    return {hits,pcm:Array.from(samples)}
  }
  window.sample=async (model,height)=>{
    const ctx=new OfflineAudioContext(1,24000,24000)
    window.AudioContext=class {constructor(){return ctx}}
    const a=createFlight('cruise',{model}),audio=sound()
    unlock(audio,42)
    const seat=cabinView(model,3)
    audio.update(a,true,'cabin',0,seat.z,0,height??seat.upper)
    const samples=(await ctx.startRendering()).getChannelData(0)
    return Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length)
  }
`},bundle:true,write:false})
async function saveSamples(file,pcm){
  assert.ok(pcm.every(x=>Math.abs(x)<1))
  const samples=Buffer.alloc(pcm.length*2)
  pcm.forEach((v,i)=>samples.writeInt16LE(Math.round(32767*v),2*i))
  await writeFile(file,samples)
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
try{
  const page=await browser.newPage()
  await page.context().setOffline(true)
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const terrain=await page.evaluate(()=>window.terrainSound())
  console.log('terrain caution, warning, cabin, bus loss, clear',terrain)
  assert.ok(terrain[1]>terrain[0]&&terrain[0]>.001&&terrain.slice(2).every(x=>x<.0001))
  for(const model of ['b748','a380']){
    const sweep=await page.evaluate(m=>window.sweepAudio(m),model)
    console.log(model,'wipers L, park, rest, R, cut, restore, park, rest, cabin, cockpit, paused RMS',JSON.stringify(sweep))
    for(const i of [0,1,9])assert.ok(sweep[i][0]>.0003&&sweep[i][0]>1.8*sweep[i][1])
    for(const i of [3,5,6])assert.ok(sweep[i][1]>.0003&&sweep[i][1]>1.8*sweep[i][0])
    for(const i of [2,4,7,8,10])assert.ok(sweep[i].every(x=>x<.00001))
    const pass=await page.evaluate(m=>window.tugPass(m),model)
    console.log(model,'service drive, idle, away',pass)
    assert.ok(pass[0]>pass[1]&&pass[1]>.001&&pass[2]<.0001)
    const levels=await page.evaluate(async m=>{
      const values=[]
      for(const h of [0,.5,null])values.push(await window.sample(m,h))
      return values
    },model)
    console.log(model,levels)
    const [main,stairs,upper]=levels
    assert.ok(main>stairs&&stairs>upper&&upper>0)
    const rainFile=model==='b748'&&process.env.RAIN_AUDIO
    const rain=await page.evaluate(args=>window.shower(...args),[model,!!rainFile])
    if(rainFile)await saveSamples(rainFile,await page.evaluate(()=>window.rainSamples))
    console.log(model,'apron, bridge, cabin rain',rain.map(n=>n.toFixed(6)))
    assert.ok(rain[0]>rain[1]&&rain[1]>rain[2]&&rain[2]>0)
    const save=model==='b748'&&!!process.env.STARTUP_AUDIO
    const startup=await page.evaluate(args=>window.startup(...args),[model,save])
    if(save)await saveSamples(process.env.STARTUP_AUDIO,await page.evaluate(()=>window.startupSamples))
    console.log(model,'cold, accelerating, packs, starting',startup)
    const [cold,rising,packs,starting]=startup
    assert.ok(cold===0&&rising>0&&packs>rising&&starting>0&&starting<packs)
    // Count separate audible attacks, independently of AudioNode starts.
    // The quiet cold cabin isolates footsteps from ventilation and engines.
    for(const ticks of [30,39]){
      const {hits,pcm}=await page.evaluate(([m,n])=>window.footsteps(m,'cabin',n),[model,ticks])
      const attacks=[]
      let last=-24000
      for(let i=0;i<pcm.length;i++){
        if(Math.abs(pcm[i])<.0001)continue
        if(i-last>2400)attacks.push(i/24000)
        last=i
      }
      console.log(model,ticks,'ticks',attacks.map(t=>t.toFixed(3)))
      assert.equal(attacks.length,hits)
      assert.equal(hits,6)
      assert.ok(attacks.every((t,i)=>!i||t-attacks[i-1]>.25))
      if(process.env.STEP_AUDIO&&model==='b748')await saveSamples(process.env.STEP_AUDIO+'-'+ticks+'.pcm',pcm)
    }
    let previous=0
    for(const zone of ['cabin','apron','bridge']){
      const {hits,pcm}=await page.evaluate(([m,z])=>window.footsteps(m,z),[model,zone])
      const rms=Math.sqrt(pcm.reduce((s,x)=>s+x*x,0)/pcm.length)
      assert.equal(hits,6)
      assert.ok(pcm.slice(-12000).every(x=>Math.abs(x)<.00001))
      assert.ok(rms>previous&&pcm.every(x=>Math.abs(x)<1))
      console.log(model,zone,hits,'steps',rms.toFixed(6),'RMS')
      previous=rms
      if(process.env.STEP_AUDIO&&model==='b748'){
        await saveSamples(process.env.STEP_AUDIO+'-'+zone+'.pcm',pcm)
      }
    }
  }
}finally{await browser.close()}
