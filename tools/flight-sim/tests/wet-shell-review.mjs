import assert from 'node:assert/strict'
import {a380} from '../src/sim/models.js'

// Aircraft coordinates, metres. Match the inboard mount, scaled Trent
// casing and rolled lip of makeTurbofan. The target sits on the exposed
// quarter of the ring, leaving both the inlet metal and enamel in frame.
function cameras(wide){
  const arm=wide?a380.engineArms[1]:11.4,y=wide?-2.91:-2.81,z=wide?-6.45:-5.1
  const radial=wide?116*.0254/2/1.381:1,axial=wide?1.17:1
  const lip=side=>{
    const point=(x,h,s)=>[side*(arm+x*radial),y+h*radial,z+s*axial]
    return {eye:point(3.35,1.92,-3.73),target:point(1.33,.73,-2.495)}
  }
  // At span station 5.35 m the upper paint crosses the inboard walkway
  // near 31% chord. The low view of the port cheek stays below the panes.
  const h=wide?.21:-.1,s=wide?-4.65:-1.65
  const x=wide?-1.89:-2.01,nose=wide?-34.87:-36.71
  // At 7 m out, just above the slat, the fixed nose radius reaches
  // the same height on both models but the A380 sits 4.25 m farther forward.
  const edge=wide?-9.19:-4.97
  return {
    left:lip(-1),right:lip(1),
    root:{eye:[-7.08,h+2.04,s-.77],target:[-5.35,h,s]},
    leading:{eye:[-7.88,1.05,edge-2.08],target:[-7,-.77,edge]},
    windward:{eye:[x-1.88,.92,nose-1.95],target:[x,-.28,nose]}
  }
}

