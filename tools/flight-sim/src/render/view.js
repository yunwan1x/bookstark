import * as T from 'three'
import skyUrl from '../../assets/sky.webp'
import coastUrl from '../../assets/coastal-sky.webp'
import sunsetUrl from '../../assets/dusk.webp'
import cloudUrl from '../../assets/cloud.webp'
import ridgeUrl from '../../assets/ridge.webp'
import roadUrl from '../../assets/tarmac.webp'
import {hangarBuilding,hangarTextures} from './hangar.js'
import {airframe} from './aircraft.js'
import {airport} from './airport.js'
import {towTractor} from './tow-tractor.js'
import {passengerCabin,cabinTextures} from './passenger.js'
import {firstHall,worldPoint,aisle,exits,floorHeight,upperRise} from '../sim/walk.js'
import {walkScene} from './airport-walk.js'
import {cityTextures} from './city.js'
import {harbour} from './harbour.js'
import {geography,canvas} from './terrain.js'
import {mesh,dispose,randomSequence} from './primitives.js'
import {ocean} from './ocean.js'
import {trucks} from '../sim/runway.js'
import {wheelSpray} from './spray.js'
import {floorReflection} from './reflection.js'
import {photographicLens} from './lens.js'
import {probe} from './probe.js'
import epoxy from '../../assets/epoxy.webp'
import {clamp} from '../sim/aero.js'

function softDisc() {
  const c=canvas(128,128),g=c.getContext('2d')
  const grad=g.createRadialGradient(64,64,5,64,64,64)
  grad.addColorStop(0,'rgba(255,255,255,1)')
  grad.addColorStop(.45,'rgba(255,255,255,.54)')
  grad.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=grad
  g.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}

// The sunset is a wide photograph. Feather its horizontal wrap in both
// projection passes so a change of heading cannot reveal a vertical edge.
const sunsetSample=`
  vec3 skySample(sampler2D source,vec2 pos){
    vec3 original=texture2D(source,pos).rgb;
    float edge=fract(pos.x+.5)-.5;
    vec3 left=texture2D(source,vec2(.934+.38*edge,pos.y)).rgb;
    vec3 right=texture2D(source,vec2(.066+.38*edge,pos.y)).rgb;
    vec3 joined=mix(left,right,smoothstep(-.055,.055,edge));
    return mix(joined,original,smoothstep(.017,.085,abs(edge)));
  }`
