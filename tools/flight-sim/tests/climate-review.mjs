import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {renderSample} from './weather-review.mjs'

// Isolate the inside deposit from the rain outside at the same simulation
// tick. Restore the real climate before the screenshot and the next step.
function sampleDeposit(){
  const gl=document.querySelector('#scene').getContext('webgl2')
  const {time,system}=window.simulate(0,false)
  const d=system.instruments,{glassClimate:g,mist}=d
  // Same physical rows on the cockpit as the original tall-frame test.
  // A resized projection moves the aperture, so use the measured pilot
  // PFD cutout rather than percentages of a particular phone screen.
  let regions,L,W
  function frame(){
    window.simulate(0)
    // A resize deliberately hides the previous hit map. Register only
    // after the first draw at the new dimensions has installed the new one.
    if(!regions){
      const cut=document.querySelector('#deckHits [data-control="screen:pfd"]:not([hidden])').getBoundingClientRect()
      const sx=cut.width/222,sy=cut.height/202
      L=Math.round(cut.x+(672-574)*sx)
      W=Math.round(328*sx)
      const rows={roof:[-471,-383],head:[-260,-212],upper:[-181,-122],former:[15,60],middle:[87,171],panel:[601,718]}
      regions=Object.fromEntries(Object.entries(rows).map(([key,pair])=>
        [key,pair.map(y=>Math.round(cut.y+(y-620)*sy))]))
      if(L<0||W<=0||L+W>gl.drawingBufferWidth||regions.roof[0]<0||regions.panel[1]>gl.drawingBufferHeight)
        throw Error('Probe outside tall cockpit')
    }
    return Object.entries(regions).map(([key,[top,bottom]])=>{
      const values=new Uint8Array(4*W*(bottom-top))
      gl.readPixels(L,gl.drawingBufferHeight-bottom,W,bottom-top,gl.RGBA,gl.UNSIGNED_BYTE,values)
      return [key,values]
    })
  }
  let dry
  try{
    d.glassClimate={...g,fogCentre:0,fogEdge:0}
    d.mist=0
    dry=Object.fromEntries(frame())
  }finally{
    d.glassClimate=g
    d.mist=mist
  }
  const change={}
  for(const [key,wet] of frame()){
    let sum=0
    for(let i=0;i<wet.length;i++)if(i%4!==3)sum+=Math.abs(wet[i]-dry[key][i])
    change[key]=+(sum*4/(3*wet.length)).toFixed(3)
  }
  return {time,change,regions,span:[L,L+W],mist,climate:{...g},film:d.rainFilm,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError()}
}

export async function portraitClimate(page,id,records,snap,viewport){
  const airbus=id.endsWith('-380'),model=airbus?'a380':'b748'
  const setting=airbus?'windowHeat':'defog'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const portrait={width:390,height:844}
  const ref=process.env.DEW_REF_DIR
  async function capture(tag,seconds){
    const key=id+'-'+tag
    const drive=await page.evaluate(frames=>window.wipeReview({frames}),120*seconds)
    assert.equal(drive.model,model)
    assert.ok(!drive.ended&&drive.bus)
    const state=records[key]=await page.evaluate(sampleDeposit)
    assert.equal(state.error,0)
    assert.equal(state.time,drive.time)
    assert.deepEqual(state.buffer,[390,844])
    assert.ok(state.film>.99)
    assert.ok(state.change.roof<.05&&state.change.panel<.05,key+' outside aperture')
    console.log(key,state.time,state.mist,state.change)
    await snap(key)
    return state
  }
  try{
    await page.setViewportSize(portrait)
    await page.evaluate(async model=>{
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      window.reviewQuality(1)
      await window.setup('takeoff',false,true,'night')
      await window.review('seat-pilot','clean')
    },model)
    const edge=await capture('edge',45)
    const cold=await capture('cold',75)
    assert.ok(edge.climate.fogEdge>edge.climate.fogCentre&&cold.mist>.45)
    await page.setViewportSize(viewport)
    await page.evaluate(()=>window.simulate(0))
    await snap(id+'-landscape')
    await page.setViewportSize(portrait)
    const restored=await capture('restored',0)
    assert.deepEqual(restored,cold)
    await page.evaluate(()=>window.review('seat-ceiling'))
    const control=page.locator('#deckHits button[data-control="aux:'+setting+'"]:not([hidden])').first()
    await control.click({timeout:12000})
    await page.evaluate(()=>window.review('seat-pilot','clean'))
    const clear=await capture('clear',40)
    assert.ok(clear.mist<.05&&clear.change.head<cold.change.head+.05)
    if(ref){
      const before=JSON.parse(await readFile(join(ref,'conditions.json'),'utf8'))
      for(const tag of ['edge','cold','restored','clear']){
        const key=id+'-'+tag
        for(const k of ['climate','time','mist','film','buffer'])
          assert.deepEqual(records[key][k],before[key][k],key+' '+k)
      }
      assert.ok(cold.change.head>before[id+'-cold'].change.head+1,id+' missing condensation above old frame')
      assert.ok(cold.change.upper>1&&clear.change.head<cold.change.head*.15,id+' demist')
    }
  }finally{
    await page.evaluate(state=>window.weatherDefaults(state),prefs)
    await page.setViewportSize(viewport)
  }
}

