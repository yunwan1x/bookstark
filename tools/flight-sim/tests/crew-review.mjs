import assert from 'node:assert/strict'

// Appended to main.js and replay.js by review.mjs. No dependency on either
// version of the crew code, so the baseline runs from SIM_ROOT unchanged.
export const crewReplay=`
{
  let run
  const V=InspectionVector
  function watchTarget(target,events){
    const tex=target.texture.id
    if(events.created.includes(tex))return
    events.created.push(tex)
    function release({target:disposed}){
      events.released.push(disposed.texture.id)
      disposed.removeEventListener('dispose',release)
    }
    target.addEventListener('dispose',release)
  }
  function memory(){
    const {device,events}=run
    return {...device.info.memory,programs:device.info.programs.length,
      created:events.created.slice(),released:events.released.slice(),
      live:events.created.filter(id=>!events.released.includes(id))}
  }
  async function launch({model,weather,quality}){
    window.showHome()
    window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
    Object.assign(config,{quality,route:false,view:'cockpit',lesson:'manual',direct:false,
      wind:0,crosswind:0,gust:0,shear:0,crossShear:0,isaOffset:0,qnh:1013})
    await window.setup('takeoff',false,false,weather)
    const draw=deck.draw
    let device
    deck.draw=function(renderer,...args){
      device=renderer
      return draw.call(this,renderer,...args)
    }
    try{await window.review('seat-pilot','clean')}finally{deck.draw=draw}
    if(!device)throw Error('Missing player renderer')
    let scene=world.ground
    while(scene.parent)scene=scene.parent
    let glass
    scene.traverse(o=>{if(o.geometry?.attributes?.wiperPlane)glass=o})
    if(!glass)scene.traverse(o=>{
      if(o.material?.customProgramCacheKey?.().startsWith('exterior-windshield-'))glass=o
    })
    run={device,glass,flight:a,events:{created:[],released:[]}}
  }
  function pose({eye,target}){
    const attitude=new InspectionRotation(a.pitch,-a.yaw,-a.bank,'YXZ')
    const origin=new V(...eye).applyEuler(attitude)
    const d=new V(...target).applyEuler(attitude).sub(origin)
    return {x:a.x+origin.x,s:a.s-origin.z,y:gearPose(a).height+origin.y,
      dip:-Math.atan2(d.y,Math.hypot(d.x,d.z)),yaw:Math.atan2(d.x,-d.z),range:d.length(),mix:0}
  }
  function framing(camera,glass,side){
    if(!camera||!glass)return null
    const p=glass.geometry.attributes.position,v=new V()
    let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,rear=-Infinity
    for(let i=0;i<p.count;i++){
      if(side&&side*p.getX(i)<0)continue
      rear=Math.max(rear,p.getZ(i))
      v.fromBufferAttribute(p,i).applyMatrix4(glass.matrixWorld).project(camera)
      l=Math.min(l,v.x);r=Math.max(r,v.x)
      b=Math.min(b,v.y);t=Math.max(t,v.y)
    }
    return {ndc:[l,r,b,t],rear}
  }
  function actors(scene){
    const group=scene.getObjectByName('Flight crew')
    if(!group?.visible)return []
    return group.children.filter(o=>o.isSkinnedMesh).map(body=>{
      const elbow=body.skeleton.getBoneByName('Elbow1')
      // Bind-space left palm centre from the uniform mesh, in metres.
      const hand=new V(.0094,-.2986,.0987).applyMatrix4(elbow.matrixWorld)
      const mount=body.getObjectByName('Crew head')
      const eye=new V(0,body.position.x<0?1.75:1.756,.1).applyMatrix4(mount.matrixWorld)
      return {x:body.position.x,hand:hand.toArray(),eye:eye.toArray()}
    }).sort((a,b)=>a.x-b.x)
  }
  function pixels(gl,reference){
    // Main framebuffer, not the offscreen portraits. Hold the same band
    // around the two front panes for lighting and empty-seat comparisons.
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    const width=Math.min(w,Math.round(.59*h)),height=Math.round(.177*h)
    const data=new Uint8Array(4*width*height)
    gl.readPixels(Math.floor((w-width)/2),Math.floor((h-height)/2),width,height,gl.RGBA,gl.UNSIGNED_BYTE,data)
    let sum=0,diff=0
    if(reference)run.first=data
    for(let i=0;i<data.length;i+=4)for(let c=0;c<3;c++){
      sum+=data[i+c]
      diff+=Math.abs(data[i+c]-run.first[i+c])
    }
    return {luma:sum/(3*width*height),difference:diff/(3*width*height)}
  }
  function sample({camera,side=0,top=0,cut=false,empty=false,turn=false,ticks=0,reference=false}){
    if(a!==run.flight)throw Error('The inspection switched aircraft')
    for(let i=0;i<ticks&&!a.ended;i++)
      step(a,turn?{turn:.56,pull:.31,brake:true}:{brake:true},world.surface)
    if(empty&&!secureAircraft(a))throw Error('Aircraft not parked')
    // Ground-walk occupancy fixture. Use the live walk state and actual
    // ground-service shutdown, without loading a terminal behind the lens.
    const visitor=empty?walkState(a,'apron'):null
    const s=a.system,d=s.instruments
    reviewMovePanel(a,'dome',Math.round((top-d.dome)*20))
    if(cut&&s.bus)for(const intent of ['gen','battery'])command(a,intent)
    const {device,glass}=run,draw=device.render,gl=device.getContext()
    let pass=null,main,passes=0
    device.render=function(scene,eye,...args){
      const target=this.getRenderTarget()
      const result=draw.call(this,scene,eye,...args)
      if(!target&&scene.userData.sky)main=eye
      if(target?.texture.name==='Flight crew through windshield'){
        watchTarget(target,run.events)
        passes++
        pass={id:target.texture.id,size:[target.width,target.height],actors:actors(scene),
          calls:this.info.render.calls,triangles:this.info.render.triangles}
      }
      return result
    }
    const start=performance.now()
    try{render.frame(a,'external',false,false,false,visitor,pose(camera))}
    finally{device.render=draw}
    const submitMs=Math.round(performance.now()-start)
    const u=glass&&device.properties.get(glass.material).uniforms
    return {model:a.model,weather:a.conditions.weather,time:a.time,ended:a.ended,camera,
      bus:s.bus,dome:d.dome,roll:s.yokeX,pitch:s.yokeY,visitor:visitor?.zone??null,
      pass,passes,mix:u?.crewMix?.value??0,bound:u?.crewImage?.value?.id??null,
      visible:framing(main,glass,side),...pixels(gl,reference),memory:memory(),
      submitMs,readbackMs:Math.round(performance.now()-start),targetReset:!device.getRenderTarget(),
      lost:gl.isContextLost(),error:gl.getError()}
  }
  window.crewProbe=async(action,options)=>{
    if(action==='start')return launch(options)
    if(action==='frame')return sample(options)
    window.showHome()
    const final=run?memory():null
    run=null
    if(action==='finish'){
      for(const k of Object.keys(config))if(!Object.hasOwn(options.config,k))delete config[k]
      window.weatherDefaults(options)
      summary()
    }
    return final
  }
}
`

