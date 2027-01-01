import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

// Locate the original upper edge of the lining from a projected screen,
// independent of the camera fit. On close pans with no screen the scan
// is only a viewport diagnostic, not a claim about the former edge.
function inspect({framing,night}){
  const pose=window.cabinLightPose({height:night?1575:3900,yaw:147*Math.PI/180,framing})
  const controls={}
  for(const el of document.querySelectorAll('#deckHits button:not([hidden])')){
    const {x,y,width,height}=el.getBoundingClientRect()
    if(width&&height)controls[el.dataset.control]=[x,y,width,height]
  }
  const gl=document.querySelector('#scene').getContext('webgl2')
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  const scan=new Uint8Array(4*w)
  function strip(t){
    gl.readPixels(0,h-1-Math.floor(t*h),w,1,gl.RGBA,gl.UNSIGNED_BYTE,scan)
    let min=255,max=0,sum=0,count=0
    for(let x=Math.ceil(w*.43);x<w*.89;x++){
      const val=(scan[4*x]+scan[4*x+1]+scan[4*x+2])/3
      min=Math.min(min,val)
      max=Math.max(max,val)
      sum+=val
      count++
    }
    return [min,sum/count,max].map(n=>+n.toFixed(1))
  }
  const display=controls['screen:pfd']??controls['screen:nd']
  const panel=[-451,-199,-9,11,35,135]
  const positions=display?panel.map(y=>(display[1]+(y-620)*display[3]/202)/gl.canvas.clientHeight):[]
  const onPane=positions.length>0&&positions.every(v=>v>=0&&v<1)
  const rows=(onPane?positions:[.084,.25,.375,.388,.404,.47]).map(strip)
  return {...pose,controls,rows,onPane,positions,buffer:[w,h],error:gl.getError()}
}

export async function pilotFrame(page,id,records,snap,viewport){
  const model=id.includes('380')?'a380':'b748'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const folder=process.env.FRAME_REF_DIR
  const previous=folder&&JSON.parse(await readFile(join(folder,'conditions.json'),'utf8'))
  const quick=process.env.FRAME_QUICK
  try{
    for(const weather of quick?['day']:['day','night']){
      const night=weather==='night'
      await page.setViewportSize({width:390,height:844})
      await page.evaluate(async({model,weather})=>{
        window.showHome()
        window.reviewQuality(weather==='night'?.75:1)
        window.fleetReview(model,model==='b748'?'cola':'chinasouthernairlines')
        await window.setup('bay',false,true,weather)
        await window.review('seat-pilot','clean')
      },{model,weather})
      async function capture(label,framing={},width=390,height=844){
        await page.setViewportSize({width,height})
        const key=[id,weather,label].join('-')
        const state=records[key]=await page.evaluate(inspect,{framing,night})
        assert.equal(state.error,0)
        assert.equal(state.model,model)
        assert.equal(state.seat,'pilot')
        if(previous){
          assert.deepEqual(state.controls,previous[key].controls,key+' projected controls')
          assert.deepEqual(state.buffer,previous[key].buffer)
        }
        console.log(key,state.rows,Object.keys(state.controls).length)
        await snap(key)
        return state
      }
      const start=await capture('forward')
      assert.ok(start.controls['screen:pfd']&&start.controls['screen:nd'])
      assert.ok(start.onPane)
      if(process.env.CHECK_PILOT_FRAME){
        const [roof,,above,below]=start.rows
        assert.ok(roof[1]<above[1]-10,id+' ceiling must cover the upper crop')
        assert.ok(below[0]>(night?30:100),id+' cut-off visor in the middle of the windscreen')
        assert.ok(Math.abs(above[1]-below[1])<20,id+' discontinuity across former top edge')
      }
      if(quick)continue
      if(!night){
        await capture('left',{x:3})
        await capture('right',{x:-3})
        await capture('zoom',{zoom:2.85,x:-3,y:3})
        await capture('landscape',{},844,390)
        const restored=await capture('restored')
        assert.deepEqual(restored.controls,start.controls)
        assert.deepEqual(restored.rows,start.rows)
      }else await capture('small',{},320,568)
    }
  }finally{
    await page.evaluate(s=>window.weatherDefaults(s),prefs)
    await page.setViewportSize(viewport)
  }
}
