import {mirrorRainGLSL} from '../scenes/free/glass-film.js'
import {busDisplays} from '../scenes/city/bus-cab.js'
import {coachLampPoints,coachLightSource} from '../scenes/city/bus.js'
import {drivingLamps,lampPoints} from '../vehicles/heavy-operated.js'
import {buildJourney} from '../scenes/free/world.js'
import {cabinDriver} from '../driver/cabin.js'
import {elevator} from '../walk/lift.js'
import {walkStage} from '../walk/stage.js'
import {parkingBudget} from './parking-budget.js'
import {frameQueue} from './frame-queue.js'
import {parkingBodyPose} from '../physics/parking-drive.js'
import {supportsHeadlamps,headlampLevel,su7LightSource,golfLightSource,golfLampPoints} from '../vehicles/su7-headlamps.js'
import {sealLampPoints,supportsSealHeadlamps} from '../vehicles/sealdmi-control-lamps.js'
import {bindSealReadingLamps,makeSealOutdoorProjector} from './seal-control-lights.js'
import {supportsWipers} from '../controls/wipers.js'
import {makeDmiWiperRig} from '../vehicles/active-wipers.js'
import {localCars} from '../vehicles/mod-mesh.js'
import {damageCamera,streetCamera,updateWheels} from '../vehicles/exterior.js'
import {focusForMedia} from '../camera/media-focus.js'
import {glassView} from '../camera/windscreen-view.js'
import {rearOpening} from '../cockpit/rear-opening.js'
import {referenceTracks} from '../physics/footprint.js'
import {tireWidth,tireRadius} from '../physics/footprint.js'
import {feedRect,previewRect,mirrorPixels} from '../cockpit/display.js'
import {makeSight} from '../camera/sight.js'
import {makePaneQuery,monitorFreshness} from '../camera/screen-consumers.js'
import {makeMirrors} from '../mirrors/mirror-mesh.js'
import {makeDashboard} from '../cockpit/dashboard.js'
import {makeDriverLap} from '../cockpit/driver-lap.js'
import {makeCabin} from '../cockpit/cabin3d.js'
import {prepareCabinSight,prepareWheelSight} from '../cockpit/cabin-occlusion.js'
import {makeCabinTrimHandoff,parkingCabinTrimKey} from '../cockpit/cabin-trim-handoff.js'
import {makeField} from '../training/field.js'
import {makeProp} from '../scenes/garage/practiceprops.js'
import {makeConvex} from '../mirrors/convex.js'
import {driverCamera,mirrorCamera,mirrorGeometry,roadOrbit,trainingOrbit} from '../mirrors/optics.js'
import {makeSensorCapture} from './sensor-render.js'
import {makeRearFeed} from '../mirrors/rear-feed.js'
import * as T from 'three'
import {makeCar,setOutdoorEnv,alignContact,suspendBody,resetSuspension,wheelTexture} from '../vehicles/cars.js'
import {showroomStage} from '../scenes/showroom/showroom-stage.js'
import {backgroundParking} from '../scenes/outdoor/street-extension.js'
import {syncWorldLight,makeOutdoorPMREM} from './world-light.js'
import {buildGarage} from '../scenes/garage/garage.js'
import {cornerMenu} from '../mirrors/corner-mirror.js'
import {cityVisibility} from '../scenes/city/visibility.js'
import {buildCity} from '../scenes/city/city-world.js'
import {buildHighway} from '../scenes/highway/highway-world.js'
import {vehicleReflections} from '../scenes/highway/highway-glass.js'
import {drivingCamera,sampleCount} from '../scenes/highway/highway-camera.js'
import {reflectionCamera} from '../scenes/highway/highway-radiance.js'
import {highwayLight} from '../scenes/highway/highway-light.js'
import {parkingLight} from './parking-light.js'
import {resolvePanelJoints} from './panel-joints.js'
import {buildOutdoor} from '../scenes/outdoor/outdoor-world.js'
import {makePhysicsXray} from '../physics/physics-xray.js'
import {angles,corners} from '../physics/physics.js'
import {forecast} from '../physics/motor.js'
import {plan} from '../ui/fallback.js'
import {makeMeasureCamera} from '../training/measure-camera.js'
import {makeStaticSunCache} from './static-sun-shadow.js'
import {garageReflections} from './garage-reflections.js'
import {cabinFrustum} from './cabin-frustum.js'

