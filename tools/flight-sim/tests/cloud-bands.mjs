import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

// Test bundle only. Keep the same field, lens, viewport, compositing and
// texture resolution. The dense pass is a numerical reference, not a
// photograph. It also resolves finer LODs along the ray.
export const cloudReferencePlugin={
  name:'compare-cumulus-samples',
  setup(api){
    api.onLoad({filter:/[/]render[/]cloud-pass\.js$/},async({path})=>{
      const source=await readFile(path,'utf8')
      const marker='if(valid&&buffer.width'
      assert.equal(source.split(marker).length,2)
      const check=`
        if(depth){
          const n=window.denseCloud?160:steps
          if(material.defines.STEPS!==n){
            material.defines.STEPS=n
            material.needsUpdate=true
            invalidate()
          }
          window.cloudStepCount=n
        }
      `
      return {contents:source.replace(marker,check+marker)}
    })
  }
}

// The two rectangles beneath the overhead panel exclude its central
// post. On the pilot's view separate the top silhouette from the core.
const regions={
  day:[[108,166,508,237],[108,68,508,165]],
  sunset:[[111,448,439,505],[521,448,843,505]]
}
async function position(page,mode,flying=false){
  await page.evaluate(async({mode,flying})=>{
    window.showHome()
    window.fleetReview('b748','cola')
    window.reviewQuality(1)
    if(flying)await window.cloudFlightEntry(mode)
    else await window.setup('bay',false,false,mode)
    await window.review(mode==='day'?'seat-pilot':'seat-ceiling','clean')
  },{mode,flying})
}
function measure({mode,dense,delta,rects}){
  window.denseCloud=dense
  const pose=window.cabinLightPose({height:3900+delta,yaw:(mode==='day'?147:90)*Math.PI/180})
  const gl=document.querySelector('#scene').getContext('webgl2')
  const rgb=rects.map(([l,t,r,b])=>{
    const w=r-l,h=b-t
    const data=new Uint8Array(4*w*h)
    gl.readPixels(l,540-b,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
    const values=[]
    for(let i=0;i<data.length;i+=4)
      values.push(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])
    return {w,h,values}
  })
  return {rgb,pose,steps:window.cloudStepCount,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError()}
}

// Measure coherent rows and individual pixels separately. A blurred
// silhouette loses gradient even if it hides the bands in the interior.
function compare({w,h,values:a},{values:b}){
  let err=0,bands=0,dot=0,power=0,n=0
  for(let y=0;y<h-3;y++)for(let x=0;x<w-3;){
    const end=Math.min(x+20,w-3)
    let difference=0,count=0
    for(;x<end;x++){
      const i=x+y*w,j=i+w*3
      const dx=b[i+3]-b[i],dy=b[j]-b[i]
      err+=(a[i]-b[i])**2
      difference+=a[j]-a[i]-dy
      if(dx*dx+dy*dy>=9){
        dot+=(a[i+3]-a[i])*dx+(a[j]-a[i])*dy
        power+=dx*dx+dy*dy
      }
      count++
    }
    bands+=difference*difference/count
    n+=count
  }
  const short=x=>+x.toFixed(3)
  return {rms:short(Math.sqrt(err/n)),rows:short(Math.sqrt(bands/n)),edge:short(dot/Math.max(1,power))}
}

// An earlier dense PNG makes a fixed target even if the LOD or the
// reconstruction filter changes. Flip the top-down PNG to readPixels order.
async function readRegions(page,file,rects,width=960,height=540){
  const png=await readFile(file,'base64')
  return page.evaluate(async({png,rects,width,height})=>{
    const image=new Image()
    image.src='data:image/png;base64,'+png
    await image.decode()
    if(image.width!==width||image.height!==height)throw Error('Unexpected reference viewport')
    const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true})
    ctx.setTransform(1,0,0,-1,0,height)
    ctx.drawImage(image,0,0)
    return {rgb:rects.map(([l,t,r,b])=>{
      const {data}=ctx.getImageData(l,height-b,r-l,b-t)
      const values=[]
      for(let i=0;i<data.length;i+=4)
        values.push(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])
      return {w:r-l,h:b-t,values}
    })}
  },{png,rects,width,height})
}

export async function cloudBands(page,records,snap,viewport){
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  await page.setViewportSize({width:960,height:540})
  try{
    for(const mode of ['day','sunset']){
      await position(page,mode)
      const key='cloud-bands-'+mode
      async function sample(tag,dense=false,delta=0){
        const state=await page.evaluate(measure,{mode,dense,delta,rects:regions[mode]})
        assert.equal(state.error,0)
        assert.deepEqual(state.buffer,[960,540])
        assert.equal(state.pose.model,'b748')
        assert.equal(state.steps,dense?160:32)
        if(tag)await snap(key+'-'+tag)
        return state
      }
      const current=await sample('current')
      const reference=await sample('dense',true)
      const moved=await sample('rise',false,1)
      const back=await sample('return')
      for(const state of [reference,moved,back])assert.equal(state.pose.t,current.pose.t)
      const against=other=>current.rgb.map((s,i)=>compare(s,other.rgb[i]))
      const result=records[key]={regions:regions[mode],reference:against(reference),motion:against(moved),repeat:against(back)}
      if(process.env.CLOUD_REF_DIR){
        const file=join(process.env.CLOUD_REF_DIR,key+'-dense.png')
        result.fixed=against(await readRegions(page,file,regions[mode]))
      }
      console.log(key,JSON.stringify(result))
      assert.ok(result.repeat.every(v=>v.rms<.05),key+' fixed view')
      if(process.env.CHECK_CLOUD_BANDS){
        assert.ok(result.motion.every(v=>v.rms<1.5),key+' one-metre translation')
        for(const sample of [result.reference,result.fixed].filter(Boolean)){
          assert.ok(sample.every(v=>v.rows<3),key+' coherent bands')
          if(mode==='day')assert.ok(sample[1].edge>.58,key+' silhouette')
        }
      }
    }
  }finally{
    await page.evaluate(prefs=>{
      delete window.denseCloud
      window.weatherDefaults(prefs)
    },prefs)
    await page.setViewportSize(viewport)
  }
}

