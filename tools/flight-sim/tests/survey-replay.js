// Test-only extension to main.js. Count pixel stores at their actual resize
// boundaries without keeping any of the discarded sheets or textures alive.
{
  let run
  function monitorSurvey(){
    const scene=world.ground.parent,canvas=$('scene'),gl=canvas.getContext('webgl2')
    const terrain=world.ground.material.map
    const counters={created:0,released:0,uploads:0,disposed:0,terrainDisposed:0}
    const sheets=new WeakSet(),textures=new WeakSet(),undo=[]
    const proto=HTMLCanvasElement.prototype
    for(const key of ['width','height']){
      const d=Object.getOwnPropertyDescriptor(proto,key)
      Object.defineProperty(proto,key,{...d,set(size){
        d.set.call(this,size)
        if(this.width===1280&&this.height===4096&&!sheets.has(this)){
          sheets.add(this)
          counters.created++
        }else if((!this.width||!this.height)&&sheets.delete(this))counters.released++
      }})
      undo.push(()=>Object.defineProperty(proto,key,d))
    }
    for(const name of ['texImage2D','texSubImage2D']){
      const original=gl[name],own=Object.getOwnPropertyDescriptor(gl,name)
      gl[name]=function(...args){
        if(sheets.has(args.at(-1)))counters.uploads++
        return original.apply(this,args)
      }
      undo.push(()=>{if(own)Object.defineProperty(gl,name,own);else delete gl[name]})
    }
    function retired(){counters.disposed++}
    function terrainRetired(){counters.terrainDisposed++}
    terrain.addEventListener('dispose',terrainRetired)
    undo.push(()=>terrain.removeEventListener('dispose',terrainRetired))
    // Capture the same renderer used by the application on its first pass.
    const before=scene.onBeforeRender
    let device,reference
    scene.onBeforeRender=function(renderer,...args){
      device=renderer
      scene.onBeforeRender=before
      return before.call(this,renderer,...args)
    }
    undo.push(()=>{scene.onBeforeRender=before})
    function stats(){
      if(!device)return
      const info=device.info
      let sheet=null
      scene.traverse(obj=>{
        const map=obj.material?.map
        if(!map?.isCanvasTexture||!sheets.has(map.image))return
        sheet={id:map.id,visible:obj.visible&&obj.parent.visible}
        if(!textures.has(map)){
          textures.add(map)
          map.addEventListener('dispose',retired)
        }
      })
      const ground=world?.ground.material
      return {model:a.model,region:a.region.id,weather:config.weather,time:a.time,turn:walk?.turn?.seconds,
        camera:canvas.dataset.camera,paused,survey:survey.active,sheet,blend:ground?.userData.atlasMix?.value,
        stands:scene.userData.standShells?.filter(shell=>shell.visible).length,
        map:ground?.map?.id,...counters,...info.memory,programs:info.programs.length,frame:info.render.frame,
        error:gl.getError(),lost:gl.isContextLost()}
    }
    // Same oblique pose on both cameras. Pan across the far side of the
    // runway to take the whole apron out of the frustum at constant height.
    const side=a.region.id==='hk'?-1:1,dip=1.21,y=682,range=(y-7)/Math.sin(dip)
    const local={x:side*408,y,s:447-range*Math.cos(dip),range,dip,yaw:0,mix:0}
    const away={...local,x:-side*960}
    function draw(name){
      if(paused){pause(false);cancelAnimationFrame(frameID)}
      const service=name==='tug'||name==='return'
      const mode=service?'walk':name==='external'?'external':'world'
      if(survey.active!==(mode==='world'))toggleWorld()
      app.classList.add('clean')
      const pose=service?null:name==='away'||name==='pan'?away:local
      const start=performance.now()
      render.frame(a,mode,false,false,false,walk,pose)
      const sent=performance.now()
      // A strip spanning taxiway, terminal and roads also synchronises the
      // WebGL back buffer. Report submission and readback-inclusive times.
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,strip=new Uint8Array(w*32*4)
      gl.readPixels(0,(h>>1)-16,w,32,gl.RGBA,gl.UNSIGNED_BYTE,strip)
      const end=performance.now()
      if(name==='local')reference=strip
      let error,contrast
      if(mode==='world'&&pose===local&&reference){
        let sum=0,min=765,max=0
        for(let i=0;i<strip.length;i+=4){
          const light=strip[i]+strip[i+1]+strip[i+2]
          min=Math.min(min,light)
          max=Math.max(max,light)
          for(let k=i;k<i+3;k++)sum+=Math.abs(strip[k]-reference[k])
        }
        error=+(sum/(w*32*3)).toFixed(4)
        contrast=Math.round((max-min)/3)
      }
      return {...stats(),pose,buffer:[w,h],submitMs:+(sent-start).toFixed(2),readbackMs:+(end-start).toFixed(2),
        lastPassCalls:device.info.render.calls,stripMeanError:error,stripContrast:contrast}
    }
    return {draw,stats,restore(){for(const restore of undo)restore()}}
  }
  window.surveyReplay=async(name,phone)=>{
    if(name==='finish'){
      try{window.showHome();return run?.stats()}
      finally{run?.restore();run=null}
    }
    if(name==='tug'){
      Object.assign(config,{route:false,quality:1,view:'external',lesson:'manual',wind:0,crosswind:0,gust:0,shear:0})
      await window.boardingScene(phone?'a380':'b748',phone?'circuitJP':'circuit',phone?'night':'day',phone)
      run=monitorSurvey()
      $('ownTurn').click()
      for(let i=0;i<6;i++)$('turnView').click()
      if(walk.turn?.angle!==6)throw Error('Cannot inspect the operating tug')
      for(let i=0;i<29*120;i++){
        walkStep(walk,a,input.walk(),1/120,world.barriers)
        cabinStep(a,1/120)
      }
    }
    if(name==='pause'){
      // Exercise survey.leave() without another render, even at low FPS.
      pause(true)
      return run.stats()
    }
    if(name==='idle')return run.stats()
    return run.draw(name)
  }
}
