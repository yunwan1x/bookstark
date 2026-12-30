import assert from 'node:assert/strict'

// Aircraft metres, facing the inboard side of the port pod. The second
// view looks under the wing towards the heat shield and sleeve joint.
// Outboard offsets are the differences between engineInstallation mounts.
const views={
  b748:{
    upper:{eye:[-7.44,.23,-6.87],target:[-10.46,-1.36,-4.91]},
    lower:{eye:[-7.94,-1.86,-3.32],target:[-11.08,-1.37,-2.78]},
    pair:{eye:[-5.3,1.75,-15.78],target:[-14.8,-1.32,-1.95]},
    offset:[-10.4,1.03,7.88]
  },
  a380:{
    upper:{eye:[-10.56,.28,-8.55],target:[-13.77,-1.38,-6.18]},
    lower:{eye:[-11.14,-2.10,-4.31],target:[-14.45,-1.33,-4.00]},
    pair:{eye:[-5.3,2,-17.41],target:[-18.2,-1.09,-3]},
    offset:[-10.9,1.27,9.09]
  }
}
function starboard(camera,offset=[0,0,0]){
  const reflect=p=>p.map((v,i)=>(i===0?-1:1)*(v+offset[i]))
  return {eye:reflect(camera.eye),target:reflect(camera.target)}
}

// One render per picture. Measure the same frame that is captured, without
// requiring the new geometry, a shader name or a product-side inspection API.
function observe({camera,clean}){
  const before=window.simulate(0,false)
  const options={...camera,angle:clean?0:before.flaps,spoilers:before.system.spoiler}
  const gl=document.querySelector('#scene').getContext('webgl2')
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  const n=2*Math.max(1,Math.floor(Math.min(w,h)*.24))
  const rgba=new Uint8Array(n*n*4)
  const draw=window.flapView
  let pose,calls,start,submit,finish
  window.flapView=options=>pose=draw(options)
  try{
    start=performance.now()
    calls=window.countDraws(false,['flap',options])
    submit=performance.now()
    gl.readPixels(Math.floor((w-n)/2),Math.floor((h-n)/2),n,n,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
    finish=performance.now()
  }finally{window.flapView=draw}
  if(!pose||pose.time!==before.time||pose.angle!==options.angle||pose.spoilers!==options.spoilers)
    throw Error('Unexpected mount camera or control state')
  let sum=0,squares=0,high=0
  for(let i=0;i<rgba.length;i+=4){
    const luma=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]
    sum+=luma
    squares+=luma*luma
    if(luma>=250)high++
  }
  const mean=sum/(n*n),round=v=>Math.round(v*1000)/1000
  const water=before.system.cabin?.windowWater
  return {...pose,camera,altitude:before.h,station:before.s,touch:before.touch?.time??null,
    power:before.system.reversePower,reverse:before.system.reverse,ended:before.ended,
    water:water?[water.left,water.right]:null,calls,buffer:[w,h],sampleSide:n,
    luma:round(mean),contrast:round(Math.sqrt(Math.max(0,squares/(n*n)-mean*mean))),
    clipped:round(high/(n*n)),submitMs:round(submit-start),readbackMs:round(finish-start),
    error:gl.getError(),lost:gl.isContextLost()}
}

export async function mountReview(page,id,records,snap,viewport){
  assert.match(id,/^mount-air(-380)?$/)
  const model=id.endsWith('-380')?'a380':'b748'
  const {upper,lower,pair,offset}=views[model]
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const cdp=await page.context().newCDPSession(page)
  async function scene(scenario,weather){
    const low=weather==='night',quality=low?.75:1
    await page.setViewportSize(low?{width:844,height:390}:viewport)
    await page.evaluate(async({model,scenario,weather,low,quality})=>{
      window.showHome()
      window.weatherDefaults({config:{wind:0,crosswind:0,gust:0,shear:0,crossShear:0,qnh:1013,
        isaOffset:0,lesson:'manual',view:'external',direct:false,quality},fleet:{}})
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      await window.setup(scenario,false,low,weather)
      if(scenario==='cruise')window.simulate(.35,false)
      await window.review('external',scenario==='final'?'main':'')
    },{model,scenario,weather,low,quality})
    return async(name,camera)=>{
      const key=id+'-'+name
      const state=await page.evaluate(observe,{camera,clean:scenario!=='final'})
      assert.equal(state.model,model)
      assert.equal(state.error,0,key)
      assert.ok(!state.ended&&!state.lost&&state.calls>0,key)
      assert.ok(state.luma>0&&state.luma<255&&state.contrast>0,key)
      const heapMiB=Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576)
      records[key]={...state,scenario,weather,quality,heapMiB}
      await snap(key)
      return state
    }
  }
  try{
    const day=await scene('takeoff','day')
    const port=await day('port',upper)
    const right=await day('starboard',starboard(upper))
    const lowerView=await day('shield',lower)
    assert.equal(port.time,right.time)
    assert.equal(port.time,lowerView.time)
    const sunset=await scene('cruise','sunset')
    const close=await sunset('sunset',upper)
    const both=await sunset('pair',pair)
    assert.equal(close.time,both.time)
    assert.ok(both.altitude>0)

    // Follow a real rollout. Keep the achieved spoiler position, landing
    // flap setting and time history. The A380's outer sleeve should remain
    // seated while the adjacent one exposes the cascade at full reverse.
    const rain=await scene('final','night')
    const inboard=starboard(lower)
    const closed=await rain('night-stowed',inboard)
    assert.ok(closed.touch!=null&&closed.power===0)
    await page.evaluate(()=>window.review('external','reverse'))
    const opened=await rain('night-reverse',inboard)
    const outer=await rain('night-outboard',starboard(lower,offset))
    assert.ok(opened.time>closed.time&&opened.reverse&&opened.power===1)
    assert.equal(opened.touch,closed.touch)
    assert.equal(outer.time,opened.time)
    assert.equal(outer.power,opened.power)
  }finally{
    await cdp.detach()
    await page.evaluate(state=>window.weatherDefaults(state),prefs)
    await page.setViewportSize(viewport)
  }
}
