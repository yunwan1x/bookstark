import assert from 'node:assert/strict'

// Inject in the same scope as main.js and replay.js. The browser runs
// whichever flight and rendering code SIM_ROOT contains, including v131.
export const weatherFrameReplay=`
import {direct as frameDirect,inverse as frameInverse,geoToLocal as frameLocal,localToGeo as frameFix} from './sim/globe.js'
import {flyRoute as frameRoute,approachFix as frameApproach} from './sim/route.js'
import {cloudWind as frameWind,sampleWind as frameSample} from './sim/wind.js'
import {regions as frameRegions,rad as frameRad} from './sim/regions.js'
import {forces as frameForces} from './sim/aero.js'
import {stepSize as frameStep} from './sim/flight.js'
{
  let run
  // Shorten only the lead-in. Intersect the great circle to the approach
  // fix with a station half a metre outside the actual 120 km handoff.
  function entry(){
    const {hk,tokyo}=frameRegions
    const line=frameInverse(hk.lat,hk.lon,frameApproach.lat,frameApproach.lon)
    let lo=0,hi=line.distance,p
    for(let i=0;i<46;i++){
      const d=(lo+hi)/2
      p=frameDirect(hk.lat,hk.lon,line.bearing,d)
      if(frameInverse(p.lat,p.lon,tokyo.lat,tokyo.lon).distance>120000.5)lo=d
      else hi=d
    }
    const yaw=frameInverse(p.lat,p.lon,frameApproach.lat,frameApproach.lon).bearing-hk.bearing
    return {preset:{...scenarios.bay,...frameLocal(hk,p.lat,p.lon),h:4220,v:165,yaw},
      station:frameDirect(p.lat,p.lon,120,31000)}
  }
  async function launch({model,phone,weather}){
    window.showHome()
    window.fleetReview(model,phone?'chinasouthernairlines':'cola')
    Object.assign(config,{route:true,routeStart:'manual',stand:0,onlineTerrain:false,quality:phone?.75:1,
      view:'cockpit',lesson:'manual',direct:false,qnh:1013,isaOffset:0,wind:12,crosswind:6,
      gust:0,shear:3,crossShear:0})
    const {preset,station}=entry(),original=scenarios.circuit
    scenarios.circuit=preset
    try{await window.setup('circuit',false,phone,weather)}
    finally{scenarios.circuit=original}

    // Simulate resuming a three-hour flight. Preserve the air-relative
    // trim from createFlight when resolving the wind at the entry fix.
    a.time=10800.34
    const along=a.vs+a.wind,across=a.vx-a.crosswind
    frameRoute(a,0)
    frameSample(a,a.route.windAngle)
    a.vs=along-a.wind
    a.vx=across+a.crosswind
    a.air=frameForces(a)
    sampleSurface(a,world.surface)
    run={flight:a,route:a.route,world,station,samples:{}}
    const draw=deck.draw
    deck.draw=function(device,...args){
      run.device=device
      return draw.call(this,device,...args)
    }
    try{render.frame(a,'cockpit',false,false,false)}
    finally{deck.draw=draw}
    setView('wing')
    window.stopClock()
    app.classList.add('clean')
  }

  function advance(stage){
    // Integrate the crossing in one normal tick. The second exercise
    // turns the input wind field through 20 degrees over two seconds,
    // then leaves it steady. Neither the camera nor cloud UVs drive it.
    const ticks=stage==='wing-hnd'?1:stage==='turn'?Math.round(2/frameStep):stage==='drift'?Math.round(24/frameStep):0
    const {head,cross,delta,crossDelta=0}=a.windLayer
    for(let i=1;i<=ticks;i++){
      if(stage==='turn'){
        const angle=20*frameRad*i/ticks,c=Math.cos(angle),s=Math.sin(angle)
        Object.assign(a.windLayer,{head:head*c-cross*s,cross:cross*c+head*s,
          delta:delta*c-crossDelta*s,crossDelta:crossDelta*c+delta*s})
        frameSample(a,a.route.windAngle)
      }
      step(a,{},world.surface)
      if(a.ended)throw Error(stage+' ended flight: '+a.ended)
    }
    return ticks
  }

  // Read the composited framebuffer immediately, before the browser can
  // discard it. Both regions use bottom-left GL coordinates. The wing
  // sample intentionally includes aircraft surfaces on narrow screens.
  function crop(gl,key,x,y,w,h){
    const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
    const left=Math.floor(x*width),bottom=Math.floor(y*height)
    const cols=Math.floor(w*width),rows=Math.floor(h*height),n=cols*rows
    const rgba=new Uint8Array(n*4),prev=run.samples[key],luma=new Uint8Array(n)
    gl.readPixels(left,bottom,cols,rows,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
    let sum=0,sum2=0,diff=0,changed=0
    for(let i=0;i<n;i++){
      const j=i*4,v=Math.round(.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2])
      luma[i]=v
      sum+=v
      sum2+=v*v
      if(prev){
        if(prev.length!==n)throw Error('Drawing buffer changed between weather samples')
        const d=Math.abs(v-prev[i])
        diff+=d
        if(d>3)changed++
      }
    }
    run.samples[key]=luma
    const mean=sum/n
    return {rect:[left,bottom,cols,rows],mean,sigma:Math.sqrt(Math.max(0,sum2/n-mean*mean)),
      meanDelta:prev?diff/n:null,changed:prev?changed/n:null}
  }
  function capture(stage,ticks){
    const {device,station}=run,draw=device.render,gl=device.getContext()
    const wing=stage.startsWith('wing')
    const pose={...frameLocal(a.region,station.lat,station.lon),y:4650-a.region.elevation,
      range:6400,dip:.30,yaw:(35-a.region.bearing)*frameRad,mix:0}
    let camera,cloud,calls
    device.render=function(root,eye,...args){
      // Sample the real uniforms submitted to the volume pass. On older
      // builds the eye contains the entire position and has no high part.
      const u=root.children[0]?.material?.uniforms
      if(u?.weather&&u.eye&&u.turbulence&&u.viewRotation){
        const p=u.eye.value,o=u.weatherOrigin?.value
        cloud={eye:[p.x+(o?.x??0),p.y,p.z+(o?.y??0)],origin:o?.toArray()??null,
          light:u.lightDirection.value.toArray(),basis:u.viewRotation.value.toArray()}
      }
      if(root.userData.sky&&eye.isPerspectiveCamera&&!this.getRenderTarget()){
        const p=eye.position,d=eye.getWorldDirection(p.clone())
        camera={...frameFix(a.region,p.x,-p.z),msl:p.y+a.region.elevation,
          heading:(a.region.bearing+Math.atan2(d.x,-d.z)/frameRad+360)%360,
          dip:-Math.asin(d.y),fov:eye.fov}
      }
      return draw.call(this,root,eye,...args)
    }
    try{calls=window.countDraws(false,wing?undefined:['world',pose])}
    finally{device.render=draw}
    const sky=crop(gl,wing?'wing-sky':'station-sky',.15,.92,.70,.06)
    const field=wing?crop(gl,'wing',.68,.11,.24,.48):crop(gl,'station',.16,.12,.68,.46)
    return {stage,ticks,model:a.model,weather:a.conditions.weather,region:a.region.id,time:a.time,
      lat:a.route.lat,lon:a.route.lon,remaining:a.route.remaining,msl:a.h+a.region.elevation,
      sameFlight:a===run.flight&&a.route===run.route&&world===run.world,ias:a.air.ias,travel:a.distance,
      wind:frameWind(a),camera,cloud,sky,field,calls,error:gl.getError(),lost:gl.isContextLost()}
  }
  window.weatherFrameProbe=async(stage,options)=>{
    if(stage==='finish'){
      window.showHome()
      run=null
      for(const key of Object.keys(config))if(!Object.hasOwn(options.config,key))delete config[key]
      window.weatherDefaults(options)
      summary()
      return
    }
    if(stage==='station-hk')await launch(options)
    return capture(stage,advance(stage))
  }
}
`

