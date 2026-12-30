import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

// Appended only for this review. Keep the reference sampler in the current
// checkout so SIM_ROOT may point at the build preceding local cumulus.
// The sampler never supplies a light, texture or material to the renderer.
const local=name=>JSON.stringify(fileURLToPath(new URL('../src/render/'+name+'.js',import.meta.url)))
export const shadeReplay=`
import {cumulusLight as shadeBeam} from ${local('cumulus')}
import {weatherNoise as shadeWeather} from ${local('weather-layer')}
import {Vector3 as ShadeVector,Matrix3 as ShadeNormal,Matrix4 as ShadeTransform} from 'three'
{
  let restoreShade
  function readSky(){
    let scene=world.ground
    while(scene.parent)scene=scene.parent
    const sun=scene.children.find(o=>o.isDirectionalLight&&o.userData.offset)
    const dome=scene.children.find(o=>o.material?.uniforms?.solarVector)?.material.uniforms
    const source=dome?.solarVector.value||sun?.userData.offset
    if(!source||!sun)throw Error('No live sunlight in the player scene')
    return {scene,sun,source,dome}
  }

  // Anchor the glint at an actual vertex on the player mesh. Work in the
  // aircraft frame, so the root's previous world transform is irrelevant.
  function shadeEyes(scene,source,sunset){
    const wide=a.model==='a380',side=sunset?-1:1
    const V=ShadeVector
    const stations={
      wing:new V(7,wide?.15:-.105,wide?-3.896:-.855),
      body:new V(side*(wide?3.34:2.88),wide?2.2:1.94,-19.5),
      glass:new V(side*(wide?.785:.743),wide?1.759:3.415,wide?-33.792:-34.036)
    }
    let panes
    scene.traverse(o=>{if(o.geometry?.attributes?.wiperPlane)panes=o})
    if(!panes)scene.traverse(o=>{
      if((o.material?.customProgramCacheKey?.()||'').startsWith('exterior-windshield-'))panes=o
    })
    if(!panes)throw Error('Missing exterior windshield')
    const root=panes.parent.parent,found={}
    root.updateWorldMatrix(true,true)
    const inverse=new ShadeTransform().copy(root.matrixWorld).invert()
    root.traverse(o=>{
      if(!o.isMesh||!o.geometry.attributes.normal)return
      const key=o.material?.customProgramCacheKey?.()||''
      const role=o===panes?'glass':key.startsWith('paint-wing')?'wing':key.startsWith('paint-body')?'body':''
      if(!role)return
      const shape=o.geometry.attributes,station=stations[role]
      const matrix=new ShadeTransform().multiplyMatrices(inverse,o.matrixWorld)
      const normals=new ShadeNormal().getNormalMatrix(matrix)
      const point=new V(),normal=new V()
      for(let j=0;j<shape.position.count;j++){
        point.fromBufferAttribute(shape.position,j).applyMatrix4(matrix)
        const d=point.distanceToSquared(station)
        if(d>=(found[role]?.d??1.5))continue
        normal.fromBufferAttribute(shape.normal,j).applyNormalMatrix(normals)
        if(normal.dot(source)<=0)continue
        found[role]={d,point:point.clone(),normal:normal.clone()}
      }
    })
    const sun=source.clone().normalize()
    const eyes={}
    for(const role of Object.keys(stations)){
      if(!found[role])throw Error('Missing sunlit '+role+' sample')
      const {point,normal,d}=found[role]
      const direction=sun.clone().negate().reflect(normal)
      const range=role==='wing'?3.35:2.75
      const eye=point.clone().addScaledVector(direction,range)
      eyes[role]={eye:eye.toArray(),target:point.toArray(),normal:normal.toArray(),
        range,stationError:Math.sqrt(d),incidence:normal.dot(sun)}
    }
    return eyes
  }

  window.shadePlan=()=>{
    const {scene,source}=readSky(),sunset=config.weather==='sunset'
    const {time,h}=a
    restoreShade=()=>{a.time=time;a.h=h}
    // A static comparison pose just above the local-sky crossfade and
    // below the lowest cloud. Neither the aircraft nor camera is in fog.
    if(a.pitch||a.yaw||a.bank)throw Error('Expected a level takeoff fixture')
    app.classList.add('clean')
    a.h=1380
    const eyes=shadeEyes(scene,source,sunset)
    const p=new ShadeVector(a.x,gearPose(a).height,-a.s)
    const field=scene.getObjectByName('Airborne light scatter')?.material.uniforms.field?.value
    const fallback=field?null:shadeWeather()
    const map=(field||fallback).image
    let clear,shadow
    try{
      // The wind is nonzero and has no shear. Search without drawing.
      // 75.64 s is a whole number of both exterior flash cycles.
      for(let i=0;i<=600;i++){
        const time=.53+75.64*i
        const offset={x:time*a.crosswind,y:time*a.wind}
        const state={time,...shadeBeam(map,offset,p,source,sunset)}
        if(!clear||state.through>clear.through)clear=state
        if(!shadow||state.through<shadow.through)shadow=state
        if(clear.through>.99&&shadow.through<.03)break
      }
    }finally{fallback?.dispose()}
    return {model:a.model,active:!!scene.getObjectByName('Local cumulus'),
      sunlight:source.toArray(),aircraft:p.toArray(),eyes,clear,shadow}
  }
  window.shadeEnd=()=>{restoreShade?.();restoreShade=null}
  window.shadeFrame=({camera,time})=>{
    const {sun,dome}=readSky()
    a.time=time
    const gl=document.querySelector('#scene').getContext('webgl2')
    const start=performance.now()
    const calls=window.countDraws(false,['fan',camera])
    const sent=performance.now()
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    // Keep the centre crop on the reflecting surface, clear of the far
    // horizon in the low, almost tangent sunset view of the upper wing.
    const r=Math.max(2,Math.floor(h*.046)),n=4*r*r
    const data=new Uint8Array(n*4)
    gl.readPixels(Math.floor(w/2)-r,Math.floor(h/2)-r,2*r,2*r,gl.RGBA,gl.UNSIGNED_BYTE,data)
    const elapsed=performance.now()-start
    const histogram=new Uint32Array(256)
    let sum=0,peak=0
    for(let i=0;i<data.length;i+=4){
      const level=Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])
      histogram[level]++
      sum+=level
      peak=Math.max(peak,level)
    }
    let p99=255,count=0
    while(p99>0&&(count+=histogram[p99])<n*.01)p99--
    return {time:a.time,model:a.model,weather:config.weather,beam:dome?.cloudLight?.value.toArray()??null,
      intensity:sun.intensity,mean:+(sum/n).toFixed(3),peak,p99,cropSize:2*r,calls,buffer:[w,h],
      submitMs:Math.round(sent-start),readbackMs:Math.round(elapsed),error:gl.getError(),lost:gl.isContextLost()}
  }
}
`

