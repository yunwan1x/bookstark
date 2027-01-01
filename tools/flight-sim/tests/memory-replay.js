// Appended to main.js and replay.js only by the browser review harness.
import {HalfFloatType as reviewHalfFloat,RGFormat as reviewRG} from 'three'

{
  let renderer
  // Keep only scalar descriptions. In particular the test itself must never
  // hold onto the old scene, a render target, its attachments or a material.
  const live=new Map()
  const serial=resource=>(resource.texture??resource).id
  function released({target}){
    live.delete(serial(target))
    target.removeEventListener('dispose',released)
  }
  function watch(resource,kind){
    const id=serial(resource)
    const {width,height}=resource.image??resource
    if(!live.has(id))resource.addEventListener('dispose',released)
    live.set(id,{id,kind,width,height,samples:resource.samples??0})
  }
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  const pilot=()=>window.review('seat-pilot','clean')
  async function flight({model,phone,quality,cloud}){
    window.showHome()
    window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
    Object.assign(config,{quality,view:'cockpit',route:false,lesson:'manual',wind:0,crosswind:0,gust:0,shear:0})
    if(cloud)await window.layerSetup({phone,quality})
    else await window.setup('final',false,phone,'night')
    // The flight deck receives the very same renderer as the main scene.
    // Capture it on the warm-up frame, without exporting product internals.
    const draw=deck.draw
    deck.draw=function(device,...args){
      renderer=device
      return draw.call(this,device,...args)
    }
    try{await pilot()}finally{deck.draw=draw}
  }
  async function change(action,options){
    if(action==='flight')return flight(options)
    if(action==='cloud'){
      await window.review(options.view)
      window.layerSample({h:options.h})
      return nextFrame()
    }
    if(action==='home')return window.showHome()
    if(action==='engine'||action==='terminal')return window.review(action)
    if(action==='pilot'){
      if(survey.active)toggleWorld()
      return pilot()
    }
    if(action==='cabin'){
      if(seat!=='passenger')await visitSeat('passenger')
      document.querySelector('[data-zone="'+options.zone+'"]').click()
      window.simulate(0)
      return nextFrame()
    }
    if(action==='left'||action==='right'){
      if(action==='left')await visitSeat('passenger')
      document.querySelector(action==='left'?'[data-zone="5"]':'#swapWindow').click()
      window.simulate(0)
      return nextFrame()
    }
    if(action==='earth'||action==='airport'){
      if(!survey.active)toggleWorld()
      document.querySelector('[data-world="'+action+'"]').click()
      // The panel skips drawing until the previous GPU fence and the
      // bundled planet textures are ready. Stop at the first real redraw.
      const frame=renderer.info.render.frame,until=performance.now()+30000
      do{
        await nextFrame()
        survey.tick(0,input.survey(),render,a,walk)
      }while(renderer.info.render.frame===frame&&performance.now()<until)
      return nextFrame()
    }
    if(action==='boarding'){
      await window.boardingScene(options.model,'circuit','day')
      if(!window.reviewPlayerUI)app.classList.add('clean')
    }
    if(!['gate','boarding','curb'].includes(action))throw Error('Unknown memory review action '+action)
    await window.walkFrame(action==='gate'?'gate':'curb',0,{first:true,time:4.25})
  }
  window.memoryReplay=async(action,options)=>{
    if(action==='finish'){
      window.showHome()
      renderer=null
      live.clear()
      return
    }
    const device=renderer
    let copies=0,deckPasses=0
    const station=deck?.draw
    const info=device?.info,reset=info?.autoReset,start=info?.render.frame
    const bind=device?.setRenderTarget,copy=device?.copyFramebufferToTexture
    const direct=device?.renderBufferDirect
    // Identify the material that first needs each program on the return
    // from the HDR lens. Never keep a mesh, material, program or GL handle.
    const existing=options?.traceReturn&&new Set(info.programs.map(p=>p.id))
    const linked=[]
    if(device){
      if(existing)device.renderBufferDirect=function(...args){
        const result=direct.apply(this,args)
        const [,,geometry,material,object]=args
        const program=device.properties.get(material).currentProgram
        if(program&&!existing.has(program.id)){
          existing.add(program.id)
          linked.push({id:program.id,pass:deckPasses?'deck':'exterior',
            type:material.type,material:material.name||material.id,
            object:object.name||object.id,geometry:geometry.type,vertices:geometry.attributes.position?.count,
            texture:material.map?.name||material.map?.id,shader:program.cacheKey?.slice(-80),
            attributes:Object.keys(geometry.attributes),target:device.getRenderTarget()?'offscreen':'screen'})
        }
        return result
      }
      deck.draw=function(...args){deckPasses++;return station.apply(this,args)}
      info.autoReset=false
      info.reset()
      device.setRenderTarget=function(target,...args){
        const t=target?.texture
        if(t?.type===reviewHalfFloat){
          if(target.depthTexture?.isDepthTexture)watch(target,'hdr')
          else if(!target.depthBuffer&&t.format===reviewRG)watch(target,'ao')
          else if(!target.depthBuffer&&t.generateMipmaps)watch(target,'glare')
        }
        return bind.call(this,target,...args)
      }
      device.copyFramebufferToTexture=function(texture,...args){
        if(texture.isFramebufferTexture){
          copies++
          watch(texture,texture.name==='Windshield refraction'?'windshield':'pane')
        }
        return copy.call(this,texture,...args)
      }
    }
    try{
      await change(action,options)
      const gl=renderer.getContext(),stats=renderer.info
      const active=page==='flight'
      const film=active&&a.system.cabin.windowWater
      return {
        action,page,model:a.model,quality:config.quality,region:a.region.id,
        camera:active?renderer.domElement.dataset.camera:null,zone:walk?.zone,guest:deck.guest,
        globe:active&&renderer.domElement.dataset.globe==='true',orbit:!!world?.orbit,
        rainFilm:active?a.system.instruments.rainFilm:0,
        water:film?Math.max(film.left,film.right):0,
        buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError(),lost:gl.isContextLost(),
        hdr:renderer.extensions.has('EXT_color_buffer_float'),maxSamples:renderer.capabilities.maxSamples,
        externalTarget:!!renderer.getRenderTarget(),targets:[...live.values()],copies,deckPasses,
        ...stats.memory,programs:stats.programs.length,
        ...(options?.auditPrograms?{programIds:stats.programs.map(p=>p.id)}:{}),
        ...(existing?{linked}:{}),
        // The first frame acquired the renderer after the outside scene.
        // Avoid reporting just the final cockpit pass as a full frame.
        ...(device===renderer?{passes:stats.render.frame-start,calls:stats.render.calls,triangles:stats.render.triangles}:{})
      }
    }finally{
      if(device){
        if(existing)device.renderBufferDirect=direct
        deck.draw=station
        device.setRenderTarget=bind
        device.copyFramebufferToTexture=copy
        info.autoReset=reset
      }
    }
  }
}
