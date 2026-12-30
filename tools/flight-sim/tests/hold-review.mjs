import assert from 'node:assert/strict'
import {renderSample} from './weather-review.mjs'

// Appended to the application only by tests/review.mjs. The older loader
// predates cargo-bay.js, so all imports must exist in both source trees.
export const holdReplay=`
import {holdZ as holdStation,loaderPose as holdMotion,secured as holdSecured} from './sim/player-turn.js'
import {Vector3 as HoldPoint,Raycaster as HoldRay,Matrix4 as HoldMatrix} from 'three'
{
  let run
  async function start({model,phone,weather}){
    window.showHome()
    Object.assign(config,{quality:1,route:false,onlineTerrain:false,wind:12,crosswind:6,gust:0,shear:0,crossShear:0})
    await window.boardingScene(model,phone?'circuitJP':'circuit',weather,phone)
    $('ownTurn').click()
    if(!walk?.turn||walk.turn.seconds!==0||!holdSecured(a))throw Error('Player ground service unavailable')
    app.classList.add('clean')
    let scene=world.ground
    while(scene.parent)scene=scene.parent
    if(!scene.isScene)throw Error('Missing player scene')
    run={scene,turn:walk.turn,flight:a,fieldView:window.fieldView}
    // Keep the live walk for service vehicles, lights, rain clock and
    // apron reflections. renderSample uses exactly the same draw path.
    window.fieldView=pose=>render.frame(a,'external',false,false,false,walk,pose)
  }

  // Aircraft-relative metres above the apron, as in turnCamera. Frame
  // the raised leaf from below and above without changing its transform.
  function cameraAt(view){
    const [x,y,z,u,v,w,narrow]={
      door:[8.7,4.52,-1.05,3.68,4.31,0,2.53],
      top:[6.4,9,-1.1,4.52,5.16,0,2.55],
      sill:[5.7,4.2,-4.7,3.33,3.58,0,2.08],
      lift:[10.6,6.7,-7.4,6.5,2.35,0,2.2]
    }[view]
    const canvas=$('scene'),scale=canvas.clientWidth<canvas.clientHeight?narrow:1
    const eye=worldPoint(a,u+(x-u)*scale,holdStation+w+(z-w)*scale),aim=worldPoint(a,u,holdStation+w)
    const dx=aim.x-eye.x,dz=aim.z-eye.z,h=(y-v)*scale,range=Math.hypot(dx,dz,h)
    return {x:eye.x,y:v+h,s:-eye.z,range,dip:Math.asin(h/range),yaw:Math.atan2(dx,-dz),mix:0}
  }

  // Measure the loaded livery against the player's actual loft instead
  // of evaluating the same atlas formula as the production door.
  function registration(hull,skin,hinge){
    const {position,uv}=skin.geometry.attributes,image=hull.material.map.image
    if(!skin.material.map||!uv)return null
    const ray=new HoldRay(),p=new HoldPoint()
    ray.ray.direction.set(-1,0,0).transformDirection(hull.matrixWorld)
    let texels=0,mm=0,samples=0
    for(let i=0;i<position.count;i+=4){
      for(const j of [i,i+2]){
        p.fromBufferAttribute(position,j)
        p.x+=hinge.position.x
        p.y+=hinge.position.y-5.5
        p.z+=holdStation
        ray.ray.origin.set(7,p.y,p.z).applyMatrix4(hull.matrixWorld)
        const hit=ray.intersectObject(hull,false)[0]
        if(!hit?.uv)throw Error('Cargo panel edge missed the player hull')
        mm=Math.max(mm,p.applyMatrix4(hull.matrixWorld).distanceTo(hit.point)*1000)
        texels=Math.max(texels,Math.hypot((uv.getX(j)-hit.uv.x)*image.width,(uv.getY(j)-hit.uv.y)*image.height))
        samples++
      }
    }
    return {samples,mm,texels}
  }

  function findRig(scene){
    const bay=scene.getObjectByName('Lower deck forward cargo bay')
    // The player windshield and the 4096×512 atlas belong to the same
    // welded nose group in both versions, even on a busy apron.
    const body=scene.getObjectByName('Exterior windshield wipers')?.parent
    const hull=body?.children.find(o=>{
      const map=o.material?.map
      return map?.isCanvasTexture&&map.image.width===4096&&map.image.height===512
    })
    let hinge=bay?.getObjectByName('Forward cargo door')
    if(!bay)scene.traverseVisible(o=>{
      // v119 has an unnamed hinge and a plain double-sided cover.
      if(o.isGroup&&o.position.z===holdStation&&o.children.length===5)
        hinge=o.children.find(g=>g.isGroup&&g.position.y===4.85)??hinge
    })
    if(!hull||!hinge)throw Error('Missing live player hull or forward cargo hinge')
    const root=(bay??hinge).parent
    const skin=bay?hinge.getObjectByName('Cargo door outer skin'):hinge.children[0]
    const deck=bay?root.getObjectByName('Cargo loader platform'):root.children[0].children[0]
    const cargo=bay?root.getObjectByName('Forward hold AKE'):root.children[2]
    const nose=root.getObjectByName('Loader hinged nose')
    const roller=deck.getObjectByName('Cargo transfer rollers')
    const train=root.children[1].getObjectByName('Cargo transfer rollers')
    return {bay,hinge,skin,hull,deck,cargo,nose,roller,train,registration:registration(hull,skin,hinge)}
  }

  function contact(cargo,rollers){
    if(!rollers)return null
    const m=new HoldMatrix()
    rollers.getMatrixAt(0,m)
    m.premultiply(rollers.matrixWorld)
    const top=m.elements[13]+new HoldPoint().setFromMatrixScale(m).x*.5
    return (cargo.matrixWorld.elements[13]-top)*1000
  }
  function observe(seconds,view){
    if(a!==run.flight||walk.turn!==run.turn||!holdSecured(a))throw Error('Lost active parked aircraft')
    const ticks=Math.round((seconds-walk.turn.seconds)*120)
    if(ticks<0)throw Error('Hold replay must run forward')
    for(let i=0;i<ticks;i++){
      walkStep(walk,a,{},1/120,world.barriers)
      cabinStep(a,1/120)
    }
    const pose=cameraAt(view),{scene}=run,after=scene.onAfterRender
    let device,eye,calls
    scene.onAfterRender=function(renderer,root,camera){
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera){device=renderer;eye=camera}
      return after.call(this,renderer,root,camera)
    }
    try{calls=window.countDraws(false,['world',pose])}
    finally{scene.onAfterRender=after}
    if(!device)throw Error('No main camera draw')
    run.rig??=findRig(scene)
    const {bay,hinge,skin,hull,deck,cargo,nose,roller,train,registration}=run.rig
    const mat=skin.material,body=hull.material,gl=device.getContext()
    const panel=device.properties.get(mat).uniforms,coat=device.properties.get(body).uniforms
    const visible=(bay??hinge).visible
    const loadCentre=new HoldPoint(0,.8,0).applyMatrix4(cargo.matrixWorld).project(eye)
    const ndc=new HoldPoint(),bounds=[1,1,-1,-1]
    const positions=skin.geometry.attributes.position
    if(visible)for(let i=0;i<positions.count;i++){
      ndc.fromBufferAttribute(positions,i).applyMatrix4(skin.matrixWorld).project(eye)
      bounds[0]=Math.min(bounds[0],ndc.x)
      bounds[1]=Math.min(bounds[1],ndc.y)
      bounds[2]=Math.max(bounds[2],ndc.x)
      bounds[3]=Math.max(bounds[3],ndc.y)
    }
    return {model:a.model,livery:a.livery.id,region:a.region.id,stand:a.ground.stand,weather:a.conditions.weather,
      wet:!!a.wet,view,pose,fov:eye.fov,eye:eye.position.toArray(),ticks,seconds:walk.turn.seconds,
      motion:holdMotion(walk.turn),modern:!!bay,visible,bounds:visible?bounds:null,hinge:hinge.rotation.z,
      cutout:coat?.holdOpen?.value??null,leafCutout:panel?.holdOpen?.value??null,registration,
      finish:{mapped:!!body.map&&mat.map===body.map,bump:!!body.bumpMap&&mat.bumpMap===body.bumpMap,
        colour:mat.color.equals(body.color),clearcoat:mat.clearcoat??0,roughness:mat.roughness,
        grain:!!panel?.grainMap&&panel.grainMap.value===coat?.grainMap?.value,
        wet:!!panel?.wetLoad&&panel.wetLoad===coat?.wetLoad,station:panel?.panelStation?.value.toArray()??null},
      cargo:cargo.position.toArray(),cargoVisible:cargo.visible,cargoNdc:loadCentre.toArray(),
      deck:deck.position.y,bridge:nose?.rotation.z??null,
      deckGapMm:contact(cargo,roller),dollyGapMm:contact(cargo,train),
      calls,memory:{...device.info.memory,programs:device.info.programs.length},error:gl.getError(),lost:gl.isContextLost()}
  }
  window.holdProbe=async(stage,options)=>{
    if(stage==='start')return start(options)
    if(stage==='finish'){
      if(run)window.fieldView=run.fieldView
      run=null
      window.showHome()
      for(const key of Object.keys(config))if(!Object.hasOwn(options.config,key))delete config[key]
      window.weatherDefaults(options)
      summary()
      return
    }
    return observe(stage,options)
  }
}
`