const rad=Math.PI/180, V=T.Vector3
const mirrorClip=new T.Frustum(),mirrorMatrix=new T.Matrix4(),wheelBounds=new T.Sphere()
function frontWheelsHidden(eye,body,car){
  mirrorClip.setFromProjectionMatrix(mirrorMatrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
  for(const wheel of [body.userData.left,body.userData.right]){
    const geo=wheel?.geometry
    if(!geo)return false
    if(!geo.boundingSphere)geo.computeBoundingSphere()
    const sphere=geo.boundingSphere
    wheel.getWorldPosition(wheelBounds.center)
    wheelBounds.radius=sphere.radius+sphere.center.length()+.01
    if(mirrorClip.intersectsSphere(wheelBounds))return false
    // Include the full contactPatch() feather in cars.js at every angle.
    wheelBounds.center.copy(wheel.position).setY(.004).applyMatrix4(body.matrixWorld)
    wheelBounds.radius=Math.hypot(.43*tireWidth(car),.063)+.18+.01
    if(mirrorClip.intersectsSphere(wheelBounds))return false
  }
  return true
}
function local(p,x,h,f){
  return new V(p.x+x*Math.cos(p.yaw)+f*Math.sin(p.yaw),h,p.z+x*Math.sin(p.yaw)-f*Math.cos(p.yaw))
}
function place(obj,p){
  obj.position.set(p.x,p.gradeAngle===undefined?0:p.y,p.z)
  obj.rotation.set(p.gradeAngle||0,-p.yaw,p.bankAngle||0,'YXZ')
  if(p.gradeAngle!==undefined||obj.userData.axlePlane)alignContact(obj,p)
}
export {frontGroundBlind as blind} from '../cockpit/cabin-occlusion.js'
// Full-screen and inset inspection views sample the physical glass feeds.
// No additional camera, extra field of view, or second reflection.
export function composite(floatRT=false,samples=2){
  const type=floatRT?T.HalfFloatType:T.UnsignedByteType
  const feeds=[mirrorPixels(0),mirrorPixels(1),mirrorPixels(2),[600,330],[264,330]].map(([w,h],i)=>{
    // All five passes still depth-test against their own multisample depth
    // storage. Only the two display-only feeds never consume resolved depth.
    const rt=new T.WebGLRenderTarget(w,h,{samples,type,resolveDepthBuffer:i<3})
    rt.base=[w,h]
    return rt
  })
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={mirrorWet:{value:0},mirrorSide:{value:0},picture:{value:null},rect:{value:new T.Vector4()},mirror:{value:false},insetView:{value:false}}
  const shader=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 q; uniform sampler2D picture;uniform vec4 rect;uniform bool mirror;uniform bool insetView;
    ${mirrorRainGLSL}
    void main(){
      vec2 p=(q-rect.xy)/rect.zw;
      vec2 d=abs(2.*p-1.);
      if(insetView){
        // The rim is outside the same fourth-order aperture used by the mesh.
        vec2 rim=abs(2.*q-1.);
        float a=dot(rim*rim,rim*rim);
        if(a>1.) discard;
        float b=dot(d*d,d*d);
        vec3 tone=mix(vec3(.006,.009,.012),vec3(.067,.083,.095),smoothstep(.58,.94,a));
        if(a>.96)tone=vec3(.21,.23,.24);
        gl_FragColor=vec4(b>1.?tone:mirrorSample(picture,vec2(1.-p.x,p.y)),1.);
      }else if(max(d.x,d.y)>1.||(mirror&&dot(d*d,d*d)>1.))gl_FragColor=vec4(.004,.008,.011,1.);
      else gl_FragColor=vec4(mirrorSample(picture,vec2(1.-p.x,p.y)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),shader))
  return {feeds,draw(renderer,zoom,aspect,border=0,wet=0){
    uniforms.mirrorSide.value=zoom<3?zoom-1:0
    uniforms.mirrorWet.value=wet
    uniforms.insetView.value=!!border
    const {x,y,w,h}=feedRect(zoom,aspect,border)
    uniforms.picture.value=feeds[zoom].texture
    uniforms.mirror.value=zoom<3
    uniforms.rect.value.set(x,y,w,h)
    renderer.render(scene,camera)
  }}
}
// Reuse a triangle strip for each moving trajectory. Vertices are metres on the floor.
export function track(parent,color,width){
  const pos=new T.BufferAttribute(new Float32Array(128*6),3)
  const g=new T.BufferGeometry(),ids=[]
  for(let i=2;i<256;i+=2)ids.push(i-2,i-1,i,i,i-1,i+1)
  g.setAttribute('position',pos);g.setIndex(ids)
  const center=new T.BufferAttribute(new Float32Array(128*6),3)
  const tangent=new T.BufferAttribute(new Float32Array(128*6),3)
  g.setAttribute('centre',center);g.setAttribute('along',tangent)
  // Avoid dropping the guide as its ground width projects below one pixel.
  // Minimum stroke is symmetric about the exact projected corner positions.
  const mat=new T.ShaderMaterial({side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3,
    uniforms:{tint:{value:new T.Color(color)}},
    vertexShader:`attribute vec3 centre,along;
    void main(){
      mat4 mvp=projectionMatrix*modelViewMatrix;
      vec4 point=mvp*vec4(centre,1.);
      vec4 offset=mvp*vec4(position,1.);
      if(!isOrthographic&&point.w>0.06){
        vec4 d=mvp*vec4(along,0.);
        vec2 ratio=vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.);
        vec2 dir=normalize((d.xy*point.w-point.xy*d.w)*ratio);
        vec2 n=vec2(-dir.y,dir.x);
        float size=dot(n,(offset.xy/offset.w-point.xy/point.w)*ratio);
        if(abs(size)<.009){
          // Keep the additional stroke on the actual ground plane. Merely
          // shifting XY can bury half the widened guide beneath the floor.
          vec2 shift=n*(sign(size)*.009-size)*offset.w/ratio;
          vec4 floorClip=vec4(0.,1.,0.,0.)*inverse(mvp);
          if(abs(floorClip.z)>.0001){
            offset.xy+=shift;
            offset.z-=dot(floorClip.xy,shift)/floorClip.z;
          }
        }
      }
      gl_Position=offset;
    }`,
    fragmentShader:`uniform vec3 tint;
    void main(){
      gl_FragColor=vec4(tint,1.);
      #include <colorspace_fragment>
    }`})
  const mesh=new T.Mesh(g,mat)
  // At a projected crossing give the leading end of the vehicle priority.
  if(color===0x4dffd0){mesh.renderOrder=2;mat.polygonOffsetUnits=-6;mat.polygonOffsetFactor=-1.1}
  mesh.frustumCulled=false;parent.add(mesh)
  return pts=>{
    for(let i=0;i<pts.length;i++){
      const a=pts[Math.max(i-1,0)],b=pts[Math.min(i+1,pts.length-1)]
      const dx=b.x-a.x,dz=b.z-a.z,k=width*.5/Math.max(1e-6,Math.hypot(dx,dz))
      for(let j=0;j<2;j++){
        center.setXYZ(i*2+j,pts[i].x,0,pts[i].z);tangent.setXYZ(i*2+j,dx,0,dz)
        pos.setXYZ(i*2+j,pts[i].x+(2*j-1)*dz*k,0,pts[i].z-(2*j-1)*dx*k)
      }
    }
    // Each point above fully overwrites two xyz vertices. Repeated updates
    // before drawing replace the pending prefix; an empty or clipped frame
    // cannot make old vertices visible. Initial/context-restored uploads
    // still allocate the entire attribute through the renderer.
    const floats=Math.min(pos.array.length,pts.length*6)
    if(floats)for(const attr of [center,tangent,pos]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,floats)
      attr.needsUpdate=true
    }
    g.setDrawRange(0,6*Math.max(0,pts.length-1))
  }
}
export function makeRenderer(canvas,cabin,textures){
 wheelTexture(textures.alloys,textures.optics,textures.dmioptics)
 const context=canvas.getContext('webgl2',{antialias:true,alpha:false})
 if(!context)return {flat:true,load(){},draw(s,config,layout,car){plan(canvas,layout,car,s,config.assist,config.extraTracks,null,config.xray)}}
 const renderer=new T.WebGLRenderer({canvas,context,antialias:true})
 renderer.autoClear=false
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 const floatRT=!!(context.getExtension('EXT_color_buffer_float')||context.getExtension('EXT_color_buffer_half_float'))
 const scene=new T.Scene(), lens=new T.PerspectiveCamera(45,1,.045,120)
 const mirrorSamples=sampleCount(renderer,floatRT,2)
 const ortho=new T.OrthographicCamera(-1,1,1,-1,.01,60),ui=composite(floatRT,mirrorSamples)
 const outdoorFog=new T.FogExp2(0xc4d5e2,.0065)
 // The small overhead feed needs perfectly clear paint and bay lines.
 // A zero density keeps the windscreen's fog program with no blending.
 // Removing fog entirely links a second program per roadside material
 // just as a new object passes under the car.
 const clearOverhead=new T.FogExp2(0,0)
 let outdoorEnvRT=null,highway,parking,showroom,restoreStage=false
 const measure=makeMeasureCamera(scene)
 const placeMenu=cornerMenu(canvas)
 const path=new T.Group(),front=new T.Group(),tread=new T.Group()
 scene.add(path,front,tread)
 const mint=[-1,1].map(()=>track(path,0x4dffd0,.075))
 const amber=[0,1].map(()=>track(front,0xffad30,.058))
 const extras=new T.Group();front.add(extras)
 const detail=Array.from({length:6},(_,i)=>track(extras,i<4?0x7ccbff:0xebadff,.034))
 const guides=[-1,1].map(()=>{
   const wheel=new T.Group()
   const rubber=new T.Mesh(new T.BoxGeometry(.24,.032,.68),new T.MeshBasicMaterial({color:0x121820}))
   const stripe=new T.Mesh(new T.BoxGeometry(.045,.035,.6),new T.MeshBasicMaterial({color:0x6effd3}))
   wheel.add(rubber,stripe);tread.add(wheel);return wheel
 })
 const updateField=makeField(scene)
 const physicsXray=makePhysicsXray(scene)
 const optic=new T.PerspectiveCamera(),convex=makeConvex(renderer,mirrorSamples),rearFeed=makeRearFeed(renderer)
 const paneQuery=makePaneQuery(),screens=monitorFreshness(),sunDepth=makeStaticSunCache()
 const cabinTrim=makeCabinTrimHandoff()
 const reflections=garageReflections(),budget=parkingBudget(),queue=frameQueue(context)
 ui.feeds[1].addEventListener('dispose',reflections.invalidateMirror)
 for(const i of [0,2])ui.feeds[i].addEventListener('dispose',()=>reflections.invalidateSide(i))
 ui.feeds[3].addEventListener('dispose',reflections.invalidateRear)
 canvas.addEventListener('webglcontextlost',()=>{
   // Release Three's old resource listeners while the context is lost.
   // Deleting their handles after a new context is live is invalid.
   cabinTrim.clear()
   releaseStage()
   disposeObject(cabinView)
   cabinView=null
   releaseWorld(false)
   for(const rt of ui.feeds)rt.dispose()
   convex.releaseTarget()
   rearFeed.releaseTarget()
   outdoorEnvRT?.dispose()
   outdoorEnvRT=scene.environment=null
   restoreStage=true
 })
 function releaseExpanded(keep,compact=false,journey=false,peripheral=false){
   for(const i of [3,4]){
     if(keep===i)continue
     const rt=ui.feeds[i]
     if(i===3)rearFeed.releaseExpanded(rt.base[0])
     const samples=compact?0:mirrorSamples
     if(rt.samples!==samples){rt.dispose();rt.samples=samples;screens.clear(1<<(i-3))}
     const scale=peripheral?.38:compact?(journey?.55:2/3):1
     const w=Math.round(rt.base[0]*scale),h=Math.round(rt.base[1]*scale)
     if(rt.width===w&&rt.height===h)continue
     rt.setSize(w,h);rt.needsCapture=true;screens.clear(1<<(i-3))
   }
 }
 let wipers,cabinView,mirrors,dashboard,lap,sight,propObject,currentProp,worldBounds,laminate,trimViews,sideViews
 let sealHeadlights=false,sealOutdoor,sealDome,journeyMount
 let bodyTilted=false,garage,roof,target,player,traffic,glassCar,windowMask,garageKey,capture
 function disposeObject(obj,keepGeometry=null){
   if(!obj)return
   obj.traverse(m=>{
     m.skeleton?.dispose()
     if(m.geometry!==keepGeometry)m.geometry?.dispose()
     m.material?.map?.dispose();m.material?.dispose()
   })
   scene.remove(obj)
 }
 let walker,occupant
 function releaseWalk(driver){
   walker?.dispose()
   walker=null
   return !!(driver&&occupant?.board(driver))
 }
 function releaseStage(){
   queue.clear()
   releaseWalk()
   occupant?.dispose()
   occupant=null
   budget.reset()
   releaseExpanded(-1);screens.clear();sunDepth.reset();reflections.reset()
   measure.clear()
   showroom?.dispose()
   showroom=null
   parking?.dispose()
   parking=null
   highway?.visibility?.dispose()
   highway?.lens?.dispose()
   highway?.probe?.dispose()
   highway?.dispose()
   highway=null
   laminate?.dispose()
   trimViews?.dispose()
   sideViews?.dispose()
   laminate=trimViews=sideViews=null
   sealOutdoor?.dispose();sealOutdoor=null
 }
 function releaseWorld(keepGarage){
   if(!garage)return
   windowMask.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
   traffic.traverse(m=>{if(m.material?.isShaderMaterial && m.material.uniforms.paint)m.material.dispose()})
   scene.remove(traffic)
   if(keepGarage)return
   garage.userData.dispose?.()
   garage.traverse(m=>{
     m.geometry?.dispose()
     const ms=Array.isArray(m.material)?m.material:[m.material]
     for(const mat of ms){mat?.map?.dispose();mat?.bumpMap?.dispose();mat?.roughnessMap?.dispose();mat?.dispose()}
     if(m.isInstancedMesh)m.dispose()
   })
   scene.remove(garage)
   garage=garageKey=null
 }
 function load(layout,car){
   if(restoreStage&&context.isContextLost())return
   restoreStage=false
   releaseStage()
   lens.far=layout.highway?1700:80
   const hasMod=localCars.has(car.id),dynamicWipers=supportsWipers(car,hasMod)
   const generation=renderer.properties
   const trimKey=parkingCabinTrimKey(layout,car,{hasMod,interior:!!textures?.interior,dynamicWipers})
   const previousCabin=cabinView,trimGeometry=cabinTrim.take(previousCabin,trimKey,generation)
   if(!trimGeometry){
     cabinView=null
     disposeObject(previousCabin)
   }
   wipers=dynamicWipers?makeDmiWiperRig(car):null
   const bodySpec=wipers?{...car,separateFrontWipers:true}:car
   // The previous mesh stays the owner if construction fails. No old
   // material, control zones or articulated parts move with the geometry.
   const nextCabin=makeCabin(bodySpec,textures,!!layout.highway,trimGeometry)
   if(trimGeometry)disposeObject(previousCabin,trimGeometry)
   cabinView=nextCabin
   trimViews=cabinFrustum(cabinView.children[0])
   sealHeadlights=supportsSealHeadlamps(car,layout,localCars.has(car.id))
   sealDome=sealHeadlights?bindSealReadingLamps(cabinView,car):null
   journeyMount=layout.freeDrive&&supportsHeadlamps(car,layout,hasMod)?
     (car.id==='golf'?golfLightSource:su7LightSource):null
   if((sealHeadlights||journeyMount)&&layout.outdoor)sealOutdoor=makeSealOutdoorProjector(scene,!!layout.freeDrive)
   wipers?.attach(cabinView.getObjectByName('Bonnet'))
   mirrors=makeMirrors(car,ui.feeds,true)
   const shareSight=!layout.highway&&!car.custom&&!hasMod
   dashboard=makeDashboard(car,ui.feeds,!!layout.highway,shareSight?prepareWheelSight:null)
   lap=makeDriverLap(car)
   dashboard.group.add(lap.group)
   cabinView.add(mirrors.group,dashboard.group)
   scene.add(cabinView)
   sight=makeSight(cabinView,mirrors,dashboard)
   setOutdoorEnv(!!layout.outdoor)
   syncWorldLight(!!layout.outdoor,layout.start?.yaw||0,layout.outdoorSpec?.theme==='hutong')
   if(layout.outdoor&&!outdoorEnvRT)outdoorEnvRT=makeOutdoorPMREM(renderer)
   scene.environment=layout.outdoor?outdoorEnvRT.texture:null
   renderer.toneMapping=layout.outdoor?T.ACESFilmicToneMapping:T.NoToneMapping
   renderer.toneMappingExposure=layout.outdoor?1.08:1.0
   const nextKey=layout.freeDrive?layout:JSON.stringify([layout.outdoorKind||'',layout.bays,layout.target,layout.aisle,layout.pillars,layout.walls,layout.decor,layout.parked])
   releaseWorld(nextKey===garageKey)
   if(nextKey!==garageKey)garage=layout.freeDrive?buildJourney(scene,layout,textures,floatRT):layout.city?buildCity(scene,textures):layout.highway?buildHighway(scene,textures):
     layout.outdoor?buildOutdoor(scene,layout,textures):buildGarage(scene,layout,textures,floatRT)
   if(layout.pickup&&!garage.userData.elevator)elevator(garage,layout)
   if(layout.freeDrive)garage.userData.preparePhotos?.(renderer)
   if(layout.highway)highway=highwayLight(scene,textures,garage.userData.canopy??garage.getObjectByName('Mountain range').material.map,floatRT,sealOutdoor,layout.city)
   if(layout.city){
     garage.userData.bindSky(highway)
   }
   // The motorway also uses broad instanced batches. Cull for each
   // lens, preserving off-screen vehicles in the sun depth pass.
   if(highway)highway.visibility=cityVisibility(garage,highway.batches)
   if(highway&&!layout.city)garage.userData.sky=highway.map
   if(highway)lens.far=highway.viewRange
   if(highway)highway.lens=drivingCamera(renderer,car,floatRT)
   garageKey=nextKey
   roof=garage.getObjectByName('ceiling')??new T.Group()
   target=garage.getObjectByName('target')??new T.Group()
   traffic=new T.Group();scene.add(traffic)
   function addParked(obj,p){
     place(obj,p)
     traffic.add(obj)
     // Stock parked cars stay under the identity traffic root. Their
     // transforms are shared by the driver, parking screen and mirrors.
     if(layout.highway||localCars.size)return
     obj.updateMatrixWorld(true)
     for(const part of obj.children)if(part.isMesh&&!part.children.length){
       part.matrixAutoUpdate=false
       part.matrixWorldAutoUpdate=false
     }
   }
   const enableCarShadows=obj=>{
     if(!layout.outdoor)return
     obj.traverse(m=>{if(m.isMesh&&m.name!=='Wheel contact')m.castShadow=true})
   }
   for(const p of layout.parked){
     const obj=makeCar(p),bay=layout.bays.find(b=>b.x===p.x&&b.z===p.z)
     obj.userData.sensorLabel=(bay?bay.id+' 号位 · ':'邻车 · ')+p.name
     enableCarShadows(obj)
     addParked(obj,p)
   }
   for(const p of backgroundParking(layout.outdoorSpec?.theme)){
     const obj=makeCar(p)
     enableCarShadows(obj)
     addParked(obj,p)
   }
   const lampOptions={journeyLamps:!!journeyMount,suspension:true,bodyDamage:true}
   player=makeCar({...bodySpec,color:car.color||0xf4f7fa},{...lampOptions,filterWheels:layout.freeDrive})
   wipers?.attach(player.children[0])
   dashboard.captureCar(renderer,player)
   enableCarShadows(player);traffic.add(player)
   glassCar=makeCar({...bodySpec,color:car.color||0xf4f7fa,noHousing:true},lampOptions)
   wipers?.attach(glassCar.children[0]);enableCarShadows(glassCar);traffic.add(glassCar)
   if(shareSight)prepareCabinSight(car,cabinView,glassCar)
   sideViews=(!layout.outdoor||layout.freeDrive)&&!layout.highway&&!car.custom&&!hasMod?
     cabinFrustum(glassCar.children[0],true):null
   if(layout.outdoor&&!layout.highway)sunDepth.track(player,glassCar)
   if(highway){
     highway.probe=reflectionCamera(car,floatRT)
     highway.reflect=vehicleReflections(cabinView,player,glassCar,garage,car,highway.map,highway.rotation,highway.probe,highway.skyDrift)
   }
   windowMask=new T.Group()
   if(!highway)parking=parkingLight(renderer,scene,layout,car,traffic,player,glassCar,cabinView,
     roof,[path,front,tread,windowMask,physicsXray.group,target],floatRT,layout.freeDrive?garage.userData.fog:null)
   if(layout.freeDrive&&!hasMod)resolvePanelJoints(player.children[0])
   if(layout.freeDrive)dashboard.prepareScreens(renderer,cabinView,lens,ui.feeds[0])
   laminate=glassView(cabinView,car)
   occupant=cabinDriver(canvas,cabinView,car,lap)
   const trim=new T.MeshBasicMaterial({color:0x191e22})
   // Centre-mirror visibility is restricted to the back glass. Enclose
   // the path from the mirror to that aperture so extreme pitch or yaw
   // cannot look around a finite mask, or through the floor under it.
   const {rear,crown}=rearOpening(car)
   const length=rear+1,mid=rear-length/2
   function shade(x,y,w,h,depth=length,z=mid){
     const strip=new T.Mesh(new T.BoxGeometry(w,h,depth),trim)
     strip.position.set(x,y,z);windowMask.add(strip)
   }
   shade(0,-.01,car.w,.02)
   // The inner lining arches up by 14 mm. Put the light trap above it
   // so the mirror sees the actual fabric, retaining the original
   // aperture at the rear window even beyond the end of each rail.
   shade(0,crown+.032,car.w,.02)
   shade(0,crown+.012,car.w,.024,.0004,rear+.0004)
   for(const sign of [-1,1])shade(sign*(car.w/2+.01),crown/2,.02,crown)
   traffic.add(windowMask)
   if(renderer.properties===generation)cabinTrim.remember(cabinView,trimKey,generation)
 }
 function perspective(eye,to,hfov,aspect,up){
   if(up)lens.up.copy(up)
   else lens.up.set(0,1,0)
   lens.near=.045;lens.far=highway?.viewRange??garage.userData.range??120
   lens.position.copy(eye);lens.lookAt(to);lens.aspect=aspect
   lens.fov=2*Math.atan(Math.tan(rad*hfov/2)/aspect)/rad
   lens.updateProjectionMatrix();return lens
 }
 function map(x,z,yaw,span,aspect,surface){
   ortho.left=-span*aspect/2; ortho.right=-ortho.left
   ortho.top=span/2; ortho.bottom=-ortho.top
   // Follow the deck through elevated roads and under the tunnel lining.
   ortho.position.set(x,surface==null?18:surface+4.25,z);ortho.up.set(Math.sin(yaw),0,-Math.cos(yaw))
   ortho.lookAt(x,surface??0,z);ortho.updateProjectionMatrix();return ortho
 }
 function pointAt(u,v){
   if(!worldBounds)return null
   const {x,z,sx,sz}=worldBounds
   return {x:x+(u-.5)*sx,z:z+(v-.5)*sz}
 }
 function draw(s,config,layout,car,analysis){
   if(restoreStage){
     // GPU-only images (PMREM, dashboard portrait, reflection targets)
     // need a fresh capture, even when the car is stationary.
     load(layout,car)
     if(restoreStage)return
   }
   if(walker&&!config.walk)releaseWalk()
   const width=config.viewportWidth??canvas.clientWidth,height=config.viewportHeight??canvas.clientHeight
   if(config.cockpitMedia)config=focusForMedia(car,config,width,height)
   const duty=layout.session?.bus
   const marks=(duty?duty.personal:s).damage
   player.userData.bodyDamage?.(marks)
   glassCar.userData.bodyDamage?.(marks)
   const {view,expand}=config,a=angles(car,duty?duty.personal.wheel:s.wheel)
   // Keep wheel carriers and swept collision sections on the ground.
   // Use the same sprung frame for glass, occupant and exterior shell.
   const p=highway?s.pose:parkingBodyPose(s,config)
   const sprung=p!==s.pose
   const stillGarage=!sprung&&!layout.outdoor&&!highway&&s.v===0&&!s.prop&&view===0&&expand<0&&
     !config.showroom&&!config.sensorCapture&&!config.measure&&Math.abs(config.look)<=1.58&&!car.custom&&!localCars.size
   if(!stillGarage)reflections.reset()
   if(view!==0||expand>=0||!garage.userData.cornerRim||config.measure||config.showroom)placeMenu(null)
   const assist=config.assist&&!config.measure
   if(layout.freeDrive){
     const {air,info}=layout.session
     const kind=info?.road.kind
     config={...config,freeDrive:true,onRamp:kind==='ramp',onExpressway:kind==='highway',streetTraffic:kind==='city'||kind==='alley',
       mirrorWet:air?.beads||0,sideOpening:air?.opening||0}
   }
   const plan=budget.plan(s,config,performance.now(),!localCars.size)
   if(layout.freeDrive){
     const q=config.walk?.q,point=q?(q.mode==='free'?q.fly:q.person):s.pose
     // Manual pedals are overlaid on the render state rather than the
     // parked/saved vehicle. Sample the same brake as the rear lamp.
     layout.session.footBrake=!q&&!!s.braking
     // A small driving image can batch mid-distance street cars. Inspections
     // and the full-resolution still keep the full approach distance.
     const streetWidth=config.streetTraffic&&view===0&&!q&&plan?.compact?plan.width:0
     garage.userData.drive(point,layout.session,streetWidth)
     garage.userData.prepareExpress?.(renderer,lens,ui.feeds[0])
     for(let i=0;i<layout.parked.length;i++)traffic.children[i].visible=point.x<51&&Math.abs(point.z)<18
     config.travelRange=garage.userData.range
   }
   const compact=!!plan?.compact
   const dpr=Math.min(window.devicePixelRatio,1.75,1920/width,2160/height,Math.sqrt(2304000/(width*height)))
   const density=plan?Math.min(dpr,plan.width/width,Math.max(dpr*plan.scale,Math.min(dpr,672/width))):dpr
   const W=Math.round(width*density),H=Math.round(height*density),aspect=W/H
   if(!W||!H)return
   if(W!==canvas.width||H!==canvas.height)renderer.setSize(W,H,false)
   // The diagnostic read has independent raw targets. It must not evict
   // the still displayed, enlarged buffer while the inspector is open.
   if(!config.sensorCapture){
     const full=view===0&&!config.showroom&&!config.measure?expand:-1
     releaseExpanded(full,compact,layout.freeDrive,plan?.peripheral)
     if(view!==0||config.showroom||config.measure)screens.clear()
     if(full>=0)screens.clear(full===3?2:full===4?1:3)
   }
   if(config.showroom){
     sunDepth.reset()
     wipers?.pose(0)
     showroom??=showroomStage(renderer,car,textures.courtfloor,textures.courtlight,cabinView)
     showroom.draw(config.orbit,W,H,!config.studio,config.closeCar)
     return
   }
   if(showroom){showroom.dispose();showroom=null}
   if(currentProp!==s.prop){
     disposeObject(propObject)
     currentProp=s.prop;propObject=null
     if(currentProp){propObject=makeProp(currentProp);propObject.userData.sensorLabel=currentProp.name||'练习障碍物';scene.add(propObject)}
   }
   wipers?.pose(s.wiperStroke)
   cabinView.visible=false
   place(cabinView,p)
   // Do not sample a render target while it is attached to the framebuffer.
   mirrors.group.visible=dashboard.group.visible=false
   const ground=highway?s.highway.ego:s.pose
   place(player,duty?duty.personal.pose:ground);place(glassCar,ground);place(windowMask,p)
   if(!highway&&bodyTilted&&!sprung){
     for(const obj of [player,glassCar])resetSuspension(obj)
   }
   bodyTilted=sprung
   if(!duty&&(highway||sprung)){suspendBody(player,p);suspendBody(glassCar,p)}
   // The exterior shell has its own tinted-glass interior. Only show
   // its driver while seated, never alongside the walking character.
   const seat=player.children[0]?.material?.uniforms?.occupied
   if(seat)seat.value=+(!duty&&view===2&&!config.walk&&!config.measure&&!config.sensorCapture&&config.occupant?.show!==false)
   if(highway){
     if(layout.city)garage.userData.update(s.highway,config.walk?.q.space.viewer(config.walk.q))
     else garage.userData.update(s.highway.ego.s,s.highway.network)
     const q=config.walk?.q
     highway.update(s.highway,q?.task?(q.mode==='free'?q.fly:q.person):null,compact?W:0)
     highway.prepare(renderer,lens,ui.feeds[0],garage.userData)
     highway.reflect(s)
   }
   const lit=!(config.measure||config.sensorCapture),personal=duty?duty.personal:s
   const ownBeams=lit&&(sealHeadlights||supportsHeadlamps(car,layout,localCars.has(car.id)))?headlampLevel(personal.headlampMode):0
   const ownFog=ownBeams>0&&!!personal.rearFog
   const beams=duty&&lit?headlampLevel(s.headlampMode):ownBeams
   sealDome?.(lit?personal.readingLights:0)
   if(duty&&beams&&!sealOutdoor)sealOutdoor=makeSealOutdoorProjector(scene,true)
   if(!duty&&!sealHeadlights&&!journeyMount&&sealOutdoor){sealOutdoor.dispose();sealOutdoor=null}
   sealOutdoor?.update(p,beams,duty?.heavy?drivingLamps(duty.heavy):duty?coachLightSource:journeyMount??undefined,
     !!layout.freeDrive&&!duty,garage.userData.beamExposure)
   garage.userData.headlamps?.(p,beams,duty?.heavy?lampPoints(duty.heavy):duty?coachLampPoints:sealHeadlights?sealLampPoints:journeyMount===golfLightSource?golfLampPoints:undefined)
   const rearFog=beams>0&&!!s.rearFog
   player.userData.headlampLevel?.(ownBeams,ownFog);glassCar.userData.headlampLevel?.(ownBeams,ownFog)
   garage.userData.updateSensors?.(p,car,s.gear==='R',!!s.braking,sealHeadlights,rearFog)
   updateWheels(player,a,duty?duty.personal:s);updateWheels(glassCar,a,s)
   guides.forEach((g,i)=>{
     const width=tireWidth(car)
     g.scale.set(width/.24,1,tireRadius(car)/.34)
     g.position.copy(local(p,(i-.5)*car.track,car.h+.06,car.wb+car.rear-car.l/2))
     g.rotation.y=-p.yaw-(i?a.right:a.left)
   })
   // This bay has no physical white lines. Preserve the fixed destination
   // in an exit drill even with trajectory hints disabled.
   // The teaching P faces the aisle. Keep the plan view north-up.
   target.rotation.y=layout.kind&&layout.side===1&&(view===0||view===2)?Math.PI:0
   target.visible=assist||!!(layout.exit&&!config.sensorCapture&&!config.measure)
   if(stillGarage)reflections.begin(s,beams,rearFog,target.visible,W,H)
   if(assist){
     const poses=analysis?.path||forecast(s,layout,car)
     extras.visible=!!config.extraTracks&&(view===1||view===2)
     if(extras.visible)referenceTracks(poses,car).forEach((pts,i)=>detail[i](pts))
     const points=poses.map(pose=>corners({...pose,w:car.w,l:car.l}))
     mint.forEach((line,i)=>line(points.map(c=>c[s.gear==='D'?i:i+2])))
     amber.forEach((line,i)=>line(points.map(c=>c[s.gear==='D'?i+2:i])))
   }
   const showXray=!!config.xray&&!config.measure&&!config.sensorCapture&&!config.showroom&&(view===1||view===2)
   const xrayActive=physicsXray.update(showXray,s,car,view===1)
   syncWorldLight(!!layout.outdoor,p.yaw,layout.outdoorSpec?.theme==='hutong',p.gradeAngle,p.bankAngle,garage.userData.cloud)
   garage.userData.elevator?.(config.walk?.q)
   if(config.walk&&!walker)walker=walkStage(scene,player,car,config.walk.q.out.frame,layout,s)
   const walking=config.walk&&walker.draw(config.walk,aspect)
   if(highway)highway.capture(renderer,traffic,garage.userData.cityActors,compact)
   else if(parking.capture(p,config,compact,wipers))sunDepth.reset()
   // Only built-in parking scenes have a known set of moving shadow casters.
   const parkedSun=layout.outdoor&&!layout.freeDrive&&!highway&&!walking&&!config.measure&&!config.sensorCapture&&
     !car.custom&&!localCars.size&&!s.prop&&garage.userData.parkingSun
   if(!parkedSun)sunDepth.reset()
   let shadowPending=!!layout.outdoor&&!config.sensorCapture&&(!plan||plan.shadow||(!layout.freeDrive&&!parkedSun))
   let cityView=0
   function paint(camera,rt=null,body=true,traces=false,overlay=false,sideFeed=false,cubeFace=0){
     glassCar.visible=sideFeed||rt===ui.feeds[0]||rt===ui.feeds[2];windowMask.visible=rt===ui.feeds[1]
     player.visible=body;roof.visible=layout.outdoor?!camera.isOrthographicCamera:camera.position.y<(config.measure&&view===2?2.35:2.78)
     const cutaway=layout.freeDrive&&camera.isOrthographicCamera&&garage.userData.canopy
     path.visible=assist&&traces;front.visible=assist&&traces&&body
     tread.visible=overlay&&assist
     physicsXray.group.visible=xrayActive&&traces&&body&&!rt
     const haze=glassCar.visible||windowMask.visible?highway?.mirrorFog:highway?.fog
     scene.fog=(layout.outdoor&&!camera.isOrthographicCamera&&!config.sensorCapture)?(haze??garage.userData.fog??outdoorFog):null
     if(layout.freeDrive&&rt===ui.feeds[4]&&camera.isOrthographicCamera&&!config.sensorCapture)scene.fog=clearOverhead
     // At narrow fields of view the interior mirror can be the first (and
     // only) visible feed. Bind a current shadow depth texture before any
     // highway pass, including that mirror and the hood reflection camera.
     const shadowPass=shadowPending&&(highway||body||glassCar.visible||!rt)
     // On a staggered mirror frame the first view can be the interior
     // mirror. Include the body in its shadow traversal only, keeping the
     // colour view unobstructed through the rear windscreen.
     const shadowOnly=shadowPass&&highway&&!body&&!glassCar.visible
     // A bird's-eye feed can be first to refresh the shared sun map.
     // Its cutaway must not expose the next windscreen or mirror to sun.
     const roofShadow=shadowPass&&cutaway
     const shadows=renderer.shadowMap,drawShadows=shadows.render
     if(shadowOnly||roofShadow)shadows.render=function(...args){
       if(shadowOnly)glassCar.visible=true
       if(roofShadow)cutaway.visible=true
       try{return drawShadows.apply(this,args)}
       finally{
         if(shadowOnly)glassCar.visible=false
         if(roofShadow)cutaway.visible=false
       }
     }
     const visibility=highway?.visibility??garage.userData.trafficVisibility
     const smallFeed=layout.freeDrive&&rt&&compact&&rt.width<=512
     // Reuse is scoped to one synchronous paint call. Walking and bus
     // instruments may change local transforms between projections.
     const reuse=layout.freeDrive&&cityView>0&&!walking&&!duty
     try{
       if(cutaway)cutaway.visible=false
       if(reuse)garage.reuseMatrices=true
       if(visibility)visibility.begin(camera,cityView++,!!shadowPass,beams?null:highway?.sun??garage.userData.freeSun)
       if(smallFeed)garage.userData.streetOverlays(false,camera,shadowPass)
       if(shadowPass){
         // A cold reflection probe renders without the traffic group.
         // Keep street traffic shadows current even at a stationary light.
         if(layout.freeDrive&&!duty&&beams&&sealOutdoor)
           for(const lamp of sealOutdoor.emitters)lamp.shadow.needsUpdate=true
         if(!parkedSun||sunDepth.needs(renderer,scene,camera,parkedSun))renderer.shadowMap.needsUpdate=true
         shadowPending=false
       }
       if(windowMask.visible)cabinView.visible=true
       if(highway&&!rt)highway.lens.render(scene,camera,highway.exposureScene,config.stopped,0,plan?.antialias===false)
       else if(parking&&!rt&&!config.measure&&(view===0||view===2)&&!config.sensorCapture){
         const {reflection,deck}=garage.userData
         if(reflection){
           if(plan&&!plan.floor)reflection.uniforms.planar.value=1
           else reflections.floor(camera,reflection,()=>reflection.draw(renderer,scene,camera,[deck,cabinView,target,path,front,tread,physicsXray.group]))
         }
         try{parking.lens.render(scene,camera,null,true,layout.outdoor?2:1,compact)}
         finally{reflection?.end()}
       }
       else{
         renderer.setRenderTarget(rt,cubeFace);renderer.clear();renderer.render(scene,camera)
         // Submit each offscreen scene while the CPU prepares the next
         // camera. The driver pass will sample these targets this frame.
         // flush() queues work without waiting for a readback or a fence.
         if(plan&&rt)context.flush()
       }
     }catch(error){
       sunDepth.reset()
       throw error
     }finally{
       if(shadowOnly||roofShadow)shadows.render=drawShadows
       // A weather change can recapture the paint cube before the next
       // paint call. It must always see the ceiling above a parked car.
       if(cutaway)cutaway.visible=true
       if(reuse)garage.reuseMatrices=false
       if(smallFeed)garage.userData.streetOverlays(true)
       if(visibility)visibility.end()
       if(shadowPass&&parkedSun)sunDepth.end()
       if(windowMask.visible)cabinView.visible=false
     }
   }
   const active=garage.userData.activeHeavy
   if(active&&duty?.heavy){
     if(active.draw(s,duty,layout.session,config,aspect,paint,perspective,compact))return
     if(walking){
       const {eye,aim,fov}=walking
       paint(perspective(eye,aim,fov,aspect))
       return
     }
     if(view===1)paint(map(p.x,p.z,p.yaw,Math.max(26,22/aspect)+Math.abs(s.v)*1.5,aspect,p.y),null,true,true,true)
     else{
       const {traffic,info,car:spec}=layout.session
       const {eye,aim,up,fov}=roadOrbit(p,config.orbit,spec,traffic.obstacles,info,aspect,config.low,layout)
       paint(perspective(eye,aim,fov,aspect,up),null,true)
     }
     return
   }
   const coach=garage.userData.reliefCoach
   if(coach){
     const driver=coach.getObjectByName('Near pedestrian kenji')
     if(driver)driver.visible=!!duty&&view!==0
     if(coach.userData.displays)coach.userData.displays.group.visible=false
   }
   if(duty&&coach){
     coach.userData.headlampLevel(beams,rearFog,s.gear==='R')
     coach.userData.instruments(s.wheel,s.wiperStroke,s.indicatorBits||0)
     if(view===1){
       paint(map(p.x,p.z,p.yaw,Math.max(24,21/aspect)+Math.abs(s.v)*1.5,aspect,p.y),null,true,true,true)
       return
     }
     if(view===2){
       const {traffic,info,car:coachBody}=layout.session
       const {eye,aim,up,fov}=roadOrbit(p,config.orbit,coachBody,traffic.obstacles,info,aspect,config.low,layout)
       paint(perspective(eye,aim,Math.max(fov||0,66,Math.min(91,aspect*49)),aspect,up),null,true)
       return
     }
     coach.userData.displays??=busDisplays(coach)
     coach.userData.displays.update(s,duty,layout.session.seconds,paint)
     const eye=coach.localToWorld(new V(-.61,1.832,-4.318))
     const yaw=p.yaw+config.look,pitch=(p.gradeAngle||0)+config.headPitch-.307
     const aim=local({...eye,yaw},0,eye.y+Math.tan(pitch),1)
     const fov=Math.min(116,Math.max(76,2*Math.atan(.801*aspect)/rad))
     const cabEye=perspective(eye,aim,fov,aspect)
     paint(cabEye,null,true)
     coach.userData.displays.sight.project(cabEye)
     return
   }
   const capturePaint=()=>{
     if(!plan||plan.hood)reflections.hood(()=>(highway||parking).probe.draw(paint,sprung?{...s,pose:p}:s,config,W,compact))
   }
   function direct(ratio,preview=false){
     mirrors.group.visible=dashboard.group.visible=true
     lap.update(s,config)
     if(preview){
       mirrors.update(config)
       dashboard.update(s,{...config,camera:false})
       for(const glass of mirrors.glasses)glass.material.uniforms.directOnly.value=true
     }
     cabinView.visible=true
     const eye=driverCamera(lens,p,car,config,ratio)
     const cameraView=preview?'driver':occupant.prepare(s,config,eye,ratio)
     const observer=cameraView==='side'
     const centre=mirrors.glasses[1].parent,visible=centre.visible
     try{
       if(observer)centre.visible=false
       else if(cameraView!=='feet')laminate.draw(renderer,eye,s,config,trimViews,plan?.glass===false)
       if(compact&&plan.glass)context.flush()
       trimViews.draw('driver',eye,()=>paint(eye,null,false))
     }finally{
       if(observer)centre.visible=visible
       occupant.finish()
     }
     if(preview)for(const glass of mirrors.glasses)glass.material.uniforms.directOnly.value=false
     cabinView.visible=false
   }
   // Fade out before the back edge of the streamed city tiles.
   const mirrorFar=layout.freeDrive?(layout.session.info?.road.kind==='highway'?200:92):layout.city?highway.mirrorFog.far+7:highway?1150:0
   function drawFeed(i,rt){
     if(i<3){
       const g=mirrorGeometry(p,car,config,i)
       // The curved-mirror pass only writes a full-screen quadrilateral
       // here. Its geometry and depth have already been rendered upstream.
       const planar=!(g.radius>0)
       if(rt.depthBuffer!==planar||planar&&rt.samples!==(compact?0:mirrorSamples)){
         rt.dispose()
         rt.depthBuffer=planar
         rt.samples=planar&&!compact?mirrorSamples:0
       }
       if(i===1&&planar){
         const eye=mirrorCamera(optic,g,mirrorFar||80)
         const centre=()=>trimViews.draw('centre',eye,()=>paint(eye,rt,false))
         if(stillGarage)reflections.mirror(eye,rt,s,centre)
         else centre()
       }else{
         const side=()=>{
           let hidden=false
           function capture(eye,buf){
             const render=()=>paint(eye,buf,false,false,false,!planar)
             // A shadow draw still needs the entire shell, including its
             // far side. Clip only the mirror's own colour pass.
             if(sideViews&&!shadowPending&&!config.measure&&!config.sensorCapture)sideViews.draw(i,eye,render)
             else render()
             hidden=stillGarage&&frontWheelsHidden(eye,glassCar,car)
           }
           if(planar)capture(mirrorCamera(optic,g,mirrorFar||80),rt)
           else convex(g,g.radius,rt,capture,mirrorFar||120,compact,layout.freeDrive)
           return hidden
         }
         if(stillGarage&&i!==1)reflections.side(i,g,rt,s,side)
         else side()
       }
     }else if(i===3){
       const reverse=s.gear==='R'
       if(stillGarage)reflections.rear(rt,assist&&reverse,()=>rearFeed(p,car,rt,reverse,paint))
       else rearFeed(p,car,rt,reverse,paint)
       screens.drawn(0)
     }else {paint(map(p.x,p.z,p.yaw,10.5,rt.width/rt.height,layout.freeDrive?p.y:null),rt,true,true);screens.drawn(1)}
   }
   const survey=measure.begin(config,aspect,s,car,layout)
   if(survey){
     updateField(false)
     paint(survey)
     measure.surfaces(garage,traffic,player,car,propObject,currentProp)
     return
   }
   if(config.sensorCapture){
     updateField(false)
     capture??=makeSensorCapture(renderer)
     return capture(scene,p,car,paint)
   }
   if(view===3){
     const panel=document.getElementById('fieldControls')
     const right=panel.getBoundingClientRect()
     const tall=aspect<1
     const bottom=document.getElementById('drive').hidden?document.getElementById('film'):document.getElementById('drive')
     const offset=tall?0:Math.min(.34,(canvas.clientWidth-right.left)/canvas.clientWidth)
     const top=tall?124:70
     const low=(tall?canvas.clientHeight-right.top:bottom.offsetHeight+60)
     const avail=Math.max(canvas.clientHeight*.42,canvas.clientHeight-top-low)
     const span=Math.max(tall?11.5/aspect:12/(aspect*(1-offset)),(tall?9:10.8)*canvas.clientHeight/avail)
     const dx=layout.target.x-p.x,dz=layout.target.z-p.z
     const x=p.x+Math.max(-2.35,Math.min(2.35,dx*.41))+offset*span*aspect*.5
     const z=p.z+Math.max(-2.4,Math.min(2.4,dz*.4))+span*(low-top)/(canvas.clientHeight*2)
     worldBounds={x,z,sx:span*aspect,sz:span}
     updateField(true,config,layout,car,s,worldBounds,analysis.see,analysis.report)
     paint(map(x,z,0,span,aspect),null,true,true,true)
     const preview=document.getElementById('directPreview').getBoundingClientRect()
     if(preview.width>1&&preview.height>1&&preview.y>=0&&preview.bottom<=canvas.clientHeight){
       const scaleX=W/canvas.clientWidth,scaleY=H/canvas.clientHeight
       const rect=[preview.x*scaleX,H-preview.bottom*scaleY,preview.width*scaleX,preview.height*scaleY].map(Math.round)
       updateField(false)
       const driverAspect=config.displayAspect||aspect
       if(expand>=0){
         // A recorded inspection has its own field of view. Draw the same
         // glass or camera in the inset, including any temporary kerb dip.
         const rt=ui.feeds[expand]
         if(expand<3)rt.setSize(...mirrorPixels(expand,rect[2],rect[3]))
         else rt.setSize(...rt.base)
         drawFeed(expand,rt)
         renderer.setRenderTarget(null)
       }
       renderer.setScissor(...rect);renderer.setScissorTest(true)
       renderer.clear()
       const fitted=previewRect(rect,driverAspect)
       renderer.setViewport(...fitted);renderer.setScissor(...fitted)
       if(expand>=0)ui.draw(renderer,expand,driverAspect,0,config.mirrorWet)
       else direct(driverAspect,true)
       renderer.setScissorTest(false);renderer.setViewport(0,0,W,H)
     }
     return
   }
   updateField(false)
   if(walking){
     const {eye,aim,fov}=walking
     paint(perspective(eye,aim,fov,aspect))
     return
   }
   if(config.damageCheck&&view===2&&!highway&&!duty){
     const near=damageCamera(p,config.damageCheck.mark,layout.obstacles,config.orbit-config.damageCheck.orbit)
     if(near){
       const {aim,eye,d}=near
       const fov=Math.max(44,Math.min(86,aspect*34,62+30*(1.94-d)))
       paint(perspective(eye,new V(aim.x,aim.y,aim.z),fov,aspect),null,true,true)
       return 'damage'
     }
   }
   if(view!==1)garage.userData.captureCorner?.(paint,p,s.prop,target,player,car)
   if(layout.freeDrive&&view===1){
     paint(map(p.x,p.z,p.yaw,Math.max(17,15/aspect)+Math.abs(s.v)*1.5,aspect,p.y),null,true,true,true)
     return
   }
   if(layout.freeDrive&&view===2){
     const low=p.y< -1||config.low
     const {eye,aim,up,fov}=roadOrbit(p,config.orbit,car,layout.session.traffic.obstacles,layout.session.info,aspect,config.low,layout)
     paint(perspective(eye,aim,Math.max(fov||0,58,Math.min(93,aspect*47)),aspect,up),null,true,true)
     return low?'low':undefined
   }
   if(view===1&&layout.city){
     // Keep the approach, stop bar and crossing traffic in frame together.
     // Align to the street instead of swinging with every steering correction.
     const frame={...ground,yaw:s.highway.origin.yaw}
     const boulevard=s.highway.lanes
     const eye=local(frame,-5.8*boulevard,ground.y+24+1.7*boulevard,-7.1-7.6*boulevard)
     const aim=local(frame,.42*boulevard,ground.y+1.24,7.8+6.5*boulevard)
     paint(perspective(eye,aim,Math.max(45,Math.min(85,aspect*46.5)),aspect))
     return
   }
   if(view===1){
     const b=layout.target
     const dx=Math.abs(p.x-b.x),dz=Math.abs(p.z-b.z)
     const tall=aspect<1
     if(layout.outdoor){
       const xs=[p.x,b.x,layout.start.x],zs=[p.z,b.z,layout.start.z]
       const minX=Math.min(...xs)-4.2,maxX=Math.max(...xs)+4.2
       const minZ=Math.min(...zs)-4.0,maxZ=Math.max(...zs)+4.0
       const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2
       const wSpan=Math.max(13,maxX-minX),hSpan=Math.max(11,maxZ-minZ)
       const span=Math.max(tall?17:13.5,hSpan*(tall?1.45:1.22),wSpan/aspect)
       paint(map(cx,cz+span*(tall?.07:.03),0,span,aspect),null,true,true,true)
       return
     }
     if(layout.narrowLane){
       // Keep both ends of the manoeuvre and the opposite row in view.
       // In portrait use the direction of traffic as screen-up.
       const midX=(layout.start.x+b.x)*.5
       const x=Math.max(p.x-3.6,Math.min(p.x+3.6,midX))
       const z=Math.max(p.z-(tall?3.2:2.1),Math.min(p.z+1.7,layout.aisle.center+(tall?.18:.75)))
       const length=Math.max(16,2*Math.abs(x-p.x)+8)
       const span=tall?Math.max(21,length*1.46,9.7/aspect):Math.max(11.8,length/aspect)
       paint(map(x-(tall?span*.04:0),z,tall?Math.PI/2:0,span,aspect),null,true,true,true)
       return
     }
     const span=Math.max(tall?19:15,(dz+6.6)*(tall?1.85:1.42),(dx+7.8)/aspect)
     const centerX=(b.x+p.x)/2,centerZ=(b.z+p.z)/2
     paint(map(centerX,centerZ+span*(tall?.09:.045),0,span,aspect),null,true,true,true)
     return
   }
   if(view===2){
     if(highway){
       capturePaint()
       if(config.overview){
         const {s:station,kind}=config.overview
         const service=kind==='service',toll=kind==='toll'
         const lateral=service?50.2:toll?44.75:11.7
         const target=s.highway.network.pose(station,lateral,ground.s)
         const angle=config.orbit+(service?1.329:toll?.138:1.036)
         const radius=service?73:toll?62:28
         const eye=local(target,-radius*Math.sin(angle),target.y+(service?20.7:toll?12.6:9.4),-radius*Math.cos(angle))
         const aim=local(target,0,target.y+(service?4.18:toll?3.97:1.18),0)
         paint(perspective(eye,aim,Math.max(63,Math.min(89,aspect*43)),aspect))
         return
       }
       // Use the same frame as the rendered fleet, including service
       // parking and toll queues. Free drive uses its own indexed layout.
       const {eye,aim,up,fov}=trainingOrbit(ground,config.orbit,car,highway.exposureScene.traffic,aspect,layout.city)
       const normal=layout.city?Math.min(92,Math.max(60,aspect*49)):Math.min(87,Math.max(57,aspect*46))
       paint(perspective(eye,aim,Math.max(normal,fov||0),aspect,up))
       return
     }
     if(config.low){
       const near=streetCamera(p,car,layout,config.orbit,aspect)
       if(near){
         const eye=new V(near.x,near.height,near.z)
         paint(perspective(eye,local(p,0,car.h*.31,0),near.fov,aspect),null,true,true)
         return 'low'
       }
     }
     const y=p.yaw+config.orbit
     const look=local(p,0,.4,0),eye=local({...p,yaw:y},0,layout.outdoor?8.2:6.6,layout.outdoor?-6.8:-7.9)
     paint(perspective(eye,look,Math.max(60,Math.min(103,aspect*50)),aspect),null,true,true)
     return
   }
   let shown,station
   if(expand<0){
     mirrors.update(config)
     dashboard.update(s,config,plan?.instruments===false)
     cabinView.updateMatrixWorld(true)
     driverCamera(lens,p,car,config,aspect)
     station=occupant.frame(lens,config,aspect)
     shown=sight.sync(lens,config,station)
     // Keep sight.sync's original union for hit testing and screen controls.
     if(!highway){
       const on=config.camera&&!config.cockpitMedia
       const directMask=on?paneQuery(dashboard.monitor,lens,W,H):0
       const virtual=on&&station!=='side'&&station!=='feet'?laminate.reflectionEye(lens,config):null
       const reflected=paneQuery(dashboard.monitor,virtual,Math.round(416*Math.min(aspect,1)),Math.round(416*Math.min(1/aspect,1)))
       const active=screens.demand(directMask,reflected,shown[3])
       shown=[shown[0],shown[1],shown[2],!!(active&1),!!(active&2)]
     }
     if(garage.userData.cornerRim)placeMenu(garage.userData.cornerRim,lens)
   }
   // Inset and inspection passes must use the same pixel bounds for the
   // reflection target and for compositing it into the drawing buffer.
   const insets=[]
   if(expand<0&&config.glance){
     const area=canvas.getBoundingClientRect()
     for(const [i,el] of config.glance.entries()){
       const b=el.getBoundingClientRect()
       const w=Math.round(b.width*W/area.width),h=Math.round(b.height*H/area.height)
       if(!w||!h)continue
       const x=Math.round((b.left-area.left)*W/area.width),y=Math.round((area.bottom-b.bottom)*H/area.height)
       insets[i]={x,y,w,h,margin:i===1?.029:.025}
     }
   }
   const monitorMask=plan?(shown[3]?8:0)|(shown[4]?16:0):0
   for(let i=0;i<=4;i++){
     const rt=ui.feeds[i],inset=insets[i]
     if(i<3){
       // Shrink the previously enlarged target even when its pane is now
       // off screen. Only the selected mirror needs a full-size texture.
       const size=expand===i?mirrorPixels(i,W,H):inset?mirrorPixels(i,inset.w,inset.h,inset.margin):
         !compact?rt.base:!layout.freeDrive?(i===1?[468,110]:[306,201]):
         plan.peripheral?(i===1?[260,61]:[172,113]):(i===1?[394,93]:[258,170])
       // A resize discards the target. Never expose a blank pane while
       // waiting for the next staggered update, even after a brief glance.
       if(rt.width!==size[0]||rt.height!==size[1]){
         rt.setSize(...size)
         rt.needsCapture=true
       }
     }
     if(expand>=0 ? expand!==i : !shown[i]&&!inset)continue
     if(station==='side'&&i===1)continue
     if(plan&&!plan.feed(i,monitorMask,sight.centralMirror)&&!rt.needsCapture)continue
     if(i>=3){
       // The inspector and sensor keep the original calibrated grid.
       if(expand===i){
         if(rt.samples!==mirrorSamples){rt.dispose();rt.samples=mirrorSamples}
         rt.setSize(rt.base[0]*2,rt.base[1]*2)
       }
     }
     drawFeed(i,rt)
     rt.needsCapture=false
   }
   if(expand<0){
     if(station!=='feet'&&station!=='side')capturePaint()
     direct(aspect)
     if(insets.length){
       insets.forEach(({x,y,w,h,margin},i)=>{
         renderer.setViewport(x,y,w,h)
         ui.draw(renderer,i,w/h,margin,config.mirrorWet)
       })
       renderer.setViewport(0,0,W,H)
     }
   }else{
     renderer.setRenderTarget(null)
     ui.draw(renderer,expand,aspect,0,config.mirrorWet)
   }
 }
 return {load,draw,queue,pointAt,measure,releaseWalk,get world(){return garage},get coachSight(){return garage?.userData.activeHeavy?.displays.sight??garage?.userData.reliefCoach?.userData.displays?.sight},get sight(){return sight}}
}
