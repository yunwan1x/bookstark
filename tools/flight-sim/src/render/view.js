import {crewPass} from './crew-pass.js'
import {flightCrew} from './flight-crew.js'
import {softwareFrames} from './software-frames.js'
import {captainOffset} from './deck-framing.js'
import {sceneLight,nearSun} from './scene-light.js'
import {createWeatherFrame} from './weather-frame.js'
import {turnCamera} from '../sim/player-turn.js'
import {prepareShuttle} from './shuttle-finish.js'
import {trafficCamera} from '../sim/departure-traffic.js'
import {weatherNoise} from './weather-layer.js'
import {rainCeiling,showerState} from './shower.js'
import {skySampling} from './sky-sampling.js'
import {cumulusVolume} from './cumulus.js'
import {rainVolume,rainIllumination,cloudChase,fitCloudChase} from './rain-volume.js'
import {runwayViews,runwayOrbit,runwayLens,runwaySmear,sidelineOffset,pavementNear} from './exterior-camera.js'
import {cloudWind} from '../sim/wind.js'
import {aircraftScatter} from './light-scatter.js'
import {rainHaze,rainExposure} from '../sim/rain.js'
import {drawExterior} from './deck-coverage.js'
import {cabinReference,createCabinDaylight} from './cabin-daylight.js'
import {cabinView} from '../sim/cabin-views.js'
import {cabinRiders} from './cabin-riders.js'
import {seatHeight} from '../sim/seat-motion.js'
import * as T from 'three'
import {regions} from '../sim/regions.js'
import {earth} from './earth.js'
import {orbitRenderer} from './orbit.js'
import skyUrl from '../../assets/sky.webp'
import coastUrl from '../../assets/coastal-sky.webp'
import sunsetDomeUrl from '../../assets/dusk-horizon.webp'
import sunsetUrl from '../../assets/dusk.webp'
import ridgeUrl from '../../assets/ridge.webp'
import roadUrl from '../../assets/tarmac.webp'
import {hangarBuilding,hangarTextures} from './hangar.js'
import {airframe} from './aircraft.js'
import {airport} from './airport.js'
import {towTractor} from './tow-tractor.js'
import {passengerCabin,cabinTextures} from './passenger.js'
import {createCabinWalk} from './cabin-walk.js'
import {firstHall,worldPoint,walkerPosition,floorHeight} from '../sim/walk.js'
import {trackingView} from '../sim/passengers.js'
import {walkScene} from './airport-walk.js'
import {cityTextures} from './city.js'
import {harbour} from './harbour.js'
import {geography,canvas,partitionGround} from './terrain.js'
import {mesh,dispose,releaseUploads} from './primitives.js'
import {ocean} from './ocean.js'
import {trucksFor} from '../sim/runway.js'
import {wheelSpray,tyreSmoke} from './spray.js'
import {gatePolishAmount} from './gate-reflection.js'
import {floorReflection} from './reflection.js'
import {stationLens,useStationLens} from './station-lens.js'
import {lensTargets} from './lens-targets.js'
import {photographicLens} from './lens.js'
import {probe} from './probe.js'
import epoxy from '../../assets/epoxy.webp'
import {clamp} from '../sim/aero.js'
import {worldFov} from '../sim/world-view.js'
import {worldScenery,showStations} from './world-scenery.js'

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

