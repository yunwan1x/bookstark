import assert from 'node:assert/strict'
import {renderSample} from './weather-review.mjs'

// Executed in the review page. Use the actual projected switches and knob
// detents. No direct writes to any instrument, generator or display state.
function observe({height,heading,dome,flood,power}){
  const button=code=>{
    const item=document.querySelector('#deckHits button[data-control="'+code+'"]:not([hidden])')
    if(!item)throw Error('Control outside deck projection: '+code)
    return item
  }
  const s=window.simulate(0,false).system,d=s.instruments
  for(const [key,target] of [['dome',dome],['flood',flood]]){
    const steps=Math.round(20*(target-d[key]))
    for(let i=0;i<Math.abs(steps);){
      const shiftKey=Math.abs(steps)-i>=5
      button('rot:'+key).dispatchEvent(new WheelEvent('wheel',{
        deltaY:-80*Math.sign(steps),shiftKey,cancelable:true,bubbles:true
      }))
      i+=shiftKey?5:1
    }
  }
  if(!!s.bus!==power){
    for(const key of power?['battery','gen']:['gen','battery'])if(!!s[key]!==power)button(key).click()
  }
  const state=window.cabinLightPose({height,yaw:heading*Math.PI/180})
  // Read back before the browser presents the framebuffer. Locate regions
  // through control hit boxes so the same meter works in both seat crops,
  // on the phone, and on builds without directional glass illumination.
  const canvas=document.querySelector('#scene'),gl=canvas.getContext('webgl2')
  const rect=canvas.getBoundingClientRect(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  const x=u=>Math.max(0,Math.min(w,Math.round((u-rect.left)*w/rect.width)))
  const y=v=>Math.max(0,Math.min(h,Math.round((rect.bottom-v)*h/rect.height)))
  function meter(code){
    const box=button(code).getBoundingClientRect()
    const dx=.06*box.width,dy=.06*box.height
    const l=x(box.left+dx),b=y(box.bottom-dy),width=x(box.right-dx)-l,high=y(box.top+dy)-b
    if(width<=0||high<=0)throw Error('Empty meter: '+code)
    const size=width*high,rgba=new Uint8Array(4*size)
    gl.readPixels(l,b,width,high,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
    const sum=[0,0,0]
    let lit=0
    for(let i=0;i<rgba.length;i+=4){
      for(let c=0;c<3;c++)sum[c]+=rgba[i+c]
      if(Math.max(rgba[i],rgba[i+1],rgba[i+2])>95)lit++
    }
    return {area:[l,b,width,high],rgb:sum.map(v=>+(v/size).toFixed(2)),lit:+(lit/size).toFixed(4)}
  }
  const readings=state.seat==='ceiling'
    ?{electric:meter('aux:external'),temperature:meter('rot:cabinSet')}
    :{pfd:meter('screen:pfd'),nd:meter('screen:nd')}
  if(state.seat==='wide')readings.overhead=meter('rot:dome')
  return {...state,heading,bus:s.bus,battery:s.battery,gen:s.gen,
    dim:[s.lamps,d.dimPfd,d.dimNd,d.dimSys,d.backlight,d.overhead],readings,error:gl.getError()}
}

export async function deckLightReview(page,id,records,snap,viewport){
  assert.match(id,/^sky-deck(-380-phone)?$/)
  const phone=id.endsWith('-phone'),model=phone?'a380':'b748'
  const before=await page.evaluate(()=>window.weatherDefaults())
  async function start(weather,seat){
    const mobile=seat==='ceiling'?{width:844,height:390}:{width:390,height:844}
    await page.setViewportSize(phone?mobile:viewport)
    const status=await page.evaluate(async({model,weather,seat,phone})=>{
      window.showHome()
      window.fleetReview(model,phone?'chinasouthernairlines':'cola')
      await window.setup('bay',false,phone,weather)
      await window.review('seat-'+seat,'clean')
      return window.glassReadout()
    },{model,weather,seat,phone})
    assert.equal(status.model,model)
    assert.equal(status.wet,weather==='night')
    const height=weather==='night'?1575:3900
    let initial
    return async(name,heading,dome=0,flood=0,power=true)=>{
      const key=[id,weather,seat,name].join('-')
      const state=await page.evaluate(observe,{height,heading,dome,flood,power})
      initial??=state
      assert.equal(state.model,model)
      assert.equal(state.seat,seat)
      assert.equal(state.error,0)
      assert.equal(state.t,initial.t)
      assert.deepEqual([state.bus,state.battery,state.gen],[power,power,power])
      assert.deepEqual(state.light.slice(-2),[dome,flood])
      assert.deepEqual(state.dim,initial.dim)
      records[key]=state
      await snap(key)
      if(name==='flood')state.performance=await renderSample(page)
      console.log(key,state.readings,state.performance??'')
    }
  }
  try{
    // Opposite lateral bearings of the two world-space light sources.
    const day=await start('day','pilot')
    await day('right',-33)
    await day('left',147)
    const sunset=await start('sunset','ceiling')
    await sunset('left',90)
    await sunset('right',-90)
    // Equal nominal lining exposure. Lose and restore both electrical
    // sources with FLOOD still selected and the master dimmer unchanged.
    const night=await start('night','wide')
    await night('base',0)
    await night('dome',0,.5)
    await night('flood',0,0,.75)
    await night('cut',0,0,.75,false)
    await night('restored',0,0,.75,true)
    if(process.env.CHECK_CABIN_LIGHT==='1'){
      // Use the control's projected rectangle, not an absolute screen
      // coordinate. The phone crops the Boeing and Airbus differently.
      const value=(frame,instrument)=>{
        const reading=records[id+'-'+frame].readings[instrument]
        return reading.rgb.reduce((a,b)=>a+b,0)/3
      }
      const temperature=side=>value('sunset-ceiling-'+side,'temperature')
      assert.ok(temperature('right')>temperature('left')+2,id+' side light at the overhead')
      const level=(mode,part='overhead')=>value('night-wide-'+mode,part)
      assert.ok(level('dome')>level('flood')+1,id+' dome and panel floods must illuminate different surfaces')
      assert.ok(level('flood')>level('base')+1)
      assert.ok(level('cut')<level('base')-5)
      for(const part of ['pfd','nd']){
        assert.ok(level('cut',part)<.18*level('flood',part),id+' unpowered '+part)
        assert.ok(Math.abs(level('restored',part)-level('flood',part))<1,id+' restored '+part)
      }
    }
  }finally{
    await page.evaluate(opts=>window.weatherDefaults(opts),before)
    await page.setViewportSize(viewport)
  }
}