export async function shadeReview(page,id,records,snap,viewport){
  assert.match(id,/^shade-coat(-380)?(-day)?$/)
  const model=id.includes('-380')?'a380':'b748',weather=id.endsWith('-day')?'day':'sunset'
  const strict=process.env.CHECK_COATING_SHADE==='1'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  try{
    await page.setViewportSize(viewport)
    const plan=await page.evaluate(async({model,weather})=>{
      window.showHome()
      window.weatherDefaults({config:{wind:12,crosswind:6,gust:0,shear:0,crossShear:0,
        isaOffset:0,qnh:1013,lesson:'manual',direct:false,quality:1,view:'external'},fleet:{}})
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      await window.setup('takeoff',false,false,weather)
      return window.shadePlan()
    },{model,weather})
    assert.equal(plan.model,model)
    assert.equal(plan.clear.contact,0)
    assert.equal(plan.shadow.contact,0)
    assert.ok(plan.clear.through>plan.shadow.through)
    if(strict)assert.ok(plan.active&&plan.clear.through-plan.shadow.through>.5)
    records[id]=plan
    console.log(id,plan.clear,plan.shadow)
    for(const [role,camera] of Object.entries(plan.eyes)){
      for(const zone of ['clear','shadow']){
        const key=id+'-'+role+'-'+zone
        const state=await page.evaluate(o=>window.shadeFrame(o),{camera,time:plan[zone].time})
        assert.equal(state.error,0,key)
        assert.ok(!state.lost&&state.calls>0&&state.peak>0,key)
        assert.equal(state.time,plan[zone].time)
        assert.equal(state.weather,weather)
        if(strict){
          assert.equal(state.beam[0],0)
          assert.ok(Math.abs(state.beam[1]-plan[zone].through)<1e-6,key)
        }
        records[key]=state
        await snap(key)
        console.log(key,'light',state.beam,'luma',state.mean,state.p99,state.peak)
      }
    }
  }finally{
    await page.evaluate(prefs=>{window.shadeEnd?.();window.weatherDefaults(prefs)},prefs)
    await page.setViewportSize(viewport)
  }
}