const distance=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]))
function compare(start,end,fixed){
  const t=end.time-start.time
  const a=start.cloud,b=end.cloud
  const stats={seconds:t,fieldDelta:end.field.meanDelta,skyDelta:end.sky.meanDelta}
  if(!a||!b)return stats
  stats.eyeMetres=distance(a.eye,b.eye)
  stats.basisDelta=distance(a.basis,b.basis)
  stats.lightDelta=distance(a.light,b.light)
  if(fixed){
    // Independent expectation from geographic wind and the actual right
    // axis of the fixed camera. Sampling coordinates move against the wind.
    const angle=start.camera.heading*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
    const east=(start.wind.east+end.wind.east)*t*.5
    const north=(start.wind.north+end.wind.north)*t*.5
    const right=east*c-north*s,forward=east*s+north*c
    const [x,,z]=a.basis
    stats.expectedMetres=Math.hypot(east,north)
    stats.windError=Math.hypot(b.eye[0]-a.eye[0]+x*right+z*forward,b.eye[2]-a.eye[2]+z*right-x*forward)
  }
  return stats
}

export async function weatherFrameReview(page,id,records,snap,viewport){
  const phone=id.endsWith('-380'),model=phone?'a380':'b748'
  const weather=id.includes('-sunset')?'sunset':id.includes('-day')?'day':'night'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const probe=(stage,options)=>page.evaluate(args=>window.weatherFrameProbe(...args),[stage,options])
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    const rows=[]
    for(const stage of ['station-hk','wing-hk','wing-hnd','station-hnd','turn','drift']){
      const key=id+'-'+stage
      const row=records[key]=await probe(stage,{model,phone,weather})
      rows.push(row)
      await snap(key)
      assert.equal(row.model,model)
      assert.equal(row.weather,weather)
      assert.equal(row.region,stage.endsWith('-hk')?'hk':'tokyo')
      assert.equal(row.error,0)
      assert.ok(!row.lost&&row.sameFlight&&row.calls>0&&row.ias>100,key)
      assert.ok(row.sky.mean>0&&row.field.mean>0&&row.camera&&(row.cloud||weather!=='night'&&!process.env.CHECK_WEATHER_FRAME),key+' missing rendered scene or cloud pass')
    }
    const [hk,wingHK,wingHND,hnd,turn,drift]=rows
    assert.ok(hk.remaining>120000&&hnd.remaining<120000)
    assert.equal(hk.time,wingHK.time)
    assert.equal(hnd.time,wingHND.time)
    assert.ok(hnd.travel-hk.travel>1&&hnd.travel-hk.travel<2&&drift.travel-turn.travel>3000)
    assert.ok(Math.abs(hnd.time-hk.time-1/120)<1e-8)
    assert.ok(Math.abs(turn.time-hnd.time-2)<1e-7&&Math.abs(drift.time-turn.time-24)<1e-7)
    const windChange=Math.atan2(hnd.wind.east*turn.wind.north-hnd.wind.north*turn.wind.east,
      hnd.wind.east*turn.wind.east+hnd.wind.north*turn.wind.north)*180/Math.PI
    assert.ok(Math.abs(Math.abs(windChange)-20)<1e-5)
    for(const {camera} of [hk,hnd,turn,drift]){
      assert.ok(Math.hypot(camera.lat-hk.camera.lat,camera.lon-hk.camera.lon)<1e-7)
      assert.ok(Math.abs(camera.msl-4650)<1e-5&&Math.abs(camera.heading-35)<1e-5)
      assert.ok(Math.abs(camera.dip-.30)<1e-5)
    }
    const metrics=records[id]={
      fixture:'Trimmed airborne entry 0.5 m outside the HND handoff, clock 10800.34 s. One flight tick, then a 20 degree wind change over 2 s and 24 s steady.',
      windChange,
      station:compare(hk,hnd,true),wing:compare(wingHK,wingHND,false),
      turn:compare(hnd,turn,true),drift:compare(turn,drift,true)
    }
    if(process.env.CHECK_WEATHER_FRAME==='1'){
      const s=metrics.station,w=metrics.wing
      assert.ok(s.eyeMetres<.35&&s.basisDelta<1e-4&&s.lightDelta<1e-4,'station changed frame at handoff')
      assert.ok(s.fieldDelta<2&&s.skyDelta<2,'station luminance jumped at handoff')
      assert.ok(w.eyeMetres<4&&w.lightDelta<1e-4&&w.basisDelta<.01,'wing changed frame at handoff')
      for(const m of [metrics.turn,metrics.drift]){
        assert.ok(m.expectedMetres>10&&m.windError<.03*m.expectedMetres+.02,'wind advection mismatch')
      }
      assert.ok(metrics.drift.fieldDelta>.01,'station cloud image did not advect')
    }
  }finally{
    await probe('finish',prefs)
    await page.setViewportSize(viewport)
  }
}
