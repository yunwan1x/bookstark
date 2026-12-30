import * as T from 'three'
import {cityMaps} from './city-assets.js'
import {daylight} from './daylight.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clamp,local,tyres,cars} from '../model/vehicle.js'
import {buildStage,adjustGlass,background} from './stage.js'
import {garageSection,inspectionFov} from './section.js'
import {garageEnvelope} from './orbit.js'
import {lighting} from './shading.js'
import {viewOf} from './cameras.js'
import {reflection,closeupTarget} from './reflection.js'
import {overheadLayer} from './overhead.js'
import {boundedRender,glassInFrame,unchangedVehicle} from './prune.js'
import {glassOptions,mirrors,reflectedGoal,lensPoint,goalRay,aperture} from '../model/optics.js'
const V=T.Vector3
export async function assets(url,course={},previous) {
  const loader=new GLTFLoader(),textures=new T.TextureLoader()
  const models=previous?.models||await Promise.all(['vehicles','garage'].map(async k=>{
    const resp=await fetch(url(k+'.glb'))
    if(!resp.ok)throw Error('未找到 '+k+'.glb')
    return (await loader.parseAsync(await resp.arrayBuffer(),'')).scene
  }))
  const names=['probe','ground','Floor','Concrete','Wall','hatch','door','upper','boot']
  const maps=previous?.maps||{},missing=[]
  if(course.outdoor)names.push('asphalt','paving','bed','spray','sky',...(course.outdoor.maps||['shop','apt','estate']))
  await Promise.all(names.map(async k=>{
    if(maps[k]&&!previous?.missing.includes(k))return
    let t
    const field=k==='hatch'||k==='door'||k==='upper'||k==='boot'
    try{
      const path=url(cityMaps[k]||k+(field?'.png':'.jpg'))
      // The installed offline reader supplies files through window.fetch.
      // A plain Image.src request would silently bypass that file cache.
      if(path.startsWith('blob:'))t=await textures.loadAsync(path)
      else{
        const response=await fetch(path)
        if(!response.ok)throw Error('未找到材质 '+k)
        const local=URL.createObjectURL(await response.blob())
        try{t=await textures.loadAsync(local)}finally{URL.revokeObjectURL(local)}
      }
    }
    catch{
      missing.push(k)
      if(field)return
      const rgb=k==='probe'?[84,93,101]:k==='ground'?[151,153,156]:[133,133,133]
      t=new T.DataTexture(new Uint8Array([...rgb,255]),1,1)
      t.needsUpdate=true
    }
    t.wrapS=t.wrapT=field?T.ClampToEdgeWrapping:T.RepeatWrapping;t.anisotropy=4
    // The upper skin uses two matched fixed-resolution data pages.
    if(k==='upper'||k==='boot'){t.generateMipmaps=false;t.minFilter=T.LinearFilter;t.anisotropy=1}
    maps[k]=t
  }))
  return {models,maps,missing}
}
export function createView(canvas,assets,course,options={}){
  options=glassOptions(course,options)
  const stage=buildStage(...assets.models,course,options)
  const scene=new T.Scene()
  scene.background=new T.Color(0x8b929a)
  scene.add(stage.root)
  const section=(course.id==='bay'||course.indoor)?garageSection(stage):null
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false,preserveDrawingBuffer:true})
  renderer.autoClear=false
  const sun=course.outdoor?daylight(renderer,scene,stage,assets.maps):null
  const light=lighting(stage,assets.maps,course.car,sun)
  const gl=renderer.getContext()
  let fence=null,dirty=false
  const recent=[]
  const render=boundedRender(renderer,scene,stage)
  const overhead=overheadLayer(renderer,scene,stage,light,render,course.car)
  function busy(){
    if(!fence)return false
    const status=gl.clientWaitSync(fence,0,0)
    if(status===gl.TIMEOUT_EXPIRED)return true
    gl.deleteSync(fence);fence=null
    return false
  }
  function submitted(){
    if(!dirty)return
    dirty=false
    if(fence)gl.deleteSync(fence)
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
  }
  const perspectives=new Map()
  const closeup=closeupTarget(renderer)
  const glass=Object.fromEntries(mirrors.map(k=>[k,reflection(renderer,stage,k,options,render,closeup)]))
  const caster=new T.Raycaster()
  function obstructed(from,to){
    const delta=to.clone().sub(from),d=delta.length()
    caster.set(from,delta.normalize())
    caster.near=.006;caster.far=d-.006
    const hits=[]
    stage.root.traverseVisible(obj=>{
      if(!obj.isMesh||obj.material.transparent||hits.length)return
      if(obj.material.name==='Floor'||obj.material.name==='PaintLine')return
      obj.raycast(caster,hits)
    })
    return hits.length>0
  }
  const surroundings=()=>course.surroundings?.(course.frames[0])??background(course)
  const envelope=()=>course.id==='bay'||course.indoor||course.outdoor?garageEnvelope(course,surroundings()):null
  let room=envelope()
  const vp=new T.Matrix4()
  const externalEye=new V(),toEye=new V(),fromWorld=new T.Matrix4()
  function size(w,h,ratio){
    const x=Math.max(2,Math.round(w*ratio)),y=Math.max(2,Math.round(h*ratio))
    if(x!==canvas.width||y!==canvas.height){
      recent.length=0
      renderer.setSize(x,y,false)
    }
  }
  function draw(f,key,opt={},viewIndex=0,parts=1){
    // preserveDrawingBuffer keeps a paused frame. Changing a caption,
    // showing a hint or opening a panel need not rerender a million faces.
    // Never reuse pixels across a different viewport split, pose or camera.
    if(recent.length!==parts){recent.length=0;recent.length=parts}
    const id=JSON.stringify([key,opt])
    const cached=recent[viewIndex]
    if(cached&&cached.f===f&&cached.id===id)return cached.ctx
    const model=cars[f.model]||course.car
    const shot=viewOf(f,opt.sideProfile?'side':key,opt,room)
    // Include the director's camera in the equality test. In particular
    // the opening dolly and a head turn keep moving while in park.
    const still=!f.traffic&&typeof course.goal.point!=='function'&&f.speed===0
    const signature=still?JSON.stringify(shot):null
    if(still&&cached?.signature===signature&&cached.id===id&&unchangedVehicle(f,cached.f))return cached.ctx
    dirty=true
    if(section)section.visible=!!shot.cut&&(shot.key==='orbit'||shot.key==='top'&&parts>1&&course.indoor)
    if(opt.solo&&shot.orthographic&&!shot.axleSide){
      const detail=opt.detail
      const [x,,z]=detail?detail.from.map((p,i)=>(p+detail.to[i])*.5):local(f,0,(model.rear-model.wb-model.front)/2)
      const span=detail?clamp(Math.abs(detail.d)*1.2+(detail.id.startsWith('mirror.')?.54:1.48),.54,course.traffic?112:13.7):7.86
      const middle=detail||course.outdoor?z:clamp(z,-11.16+span/2,5.62-span/2)
      shot.orthographic=span
      shot.pos.set(x,17,middle);shot.at.set(x,0,middle)
    }
    const detail=opt.detail
    if(detail?.wheel!=null&&detail.d<.6&&detail.id==='edge'){
      // Show the 145 mm kerb top against the swept shoulder section.
      const mid=new V(...detail.from).lerp(new V(...detail.to),.5)
      const dir=mid.z>f.z?1:-1
      shot.at.copy(mid)
      const side=course.outdoor?.corner?new V(.105,.582,-.868):new V(.252,.44,.79*dir)
      shot.pos.copy(mid).add(side.multiplyScalar(1+detail.d))
      shot.orthographic=0;shot.up=[0,1,0];shot.fov=43
      shot.treadDetail=true
    }else if(detail?.wheel!=null&&detail.d<.6&&detail.id.startsWith('stop.')){
      // Aim at the actual shoulder and bevel. Remove the overhanging body
      // in this cutaway so neither the rim nor the bumper hides the gap.
      const wheel=tyres(f,course.car)[detail.wheel]
      const target=new V(...detail.from).lerp(new V(...detail.to),.5)
      const side=target.x<wheel[0]?-1:1
      const zoom=1+detail.d*1.4
      shot.at.copy(target);shot.at.y+=.076
      shot.pos.copy(target).add(new V(side*.371,.228,.466).multiplyScalar(zoom))
      shot.orthographic=0;shot.up=[0,1,0];shot.fov=43
      shot.treadDetail=true
    }
    const W=canvas.width,H=canvas.height
    const left=Math.round(viewIndex*W/parts),right=Math.round((viewIndex+1)*W/parts)
    const a=(right-left)/H
    if(shot.axleSide&&parts===1){
      // Show more of the rear door when there is room. Do not change
      // the projection scale or shift a three-way measurement.
      const move=.465
      for(const v of [shot.pos,shot.at]){
        v.x+=move*Math.sin(f.yaw);v.z-=move*Math.cos(f.yaw)
      }
    }
    const cacheKey=shot.key+'_'+viewIndex+(shot.treadDetail?'_low':'')
    if(!perspectives.has(cacheKey))perspectives.set(cacheKey,shot.orthographic?new T.OrthographicCamera():new T.PerspectiveCamera())
    const camera=perspectives.get(cacheKey)
    if(shot.orthographic){
      const span=shot.axleSide?Math.max(shot.orthographic,(parts>1?2.865:shot.fitWidth)/a):opt.solo?shot.orthographic:Math.max(opt.follow?0:shot.orthographic,parts>1?opt.extentZ||0:0,parts>1?(opt.width||8.3)/a:(shot.fitWidth||17.7)/a)
      if(parts>1&&!shot.axleSide&&opt.centerZ!=null){
        shot.pos.z=shot.at.z=course.indoor?(span>16.76?-2.77:clamp(opt.centerZ,-11.15+span/2,5.61-span/2)):opt.centerZ
      }
      else if(parts>1&&!shot.preserveZ)shot.pos.z=shot.at.z=5.51-span/2
      camera.left=-span*a/2;camera.right=-camera.left
      camera.top=span/2;camera.bottom=-camera.top
    }else{
      camera.fov=section?.visible?inspectionFov(shot):shot.fov;camera.aspect=a
    }
    // A 14 mm near plane on a long lens left too few depth values for
    // the 2 mm painted bands of distant columns. Reserve lens clearance
    // on exterior shots and keep the close-up projection separate.
    // A longitudinal section excludes the near-side retaining wall, its
    // landscaping and the cut face. Keep the whole car behind the plane.
    camera.near=shot.profile?shot.pos.x<0?Math.max(.08,-shot.pos.x-2.39):.08:
      shot.orthographic?.014:shot.treadDetail?.023:shot.key==='wheel'?.154:shot.inside?.095:
      ['front','intro','end'].includes(shot.key)?.24:.078
    camera.far=sun?180:section?.visible?90:65;camera.position.copy(shot.pos)
    camera.up.set(...(shot.up||[0,1,0]));if(parts>1&&!shot.axleSide){
      const centerX=opt.centerX??Math.max(1.83,5.87-.64*f.s)
      camera.position.x=centerX
      camera.lookAt(new V(centerX,0,shot.at.z))
    }else camera.lookAt(shot.at)
    camera.updateProjectionMatrix()
    // Flip the displayed image only. Negating the projection matrix
    // would reverse face winding and incorrectly cull the road surface.
    canvas.style.transform=shot.flipped?'scaleX(-1)':''
    camera.updateMatrixWorld()
    stage.setFrame(f)
    sun?.update(f)
    stage.ceiling.visible=!shot.cut&&!shot.profile&&!(course.outdoor?.grade&&shot.key==='orbit')
    if(stage.sectionPanels)for(const mesh of stage.sectionPanels)mesh.visible=!shot.profile
    if(stage.gradeCut)stage.gradeCut.visible=!!shot.profile
    if(stage.crown)stage.crown.visible=shot.key==='top'
    sun?.setOverhead(shot.key==='top')
    light.update(f,!!opt.cutaway,shot.treadDetail?'macro':shot.inside)
    renderer.setViewport(left,0,right-left,H)
    renderer.setScissor(left,0,right-left,H)
    renderer.setScissorTest(true)
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const cabin=!shot.glass&&['driver','wheel','shoulder'].includes(shot.key)
    const exterior=!shot.inside&&!shot.orthographic&&!shot.treadDetail&&!stage.alternate?.visible&&
      !shot.flipped&&parts===1
    if(exterior)externalEye.copy(camera.position).applyMatrix4(fromWorld.copy(stage.hero.matrixWorld).invert())
    for(const id of mirrors){
      const mirror=glass[id],surface=mirror.surface
      const outside=exterior&&id!=='center'&&glassInFrame(surface,vp)&&
        toEye.subVectors(externalEye,mirror.g.center).normalize().dot(mirror.g.n)>.02
      const on=outside||shot.glass===id||cabin&&glassInFrame(surface,vp)
      if(on){
        mirror.draw(!!shot.glass,outside?externalEye:null)
        renderer.setViewport(left,0,right-left,H)
        renderer.setScissor(left,0,right-left,H)
        renderer.setScissorTest(true)
      }
      surface.visible=on
    }
    const hidden=[]
    if(shot.treadDetail||['inside','innerFront'].includes(detail?.id)&&detail.wheel!=null)for(const o of stage.hero.children){
      if(!o.visible||o.name==='Upright'+detail.wheel)continue
      o.visible=false;hidden.push(o)
    }
    if(shot.axleSide&&stage.slices){
      // Keep lighting from the full site, then show a solid section
      // through just this bay. It must never appear in a reflection.
      for(const o of [stage.park,stage.far,...stage.garage.children]){
        if(o.visible){o.visible=false;hidden.push(o)}
      }
      for(const o of stage.slices)o.visible=true
    }
    renderer.clear()
    const cachedRoom=(course.id==='bay'||course.indoor)&&shot.key==='top'&&!detail&&overhead.render(camera,f,opt)
    try{if(!cachedRoom)render(camera)}finally{
      if(shot.axleSide&&stage.slices)for(const o of stage.slices)o.visible=false
      for(const o of hidden)o.visible=true
    }
    const project=pos=>{
      const p=(pos.isVector3?pos.clone():new V(...pos)).project(camera)
      return {x:((shot.flipped?-p.x:p.x)+1)*.5,y:(1-p.y)*.5,visible:Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&Math.abs(p.z)<=1}
    }
    let mark=null,canPick=()=>false
    const objective=course.goal
    const target=new V(...(typeof objective.point==='function'?objective.point(f):objective.point))
    if(shot.glass){
      const hit=reflectedGoal(course,f,glass[shot.glass].g)
      if(hit){
        mark=project(hit.world)
        // Only the visible surface of the physical mirror accepts taps.
        const surface=glass[shot.glass].surface
        const g=glass[shot.glass].g
        canPick=(x,y)=>{
          caster.near=.006;caster.far=10
          caster.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera)
          const sample=caster.intersectObject(surface,false)[0]?.uv
          if(!sample||!aperture(g,sample.x,1-sample.y))return false
          const {p,ray}=lensPoint(g,sample.x,1-sample.y)
          if(!g.clear(p,ray))return false
          return goalRay(course,f,p,ray)
        }
      }
    }else if(!shot.inside){
      mark=project(target)
      // A plan label describes the horizontal projection explicitly.
      // A vertical stripe is edge-on from above, unlike a floor marking.
      if(opt.locate&&mark.visible&&!(objective.planLabel&&shot.key==='top')){
        const start=shot.orthographic?new V(target.x,shot.pos.y,target.z):shot.pos
        if(obstructed(start,target))mark.visible=false
      }
    }
    const ctx={camera,cachedRoom,shot,project,mark,canPick,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls}
    recent[viewIndex]={id,f,ctx,signature}
    return ctx
  }
  function configure(next,config={}){
    // The optical adjustments do not replace the car or the WebGL context.
    recent.length=0
    course=next
    room=envelope()
    sun?.invalidate()
    for(const side of mirrors){
      const lens=glass[side]
      lens.configure(glassOptions(course,config))
      adjustGlass(stage.mounts[side],side,lens.g.orientation)
    }
  }
  return {draw,size,canvas,stage,busy,submitted,configure,lens:k=>glass[k].g,dispose(retire=false){
    if(fence)gl.deleteSync(fence)
    overhead.dispose();closeup.dispose();light.dispose();sun?.dispose();for(const v of Object.values(glass))v.dispose()
    if(!gl.isContextLost()){
      renderer.resetState()
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
    }
    renderer.dispose()
    if(retire&&!gl.isContextLost())renderer.forceContextLoss()
  }}
}
