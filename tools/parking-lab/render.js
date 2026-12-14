import {streetCamera,updateWheels} from './exterior.js'
import {rearOpening} from './rear-opening.js'
import {referenceTracks} from './footprint.js'
import {tireWidth,tireRadius} from './footprint.js'
import {feedRect,previewRect} from './display.js'
import {makeSight} from './sight.js'
import {makeMirrors} from './mirror-mesh.js'
import {makeDashboard} from './dashboard.js'
import {makeCabin} from './cabin3d.js'
import {makeField} from './field.js'
import {makeProp} from './practiceprops.js'
import {makeConvex} from './convex.js'
import {driverCamera,mirrorCamera,mirrorGeometry} from './optics.js'
import {makeSensorCapture} from './sensor-render.js'
import {makeRearFeed} from './rear-feed.js'
import * as T from 'three'
import {makeCar,setOutdoorEnv} from './cars.js'
import {syncWorldLight,makeOutdoorPMREM} from './world-light.js'
import {buildGarage} from './garage.js'
import {buildOutdoor} from './outdoor-world.js'
import {makePhysicsXray} from './physics-xray.js'
import {angles,corners} from './physics.js'
import {forecast} from './motor.js'
import {plan} from './fallback.js'
import {makeMeasureCamera} from './measure-camera.js'