export async function crewReview(page,id,records,snap,viewport){
  assert.match(id,/^crew-front(-380)?$/)
  const wide=id.endsWith('-380'),model=wide?'a380':'b748'
  const strict=process.env.CHECK_CREW==='1'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const probe=(action,options)=>page.evaluate(args=>window.crewProbe(...args),[action,options])
  const y=wide?1.665:3.345,z=wide?-33.36:-33.55
  const front={eye:[0,y+.077,z-3.99],target:[0,y-.05,z]}
  // The rear jamb is further aft on the A380. Aim between the front
  // screen and the last post rather than centring the wiper pivot.
  const quarter=side=>({eye:[side*(wide?5.76:5.3),y+.116,-34.68],target:[side*1.05,y-.052,-32.88]})
  const far={eye:[56,52,-615],target:front.target}
  const shift=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
  try{
    await page.setViewportSize(viewport)
    for(const weather of ['day','night']){
      const quality=wide&&weather==='night'?.75:1
      await probe('start',{model,weather,quality})
      const sample=async(name,camera,opts={},capture=true)=>{
        const key=id+'-'+weather+'-'+name
        const row=records[key]=await probe('frame',{camera,...opts})
        if(capture)await snap(key)
        assert.equal(row.model,model)
        assert.equal(row.weather,weather)
        assert.ok(!row.ended&&!row.lost&&row.targetReset&&row.error===0,key)
        if(strict&&capture){
          assert.equal(row.passes,1,key)
          assert.equal(row.pass.id,row.bound,key)
          assert.equal(row.pass.actors.length,opts.empty?0:2,key)
          assert.ok(row.mix>.98&&row.memory.live.length===1,key)
          assert.deepEqual(row.pass.size,quality<1?[256,96]:[512,192])
          assert.ok(row.visible?.ndc.every(n=>Math.abs(n)<.99),key+' cropped '+row.visible?.ndc)
          for(const actor of row.pass.actors)assert.ok(actor.eye[1]>1.37&&actor.eye[1]<1.46,key)
        }
        console.log(key,'faces',row.pass?.actors.length??0,'luma',row.luma.toFixed(2),'targets',row.memory.live)
        return row
      }
      const base=await sample('front',front,{reference:true})
      if(weather==='day'){
        const left=await sample('left',quarter(-1),{side:-1})
        await sample('right',quarter(1),{side:1})
        const turn=await sample('turn',quarter(-1),{side:-1,turn:true,ticks:24})
        assert.ok(turn.roll>.5&&turn.pitch>.28)
        if(strict){
          const [pilot,monitor]=left.pass.actors
          assert.ok(shift(pilot.hand,turn.pass.actors[0].hand)>.007,'pilot did not move the control')
          assert.ok(shift(monitor.hand,turn.pass.actors[1].hand)<.005,'both pilots moved the control')
        }
        // Keep far-range probes out of the screenshot set. Baselines
        // without the pass do not need the extra eight seconds of physics.
        if(base.pass){
          const hold=await sample('far',far,{},false)
          const cold=await sample('expired',far,{ticks:990},false)
          if(strict){
            assert.equal(hold.passes+cold.passes,0)
            assert.equal(hold.mix+cold.mix,0)
            assert.ok(cold.time-hold.time>8)
            assert.deepEqual(hold.memory.live,[base.pass.id])
            assert.deepEqual(cold.memory.live,[])
            assert.deepEqual(cold.memory.released,[base.pass.id])
            assert.equal(cold.bound,null)
          }
        }
        const empty=await sample('empty',front,{empty:true})
        if(strict){
          assert.ok(empty.visitor&&empty.difference>.1)
          assert.notEqual(empty.pass.id,base.pass.id)
          assert.ok(empty.pass.calls<base.pass.calls)
        }
      }else{
        const on=await sample('dome',front,{top:1})
        const dark=await sample('cut',front,{top:1,cut:true})
        assert.ok(on.bus&&!dark.bus&&on.dome===1&&dark.dome===1)
        assert.equal(on.time,dark.time)
        if(strict)assert.ok(on.luma>base.luma+.1&&on.luma>dark.luma+.1)
      }
      const result=records[id+'-'+weather+'-home']=await probe('home')
      if(strict){
        assert.deepEqual(result.live,[])
        assert.equal(result.created.length,weather==='day'?2:1)
        assert.deepEqual(result.created,result.released)
      }
    }
  }finally{
    await probe('finish',prefs)
    await page.setViewportSize(viewport)
  }
}