export async function holdReview(page,id,records,snap,viewport){
  const phone=id.includes('380'),model=phone?'a380':'b748',weather=phone?'night':'day'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const probe=(stage,options)=>page.evaluate(args=>window.holdProbe(...args),[stage,options])
  const rows={}
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    await probe('start',{model,weather,phone})
    for(const [t,view='door'] of [[10],[12],[14],[17],[17,'top'],[31,'sill'],[39.5,'lift'],[49,'lift'],[56],[58],[60]]){
      const key=id+'-'+view+'-'+String(t).replace('.','p')
      const row=records[key]=await probe(t,view)
      await snap(key)
      assert.equal(row.model,model)
      assert.equal(row.livery,phone?'chinasouthernairlines':'cola')
      assert.equal(row.region,phone?'tokyo':'hk')
      assert.equal(row.weather,weather)
      assert.equal(row.wet,phone)
      assert.equal(row.error,0)
      assert.ok(!row.lost&&row.calls>0&&Math.abs(row.seconds-t)<1e-7,key)
      assert.equal(row.visible,row.motion.door>.01)
      assert.equal(row.cargoVisible,row.visible||row.motion.cargo>0)
      if(row.modern||row.cutout!==null)
        assert.ok(Number.isFinite(row.cutout)&&Math.abs(row.cutout-row.motion.door)<1e-7,key+' hull opening')
      assert.ok(Math.abs(row.hinge-row.motion.door*(row.modern?(phone?2.405:2.36):2.34))<1e-7,key+' hinge')
      if(view==='door'||view==='top'){
        if(row.bounds)assert.ok(row.bounds.every(v=>Math.abs(v)<1),key+' cropped panel '+row.bounds)
        if(view==='door')rows[t]=row
      }
      if(view==='sill'||view==='lift'){
        assert.ok(row.cargoNdc.every(v=>Math.abs(v)<1),key+' load outside camera')
        assert.ok(Math.abs(row.cargo[1]-row.deck)<1e-5,key+' load elevation')
        if(row.modern){
          assert.ok(Number.isFinite(row.bridge)&&Math.abs(row.bridge-(t===31?0:-Math.PI/2))<1e-7,key+' bridge')
          assert.ok(Number.isFinite(row.deckGapMm)&&Math.abs(row.deckGapMm)<.01,key+' deck contact')
          if(t===49)assert.ok(Number.isFinite(row.dollyGapMm)&&Math.abs(row.dollyGapMm)<.01,key+' dolly contact')
        }
      }
      if(process.env.CHECK_HOLD==='1'&&row.visible){
        const f=row.finish
        assert.ok(row.modern&&f.mapped&&f.bump&&f.colour&&f.grain&&f.clearcoat>0&&f.station,key+' panel finish')
        assert.equal(f.wet,phone&&!!process.env.CHECK_HOLD_WET)
        assert.equal(row.leafCutout,0)
        assert.ok(row.registration.texels<.01&&row.registration.mm<5,key+' panel registration')
      }
      if([14,31,60].includes(t)){
        row.performance=await renderSample(page,false,['world',row.pose])
        console.log(key,row.performance,row.memory)
      }
    }
    for(const [opening,closing] of [[10,60],[12,58],[14,56]]){
      assert.deepEqual(rows[opening].eye,rows[closing].eye)
      assert.ok(Math.abs(rows[opening].hinge-rows[closing].hinge)<1e-7)
    }
  }finally{
    await probe('finish',prefs)
    await page.setViewportSize(viewport)
  }
}