// Use the pilot's actual switch on the overhead. The brake holds the
// aeroplane while the 120 Hz simulation advances independently of GL.
export async function climateReview(page,id,records,snap,viewport){
  const wide=id.endsWith('-380'),model=wide?'a380':'b748'
  const check=!!process.env.CHECK_CLIMATE,setting=wide?'windowHeat':'defog'
  const defaults=await page.evaluate(()=>window.weatherDefaults())
  const nose=[1,.42,3.6]
  async function capture(label,frames,options={},side='pilot'){
    const key=id+'-'+label
    const row=await page.evaluate(input=>{
      const drive=window.wipeReview(input),a=window.simulate(0,false)
      const o=a.system.overhead,d=a.system.instruments
      return {...drive,s:a.s,altitude:a.h,air:o.cockpitTemp,packs:o.active,
        glass:d.glassClimate,mist:d.mist,defog:d.defog,heat:d.windowHeat}
    },{frames,params:side==='nose'?nose:null,...options})
    assert.ok(!row.ended&&row.model===model&&row.film>.99)
    if(side==='nose')await snap(key)
    else await snap(key,'seat-'+side,'clean')
    records[key]=row
    console.log(key,row.time,row.mist,row.glass?.fogCentre,row.glass?.fogEdge)
    if(check){
      assert.ok(row.glass&&Object.values(row.glass).every(Number.isFinite))
      assert.equal(row.mist,Math.max(row.glass.fogCentre,row.glass.fogEdge))
    }
    return row
  }
  try{
    await page.setViewportSize(viewport)
    await page.evaluate(async model=>{
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      window.reviewQuality(1)
      await window.setup('takeoff',false,false,'night')
      await window.review('external')
    },model)
    const first=await capture('first',360,{},'nose')
    const cold=await capture('edge',42*120)
    const steady=await capture('pilot',75*120)
    steady.performance=await renderSample(page)
    const stopped=await capture('mist',0,{},'nose')
    assert.equal(steady.mist,stopped.mist)
    const wet=await capture('wide',120,{speed:[2,2]},'wide')
    assert.equal(wet.detents[0],2)
    await page.evaluate(()=>window.review('seat-ceiling'))
    const control=page.locator('#deckHits button[data-control="aux:'+setting+'"]:not([hidden])').first()
    await control.hover({timeout:12000})
    const tip=await page.locator('#deckTip').innerText()
    assert.match(tip,/风挡/)
    await snap(id+'-control')
    await control.click({timeout:12000})
    const warm=await capture('start',120,{speed:[0,0]})
    warm.tip=tip
    assert.equal(wide?warm.heat:warm.defog,true)
    const mid=await capture('thinning',7*120)
    const clear=await capture('clear',32*120)
    const cut=await capture('loss',360,{cut:true},'nose')
    assert.equal(cut.bus,false)
    if(wide)await page.setViewportSize({width:390,height:844})
    const off=await capture('return',120*120)
    const restored=await capture('restore',60*120,{restore:true})
    assert.equal(restored.bus,true)
    if(check){
      assert.match(tip,wide?/中央.*边缘/s:/湿度.*露点/s)
      assert.ok(first.mist<.1&&cold.glass.fogEdge>cold.glass.fogCentre&&steady.mist>.45)
      assert.ok(wet.mist>.45&&mid.mist<warm.mist&&clear.mist<.05)
      assert.ok(cut.mist<.05&&cut.glass.edge>first.glass.edge)
      assert.ok(off.glass.edge<cut.glass.edge&&restored.glass.edge>off.glass.edge)
      assert.equal(off.bus,false)
      assert.ok(off.glass.heat<.001&&off.glass.flow<.001)
      assert.ok(wide?restored.glass.heat>.05:restored.glass.flow>.99)
    }
  }finally{
    await page.evaluate(s=>window.weatherDefaults(s),defaults)
    await page.setViewportSize(viewport)
  }
}
