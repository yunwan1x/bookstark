// Appended after tests/replay.js in the browser review only.
import {localToGeo as visitFix} from './sim/globe.js'
import {flyRoute as visitRoute} from './sim/route.js'
import {taxiAfterLanding as visitTaxi} from './sim/journey.js'
import {hallFloor as visitFloor} from './sim/walk.js'

{
  let run
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  async function launch({model,phone,integrate}){
    window.showHome()
    window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
    Object.assign(config,{route:true,routeStart:'manual',stand:0,onlineTerrain:false,quality:1,view:'cockpit',
      lesson:'manual',direct:false,qnh:1013,isaOffset:0,wind:0,crosswind:0,gust:0,shear:0,crossShear:0})
    await window.setup('circuit',false,phone,'day')
    run={flight:a,route:a.route,world,integrate,released:{},old:new Set()}
    const draw=deck.draw
    deck.draw=function(renderer,...args){
      run.device=renderer
      return draw.call(this,renderer,...args)
    }
    try{await window.review('seat-pilot','clean')}finally{deck.draw=draw}
  }
  async function arrive(){
    if(run.integrate){
      const reason=command(a,'journey')
      if(reason)throw Error(reason)
      // Same clock, airport obstacles and flight recorder as route-replay.js.
      let ticks=0
      while(a.journey.auto&&!a.ended&&a.time<16000){
        step(a,{},world.surface)
        if(++ticks%12000===0)await frame()
      }
      return
    }
    // Endpoint fixture. Skip the airborne physics, retain the actual route
    // object and exercise its airport handoff and parked shutdown commands.
    const stop=scenarios.circuitJP
    Object.assign(a.route,visitFix(stop.region,stop.x,stands[a.ground.stand].s))
    visitRoute(a,0)
    a.h=0
    a.yaw=stop.yaw*Math.PI/180
    visitTaxi(a)
    const reason=command(a,'shutdown')
    if(reason)throw Error(reason)
    sampleSurface(a,world.surface)
  }
  async function change(stage){
    if(stage==='home')return window.showHome()
    if(stage==='hk-cabin'){
      walk.boardTime=72
      placeAt(a,walk,'flightdeck')
      walkInteract()
      await visitSeat('passenger')
      document.querySelector('[data-zone="1"]').click()
      window.simulate(0)
      return frame()
    }
    if(stage==='handoff'){
      await arrive()
      // The original gate passengers should stay seated until disembarking.
      window.simulate(0)
      return frame()
    }
    if(stage==='tokyo-cabin'){
      const {x,z,yaw}=cabinView(a.model,1)
      return window.walkFrame('cabin',0,{first:true,x,z,yaw,facing:yaw,pitch:-.08,boardTime:72})
    }
    if(stage==='repeat')await render.prepareWalk(a)
    else{
      await enterWalk('gate')
      if(walk.turn)leaveTurn()
    }
    app.classList.add('clean')
    // Same eye position at opposite ends of the route.
    const x=-11.75,z=-68.86,yaw=Math.atan2(-14.16-x,z+61.07)
    await window.walkFrame('gate',0,{first:true,x,z,yaw,facing:yaw,pitch:.09,time:2,boardTime:a.ground.afterLanding?72:2})
  }

  // Only numbers and listener counters survive an inspection. Keeping old
  // Object3Ds for comparison would itself pin the departing airport.
  const countDisposal=row=>()=>row.disposed++
  function watch(resources,key){
    const row=run.released[key]={total:resources.size,disposed:0}
    const count=countDisposal(row)
    for(const item of resources)item.addEventListener('dispose',count)
  }
  function observeDeparture(hall,people,riders){
    const glazing=hall.getObjectByName('Concourse laminated glazing')
    const shade=people.getObjectByName('Passenger ambient shade')
    watch(new Set([glazing.geometry,glazing.material,shade.geometry,shade.material]),'exclusive')
    const shapes=new Set(),maps=new Set(),sharedMaps=new Set([shade.material.map])
    const channels=['map','emissiveMap','normalMap','roughnessMap','metalnessMap']
    const materials=new Set()
    for(const root of [hall,people])root.traverse(o=>{
      if(o.isSkinnedMesh)shapes.add(o.geometry)
      if(o.material)for(const k of channels)if(o.material[k])maps.add(o.material[k])
    })
    riders.parent.traverse(o=>{
      if(o.material)for(const k of channels)if(maps.has(o.material[k]))sharedMaps.add(o.material[k])
      if(o.isSkinnedMesh)materials.add(o.material)
    })
    const overlaps=new Set(riders.children.map(o=>o.geometry).filter(g=>shapes.has(g)))
    watch(overlaps,'sharedGeometry')
    watch(sharedMaps,'sharedMaps')
    watch(materials,'cabinMaterials')
  }
  function inspect(stage){
    const {scene,old}=run
    const halls=[],terminals=[],queues=new Set(),waiting=[],mounts=[]
    let riders,stale=0,nodes=0
    scene.traverse(o=>{
      nodes++
      if(old.has(o.id))stale++
      if(o.userData.visit)mounts.push(o)
      if(o.name==='satellite-hall')halls.push(o)
      if(o.name==='Passenger terminal')terminals.push(o)
      if(o.name==='Passenger ambient shade')queues.add(o.parent.parent)
      if(o.name==='seated-travellers')riders=o
      if(o.isGroup&&(o.parent===scene||o.parent?.userData.visit)&&
        Math.abs(o.position.x)===331&&o.position.y===visitFloor)waiting.push(o)
    })
    if(stage==='hk-gate'){
      observeDeparture(halls[0],[...queues][0],riders)
      for(const group of [...mounts,...waiting,halls[0].parent,...queues])
        group.traverse(o=>old.add(o.id))
      stale=old.size
    }
    const visible=o=>!!o&&o.visible&&(!o.parent||visible(o.parent))
    return {nodes,departureNodes:stale,facilities:mounts.map(o=>o.name),
      halls:halls.map(o=>o.id),terminals:terminals.map(o=>o.id),queues:[...queues].map(o=>o.id),
      waiting:waiting.map(o=>o.position.x),activeHalls:halls.filter(visible).length,
      activeQueues:[...queues].filter(visible).length,cabin:visible(riders),riders:riders?.id,
      riderShapes:riders&&[...new Set(riders.children.map(o=>o.geometry.id))],
      riderMaterials:riders?.children.map(o=>o.material.id),resources:run.released}
  }
  window.visitReplay=async(stage,options)=>{
    if(stage==='finish'){
      window.showHome()
      run=null
      // An optional route setting can be absent from the original config.
      for(const key of Object.keys(config))if(!Object.hasOwn(options.config,key))delete config[key]
      window.weatherDefaults(options)
      summary()
      return
    }
    if(stage==='hk-gate')await launch(options)
    const {device}=run,draw=device.render,submit=device.renderBufferDirect,gl=device.getContext()
    const skins=new Set(),seated=new Set()
    let passes=0,sameScene=true
    device.render=function(root,...args){
      if(root.isScene&&root.userData.sky){
        run.scene??=root
        sameScene&&=root===run.scene
        passes++
      }
      return draw.call(this,root,...args)
    }
    device.renderBufferDirect=function(eye,root,geometry,material,object,group){
      if(object?.isSkinnedMesh&&!this.getRenderTarget()){
        skins.add(object.id)
        if(object.parent?.name==='seated-travellers')seated.add(object.id)
      }
      return submit.call(this,eye,root,geometry,material,object,group)
    }
    try{
      await change(stage)
      return {
        stage,mode:run.integrate?'integrated':'stand-fixture',page,view,zone:walk?.zone,guest:deck.guest,
        model:a.model,region:a.region.id,airport:world?.ground?.parent?.name,time:a.time,
        stand:atStand(a),phase:a.journey.phase,landing:!!a.landing,remaining:a.route.remaining,
        sameFlight:a===run.flight&&a.route===run.route,sameWorld:world===run.world,sameScene,passes,
        skinDraws:skins.size,seatedDraws:seated.size,...inspect(stage),
        ...device.info.memory,programs:device.info.programs.length,error:gl.getError(),lost:gl.isContextLost()
      }
    }finally{
      device.render=draw
      device.renderBufferDirect=submit
    }
  }
}
