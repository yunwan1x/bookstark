import assert from 'node:assert/strict'
import {jet} from '../src/sim/aero.js'
import {a380} from '../src/sim/models.js'
import {halfWidth} from '../src/sim/orbit.js'
import {renderSample} from './weather-review.mjs'

// Port outboard pod in engineInstallation. The 747 visual mount is at
// 21.8 m, distinct from the rounded moment arm used in the flight model.
// A fixed one-g flex allowance centres the airborne pair without tracking
// the moving fan or modifying the aircraft's pose during the failure.
function front(wide,airborne,viewport){
  const [arm,y,z]=wide?[a380.engineArms[0],-1.64,2.64]:[21.8,-1.78,2.78]
  const span=wide?a380.span:jet.span
  const centre=y+(airborne?1.96*((arm-3)/(span/2-3))**2:0)
  const scale=wide?116*.0254/2/1.381:1,axial=wide?1.17:1
  const d=scale*Math.max(1,viewport.height/viewport.width)
  const eye=[-arm+1.12*d,centre-.92*d,z-2.52*axial-4.22*d]
  const target=[-arm,centre+.07*scale,z-1.67*axial]
  const distance=Math.hypot(...target.map((v,i)=>v-eye[i]))
  return {eye,target,radius:1.381*scale/(2*halfWidth*distance)}
}

// Sample the live frame. The projected middle span excludes the cone,
// polished inlet lip and background. Record contrast for before/after
// comparisons without imposing a particular exposure on every GPU.
function observe(opts){
  const state=window.fanView(opts)
  const gl=document.querySelector('#scene').getContext('webgl2')
  const h=gl.drawingBufferHeight,w=gl.drawingBufferWidth,r=opts.radius*h
  const half=Math.ceil(.72*r),side=2*half
  const rgba=new Uint8Array(side*side*4)
  gl.readPixels(Math.floor(w/2)-half,Math.floor(h/2)-half,side,side,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
  let sum=0,squares=0,count=0,peak=0
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const rr=((x+.5-half)**2+(y+.5-half)**2)/(r*r)
    const i=4*(y*side+x),luma=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]
    if(rr<.24**2)peak=Math.max(peak,luma)
    if(rr<.46**2||rr>.72**2)continue
    sum+=luma
    squares+=luma*luma
    count++
  }
  const mean=sum/count
  return {...state,bladeMean:+mean.toFixed(2),bladeStd:+Math.sqrt(Math.max(0,squares/count-mean*mean)).toFixed(2),
    spinnerPeak:Math.round(peak),error:gl.getError()}
}

export async function fanReview(page,id,records,snap,viewport){
  assert.match(id,/^fan-air(-380)?$/)
  const wide=id.endsWith('-380'),model=wide?'a380':'b748'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  async function scene(scenario,weather,phone=false){
    const size=phone?{width:390,height:844}:viewport
    await page.setViewportSize(size)
    await page.evaluate(async({model,scenario,weather,phone})=>{
      window.showHome()
      window.weatherDefaults({config:{wind:0,crosswind:0,gust:0,shear:0,crossShear:0,qnh:1013,
        isaOffset:0,lesson:'manual',view:'external',direct:false,quality:phone?.75:1},fleet:{}})
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      await window.setup(scenario,false,phone,weather)
      await window.review('external')
    },{model,scenario,weather,phone})
    const camera=front(wide,scenario==='cruise',size)
    return async(name,seconds,cut=false,profile=false)=>{
      const key=id+'-'+name
      const state=await page.evaluate(observe,{...camera,seconds,cut})
      assert.equal(state.model,model)
      assert.equal(state.error,0)
      assert.ok(Number.isFinite(state.bladeMean)&&state.phase>=0&&state.phase<2*Math.PI)
      records[key]={...state,camera,scenario,weather}
      await snap(key)
      if(profile){
        // Warm-up and timed renders must neither replay the cutoff nor step.
        records[key].performance=await renderSample(page,false,['fan',{...camera,seconds:0,cut:false}])
        const after=await page.evaluate(()=>window.simulate(0,false))
        assert.equal(after.time,state.time)
        assert.equal(after.system.fanAngle[0],state.phase)
      }
      return state
    }
  }
  try{
    const ground=await scene('takeoff','day')
    const idle=await ground('idle',.25,false,true)
    const coast=await ground('coast',2,true)
    const slow=await ground('slow',2.75,false,true)
    const stopped=await ground('stopped',1)
    assert.ok(idle.n1===21&&coast.n1<idle.n1&&coast.n1>slow.n1)
    assert.ok(slow.n1>1&&slow.n1<3&&slow.idle>0)
    assert.ok(stopped.n1===0&&stopped.windmill===0&&stopped.idle===0)
    const air=await scene('cruise','sunset')
    const cruise=await air('cruise',.25)
    const windmill=await air('windmill',8,true)
    assert.ok(cruise.n1>21&&windmill.idle===0&&windmill.windmill>10)
    assert.equal(windmill.n1,windmill.windmill)
    assert.notEqual(cruise.phase,windmill.phase)
    const rain=await scene('takeoff','night',true)
    const night=await rain('night-phone',.25,false,true)
    assert.equal(night.n1,idle.n1)
    assert.equal(night.phase,idle.phase)
  }finally{
    await page.evaluate(state=>window.weatherDefaults(state),prefs)
    await page.setViewportSize(viewport)
  }
}
