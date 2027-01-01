import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

// Compile this function only into the review page, alongside the normal
// flight state. No diagnostic switches in the packaged renderer.
function install(){
  let device,prior
  window.warmDeck=async name=>{
    const draw=deck.draw
    deck.draw=(renderer,...args)=>{
      device=renderer
      return draw(renderer,...args)
    }
    try{await window.review('seat-'+name)}
    finally{deck.draw=draw}
  }
  window.sampleDeck=({whole,first,wetOnly})=>{
    const gl=device.getContext(),info=device.info,optics=deck.optics,draw=deck.draw
    const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
    const pixels=new Uint8Array(width*height*4)
    const reset=info.autoReset
    let exterior
    // A/B the three wet layers without changing terrain rejection,
    // reflection size, outside colour capture or any other renderer state.
    if(wetOnly&&whole)deck.draw=function(renderer,a,natural,refract){
      return draw.call(this,renderer,a,natural,refract,1)
    }
    deck.optics=(...args)=>{
      const f=optics(...args)
      exterior=f.exterior
      if(whole&&!wetOnly)f.exterior=1
      return f
    }
    try{
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      info.autoReset=false
      info.reset()
      const t=performance.now()
      window.simulate(0)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      const ms=+(performance.now()-t).toFixed(2)
      let changed=0,peak=0
      if(first)prior=pixels
      else{
        if(prior.length!==pixels.length)throw Error('Drawing buffer changed during the pair')
        for(let i=0;i<pixels.length;i+=4){
          let delta=0
          for(let j=i;j<i+4;j++)delta=Math.max(delta,Math.abs(pixels[j]-prior[j]))
          if(delta)changed++
          peak=Math.max(peak,delta)
        }
        prior=null
      }
      return {whole,wetOnly,exterior,t:a.time,seat,device:[width,height],ms,changed,peak,
        calls:info.render.calls,triangles:info.render.triangles,programs:info.programs.length,
        ...info.memory,clean:app.classList.contains('clean'),clip:gl.isEnabled(gl.SCISSOR_TEST),
        error:gl.getError(),lost:gl.isContextLost()}
    }finally{
      deck.optics=optics
      deck.draw=draw
      info.autoReset=reset
    }
  }
}

export const coverageScript=';('+install.toString()+')();'

export async function compareDeck(page,id,records,dir,viewport){
  const fleet=id.includes('380'),model=fleet?'a380':'b748'
  const phone=id.includes('phone'),quality=id.includes('low')?.75:1
  const weather=id.includes('sunset')?'sunset':id.includes('day')?'day':'night'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const rows=records[id]={model,phone,quality,weather,frames:{}}
  const seats=(process.env.DECK_CASES||'pilot,wide,power,pfd,radios').split(',')
  const wetOnly=process.env.GLASS_PAIR==='1'
  const repetitions=Number(process.env.DECK_SAMPLES||1)
  assert.ok(Number.isInteger(repetitions)&&repetitions>0)
  const errors=[]
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    await page.evaluate(async({model,phone,weather,quality})=>{
      if(!window.reviewPlayerUI)throw Error('Set REVIEW_PLAYER_UI=1')
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      window.reviewQuality(quality)
      await window.setup('takeoff',true,phone,weather)
    },{model,phone,weather,quality})
    for(const mode of seats){
      await page.evaluate(name=>window.warmDeck(name),mode)
      const group=rows.frames[mode]=[]
      for(let i=0;i<repetitions;i++){
        for(const first of [true,false]){
          const whole=i%2===0?first:!first
          const frame=await page.evaluate(options=>window.sampleDeck(options),{whole,first,wetOnly})
          group.push(frame)
          console.log(id,mode,JSON.stringify(frame))
          assert.equal(frame.seat,mode)
          assert.equal(frame.error,0)
          assert.equal(frame.lost,false)
          assert.equal(frame.clip,false)
          assert.equal(frame.clean,false)
          assert.equal(frame.t,group[0].t)
          assert.ok(frame.exterior>=0&&frame.exterior<=1)
          assert.equal(frame.exterior,group[0].exterior)
          if(frame.changed)errors.push([mode,i,frame.changed,frame.peak])
          if(i===0)await page.screenshot({path:dir+'/'+id+'-'+mode+(whole?'-before':'-after')+'.png'})
        }
        const [before,after]=group.slice(-2).sort((a,b)=>Number(b.whole)-Number(a.whole))
        if(!before.exterior)assert.ok(after.calls<before.calls&&after.triangles<before.triangles)
      }
    }
    assert.deepEqual(errors,[])
  }finally{
    await writeFile(dir+'/'+id+'.json',JSON.stringify(rows,null,2))
    await page.evaluate(p=>{window.showHome();window.weatherDefaults(p)},prefs)
    await page.setViewportSize(viewport)
  }
}