function skyDome(scene,map,night,sunset,ridge,hk,hangar,coast) {
  const globe=mesh(scene,new T.SphereGeometry(1,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{coast:{value:coast||map},lowerSky:{value:+!!coast},mountainAz:{value:hangar?.285:.852},highlands:{value:+hk},sky:{value:map},ridge:{value:ridge},fogColor:{value:scene.fog.color},dusk:{value:+sunset},night:{value:+night}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;}`,
    fragmentShader:`${sunsetSample}\nuniform sampler2D sky,ridge,coast;uniform float lowerSky;uniform vec3 fogColor;uniform float highlands,dusk,night,mountainAz;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float az=atan(d.z,d.x)/6.2831853+.5;
        float v=asin(d.y)/3.1415926;
        float high=smoothstep(4200.,9200.,cameraPosition.y);
        vec2 uv=mix(vec2(az*2.+.06,.497+1.8*v),vec2(az*3.-.119,.395+3.68*v/(1.+max(-v,0.)*2.)),dusk);
        vec3 col=dusk>.5?skySample(sky,uv):texture2D(sky,uv).rgb;
        col*=mix(vec3(1.),vec3(.79,.92,1.22),dusk);
        float luma=dot(col,vec3(.21,.72,.07));
        col=mix(col,vec3(luma),.16*(1.-dusk));
        col=mix(col,col*vec3(.027,.036,.067),night);
        col=mix(fogColor,col,mix(smoothstep(-.005,.037,v+dusk*.019),1.,high));
        float coastal=lowerSky*(1.-smoothstep(260.,1300.,cameraPosition.y))*(1.-smoothstep(.116,.184,v));
        vec3 wisps=texture2D(coast,vec2(4.*az-.08,.012+5.38*v)).rgb;
        col=mix(col,mix(fogColor,wisps,smoothstep(-.004,.018,v)),coastal);
        float hills=(1.-smoothstep(.037,.092,abs(az-mountainAz)))*(1.-smoothstep(26.,520.,cameraPosition.y));
        hills*=highlands*smoothstep(-.004,.001,v)*(1.-smoothstep(.048,.073,v))*(1.-dusk)*(1.-night);
        vec3 distant=texture2D(ridge,vec2((az-mountainAz)*10.8+.45,.086+14.3*v)).rgb;
        col=mix(col,mix(distant,fogColor,.068),hills*.94);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
  if(coast)globe.material.userData.textures=[coast]
  globe.frustumCulled=false
  globe.renderOrder=-20
}

function cloudDeck(scene,map,sky,sunset,night) {
  const rand=randomSequence(2222)
  const layer=new T.Group()
  map.colorSpace=T.SRGBColorSpace
  const mats=[.31,.6,.8].map(opacity=>new T.SpriteMaterial({map,opacity,transparent:true,depthWrite:false,
    color:sunset?0xf0bc9d:0xffffff}))
  for(let i=0;i<17;i++){
    const cx=(rand()-.4)*46000,cz=4200-rand()*40000
    const cy=1330+rand()*2100
    for(let j=0;j<3;j++){
      const puff=new T.Sprite(mats[j])
      puff.position.set(cx+(rand()-.5)*2200,cy+rand()*380,cz+(rand()-.5)*750)
      const w=540+rand()*2250
      puff.scale.set(w,w*(rand()*.23+.19),1)
      layer.add(puff)
    }
  }
  scene.add(layer)
  // Lower cloud sheet allows the nearby terrain to show through below the horizon.
  const clouds=mesh(scene,new T.SphereGeometry(1,48,32),new T.ShaderMaterial({
    side:T.BackSide,transparent:true,depthWrite:false,
    uniforms:{sky:{value:sky},opacity:{value:1}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*2200.,1.);}`,
    fragmentShader:`${sunsetSample}\nuniform sampler2D sky;uniform float opacity;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float v=asin(d.y)/3.1415926;
        float az=atan(d.z,d.x)/6.2831853+.5;
        vec2 uv=vec2(az*3.-.119,max(.01,.395+3.68*v/(1.+max(-v,0.)*2.)));
        vec3 col=skySample(sky,uv)*vec3(.79,.92,1.22);
        float fade=mix(.07,.995,smoothstep(-.138,-.073,v));
        col=mix(vec3(.077,.125,.178),col,smoothstep(-.152,-.066,v));
        gl_FragColor=vec4(col,fade*opacity*(1.-smoothstep(-.023,.003,v)));
        #include <colorspace_fragment>
      }`
  }))
  clouds.frustumCulled=false
  clouds.renderOrder=-8
  return function update(a) {
    layer.position.x=a.time*5
    const visibility=T.MathUtils.smoothstep(a.h,290,1140)*(1-T.MathUtils.smoothstep(a.h,5900,7200))
    layer.visible=!night && visibility>0
    mats.forEach((mat,i)=>mat.opacity=visibility*[.31,.6,.8][i])
    clouds.visible=sunset && a.h>5500
    clouds.material.uniforms.opacity.value=T.MathUtils.smoothstep(a.h,5500,9150)
  }
}

export function renderer(canvasEl,deck) {
  const device=new T.WebGLRenderer({canvas:canvasEl,antialias:true,alpha:false,powerPreference:'high-performance'})
  const gl=device.getContext(), info=gl.getExtension("WEBGL_debug_renderer_info")
  const software=info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const camera=new T.PerspectiveCamera(55,1,.32,94000)
  device.shadowMap.enabled=true
  device.shadowMap.type=T.PCFShadowMap
  device.toneMapping=T.ACESFilmicToneMapping
  device.toneMappingExposure=1.01
  // Keep at most one software-rendered frame in flight. Input and physics still
  // run at the display cadence when the GPU is busy.
  let tractor,fence,walkAssets,disc,cabin,cabinMaps,look=0,elevation=0
  function available(){
    if(!fence)return true
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return false
    gl.deleteSync(fence)
    fence=null
    return true
  }
  let inspectFlow=false,lens,mirror,spray,sea,sun,high,landing,world,scene,plane,shadow,clouds,dusk,level=1,orbit=0,tilt=.18,radius=112
  const target=new T.Vector3(),eye=new T.Vector3(),local=new T.Vector3()
  function resize() {
    const w=canvasEl.clientWidth, h=canvasEl.clientHeight
    if(!w||!h)return
    device.setPixelRatio(Math.min(devicePixelRatio,level,(software ? 1360 : 2100)/w))
    device.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvasEl)
  function resetOrbit(hangar=false,view='external',analysis=false) {
    inspectFlow=analysis&&view==='external'
    if(inspectFlow){orbit=-2.21;radius=112;tilt=.49;return}
    if(view==='terminal'){orbit=0;tilt=0;radius=176;return}
    orbit=view==='tail'?.095:view==='engine'?(hangar?3.615:2.02):view==='side'?2.509:hangar?2.53:high?.541:.60
    radius=view==='tail'?111:view==='side'?222:hangar?87:high?81:97
    tilt=view==='tail'?-.088:view==='engine'?(hangar?-.078:-.195):view==='side'?-.036:hangar?.062:high?.133:.211
  }
  function clear() {
    if(!scene)return
    if(fence)gl.deleteSync(fence)
    fence=null
    scene.userData.sky.dispose()
    scene.userData.ridge.dispose()
    scene.environment.dispose()
    sun.shadow.dispose()
    lens?.dispose()
    lens=null
    mirror?.dispose()
    mirror=spray=null
    sea?.dispose()
    sea=null
    dispose(scene)
    scene=null
    world=plane=clouds=shadow=walkAssets=disc=cabin=cabinMaps=null
    device.renderLists.dispose()
  }
  async function open(a,weather,quality,hangar) {
    clear()
    high=a.id==='cruise'
    resetOrbit(hangar)
    level=quality
    resize()
    const loader=new T.TextureLoader()
    const [ridge,materials,geo,sky,road,puff,coast]=await Promise.all([loader.loadAsync(ridgeUrl),hangar?hangarTextures(loader):cityTextures(loader),hangar?{surface:()=>0}:geography(a.region),loader.loadAsync(weather==='sunset'?sunsetUrl:skyUrl),loader.loadAsync(hangar?epoxy:roadUrl),loader.loadAsync(cloudUrl),!hangar&&weather==='day'?loader.loadAsync(coastUrl):null])
    if(coast){coast.wrapS=T.MirroredRepeatWrapping;coast.colorSpace=T.SRGBColorSpace}
    sky.colorSpace=T.SRGBColorSpace
    sky.wrapS=weather==='sunset'?T.RepeatWrapping:T.MirroredRepeatWrapping
    scene=new T.Scene()
    world=geo
    deck.lighting(weather)
    dusk=weather==='night'
    const sunset=weather==='sunset'
    const horizon=dusk?0x263446:high?0x637d9c:sunset?0xb0a3a3:0xb8cde2
    scene.fog=new T.FogExp2(horizon,dusk?.000185:high?.000029:.000064)
    scene.userData.density=scene.fog.density
    scene.userData.horizon=horizon
    scene.userData.sky=sky
    scene.userData.ridge=ridge
    ridge.colorSpace=T.SRGBColorSpace
    ridge.wrapS=T.MirroredRepeatWrapping
    skyDome(scene,sky,dusk,sunset,ridge,a.region.id==='hk',hangar,coast)
    scene.environment=probe(sky,hangar,software,materials,road)
    scene.environmentIntensity=dusk?.17:hangar?1.14:sunset?.69:.92
    if(geo.ground)scene.add(geo.ground)
    const ambient=new T.HemisphereLight(dusk?0x9bb9ff:sunset?0xc1d4ff:hangar?0xe0edff:0xf1f2ff,dusk?0xcda980:sunset?0x4a5775:0xae9c86,dusk?.7:hangar?.69:1.02)
    scene.add(ambient)
    sun=new T.DirectionalLight(dusk?0xbac7ff:sunset?0xffb279:hangar?0xffead4:0xffdcb5,dusk?.61:hangar?1.18:sunset?2.85:2.18)
    sun.castShadow=true
    const size=software||level<1?1024:2048
    sun.shadow.mapSize.set(size,size)
    Object.assign(sun.shadow.camera,{left:-53,right:53,top:53,bottom:-53,near:5,far:300})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias=-.00009
    sun.shadow.normalBias=.033
    sun.shadow.radius=1.4
    sun.userData.offset=new T.Vector3(sunset?-29:74,sunset?23:112,sunset?-124:-48)
    scene.add(sun,sun.target)
    if(sunset||dusk){
      const rim=new T.DirectionalLight(dusk?0xffdcb4:0xffcf99,dusk?1.04:.52)
      rim.position.set(1,.15,.41)
      scene.add(rim)
    }
    if(dusk){
      const flood=new T.DirectionalLight(0xffd6a5,.94)
      flood.position.set(-.88,.34,.72)
      scene.add(flood)
    }
    if (hangar) {
      mirror=hangarBuilding(scene,a.s,road,software,materials)
    } else {
      sea=ocean(scene,a.region,weather)
      const runway=airport(scene,a.region,road,dusk,a.wet,materials)
      if(a.wet){
        mirror=floorReflection(runway,software,true)
        spray=wheelSpray(scene)
        scene.traverse(obj=>{if(obj.isLight||obj.isPoints)obj.layers.enable(1)})
      }
      harbour(scene,a.region,geo,dusk,materials,sunset)
    }
    plane=airframe({sky,ridge,hk:a.region.id==='hk',environment:scene.environment,dusk,sunset,hangar})
    await plane.ready
    scene.add(plane.root)
    tractor=hangar?null:towTractor(scene)
    plane.root.traverse(obj=>{
      if(a.wet)obj.layers.enable(1)
      if(obj.isMesh&&!obj.material?.transparent&&!obj.material?.isMeshBasicMaterial) {
        obj.castShadow=true
        obj.receiveShadow=true
      }
    })
    disc=softDisc()
    shadow=mesh(scene,new T.PlaneGeometry(64,81),new T.MeshBasicMaterial({map:disc,color:0x000000,transparent:true,opacity:.66,depthWrite:false}))
    shadow.rotation.x=-Math.PI/2
    landing=new T.Group()
    for(const [x,z] of trucks){
      const contact=mesh(landing,new T.PlaneGeometry(x?6.8:4.6,x?7.7:4.4),new T.MeshBasicMaterial({map:disc,color:0x000000,transparent:true,opacity:.94,depthWrite:false}),x,.054,z)
      contact.rotation.x=-Math.PI/2
    }
    scene.add(landing)
    clouds=cloudDeck(scene,puff,sky,sunset,dusk)
    const images=new Set()
    scene.traverse(obj=>{
      for(const mat of [obj.material].flat()){
        if(mat?.map?.image?.decode)images.add(mat.map.image)
      }
    })
    await Promise.allSettled([...images].map(img=>img.decode()))
    geo.barriers=scene.userData.barriers||[]
    return geo
  }
  async function prepareCabin(){
    if(cabin)return
    cabinMaps=await cabinTextures()
    cabin=passengerCabin(scene,cabinMaps,Math.max(0,scene.environmentIntensity-.17)*1.33)
    cabin.visible=false
  }
  async function prepareWalk(a){
    await prepareCabin()
    if(!walkAssets)walkAssets=await walkScene(scene,a,plane,disc,cabin,cabinMaps)
  }
  function frame(a,view,analysis,hangar,vectors,walk=null) {
    if(!world)return
    walkAssets?.show(!!walk)
    plane.update(a,analysis,vectors)
    tractor?.(a)
    const guest=view==='cockpit'&&deck.guest!=null&&!!cabin
    plane.root.visible=view!=='cockpit'||guest
    if(cabin){
      if(!walk){
        plane.hull.visible=!guest
        cabin.visible=cabin.userData.fill.visible=guest
      }
      if(guest){
        cabin.quaternion.copy(plane.root.quaternion)
        cabin.position.set(0,floorHeight-5.5,0).applyQuaternion(cabin.quaternion).add(plane.root.position)
      }
      if(walk||guest)cabin.userData.sync(a,!!walk)
    }
    shadow.visible=a.h<66 && a.s>0 && a.s<a.region.length
    shadow.position.set(a.x,.075,-a.s)
    shadow.material.opacity=(hangar?.29:.66)*clamp(1-a.h/66,0,1)
    shadow.scale.set(hangar?.53:1,hangar?1.13:1,1)
    shadow.rotation.set(-Math.PI/2,-a.yaw,0,'YXZ')
    landing.visible=shadow.visible&&a.h<1.2&&a.gear>.8
    if(landing.visible)landing.children.forEach((spot,i)=>{
      spot.visible=a.ground.loads[i]>.0001
      spot.material.opacity=.6+.34*clamp(a.ground.loads[i]*5,0,1)
    })
    landing.position.set(a.x,0,-a.s)
    landing.rotation.y=-a.yaw
    const observing=view==='terminal'
    // The sun follows the aircraft in flight. On the fixed platform a wider
    // static shadow frustum also resolves the eaves, glazing and service road.
    const shadowMode=walk?'walk':observing?'airport':'aircraft'
    if(shadowMode!==sun.userData.shadowMode){
      sun.userData.shadowMode=shadowMode
      const extent=walk?25:observing?345:53
      Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,far:observing?1420:300})
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias=observing?.18:.033
      sun.shadow.needsUpdate=true
      sun.shadow.autoUpdate=!observing
    }
    if(walk){
      const focus=worldPoint(a,walk.x,walk.z)
      sun.target.position.set(focus.x,walk.height,focus.z)
    }else if(observing)sun.target.position.set(a.region.id==='hk'?-315:315,18,-firstHall(a.region)-495)
    else sun.target.position.copy(plane.root.position)
    sun.position.copy(sun.target.position).addScaledVector(sun.userData.offset,observing?4.4:1)
    clouds(a)
    sea?.update(a)
    for(const cell of scene.children){
      if(cell.userData.district){
        const sphere=cell.boundingSphere
        cell.visible=sphere.center.distanceTo(plane.root.position)<sphere.radius+(dusk?9500:18400)
      }
    }
    if(camera.view?.enabled){
      camera.clearViewOffset()
      camera.aspect=canvasEl.clientWidth/canvasEl.clientHeight
    }
    const aspect=camera.aspect
    const narrow=Math.min(aspect/1.58,1)
    camera.fov=54
    if(walk){
      walkAssets.frame(camera,walk)
    }else if(guest){
      if(deck.guest===4)camera.position.set(-1.21,1.456,-28.605)
      else if(deck.guest===3)camera.position.set(0,upperRise+1.49,-28.92)
      else camera.position.set(-aisle,1.61,exits[deck.guest]-4.1)
      camera.position.applyQuaternion(cabin.quaternion).add(cabin.position)
      camera.quaternion.copy(cabin.quaternion)
      camera.rotateY((deck.guest===4?0:Math.PI)+look)
      camera.rotateX(elevation-.08)
      camera.fov=aspect<1?80:66
    }else if(view==='cockpit') {
      camera.position.set(0,4.08,-32.3).applyQuaternion(plane.root.quaternion).add(plane.root.position)
      camera.quaternion.copy(plane.root.quaternion)
      const altitudeLook=clamp(a.h/1100,0,1)
      const framing=deck.optics(canvasEl)
      const wide=framing.wide
      if(hangar)camera.rotateY(-.192)
      camera.rotateX(hangar?-.167:a.descent?(wide?-.256:-.211):-(wide?.302:.203)-.225*altitudeLook)
      camera.fov=hangar?48:a.descent?39:52
      camera.setViewOffset(1672,941,framing.ox+(wide&&!hangar?305:0),framing.oy,framing.w,framing.h)
    } else if(view==='external'&&a.ground.tug&&!analysis){
      camera.position.set(-16,-.97,-45).applyQuaternion(plane.root.quaternion).add(plane.root.position)
      camera.lookAt(target.set(0,-2.725,-31).applyQuaternion(plane.root.quaternion).add(plane.root.position))
      camera.fov=42
    } else if (view==='terminal') {
      // Fixed platform overlooking the apron. Pan and tilt turn the lens in place.
      const side=a.region.id==='hk'?-1:1
      camera.position.set(side*37,11,-firstHall(a.region)-170)
      camera.rotation.set(.145+tilt,-side*.706+orbit,0,'YXZ')
      camera.fov=clamp(29*radius/176/Math.max(.64,narrow),7,64)
    } else if (view==='wing') {
      camera.position.set(-6.5,1.25,-18.7).applyQuaternion(plane.root.quaternion).add(plane.root.position)
      camera.quaternion.copy(plane.root.quaternion)
      camera.rotateY(2.344)
      camera.rotateX(-.192)
      camera.fov=36
    } else {
      const range=hangar?Math.min(104,radius/Math.max(.39,narrow)):radius/Math.max(.39,narrow)
      const angle=orbit-a.yaw
      target.copy(plane.root.position)
      if(view==='engine'){
        if(hangar)local.set(13.47,-2.81,-5.1)
        else local.set(21.8,-1.78+clamp(a.air.lift/(a.mass*9.80665),-.42,1.65)*.71,2.78)
        local.applyQuaternion(plane.root.quaternion)
        target.add(local)
      }
      if(view==='tail')target.y+=4.16
      if(view==='side')target.add(local.set(0,2.26,7.9).applyQuaternion(plane.root.quaternion))
      if(inspectFlow){
        const offset=aspect>1.36?10.7:2
        target.x-=Math.cos(angle)*offset
        target.z+=Math.sin(angle)*offset
        target.y+=1
      }else if(high && view==='external')target.add(local.set(0,1,3).applyQuaternion(plane.root.quaternion))
      const dist=view==='engine'?(hangar?12.36:radius*.137)/Math.max(.45,narrow):range
      eye.set(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt))
      camera.position.copy(eye.multiplyScalar(dist)).add(target)
      camera.position.y=clamp(camera.position.y,view==='side'?2.3:1.35,hangar?27:Infinity)
      camera.lookAt(target)
      camera.fov=inspectFlow?31:view==='engine'&&!hangar?25:hangar?Math.min(104,(view==='engine'?25.9:37)/Math.max(.35,narrow)):view==='tail'?24:view==='side'?10.55:high?32:41
    }
    camera.near=walk||guest?.058:view==='engine'?.22:hangar?.15:view==='cockpit'?clamp(2+a.h*.058,2,45):view==='wing'?6.1:9
    camera.far=walk?19000:hangar?510:94000
    const telephoto=view==='side'&&!dusk&&a.h<180
    const ambientHaze=!hangar&&!dusk&&!high?(1-T.MathUtils.smoothstep(a.h,80,1100))*(a.region.id==='hk'?.000042:.000108):0
    scene.fog.density=telephoto?.00092:observing?(dusk?.00053:.00063):scene.userData.density+ambientHaze
    scene.fog.color.setHex(telephoto?0x687380:observing&&!dusk?0x96a8b8:ambientHaze&&a.region.id==='hk'?0x91a8bb:scene.userData.horizon)
    camera.updateProjectionMatrix()
    if(cabin?.visible)cabin.userData.detail(camera)
    plane.view(camera)
    spray?.(a)
    mirror?.draw(device,scene,camera,hangar||a.h<50&&view!=='cockpit'&&!walk)
    const closeUp=view==='engine'
    const useLens=level>=1&&(telephoto||closeUp||observing)
    if(useLens)lens??=photographicLens(device)
    if(useLens&&lens){
      const focus=observing?350:closeUp?camera.position.distanceTo(target)-1.95:camera.position.distanceTo(plane.root.position)
      lens.draw(scene,camera,focus,closeUp||observing?0:a.air.airspeed,closeUp,observing)
    }else device.render(scene,camera)
    if(view==='cockpit'&&!guest)deck.draw(device,a)
    canvasEl.dataset.camera=view
    if(software&&!hangar){
      if(fence)gl.deleteSync(fence)
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
    }
  }
  return {
    open,frame,clear,prepareCabin,prepareWalk,resize,resetOrbit,available,
    centerCabin(){look=elevation=0},
    turnCabin(dx,dy){
      look=clamp(look-dx*.005,-2.32,2.32)
      elevation=clamp(elevation-dy*.005,-.95,1.13)
    },
    drag(dx,dy){orbit-=dx*.007;tilt=clamp(tilt+dy*.006,-.65,1.36)},
    zoom(factor){radius=clamp(radius*factor,59,370)}
  }
}
