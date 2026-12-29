import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clamp,local,tyres} from '../model/vehicle.js'
import {buildStage,adjustGlass,background} from './stage.js'
import {garageSection,inspectionFov} from './section.js'
import {garageEnvelope} from './orbit.js'
import {lighting} from './shading.js'
import {viewOf} from './cameras.js'
import {reflection} from './reflection.js'
import {overheadLayer} from './overhead.js'
import {boundedRender} from './prune.js'
import {mirrors,reflectedGoal,lensPoint,occluded,aperture} from '../model/optics.js'
const V=T.Vector3
export async function assets(url) {
  const loader=new GLTFLoader(),textures=new T.TextureLoader()
  const models=await Promise.all(['vehicles','garage'].map(async k=>{
    const resp=await fetch(url(k+'.glb'))
    if(!resp.ok)throw Error('未找到 '+k+'.glb')
    return (await loader.parseAsync(await resp.arrayBuffer(),'')).scene
  }))
  const names=['probe','ground','Floor','Concrete','Wall','hatch','door']
  const maps={},missing=[]
  await Promise.all(names.map(async k=>{
    let t
    const field=k==='hatch'||k==='door'
    try{
      const path=url(k+(field?'.png':'.jpg'))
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
    maps[k]=t
  }))
  return {models,maps,missing}
}
export function createView(canvas,assets,course,options={}){
  const stage=buildStage(...assets.models,course,options)
  const scene=new T.Scene()
  scene.background=new T.Color(0x8b929a)
  scene.add(stage.root)
  const section=(course.id==='bay'||course.indoor)?garageSection(stage):null
  const light=lighting(stage,assets.maps,course.car)
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false,preserveDrawingBuffer:true})
  renderer.autoClear=false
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
  const glass=Object.fromEntries(mirrors.map(k=>[k,reflection(renderer,scene,stage,k,options,render)]))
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
  let room=(course.id==='bay'||course.indoor)?garageEnvelope(course,background(course)):null
  const frustum=new T.Frustum(),vp=new T.Matrix4()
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
    dirty=true
    const shot=viewOf(f,key,opt,room)
    if(section)section.visible=shot.key==='orbit'&&!!shot.cut
    if(opt.solo&&shot.orthographic){
      const detail=opt.detail
      const [x,,z]=detail?detail.from.map((p,i)=>(p+detail.to[i])*.5):local(f,0,(course.car.rear-course.car.wb-course.car.front)/2)
      const span=detail?clamp(detail.d*1.2+(detail.id.startsWith('mirror.')?.54:1.48),.54,13.7):7.86
      const middle=detail?z:clamp(z,-11.16+span/2,5.62-span/2)
      shot.orthographic=span
      shot.pos.set(x,17,middle);shot.at.set(x,0,middle)
    }
    const detail=opt.detail
    if(detail?.wheel!=null&&detail.d<.6){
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
    const cacheKey=shot.key+'_'+viewIndex+(shot.treadDetail?'_low':'')
    if(!perspectives.has(cacheKey))perspectives.set(cacheKey,shot.orthographic?new T.OrthographicCamera():new T.PerspectiveCamera())
    const camera=perspectives.get(cacheKey)
    if(shot.orthographic){
      const span=opt.solo?shot.orthographic:Math.max(shot.orthographic,parts>1?(opt.width||8.3)/a:(shot.fitWidth||17.7)/a)
      if(parts>1&&!shot.preserveZ)shot.pos.z=shot.at.z=5.51-span/2
      camera.left=-span*a/2;camera.right=-camera.left
      camera.top=span/2;camera.bottom=-camera.top
    }else{
      camera.fov=section?.visible?inspectionFov(shot):shot.fov;camera.aspect=a
    }
    // A 14 mm near plane on a long lens left too few depth values for
    // the 2 mm painted bands of distant columns. Reserve lens clearance
    // on exterior shots and keep the close-up projection separate.
    camera.near=shot.orthographic?.014:shot.treadDetail?.023:shot.key==='wheel'?.154:shot.inside?.095:
      ['front','intro','end'].includes(shot.key)?.24:.078
    camera.far=section?.visible?90:65;camera.position.copy(shot.pos)
    camera.up.set(...(shot.up||[0,1,0]));if(parts>1){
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
    stage.ceiling.visible=!shot.cut
    light.update(f,!!opt.cutaway,shot.treadDetail?'macro':shot.inside)
    renderer.setViewport(left,0,right-left,H)
    renderer.setScissor(left,0,right-left,H)
    renderer.setScissorTest(true)
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const targetPoint=new V()
    for(const id of mirrors){
      const mirror=glass[id],p=stage.mounts[id].getWorldPosition(targetPoint)
      const on=shot.glass===id||(!shot.glass&&['driver','wheel'].includes(shot.key)&&frustum.intersectsSphere(new T.Sphere(p,.126)))
      const surface=stage.mounts[id].getObjectByName('MirrorSurface_'+id)
      if(on){
        mirror.draw(!!shot.glass)
        renderer.setViewport(left,0,right-left,H)
        renderer.setScissor(left,0,right-left,H)
        renderer.setScissorTest(true)
      }
      surface.visible=on
    }
    const hidden=[]
    if(shot.treadDetail)for(const o of stage.hero.children){
      if(!o.visible||o.name==='Upright'+detail.wheel)continue
      o.visible=false;hidden.push(o)
    }
    renderer.clear()
    const cachedRoom=(course.id==='bay'||course.indoor)&&shot.key==='top'&&!detail&&overhead.render(camera,f,opt)
    if(!cachedRoom)render(camera)
    for(const o of hidden)o.visible=true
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
        const surface=stage.mounts[shot.glass].getObjectByName('MirrorSurface_'+shot.glass)
        const g=glass[shot.glass].g
        canPick=(x,y)=>{
          caster.near=.006;caster.far=10
          caster.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera)
          const sample=caster.intersectObject(surface,false)[0]?.uv
          if(!sample||!aperture(g,sample.x,1-sample.y))return false
          const {p,ray}=lensPoint(g,sample.x,1-sample.y)
          if(!g.clear(p,ray))return false
          const d=(target.y-(f.y||0)-p.y)/ray.y
          if(d<=0||!isFinite(d))return false
          return !occluded(f,course.car,p,p.clone().addScaledVector(ray,d),course.obstacles(f),objective.object)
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
    recent[viewIndex]={id,f,ctx}
    return ctx
  }
  function configure(next,config={}){
    // The optical adjustments do not replace the car or the WebGL context.
    recent.length=0
    course=next
    room=(course.id==='bay'||course.indoor)?garageEnvelope(course,background(course)):null
    for(const side of mirrors){
      const lens=glass[side]
      lens.configure(config)
      adjustGlass(stage.mounts[side],side,lens.g.orientation)
    }
  }
  return {draw,size,canvas,stage,busy,submitted,configure,lens:k=>glass[k].g,dispose(retire=false){
    if(fence)gl.deleteSync(fence)
    overhead.dispose();light.dispose();for(const v of Object.values(glass))v.dispose()
    if(!gl.isContextLost()){
      renderer.resetState()
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
    }
    renderer.dispose()
    if(retire&&!gl.isContextLost())renderer.forceContextLoss()
  }}
}