// Run inside the page. simulate(0,false) returns live state before
// Playwright serializes it. Temporarily mask the two retained water loads,
// without changing rain, lights, pose, time or any integrated displacement.
// Restore the original reference before the next simulation step.
function observe({camera,mode}){
  const before=window.simulate(0,false)
  const cabin=before.system.cabin,film=cabin?.windowWater
  const gl=document.querySelector('#scene').getContext('webgl2')
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  const side=Math.max(1,Math.floor(Math.min(w,h)*.4))
  const pixels=new Uint8Array(side*side*4)
  if(mode==='dry'&&film)cabin.windowWater={...film,left:0,right:0}
  const draw=window.fieldView
  let calls,start,submit,finish,observer
  // Retain the final eye ray, including the actual attitude and strut
  // travel. The pitch target alone does not describe the camera motion.
  window.fieldView=pose=>{observer=pose;return draw(pose)}
  try{
    start=performance.now()
    calls=window.countDraws(false,['fan',camera])
    submit=performance.now()
    gl.readPixels(Math.floor((w-side)/2),Math.floor((h-side)/2),side,side,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    finish=performance.now()
  }finally{
    window.fieldView=draw
    if(mode==='dry'&&film)cabin.windowWater=film
  }
  const after=window.simulate(0,false)
  if(after.time!==before.time||after.system.cabin?.windowWater!==film)throw Error('Inspection changed the aircraft state')

  // One central square excludes the distant sky and most fan blades.
  // Keep only one reference in the page and never serialize the image.
  const dry=mode==='wet'?window.wetShellReference:null
  if(mode==='dry')window.wetShellReference=pixels
  else delete window.wetShellReference
  if(mode==='wet'&&dry?.length!==pixels.length)throw Error('Missing matched dry frame')
  let energy=0,difference=0,changed=0
  for(let i=0;i<pixels.length;i+=4){
    energy+=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
    if(!dry)continue
    const r=Math.abs(dry[i]-pixels[i]),g=Math.abs(dry[i+1]-pixels[i+1]),b=Math.abs(dry[i+2]-pixels[i+2])
    difference+=r+g+b
    if(Math.max(r,g,b)>=2)changed++
  }
  const n=side*side,round=x=>Math.round(x*1000)/1000
  return {model:before.model,time:before.time,altitude:before.h,pitchTarget:before.pitch,
    ended:before.ended,source:film?{...film}:null,observer,mode,side,luma:round(energy/n),
    meanAbsRGB:dry?round(difference/(3*n)):null,changedFraction:dry?round(changed/n):null,
    calls,buffer:[w,h],submitMs:round(submit-start),readbackMs:round(finish-start),
    error:gl.getError(),lost:gl.isContextLost()}
}

export async function wetShellReview(page,id,records,snap,viewport){
  assert.match(id,/^wet-shell(-380)?(-low)?$/)
  const wide=id.includes('-380'),low=id.endsWith('-low'),model=wide?'a380':'b748'
  const strict=process.env.CHECK_WET_SHELL==='1'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const poses=cameras(wide),quality=low?.75:1
  const cdp=await page.context().newCDPSession(page)
  async function shot(name,camera,mode,pose){
    const key=id+'-'+name
    const distance=Math.hypot(...camera.target.map((v,i)=>v-camera.eye[i]))
    assert.ok(distance>=2&&distance<=4,key)
    const sample=await page.evaluate(observe,{camera,mode})
    assert.ok(!sample.ended&&!sample.lost&&sample.calls>0,key)
    assert.equal(sample.error,0,key)
    assert.equal(sample.model,model)
    assert.ok(sample.luma>1&&sample.luma<254,key)
    const heapMiB=Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576)
    records[key]={...sample,heapMiB,camera,distance,quality,weather:'night',crosswindKt:8,pose}
    await snap(key)
    return sample
  }
  async function pair(name,pose){
    const dry=await shot(name+'-dry',poses[name],'dry',pose)
    const wet=await shot(name+'-wet',poses[name],'wet',pose)
    assert.equal(wet.time,dry.time)
    assert.deepEqual(wet.source,dry.source)
    assert.deepEqual(wet.buffer,dry.buffer)
    assert.deepEqual(wet.observer,dry.observer)
    console.log(id,name,'dry/wet RGB',wet.meanAbsRGB,'changed',wet.changedFraction,'calls',dry.calls,wet.calls)
    if(strict){
      assert.ok(wet.source?.left>0&&wet.source.right>0,name)
      assert.ok(wet.meanAbsRGB>.02&&wet.changedFraction>.001,'No visible water response on '+name)
    }
    return wet
  }
  try{
    await page.setViewportSize(low?{width:844,height:390}:viewport)
    const parked=await page.evaluate(async({model,quality,low})=>{
      window.showHome()
      window.weatherDefaults({config:{wind:0,crosswind:8,gust:0,shear:0,crossShear:0,qnh:1013,
        isaOffset:0,lesson:'manual',view:'external',direct:false,quality},fleet:{}})
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      await window.setup('takeoff',false,low,'night')
      await window.review('external')
      window.simulate(1.5,false)
      return window.glassReadout()
    },{model,quality,low})
    assert.ok(parked.wet&&parked.height===0)
    const left=await pair('left',parked)
    const right=await pair('right',parked)
    const root=await pair('root',parked)
    assert.equal(left.time,right.time)
    assert.equal(left.time,root.time)
    if(strict)assert.ok(left.source.left>left.source.right&&left.source.y<0)

    // Use the existing fixed-step takeoff action. Revisit the exact root
    // station in the aircraft frame after rotation, then the upwind nose.
    const air=await page.evaluate(()=>window.review('external','rotate'))
    const flying=await shot('root-rotation',poses.root,'flight',air)
    await shot('leading-rotation',poses.leading,'flight',air)
    const nose=await pair('windward',air)
    assert.ok(flying.time>root.time&&flying.altitude>=5.8&&air.ias>100)
    assert.equal(flying.time,nose.time)
    if(strict){
      assert.ok(flying.source.vz>.1&&flying.source.z>root.source.z)
      assert.ok(Math.abs(flying.observer.dip-root.observer.dip)>.001)
    }
  }finally{
    await cdp.detach()
    await page.evaluate(prefs=>{
      delete window.wetShellReference
      window.weatherDefaults(prefs)
    },prefs)
    await page.setViewportSize(viewport)
  }
}