// On the narrow wing view compare the actual displayed pixels. Reading
// the canvas directly would skip the 0.75-scale viewport reconstruction.
export async function cloudWing(page,records,snap,base,key){
  const rects=[[268,258,378,573]]
  const sample=async(dir,tag)=>{
    const frame=await readRegions(page,join(dir,tag+'.png'),rects,390,844)
    return frame.rgb[0]
  }
  const switchSteps=dense=>page.evaluate(on=>{
    window.denseCloud=on
    window.layerSample({h:3850})
    const gl=document.querySelector('#scene').getContext('webgl2')
    return [window.cloudStepCount,gl.getError()]
  },dense)
  try{
    assert.deepEqual(await switchSteps(true),[160,0])
    await snap(key+'-dense')
    records[key].dense=160
  }finally{
    assert.deepEqual(await switchSteps(false),[19,0])
    await page.evaluate(()=>{delete window.denseCloud})
  }
  const ref=process.env.CLOUD_WING_DIR
  if(!ref)return
  const baseline=JSON.parse(await readFile(join(ref,'conditions.json'),'utf8'))[key]
  for(const field of ['model','view','h','weather','time'])
    assert.equal(records[key][field],baseline[field],key+' reference '+field)
  const target=await sample(base,key+'-dense')
  const current=compare(await sample(base,key),target)
  const previous=compare(await sample(ref,key),target)
  records[key].bands={rects,current,previous}
  console.log(key,'wing bands',JSON.stringify({current,previous}))
  assert.ok(current.rows<previous.rows&&current.rms<previous.rms,key+' mobile band or luminance regression')
  if(baseline.dense){
    const original=await sample(ref,key+'-dense')
    const fixed={current:compare(await sample(base,key),original),previous:compare(await sample(ref,key),original)}
    records[key].bands.fixed=fixed
    console.log(key,'fixed wing bands',JSON.stringify(fixed))
    assert.ok(fixed.current.rows<fixed.previous.rows&&fixed.current.rms<fixed.previous.rms,key+' fixed wing reference')
  }
}

// Initialise at the same inspection pose once, then let the real flight
// and weather clocks advance together. Five physics ticks per saved frame,
// independent of the host's WebGL speed. No camera or weather interpolation.
export async function cloudFlight(page,records,snap,viewport){
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const folder=process.env.CLOUD_TRACK_DIR
  const previous=folder&&JSON.parse(await readFile(join(folder,'conditions.json'),'utf8'))
  await page.setViewportSize({width:960,height:540})
  try{
    for(const mode of ['day','sunset']){
      await position(page,mode,true)
      const key='cloud-flight-'+mode
      const frames=records[key]=[]
      for(let i=0;i<48;i++){
        const pose=await page.evaluate(({seconds,rects})=>{
          const state=window.cloudFlightFrame(seconds)
          const gl=document.querySelector('#scene').getContext('webgl2')
          const prior=seconds?window.cloudWindows:null
          window.cloudWindows=rects.map(([l,t,r,b])=>{
            const pixels=new Uint8Array((r-l)*(b-t)*4)
            gl.readPixels(l,540-b,r-l,b-t,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
            return pixels
          })
          // Check the actual windows. Changing PFD digits can make two
          // full screenshots differ even when the outside view is frozen.
          const moving=!prior||window.cloudWindows.every((pixels,k)=>
            pixels.some((v,i)=>v!==prior[k][i]))
          return {...state,moving,readError:gl.getError()}
        },{seconds:i?5/120:0,rects:regions[mode]})
        assert.equal(pose.model,'b748')
        assert.equal(pose.seat,mode==='day'?'pilot':'ceiling')
        assert.ok(!pose.ended&&!pose.error&&!pose.lost)
        assert.ok(pose.moving&&!pose.readError,key+' frozen window '+i)
        assert.ok(Math.abs(pose.beta)<.02,key+' excessive sideslip')
        if(!i){
          assert.equal(pose.h,3900)
          assert.ok(Math.abs(pose.yaw-(mode==='day'?147:90)*Math.PI/180)<1e-6)
          assert.ok(Math.abs(pose.trim-pose.alpha)<1e-6)
        }
        if(i){
          const prev=frames[i-1]
          assert.ok(Math.abs(pose.time-prev.time-5/120)<1e-8)
          const distance=Math.hypot(pose.x-prev.x,pose.s-prev.s,pose.h-prev.h)
          assert.ok(distance>1&&distance<15,key+' discontinuous motion')
        }
        if(previous)assert.deepEqual(pose,previous[key][i],key+' trajectory '+i)
        frames.push(pose)
        await snap(key+'-'+String(i).padStart(3,'0'))
      }
      console.log(key,frames[0],frames.at(-1))
    }
  }finally{
    await page.evaluate(prefs=>{
      delete window.cloudWindows
      window.weatherDefaults(prefs)
    },prefs)
    await page.setViewportSize(viewport)
  }
}