function skyDome(scene,map,night,sunset,ridge,hk,hangar,coast) {
  const ceilingMap=night&&!hangar?weatherNoise():null
  const globe=mesh(scene,new T.SphereGeometry(1,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{
      weatherPose:{value:new T.Vector4(1,0,0,0)},weatherOrigin:{value:new T.Vector2()},weatherEye:{value:new T.Vector3()},
      solarVector:{value:null},cloudLight:{value:new T.Vector2(0,1)},shower:{value:new T.Vector3()},ceilingMap:{value:ceilingMap},north:{value:0},crossing:{value:0},coast:{value:coast||map},lowerSky:{value:+(!!coast&&!sunset)},mountainAz:{value:hangar?.285:.852},highlands:{value:+hk},sky:{value:map},ridge:{value:ridge},fogColor:{value:scene.fog.color},dusk:{value:+sunset},night:{value:+night}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;}`,
    fragmentShader:`${ceilingMap?rainCeiling:''}
    ${skySampling}\nuniform sampler2D sky,ridge,coast;uniform float lowerSky,north,crossing;uniform vec3 solarVector,fogColor;uniform float highlands,dusk,night,mountainAz;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float az=atan(d.z,d.x)/6.2831853+.5+north;
        float v=asin(d.y)/3.1415926;
        float high=smoothstep(4200.,9200.,cameraPosition.y);
        vec2 uv=skyCoords(az,v,dusk);
        vec3 col=dusk>.5?eveningSky(sky,coast,uv,az,v,cameraPosition.y,1.,-1.):skyTone(panorama(sky,uv),dusk);
        col+=dusk*sunsetLight(d,solarVector);
        col=mix(col,col*vec3(.027,.036,.067),night);
        col=mix(fogColor,col,mix(smoothstep(-.005+.005*dusk,.037-.015*dusk,v),1.,high));
        ${ceilingMap?'col=ceiling(col,d);':''}
        float coastal=lowerSky*(1.-smoothstep(260.,1300.,cameraPosition.y))*(1.-smoothstep(.116,.184,v));
        vec3 wisps=panorama(coast,vec2(4.*az-.08,.012+5.38*v));
        col=mix(col,mix(fogColor,wisps,smoothstep(-.004,.018,v)),coastal);
        float hills=(1.-smoothstep(.037,.092,abs(az-mountainAz)))*(1.-smoothstep(26.,520.,cameraPosition.y));
        hills*=highlands*smoothstep(-.004,.001,v)*(1.-smoothstep(.048,.073,v))*(1.-dusk)*(1.-night);
        vec3 distant=texture2D(ridge,vec2((az-mountainAz)*10.8+.45,.086+14.3*v)).rgb;
        col=mix(col,mix(distant,fogColor,.068),hills*.94);
        // At cruise the ocean reaches opaque haze at the far clip. Fade
        // the lower edge of the local sky into that same colour above it.
        float fade=mix(smoothstep(-.020,.009,v),smoothstep(-.019,.025,v),crossing);
        col=mix(col,mix(fogColor,col,fade),high);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
  globe.material.userData.textures=[coast,ceilingMap].filter(Boolean)
  globe.frustumCulled=false
  // The dome writes far depth (xyww) and no depth of its own. Shade only
  // uncovered samples, after opaque surfaces and before glass and clouds.
  globe.renderOrder=1000
  globe.layers.enable(5)
  return globe.material.uniforms
}

// Local evening flights retain the photographic far horizon. World
// flights have a spherical cloud layer beyond the volume instead.
function distantHorizon(scene,sky,north) {
  const clouds=mesh(scene,new T.SphereGeometry(1,48,32),new T.ShaderMaterial({
    side:T.BackSide,transparent:true,depthWrite:false,
    uniforms:{north,sky:{value:sky},opacity:{value:1}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*2200.,1.);}`,
    fragmentShader:`${skySampling}\nuniform sampler2D sky;uniform float opacity,north;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float v=asin(d.y)/3.1415926;
        float az=atan(d.z,d.x)/6.2831853+.5;
        vec2 uv=skyCoords(az+north,v,1.);
        uv.y=max(.01,uv.y);
        vec3 col=skySample(sky,uv)*vec3(.79,.92,1.22);
        float fade=mix(.07,.995,smoothstep(-.138,-.073,v));
        col=mix(vec3(.077,.125,.178),col,smoothstep(-.152,-.066,v));
        gl_FragColor=vec4(col,fade*opacity*(1.-smoothstep(-.023,.003,v)));
        #include <colorspace_fragment>
      }`
  }))
  clouds.frustumCulled=false
  clouds.renderOrder=-8
  return h=>{
    clouds.visible=h>5500
    clouds.material.uniforms.opacity.value=T.MathUtils.smoothstep(h,5500,9150)
  }
}

export function renderer(canvasEl,deck) {
  const device=new T.WebGLRenderer({canvas:canvasEl,antialias:true,alpha:false,powerPreference:'high-performance'})
  const post=lensTargets(device)
  const gl=device.getContext(), info=gl.getExtension("WEBGL_debug_renderer_info")
  const software=info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const camera=new T.PerspectiveCamera(55,1,.32,94000)
  const cabinSun=createCabinDaylight(),airMass=createWeatherFrame()
  const localLight=sceneLight()
  const windPoint=new T.Vector3(),windSun=new T.Vector3(),noOffset=new T.Vector2()
  device.shadowMap.enabled=true
  device.shadowMap.type=T.PCFShadowMap
  device.toneMapping=T.ACESFilmicToneMapping
  device.toneMappingExposure=1.01
  // Input and physics run independently of software rendering.
  const submissions=software?softwareFrames(gl):null
  let sphere,fields,active,skyControl,storm,fairWeather,scatter,crew,showingGlobe=false
  let tractor,walkAssets,disc,cabin,cabinMaps,cabinMotion,overlook,look=0,elevation=0
  function available(){
    if(!submissions)return true
    const resized=resizePending&&(canvasEl.clientWidth!==canvasWidth||canvasEl.clientHeight!==canvasHeight)
    return submissions.ready(resized)
  }
  let inspectFlow=false,lens,indoor,mirror,spray,sea,sun,high,landing,world,scene,plane,shadow,clouds,dusk,level=1,orbit=0,tilt=.18,radius=112
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const offset={x:0,y:0,forward:0}
  function headOffset(a,z){
    const m=a.seatMotion
    const strength=reduced?.matches||a.motion==='off'?0:a.motion==='gentle'?.42:1
    offset.x=m.right*strength
    offset.y=seatHeight(m,z)*strength
    offset.forward=m.forward*strength
    return offset
  }
  const scissor=new T.Vector4()
  const target=new T.Vector3(),eye=new T.Vector3(),local=new T.Vector3()
  // Changing the drawing buffer after a render clears that frame. Defer the
  // change until we can draw, even if a previous GPU fence is still pending.
  let resizePending=true,canvasWidth=0,canvasHeight=0
  function requestResize(){resizePending=true}
  function resize() {
    const w=canvasEl.clientWidth, h=canvasEl.clientHeight
    if(!w||!h)return
    resizePending=false
    const ratio=Math.min(devicePixelRatio,level,(software ? 1360 : 2100)/w)
    // One allocation for a rotation. ResizeObserver and the window may
    // both report it, even after an input event has drawn the new size.
    if(w!==canvasWidth||h!==canvasHeight||ratio!==device.getPixelRatio()){
      device.setDrawingBufferSize(w,h,ratio)
      canvasWidth=w
      canvasHeight=h
    }
    camera.aspect=w/h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(requestResize).observe(canvasEl)
  window.addEventListener('resize',requestResize)
  function resetOrbit(hangar=false,view='external',analysis=false,region) {
    inspectFlow=analysis&&view==='external'
    if(inspectFlow){orbit=-2.21;radius=112;tilt=.49;return}
    if(view==='profile'){orbit=Math.PI/2;tilt=.035;radius=85;return}
    if(view==='terminal'){orbit=0;tilt=0;radius=176;return}
    if(view==='side'||view==='tail'){
      const preset=runwayViews[view]
      orbit=runwayOrbit(view,region)
      radius=preset.radius
      tilt=preset.tilt
      return
    }
    orbit=view==='engine'?(hangar?3.615:2.02):hangar?2.53:high?.541:.60
    radius=hangar?87:high?81:97
    tilt=view==='engine'?(hangar?-.078:-.195):hangar?.062:high?.133:.211
  }
  function releaseLenses(){
    post.release()
    lens?.dispose()
    lens=null
    indoor?.dispose()
    indoor=null
  }
  let repaintAfterLoss=false
  canvasEl.addEventListener('webglcontextlost',()=>{
    repaintAfterLoss=true
    deck.releaseRain()
    cabin?.userData.windowRain.refraction(false)
    releaseLenses()
    const roots=[scene,...deck.uploadRoots,crew?.uploadRoot,storm?.uploadRoot,
      fairWeather?.uploadRoot,world?.orbit?.uploadRoot]
    // A disabled reflection no longer has a sampler, but its pooled target
    // can still own a framebuffer from the old context.
    const extra=[scene?.userData.sky,scene?.userData.ridge,fairWeather?.weather,
      sun?.shadow.map,sun?.shadow.mapPass,crew?.uploadTarget,mirror?.uploadTarget]
    if(fields)for(const f of fields.values()){
      if(!f.root.parent)roots.push(f.root)
      extra.push(f.mirror?.uploadTarget)
    }
    releaseUploads(device,roots,extra)
    device.renderLists.dispose()
  })
  function clear() {
    if(!scene)return
    submissions?.clear()
    deck.releaseRain()
    // An interrupted open may not have installed the lights or probe yet.
    scene.userData.sky?.dispose()
    scene.userData.ridge?.dispose()
    scene.environment?.dispose()
    scatter=null
    storm?.dispose()
    storm=null
    fairWeather?.dispose()
    fairWeather=null
    crew?.dispose()
    crew=null
    sun?.shadow.dispose()
    releaseLenses()
    if(!fields)mirror?.dispose()
    mirror=spray=null
    world?.endObservation?.()
    sphere?.dispose()
    if(fields)for(const f of fields.values()){
      // Return the out-of-range scenery to the common disposal pass.
      if(!f.root.parent)scene.add(f.root)
      f.sea.dispose()
      f.mirror?.dispose()
    }
    else sea?.dispose()
    sphere=fields=active=skyControl=sea=null
    walkAssets?.reflection?.dispose()
    walkAssets?.terminal?.dispose()
    cabinMotion?.dispose()
    cabinMotion=null
    overlook?.dispose()
    dispose(scene)
    scene.clear()
    scene=sun=landing=tractor=null
    world=plane=clouds=shadow=walkAssets=disc=cabin=cabinMaps=overlook=null
    device.renderLists.dispose()
  }
  async function installPlane(a,hangar,sunset){
    const previous=plane
    const wide=a.model==='a380'
    const occupants=hangar?null:crewPass(wide,level)
    const next=airframe({model:a.model,livery:a.livery,sky:scene.userData.sky,ridge:scene.userData.ridge,
      hk:a.region.id==='hk',environment:scene.environment,dusk,sunset,hangar,station:a.s,
      skyControl,light:sun.userData.offset,crew:occupants})
    try{
      await next.ready
      if(occupants)occupants.setCrew(await flightCrew(wide))
    }catch(error){
      occupants?.dispose()
      dispose(next.root)
      throw error
    }
    crew?.dispose()
    crew=occupants
    if(previous)dispose(previous.root)
    if(scatter)dispose(scatter.root)
    const field=skyControl.ceilingMap.value||fairWeather?.weather
    storm?.attach(next.root)
    scatter=field?aircraftScatter(scene,next.root,level,field,skyControl.shower,!dusk):null
    plane=next
    scene.add(plane.root)
    plane.root.traverse(obj=>{
      if(a.wet)obj.layers.enable(1)
      if(obj.isMesh&&!obj.material?.transparent&&!obj.material?.isMeshBasicMaterial){
        obj.castShadow=true
        obj.receiveShadow=true
      }
    })
  }
  async function open(a,weather,quality,hangar) {
    // Swapping models on the same stand keeps the building, lights,
    // reflection target and environment probe alive. Only the aircraft changes.
    if(hangar&&scene?.userData.hangar&&plane&&world){
      deck.lighting(weather,a.model)
      await installPlane(a,true,false)
      trucksFor(a).forEach(([x,z],i)=>landing.children[i].position.set(x,.054,z))
      resetOrbit(true)
      return world
    }
    clear()
    airMass.reset()
    high=a.id==='cruise'
    resetOrbit(hangar)
    level=quality
    resize()
    const loader=new T.TextureLoader()
    const [ridge,materials,geo,sky,road,coast]=await Promise.all([loader.loadAsync(ridgeUrl),hangar?hangarTextures(loader):cityTextures(loader),hangar?{surface:()=>0}:geography(a.region),loader.loadAsync(weather==='sunset'?sunsetUrl:skyUrl),loader.loadAsync(hangar?epoxy:roadUrl),!hangar&&weather!=='night'?loader.loadAsync(weather==='sunset'?sunsetDomeUrl:coastUrl):null])
    if(coast){coast.wrapS=weather==='sunset'?T.RepeatWrapping:T.MirroredRepeatWrapping;coast.colorSpace=T.SRGBColorSpace}
    sky.colorSpace=T.SRGBColorSpace
    sky.wrapS=weather==='sunset'?T.RepeatWrapping:T.MirroredRepeatWrapping
    scene=new T.Scene()
    world=a.route?{...geo}:geo
    const mapWorld=world
    mapWorld.observe=()=>mapWorld.orbit??=orbitRenderer(a,weather,software,{region:a.region,photo:mapWorld.photo})
    mapWorld.endObservation=()=>{
      if(world===mapWorld)overlook?.(null)
      mapWorld.orbit?.dispose()
      mapWorld.orbit=null
    }
    deck.lighting(weather,a.model)
    dusk=weather==='night'
    const sunset=weather==='sunset'
    const horizon=dusk?0x263446:high?0x637d9c:sunset?0xb0a3a3:0xb8cde2
    scene.fog=new T.FogExp2(horizon,dusk?.000185:high?.000029:.000064)
    scene.userData.density=scene.fog.density
    scene.userData.horizon=horizon
    scene.userData.hangar=hangar
    scene.userData.sky=sky
    scene.userData.ridge=ridge
    ridge.colorSpace=T.SRGBColorSpace
    ridge.wrapS=T.MirroredRepeatWrapping
    skyControl=skyDome(scene,sky,dusk,sunset,ridge,a.region.id==='hk',hangar,coast)
    scene.environment=probe(sky,hangar,software,materials,road,sunset,sunset?coast:null)
    scene.userData.clearEnvironment=dusk?.17:hangar?1.01:sunset?.69:.92
    scene.environmentIntensity=scene.userData.clearEnvironment
    if(geo.ground&&!a.route)scene.add(geo.ground)
    const ambient=new T.HemisphereLight(dusk?0x9bb9ff:sunset?0xc1d4ff:hangar?0xe0edff:0xf1f2ff,dusk?0xcda980:sunset?0x4a5775:0xae9c86,dusk?.7:hangar?.52:1.02)
    scene.add(ambient)
    sun=new T.DirectionalLight(dusk?0xbac7ff:sunset?0xffb279:hangar?0xffead4:0xffdcb5,dusk?.61:hangar?1.37:sunset?2.85:2.18)
    sun.userData.fullOutput=sun.intensity
    sun.castShadow=true
    const size=software||level<1?1024:2048
    sun.shadow.mapSize.set(size,size)
    Object.assign(sun.shadow.camera,{left:-53,right:53,top:53,bottom:-53,near:5,far:300})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias=-.00009
    sun.shadow.normalBias=.033
    sun.shadow.radius=1.4
    sun.userData.offset=new T.Vector3(sunset?-29:74,sunset?9.29:112,sunset?-124:-48)
    skyControl.solarVector.value=sun.userData.offset
    if(skyControl.ceilingMap.value)storm=rainVolume(scene,skyControl.ceilingMap.value,level,software,sun.userData.offset)
    else if(!hangar)fairWeather=cumulusVolume(scene,level,software,sun.userData.offset,sunset,!!a.route)
    scene.add(sun,sun.target)
    if(sunset||dusk){
      const rim=new T.DirectionalLight(dusk?0xffdcb4:0xffcf99,dusk?1.04:.52)
      rim.userData.fullOutput=rim.intensity
      rim.position.set(1,.15,.41)
      if(storm)storm.rim=rim
      if(fairWeather)fairWeather.rim=rim
      scene.add(rim)
    }
    if(dusk){
      const flood=new T.DirectionalLight(0xffd6a5,.94)
      flood.userData.fullOutput=flood.intensity
      flood.position.set(-.88,.34,.72)
      if(storm)storm.flood=flood
      scene.add(flood)
    }
    if (hangar) {
      mirror=hangarBuilding(scene,a.s,road,software,materials)
    } else if(a.route){
      // Pre-stage both fixed airport scenes. No camera, airframe, physics
      // clock or user input is rebuilt at the change of navigation origin.
      fields=new Map()
      scene.userData.aggregate=road
      const [destination,terrain]=await Promise.all([geography(regions.tokyo),earth(scene,a,dusk,sunset,software,materials,sun.userData.offset,skyControl.ceilingMap.value||fairWeather.weather)])
      sphere=terrain
      world.tiles=sphere.tiles
      // Long simulation frames can switch airport before the next redraw.
      // Collision queries must follow the physics region immediately.
      Object.defineProperty(world,'obstacles',{get:()=>fields.get(a.region.id).root.userData.obstacles})
      skyControl.crossing.value=1
      for(const [region,map] of [[regions.hk,geo],[regions.tokyo,destination]]){
        const root=new T.Group()
        root.fog=scene.fog
        root.name=region.airport
        root.add(map.ground)
        scene.add(root)
        const water=ocean(root,region,weather,true,sun.userData.offset)
        const runway=airport(root,region,road,dusk,a.wet,materials,a)
        harbour(root,region,map,dusk,materials,sunset)
        partitionGround(map.ground)
        fields.set(region.id,{root,geo:map,region,sea:water,
          mirror:a.wet?floorReflection(runway,software,true):null,tractor:towTractor(root)})
        root.visible=false
      }
      if(a.wet){
        spray=wheelSpray(scene,a)
        scene.traverse(obj=>{if(obj.isLight||obj.isPoints)obj.layers.enable(1)})
      }
      world.surface=(x,s)=>sphere.surface(x,s,fields.get(a.region.id).geo.surface)
      world.cameraSurface=(x,s)=>sphere.surface(x,s,fields.get(a.region.id).geo.surface,true)
      selectField(a)
    } else {
      sea=ocean(scene,a.region,weather,false,sun.userData.offset)
      const runway=airport(scene,a.region,road,dusk,a.wet,materials,a)
      scene.userData.aggregate=road
      if(a.wet){
        mirror=floorReflection(runway,software,true)
        spray=wheelSpray(scene,a)
        scene.traverse(obj=>{if(obj.isLight||obj.isPoints)obj.layers.enable(1)})
      }
      harbour(scene,a.region,geo,dusk,materials,sunset)
      partitionGround(geo.ground)
    }
    if(!hangar&&!a.wet)spray=tyreSmoke(scene)
    await installPlane(a,hangar,sunset)
    if(!a.route)tractor=hangar?null:towTractor(scene)
    disc=softDisc()
    shadow=mesh(scene,new T.PlaneGeometry(64,81),new T.MeshBasicMaterial({map:disc,color:0x000000,transparent:true,opacity:.66,depthWrite:false}))
    shadow.rotation.x=-Math.PI/2
    landing=new T.Group()
    for(const [x,z] of trucksFor(a)){
      const contact=mesh(landing,new T.PlaneGeometry(x?6.8:4.6,x?7.7:4.4),new T.MeshBasicMaterial({map:disc,color:0x000000,transparent:true,opacity:.94,depthWrite:false}),x,.054,z)
      contact.rotation.x=-Math.PI/2
    }
    scene.add(landing)
    clouds=sunset&&!a.route?distantHorizon(scene,sky,skyControl.north):null
    const images=new Set()
    scene.traverse(obj=>{
      for(const mat of [obj.material].flat()){
        if(mat?.map?.image?.decode)images.add(mat.map.image)
      }
    })
    await Promise.allSettled([...images].map(img=>img.decode()))
    geo.barriers=scene.userData.barriers||[]
    geo.obstacles=scene.userData.obstacles||[]
    return world
  }
  function selectField(a){
    const next=fields.get(a.region.id)
    if(active===next)return
    if(active){
      active.root.visible=false
      active.root.removeFromParent()
      walkAssets?.show(false,false)
      overlook?.dispose()
      overlook=null
    }
    active=next
    const {root,geo,region}=next
    Object.assign(scene.userData,root.userData)
    Object.assign(world,{photo:geo.photo,proj:geo.proj,ground:geo.ground,
      barriers:root.userData.barriers})
    sea=next.sea
    mirror=next.mirror
    tractor=next.tractor
    skyControl.highlands.value=+(region.id==='hk')
    const shift=(region.bearing-regions.hk.bearing)/360
    const delta=(shift-skyControl.north.value)*2*Math.PI
    skyControl.north.value=shift
    scene.environmentRotation.y=shift*2*Math.PI
    if(delta){
      const up=new T.Vector3(0,1,0)
      sun.userData.offset.applyAxisAngle(up,delta)
      for(const light of scene.children)if(light.isDirectionalLight&&light!==sun)
        light.position.applyAxisAngle(up,delta)
    }
  }
  async function prepareCabin(a,walking=false){
    const day=cabinReference(scene)
    if(!cabin){
      cabinMaps=await cabinTextures()
      cabin=passengerCabin(scene,cabinMaps,day,a.model)
      cabin.visible=false
    }
    if(!walking&&!cabin.userData.riders){
      cabin.userData.riders=await cabinRiders(cabin,day,walkAssets?.sources,a.model)
    }
  }
  async function prepareOnboard(a){
    await prepareCabin(a)
    cabinMotion??=await createCabinWalk(cabin,a)
  }
  async function prepareWalk(a){
    await prepareCabin(a,true)
    // The departure's passenger group moves with the cabin. Retain it
    // across the navigation handoff until the pilot actually disembarks.
    if(fields)selectField(a)
    if(walkAssets?.region===a.region)return
    await prepareShuttle()
    const airports=fields?Array.from(fields.values(),field=>field.root):[]
    const next=await walkScene(scene,a,plane,disc,cabin,cabinMaps,airports)
    walkAssets?.retire()
    walkAssets=next
    // The gate already owns the boarding queue and its character meshes.
    // Reuse them while the player walks to either deck at the stand.
    if(next.sources)await prepareCabin(a)
  }
  function frame(a,view,analysis,hangar,vectors,walk=null,observer=null) {
    if(!world)return
    // A pointer event or a paused redraw can precede ResizeObserver
    // delivery after rotating the device. Never project using the old aspect.
    if(resizePending||canvasEl.clientWidth!==canvasWidth||canvasEl.clientHeight!==canvasHeight)resize()
    const rainTime=airMass.clock(a,walk),wind=cloudWind(a)
    // Include ground time before any camera mode temporarily hides the
    // walker or the globe skips the local scenery pass.
    airMass.update(a,rainTime,wind)
    if(walk?.turn&&!observer){
      observer=turnCamera(a,walk.turn,canvasWidth/canvasHeight)
      view='external'
    }
    if(walk?.spotter&&!observer){
      observer=trafficCamera(a,canvasWidth/canvasHeight)
      if(observer){walk=null;view='external'}
    }
    if(observer?.mix===1&&world.orbit?.ready){
      post.release()
      deck.releaseRain()
      cabin?.userData.windowRain.refraction(false)
      overlook?.(null)
      showingGlobe=true
      canvasEl.dataset.globe='true'
      world.orbit.draw(device,observer,canvasEl.clientWidth/canvasEl.clientHeight)
      finishFrame(view,hangar)
      return
    }
    if(showingGlobe){showingGlobe=false;delete canvasEl.dataset.globe}
    if(fields){
      selectField(a)
      const root=active.root
      root.visible=view==='terminal'||Math.hypot(observer?.x??a.x,observer?.s??a.s)<82000
      // Invisible groups still recurse through Three.js world transforms.
      // Keep both airports ready but only traverse the one in visual range.
      if(!root.parent&&root.visible)scene.add(root)
      if(root.parent&&!root.visible)root.removeFromParent()
      for(const other of fields.values())if(other!==active&&other.root.parent)other.root.removeFromParent()
    }
    camera.layers.set(0)
    // Onboard walkers share the passenger camera's aircraft transform. Never
    // deploy the boarding stairs, open exterior doors or move airport actors.
    const onboard=walk?.onboard&&!observer?walk:null
    const onFoot=walk?.onboard?null:walk
    if(observer||onboard)walk=null
    if(walk?.follow)walk={...walk,...trackingView(walk.boardTime,walk.distance)}
    plane.update(a,analysis,vectors)
    tractor?.(a)
    let exterior=1
    const guest=!!onboard||view==='cockpit'&&deck.guest!=null&&!!cabin
    if(!onboard)cabinMotion?.hide()
    walkAssets?.show(!!onFoot,guest,onFoot?.turn)
    if(view==='world'&&observer)overlook??=worldScenery(active?.root||scene,world,a,dusk)
    if(observer)walkAssets?.exterior(onFoot)
    showStations(scene.userData,onFoot?.jetway&&!onFoot.turn?a.ground.stand:-1,observer)
    plane.root.visible=view!=='cockpit'||guest
    if(cabin){
      if(!walk){
        plane.hull.visible=!guest
        cabin.visible=guest
      }
      if(guest){
        cabin.quaternion.copy(plane.root.quaternion)
        cabin.position.set(0,floorHeight-5.5,0).applyQuaternion(cabin.quaternion).add(plane.root.position)
      }
      cabin.userData.entry?.(onboard)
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
    const concourse=gatePolishAmount(walk)
    const inTerminal=walk?.zone==='terminal'
    const panorama=observer&&observer.range>280
    const shadowMode=panorama?'panorama':inTerminal?'terminal':concourse?'concourse':walk?'walk':observing?'airport':'aircraft'
    if(shadowMode!==sun.userData.shadowMode){
      sun.userData.shadowMode=shadowMode
      const extent=panorama?540:inTerminal?37:concourse?42:walk?25:observing?345:53
      Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,far:panorama?2350:observing?1420:300})
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias=panorama?.26:observing?.18:.033
      sun.shadow.needsUpdate=true
      sun.shadow.autoUpdate=!observing
    }
    if(observer){
      const d=observer.range*Math.cos(observer.dip)
      sun.target.position.set(observer.x+d*Math.sin(observer.yaw),observer.y-observer.range*Math.sin(observer.dip),-observer.s-d*Math.cos(observer.yaw))
    }else if(walk){
      const target=walkerPosition(a,concourse?{x:-10,z:-73,jetway:true,zone:'gate'}:walk)
      const focus=worldPoint(a,target.x,target.z)
      sun.target.position.set(focus.x,concourse?9:walk.height,focus.z)
    }else if(observing)sun.target.position.set(a.region.id==='hk'?-315:315,18,-firstHall(a.region)-495)
    else sun.target.position.copy(plane.root.position)
    sun.position.copy(sun.target.position).addScaledVector(sun.userData.offset,panorama?7:observing?4.4:1)
    clouds?.(observer?.y??a.h)
    for(const cell of (active?.root||scene).children){
      if(cell.userData.district){
        const sphere=cell.boundingSphere
        cell.visible=(!observer||observer.y<4400)&&sphere.center.distanceTo(observer?sun.target.position:plane.root.position)<sphere.radius+(dusk?9500:18400)
      }
    }
    if(camera.view?.enabled){
      camera.clearViewOffset()
      camera.aspect=canvasEl.clientWidth/canvasEl.clientHeight
    }
    let exposure,follow
    if(storm){
      const point=airMass.point(plane.root.position,windPoint)
      const source=airMass.direction(sun.userData.offset,windSun)
      exposure=rainIllumination(skyControl.ceilingMap.value.image,noOffset,point,source,storm.erosion)
    }
    const aspect=camera.aspect
    const narrow=Math.min(aspect/1.58,1)
    camera.fov=54
    if(observer){
      camera.position.set(observer.x,observer.y,-observer.s)
      camera.rotation.set(-observer.dip,-observer.yaw,0,'YXZ')
      camera.fov=worldFov
    }else if(walk){
      walkAssets.frame(camera,walk)
    }else if(onboard){
      cabinMotion.frame(camera,onboard,a)
    }else if(guest){
      const seat=cabinView(a.model,deck.guest)
      camera.position.set(seat.x,seat.y,seat.z)
      const head=headOffset(a,camera.position.z)
      camera.position.x+=head.x
      camera.position.y+=head.y
      camera.position.z-=head.forward
      camera.position.applyQuaternion(cabin.quaternion).add(cabin.position)
      camera.quaternion.copy(cabin.quaternion)
      camera.rotateX(head.y*.14-head.forward*.32)
      camera.rotateZ(-head.x*.48)
      camera.rotateY(seat.yaw+look)
      camera.rotateX(elevation-(seat.side?.13:.08))
      camera.fov=seat.side?(aspect<1?85:64):aspect<1?80:66
    }else if(view==='cockpit') {
      const head=headOffset(a,-32.3)
      const framing=deck.optics(canvasEl,hangar?null:head)
      if(!hangar&&!observer)exterior=framing.exterior??1
      const moving=framing.moving
      camera.position.set(moving?head.x:0,(a.model==='a380'?1.68:4.08)+(moving?head.y:0),
        -32.3-(moving?head.forward:0)).applyQuaternion(plane.root.quaternion).add(plane.root.position)
      camera.quaternion.copy(plane.root.quaternion)
      const altitudeLook=clamp(a.h/1100,0,1)
      const wide=framing.wide
      if(hangar)camera.rotateY(-.192)
      camera.rotateX(hangar?-.167:a.descent?(wide?-.256:-.211):-(wide?.302:.203)-.225*altitudeLook)
      if(moving)camera.rotateX(head.y*.14-head.forward*.16)
      camera.fov=hangar?48:a.descent?39:52
      camera.setViewOffset(1672,941,framing.ox+(wide&&!hangar?captainOffset:0),framing.oy,framing.w,framing.h)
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
        if(!hangar)local.copy(plane.outerEngine.position)
        else if(a.model==='a380')local.set(16.75,-2.91,-6.45)
        else local.set(13.47,-2.81,-5.1)
        local.applyQuaternion(plane.root.quaternion)
        target.add(local)
      }
      if(view==='profile')target.y+=3.3
      if(view==='tail')target.y+=a.model==='a380'?6.32:4.16
      if(view==='side')target.add(local.set(0,2.26,runwayViews.side.z).applyQuaternion(plane.root.quaternion))
      if(inspectFlow){
        const offset=aspect>1.36?10.7:2
        target.x-=Math.cos(angle)*offset
        target.z+=Math.sin(angle)*offset
        target.y+=1
      }else if(high && view==='external')target.add(local.set(0,1,3).applyQuaternion(plane.root.quaternion))
      const lensPose=!hangar&&(view==='side'||view==='tail')?runwayLens(view,aspect,radius,a.model==='a380'):null
      const dist=view==='engine'?(hangar?12.36:radius*.137)/Math.max(.45,narrow):lensPose?.distance??range
      camera.fov=lensPose?.fov??(inspectFlow?31:view==='engine'&&!hangar?25:hangar?Math.min(104,(view==='engine'?25.9:37)/Math.max(.35,Math.pow(narrow,.72))):high?32:41)
      if(storm&&!inspectFlow&&(view==='external'||view==='tail')){
        const zoom=radius/(view==='tail'?runwayViews.tail.radius:high?81:97)
        follow=cloudChase(dist,camera.fov,zoom,exposure.density)
        camera.fov=follow.fov
      }
      eye.set(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt))
      camera.position.copy(eye.multiplyScalar(follow?.distance??dist)).add(target)
      camera.position.y=clamp(camera.position.y,view==='side'?2.3:1.35,hangar?27:Infinity)
      camera.lookAt(target)
      if(view==='side'&&!hangar){
        const shift=sidelineOffset(canvasWidth,canvasHeight)
        if(shift)camera.setViewOffset(canvasWidth,canvasHeight,0,-shift,canvasWidth,canvasHeight)
      }
      if(view==='external'&&follow&&follow.distance<dist)
        fitCloudChase(camera,plane.root,a.model==='a380',radius/(high?81:97),1-follow.distance/dist)
    }
    camera.near=walk||guest?.058:view==='engine'?.22:hangar?.15:view==='cockpit'?clamp(2+a.h*.058,2,45):view==='wing'?6.1:9
    if(follow?.distance<57)camera.near=Math.min(camera.near,Math.max(1,follow.distance-48))
    if(!hangar&&!observer&&(view==='tail'||view==='side'||view==='external'))
      camera.near=pavementNear(camera,camera.near)
    if(observer)camera.near=clamp(Math.min(observer.range*.22,observer.y*.34),.8,1500)
    scene.userData.updateService?.(camera.position)
    scene.userData.updateJets?.(camera.position,walkAssets?.sources)
    camera.far=walk?19000:hangar?510:94000
    // The long lens changes depth of field, never the air in front of it.
    // FogExp2 already accounts for distance to each terrain fragment.
    const telephoto=view==='side'&&!dusk?1-T.MathUtils.smoothstep(a.h,100,180):0
    const ambientHaze=!hangar&&!dusk&&!high?(1-T.MathUtils.smoothstep(camera.position.y,80,1100))*(a.region.id==='hk'?.000042:.000108):0
    scene.fog.density=observing?(dusk?.00053:.00063):scene.userData.density+ambientHaze
    scene.fog.color.setHex(observing&&!dusk?0x96a8b8:ambientHaze&&a.region.id==='hk'?0x91a8bb:scene.userData.horizon)
    if(observer){
      const low=1-T.MathUtils.smoothstep(observer.y,70,2800)
      scene.fog.density=dusk?.000059+low*.000134:.000043+low*.000085
      scene.fog.color.setHex(dusk?0x1c3047:scene.userData.horizon)
    }
    if(!hangar)scene.fog.density=rainHaze(scene.fog.density,a,camera.position.y)
    if(sphere){
      const highAir=T.MathUtils.smoothstep(camera.position.y,470,9800)
      camera.far=walk?19000:94000+highAir*345000
      scene.fog.density=T.MathUtils.lerp(scene.fog.density,dusk?.000023:.000011,highAir)
      if(observer)scene.fog.density/=Math.max(1,observer.y/27000)
    }
    const basis=observer||observing?airMass.observer(camera.position):airMass
    if(storm){
      const eye=basis.local(camera.position,skyControl.weatherEye.value)
      const sheet=showerState(rainTime,wind,eye.y,airMass.offset)
      eye.y-=camera.position.y
      skyControl.weatherOrigin.value.copy(basis.origin)
      skyControl.weatherPose.value.set(Math.cos(basis.angle),Math.sin(basis.angle),camera.position.x,camera.position.z)
      skyControl.shower.value.set(sheet.x,sheet.z,sheet.opacity)
      camera.far=storm.prepare(camera,skyControl.shower.value,basis)
      // A distant world-view target can otherwise put the near plane beyond
      // both the 370 m composition plane and the opaque cloud's far plane.
      if(storm.visible)camera.near=Math.min(300,camera.near)
      skyControl.cloudLight.value.set(exposure.contact,Math.max(exposure.ramp,exposure.through))
      const {contact,through,ramp}=localLight(plane.root.position,exposure,sun.target.position,
        basis,sun.userData.offset,skyControl.ceilingMap.value.image,false,storm.erosion)
      const incident=Math.max(ramp,through)
      storm.rim.intensity=1.04*(.11+.89*ramp)
      storm.flood.intensity=.94*ramp
      sun.intensity=.61*(.22+.78*incident)
      scene.environmentIntensity=scene.userData.clearEnvironment*(1-.64*contact)
    }
    if(fairWeather){
      exposure=fairWeather.prepare(camera,wind,rainTime,plane.root.position,airMass.offset,basis,airMass)
      // The photographic airport sky hands over to the local cloud bank.
      // The light on the fuselage follows that same transition, even when
      // another camera is looking down from above the layer.
      const sunset=skyControl.dusk.value>0
      skyControl.shower.value.set(fairWeather.offset.x,fairWeather.offset.y,0)
      exposure.through=nearSun(airMass.point(plane.root.position,windPoint).y,exposure.through)
      skyControl.cloudLight.value.set(exposure.contact,exposure.through)
      const {contact,through:direct}=localLight(plane.root.position,exposure,sun.target.position,
        basis,sun.userData.offset,fairWeather.weather.image,sunset)
      sun.intensity=(sunset?2.85:2.18)*(.15+.85*direct)
      if(fairWeather.rim)fairWeather.rim.intensity=.52*(1-.71*contact)
      scene.environmentIntensity=scene.userData.clearEnvironment*(1-.32*contact)
    }
    sphere?.draw(camera,observer,observing,basis)
    if(sea){
      const anchor=sphere&&(observer||observing)?{x:observer?.x||0,s:observer?.s||0}:a
      sea.update(a,anchor,rainTime)
    }
    camera.updateProjectionMatrix()
    overlook?.(view==='world'?observer:null,camera)
    // A closed panel still needs the current weather and cockpit light.
    // Suppress only the hidden cloud image and outside colour pass.
    if(exterior){
      storm?.draw(device,camera)
      fairWeather?.draw(device,camera)
    }else camera.updateMatrixWorld()
    const natural=!hangar&&(cabin?.visible||view==='cockpit')
      ?cabinSun.sample(skyControl.ceilingMap.value?.image,skyControl.shower.value,plane.root,sun.userData.offset,exposure,!dusk&&skyControl.dusk.value===0):null
    if(view!=='cockpit'||guest)deck.releaseRain()
    cabin?.userData.windowRain.refraction(level>=1&&guest&&!!cabinView(a.model,deck.guest).side)
    if(cabin?.visible){
      cabin.userData.daylight(natural)
      cabin.userData.detail(camera)
      if(guest||walk?.jetway)cabin.userData.riders?.(a,camera,walkAssets?.aboard(),walk?.boardTime)
      else if(cabin.userData.riders)cabin.getObjectByName('seated-travellers').visible=false
    }
    plane.view(camera)
    if(crew){
      const light=skyControl.cloudLight.value
      const skylight=(dusk?.073:skyControl.dusk.value?.67:.91)*(.39+.61*light.y)*(1-.56*light.x)
      crew.draw(device,camera,plane,a,!onFoot&&!onboard,skylight,rainTime)
    }
    scatter?.update(camera,exposure?.contact||0,rainExposure(a),airMass)
    spray?.(a)
    if(a.wet&&!hangar)mirror?.beacon(plane.bellyLight)
    const serviceMirror=!!onFoot?.turn&&level>=1&&camera.position.y<12
    const showMirror=hangar||a.h<50&&(serviceMirror||view!=='cockpit'&&!walk&&!observer)
    if(showMirror&&!serviceMirror&&!hangar)mirror?.prepare(camera,a,rainTime)
    else mirror?.draw(device,scene,camera,showMirror,a,rainTime,serviceMirror)
    scene.userData.shuttleMirror?.(device,camera)
    walkAssets?.reflection?.draw(device,camera,concourse,software)
    if(inTerminal){
      walkAssets.terminal.draw(device,camera,walk,software)
      // Submit the mirror while the CPU prepares the main hall. This avoids
      // bursts of back-to-back frames on integrated GPUs without waiting.
      if(!software)gl.flush()
    }
    const closeUp=view==='engine'
    const useLens=level>=1&&(telephoto||closeUp||observing)
    if(useLens)lens??=photographicLens(device,post)
    const interior=useStationLens(level,walk?.zone)
    if(interior)indoor??=stationLens(device,level,post)
    if(!(interior&&indoor||useLens&&lens))post.release()
    if(interior&&indoor)indoor.draw(scene,camera,walk,dusk)
    else if(useLens&&lens){
      const focus=observing?350:closeUp?camera.position.distanceTo(target)-1.95:camera.position.distanceTo(plane.root.position)
      lens.draw(scene,camera,focus,telephoto?runwaySmear(camera,a,focus):0,closeUp,observing,telephoto||1)
    }else if(!exterior||software&&exterior<1)drawExterior(device,scene,camera,exterior,scissor)
    else if(view==='cockpit'&&!guest&&!software)deck.outside(device,scene,camera)
    else device.render(scene,camera)
    if(view==='cockpit'&&!guest)deck.draw(device,a,natural,level>=1&&exterior>0,software?exterior:1)
    if(observer)world.orbit?.draw(device,observer,camera.aspect)
    finishFrame(view,hangar)
  }
  function finishFrame(view,hangar){
    repaintAfterLoss=false
    canvasEl.dataset.camera=view
    if(!hangar)submissions?.submit()
  }
  return {
    get framePending(){return !!submissions?.pending},
    get needsRepaint(){return repaintAfterLoss},
    frameComplete(){return !submissions||submissions.ready(false)&&!submissions.pending},
    repaint(design){plane?.repaint(design)},
    open,frame,clear,prepareCabin,prepareWalk,prepareOnboard,resize:requestResize,resetOrbit,available,
    terrainChanged(){return repaintAfterLoss||world?.orbit?.needsRefresh()||!showingGlobe&&sphere?.needsRefresh()},
    listenerDistance(){return plane?.root?camera.position.distanceTo(plane.root.position):undefined},
    centerCabin(){look=elevation=0},
    turnCabin(dx,dy){
      look=clamp(look-dx*.005,-2.32,2.32)
      elevation=clamp(elevation-dy*.005,-.95,1.13)
    },
    drag(dx,dy){orbit-=dx*.007;tilt=clamp(tilt+dy*.006,-.65,1.36)},
    zoom(factor){radius=clamp(radius*factor,59,370)}
  }
}