const rad=Math.PI/180, V=T.Vector3
function local(p,x,h,f){
  return new V(p.x+x*Math.cos(p.yaw)+f*Math.sin(p.yaw),h,p.z+x*Math.sin(p.yaw)-f*Math.cos(p.yaw))
}
function place(obj,p){
  obj.position.set(p.x,0,p.z)
  obj.rotation.y=-p.yaw
}
export function blind(car,config){
  const eye=car.eye+config.height/100, nose=car.h*.49, reach=car.l/2-.08-config.seat/100
  return nose*reach/(eye-nose)
}
// Full-screen and inset inspection views sample the physical glass feeds.
// No additional camera, extra field of view, or second reflection.
export function composite(floatRT=false){
  const type=floatRT?T.HalfFloatType:T.UnsignedByteType
  const feeds=[[408,268],[720,170],[408,268],[600,330],[264,330]].map(([w,h])=>{
    const rt=new T.WebGLRenderTarget(w,h,{samples:2,type})
    rt.base=[w,h]
    return rt
  })
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={picture:{value:null},rect:{value:new T.Vector4()},mirror:{value:false},insetView:{value:false}}
  const shader=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 q; uniform sampler2D picture;uniform vec4 rect;uniform bool mirror;uniform bool insetView;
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
        gl_FragColor=vec4(b>1.?tone:texture2D(picture,vec2(1.-p.x,p.y)).rgb,1.);
      }else if(max(d.x,d.y)>1.||(mirror&&dot(d*d,d*d)>1.))gl_FragColor=vec4(.004,.008,.011,1.);
      else gl_FragColor=vec4(texture2D(picture,vec2(1.-p.x,p.y)).rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),shader))
  return {feeds,draw(renderer,zoom,aspect,border=0){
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
    center.needsUpdate=true;tangent.needsUpdate=true;pos.needsUpdate=true;g.setDrawRange(0,6*Math.max(0,pts.length-1))
  }
}
export function makeRenderer(canvas,cabin,textures){
 const context=canvas.getContext('webgl2',{antialias:true,alpha:false})
 if(!context)return {flat:true,load(){},draw(s,config,layout,car){plan(canvas,layout,car,s,config.assist,config.extraTracks,null,config.xray)}}
 const renderer=new T.WebGLRenderer({canvas,context,antialias:true})
 renderer.autoClear=false
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 const floatRT=!!(context.getExtension('EXT_color_buffer_float')||context.getExtension('EXT_color_buffer_half_float'))
 const scene=new T.Scene(), lens=new T.PerspectiveCamera(45,1,.045,120)
 const ortho=new T.OrthographicCamera(-1,1,1,-1,.01,60),ui=composite(floatRT)
 const outdoorFog=new T.FogExp2(0xd6e6f4,.0082)
 let outdoorEnvRT=null
 const measure=makeMeasureCamera(scene)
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
 const optic=new T.PerspectiveCamera(),convex=makeConvex(renderer),rearFeed=makeRearFeed(renderer)
 let cabinView,mirrors,dashboard,sight,propObject,currentProp,worldBounds
 let garage,roof,target,player,traffic,glassCar,windowMask,garageKey,capture
 function disposeObject(obj){
   if(!obj)return
   obj.traverse(m=>{m.geometry?.dispose();m.material?.map?.dispose();m.material?.dispose()})
   scene.remove(obj)
 }
 function load(layout,car){
   measure.clear()
   disposeObject(cabinView)
   cabinView=makeCabin(car,textures)
   mirrors=makeMirrors(car,ui.feeds)
   dashboard=makeDashboard(car,ui.feeds,textures)
   cabinView.add(mirrors.group,dashboard.group)
   scene.add(cabinView)
   sight=makeSight(cabinView,mirrors,dashboard)
   setOutdoorEnv(!!layout.outdoor)
   syncWorldLight(!!layout.outdoor,layout.start?.yaw||0,layout.outdoorSpec?.theme==='hutong')
   if(layout.outdoor&&!outdoorEnvRT)outdoorEnvRT=makeOutdoorPMREM(renderer)
   scene.environment=layout.outdoor?outdoorEnvRT.texture:null
   renderer.toneMapping=layout.outdoor?T.ACESFilmicToneMapping:T.NoToneMapping
   renderer.toneMappingExposure=layout.outdoor?1.08:1.0
   const nextKey=JSON.stringify([layout.outdoorKind||'',layout.bays,layout.target,layout.aisle,layout.pillars,layout.walls,layout.decor,layout.parked])
   if(garage){
     windowMask.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
     if(nextKey!==garageKey)garage.traverse(m=>{
       m.geometry?.dispose()
       const ms=Array.isArray(m.material)?m.material:[m.material]
       for(const mat of ms){mat?.map?.dispose();mat?.bumpMap?.dispose();mat?.roughnessMap?.dispose();mat?.dispose()}
       if(m.isInstancedMesh)m.dispose()
     })
     traffic.traverse(m=>{if(m.material?.isShaderMaterial && m.material.uniforms.paint)m.material.dispose()})
     scene.remove(traffic)
     if(nextKey!==garageKey)scene.remove(garage)
   }
   if(nextKey!==garageKey)garage=layout.outdoor?buildOutdoor(scene,layout,textures):buildGarage(scene,layout,textures)
   garageKey=nextKey
   roof=garage.getObjectByName('ceiling')
   target=garage.getObjectByName('target')
   traffic=new T.Group();scene.add(traffic)
   const enableCarShadows=obj=>{
     if(!layout.outdoor)return
     obj.traverse(m=>{if(m.isMesh&&m.name!=='Wheel contact')m.castShadow=true})
   }
   for(const p of layout.parked){
     const obj=makeCar(p),bay=layout.bays.find(b=>b.x===p.x&&b.z===p.z)
     obj.userData.sensorLabel=(bay?bay.id+' 号位 · ':'邻车 · ')+p.name
     enableCarShadows(obj)
     place(obj,p);traffic.add(obj)
   }
   player=makeCar({...car,color:car.color||0xf4f7fa});enableCarShadows(player);traffic.add(player)
   glassCar=makeCar({...car,color:car.color||0xf4f7fa,noHousing:true});enableCarShadows(glassCar);traffic.add(glassCar)
   windowMask=new T.Group()
   const trim=new T.MeshBasicMaterial({color:0x191e22})
   // Centre-mirror visibility is restricted to the back glass. Enclose
   // the path from the mirror to that aperture so extreme pitch or yaw
   // cannot look around a finite mask, or through the floor under it.
   const {rear,crown}=rearOpening(car)
   const length=rear+1,mid=rear-length/2
   function shade(x,y,w,h){
     const strip=new T.Mesh(new T.BoxGeometry(w,h,length),trim)
     strip.position.set(x,y,mid);windowMask.add(strip)
   }
   shade(0,-.01,car.w,.02)
   shade(0,crown+.01,car.w,.02)
   for(const sign of [-1,1])shade(sign*(car.w/2+.01),crown/2,.02,crown)
   traffic.add(windowMask)
 }
 function perspective(eye,to,hfov,aspect){
   lens.position.copy(eye);lens.lookAt(to);lens.aspect=aspect
   lens.fov=2*Math.atan(Math.tan(rad*hfov/2)/aspect)/rad
   lens.updateProjectionMatrix();return lens
 }
 function map(x,z,yaw,span,aspect){
   ortho.left=-span*aspect/2; ortho.right=-ortho.left
   ortho.top=span/2; ortho.bottom=-ortho.top
   ortho.position.set(x,18,z);ortho.up.set(Math.sin(yaw),0,-Math.cos(yaw))
   ortho.lookAt(x,0,z);ortho.updateProjectionMatrix();return ortho
 }
 function pointAt(u,v){
   if(!worldBounds)return null
   const {x,z,sx,sz}=worldBounds
   return {x:x+(u-.5)*sx,z:z+(v-.5)*sz}
 }
 function draw(s,config,layout,car,analysis){
   const {view,expand}=config,p=s.pose,a=angles(car,s.wheel)
   const assist=config.assist&&!config.measure
   const dpr=Math.min(window.devicePixelRatio,1.75,1920/canvas.clientWidth)
   const W=Math.round(canvas.clientWidth*dpr),H=Math.round(canvas.clientHeight*dpr),aspect=W/H
   if(!W||!H)return
   if(W!==canvas.width||H!==canvas.height)renderer.setSize(W,H,false)
   if(currentProp!==s.prop){
     disposeObject(propObject)
     currentProp=s.prop;propObject=null
     if(currentProp){propObject=makeProp(currentProp);propObject.userData.sensorLabel=currentProp.name||'练习障碍物';scene.add(propObject)}
   }
   cabinView.visible=false
   place(cabinView,p)
   // Do not sample a render target while it is attached to the framebuffer.
   mirrors.group.visible=dashboard.group.visible=false
   place(player,p);place(glassCar,p);place(windowMask,p)
   garage.userData.updateSensors?.(p,car,s.gear==='R',!!s.braking)
   updateWheels(player,a,s);updateWheels(glassCar,a,s)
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
   syncWorldLight(!!layout.outdoor,p.yaw,layout.outdoorSpec?.theme==='hutong')
   let shadowPending=!!layout.outdoor&&!config.sensorCapture
   function paint(camera,rt=null,body=true,traces=false,overlay=false,sideFeed=false,cubeFace=0){
     glassCar.visible=sideFeed||rt===ui.feeds[0]||rt===ui.feeds[2];windowMask.visible=rt===ui.feeds[1]
     player.visible=body;roof.visible=layout.outdoor?!camera.isOrthographicCamera:camera.position.y<(config.measure&&view===2?2.35:2.78)
     path.visible=assist&&traces;front.visible=assist&&traces&&body
     tread.visible=overlay&&assist
     physicsXray.group.visible=xrayActive&&traces&&body&&!rt
     scene.fog=(layout.outdoor&&!camera.isOrthographicCamera&&!config.sensorCapture)?outdoorFog:null
     if(shadowPending&&(body||glassCar.visible||!rt)){
       renderer.shadowMap.needsUpdate=true
       shadowPending=false
     }
     if(windowMask.visible)cabinView.visible=true
     renderer.setRenderTarget(rt,cubeFace);renderer.clear();renderer.render(scene,camera)
     if(windowMask.visible)cabinView.visible=false
   }
   function direct(ratio,preview=false){
     mirrors.group.visible=dashboard.group.visible=true
     if(preview){
       mirrors.update(config)
       dashboard.update(s,{...config,camera:false})
       for(const glass of mirrors.glasses)glass.material.uniforms.directOnly.value=true
     }
     cabinView.visible=true
     paint(driverCamera(lens,p,car,config,ratio),null,false)
     if(preview)for(const glass of mirrors.glasses)glass.material.uniforms.directOnly.value=false
     cabinView.visible=false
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
   if(config.showroom){
     updateField(false)
     const y=p.yaw+config.orbit
     const look=local(p,0,car.h*.43,0)
     const dist=(4.85+car.l*.25)*Math.max(1,1/aspect)
     const eye=local({...p,yaw:y},0,1.62+.025*dist,dist)
     for(const obj of traffic.children){
       const dx=obj.position.x-eye.x,dz=obj.position.z-eye.z
       obj.visible=Math.hypot(dx,dz)>dist+1
     }
     target.visible=false
     paint(perspective(eye,look,Math.max(56,Math.min(95,aspect*39)),aspect),null,true)
     for(const obj of traffic.children)obj.visible=true
     return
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
       renderer.setScissor(...rect);renderer.setScissorTest(true)
       renderer.clear()
       const fitted=previewRect(rect,driverAspect)
       renderer.setViewport(...fitted);renderer.setScissor(...fitted)
       direct(driverAspect,true)
       renderer.setScissorTest(false);renderer.setViewport(0,0,W,H)
     }
     return
   }
   updateField(false)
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
   let shown
   if(expand<0){
     mirrors.update(config)
     dashboard.update(s,config)
     cabinView.updateMatrixWorld(true)
     shown=sight.sync(driverCamera(lens,p,car,config,aspect),config)
   }
   for(let i=0;i<=4;i++){
     if(expand>=0 ? expand!==i : !shown[i]&&!(config.glance&&i<3))continue
     const rt=ui.feeds[i],scale=expand===i?2:1
     rt.setSize(rt.base[0]*scale,rt.base[1]*scale)
     const ratio=rt.width/rt.height
     if(i<3){
       const g=mirrorGeometry(p,car,config,i)
       if(g.radius>0)convex(g,g.radius,rt,(lens,buf)=>paint(lens,buf,false,false,false,true))
       else paint(mirrorCamera(optic,g),rt,false)
     }else if(i===3){
       rearFeed(p,car,rt,s.gear==='R',paint)
     }else paint(map(p.x,p.z,p.yaw,10.5,ratio),rt,true,true)
   }
   if(expand<0){
     direct(aspect)
     if(config.glance){
       const area=canvas.getBoundingClientRect()
       for(const [i,el] of config.glance.entries()){
         const b=el.getBoundingClientRect()
         const w=Math.round(b.width*W/area.width),h=Math.round(b.height*H/area.height)
         if(!w||!h)continue
         const x=Math.round((b.left-area.left)*W/area.width),y=Math.round((area.bottom-b.bottom)*H/area.height)
         renderer.setViewport(x,y,w,h)
         ui.draw(renderer,i,w/h,i===1?.029:.025)
       }
       renderer.setViewport(0,0,W,H)
     }
   }else{
     renderer.setRenderTarget(null)
     ui.draw(renderer,expand,aspect)
   }
 }
 return {load,draw,pointAt,measure,get sight(){return sight}}
}
