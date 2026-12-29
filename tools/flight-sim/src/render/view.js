import {cabinView} from '../sim/cabin-views.js'
import {cabinRiders} from './cabin-riders.js'
import {seatHeight} from '../sim/seat-motion.js'
import * as T from 'three'
import {regions} from '../sim/regions.js'
import {earth} from './earth.js'
import {orbitRenderer} from './orbit.js'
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
import {createCabinWalk} from './cabin-walk.js'
import {firstHall,worldPoint,walkerPosition,floorHeight} from '../sim/walk.js'
import {trackingView} from '../sim/passengers.js'
import {walkScene} from './airport-walk.js'
import {cityTextures} from './city.js'
import {harbour} from './harbour.js'
import {geography,canvas,partitionGround} from './terrain.js'
import {mesh,dispose,randomSequence} from './primitives.js'
import {ocean} from './ocean.js'
import {trucksFor} from '../sim/runway.js'
import {wheelSpray,tyreSmoke} from './spray.js'
import {gatePolishAmount} from './gate-reflection.js'
import {floorReflection} from './reflection.js'
import {stationLens,useStationLens} from './station-lens.js'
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

// The sunset is a wide photograph. Feather its horizontal wrap in both
// projection passes so a change of heading cannot reveal a vertical edge.
// The atan seam crosses whole texture repeats. Remove that wrap from the
// pixel gradients so the sampler does not choose the blurriest mip there.
const skySampling=`
  vec3 panorama(sampler2D source,vec2 pos){
    vec2 gx=dFdx(pos),gy=dFdy(pos);
    gx.x-=floor(gx.x+.5);
    gy.x-=floor(gy.x+.5);
    return textureGrad(source,pos,gx,gy).rgb;
  }
  vec3 skySample(sampler2D source,vec2 pos){
    vec3 original=panorama(source,pos);
    float edge=fract(pos.x+.5)-.5;
    vec3 left=texture2D(source,vec2(.934+.38*edge,pos.y)).rgb;
    vec3 right=texture2D(source,vec2(.066+.38*edge,pos.y)).rgb;
    vec3 joined=mix(left,right,smoothstep(-.055,.055,edge));
    return mix(joined,original,smoothstep(.017,.085,abs(edge)));
  }`
function skyDome(scene,map,night,sunset,ridge,hk,hangar,coast) {
  const globe=mesh(scene,new T.SphereGeometry(1,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{north:{value:0},crossing:{value:0},coast:{value:coast||map},lowerSky:{value:+!!coast},mountainAz:{value:hangar?.285:.852},highlands:{value:+hk},sky:{value:map},ridge:{value:ridge},fogColor:{value:scene.fog.color},dusk:{value:+sunset},night:{value:+night}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;}`,
    fragmentShader:`${skySampling}\nuniform sampler2D sky,ridge,coast;uniform float lowerSky,north,crossing;uniform vec3 fogColor;uniform float highlands,dusk,night,mountainAz;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float az=atan(d.z,d.x)/6.2831853+.5+north;
        float v=asin(d.y)/3.1415926;
        float high=smoothstep(4200.,9200.,cameraPosition.y);
        vec2 uv=mix(vec2(az*2.+.06,.497+1.8*v),vec2(az*3.-.119,.395+3.68*v/(1.+max(-v,0.)*2.)),dusk);
        vec3 col=dusk>.5?skySample(sky,uv):panorama(sky,uv);
        col*=mix(vec3(1.),vec3(.79,.92,1.22),dusk);
        float luma=dot(col,vec3(.21,.72,.07));
        col=mix(col,vec3(luma),.16*(1.-dusk));
        col=mix(col,col*vec3(.027,.036,.067),night);
        col=mix(fogColor,col,mix(smoothstep(-.005+.005*dusk,.037-.015*dusk,v),1.,high));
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
  if(coast)globe.material.userData.textures=[coast]
  globe.frustumCulled=false
  // The dome writes far depth (xyww) and no depth of its own. Shade only
  // uncovered samples, after opaque surfaces and before glass and clouds.
  globe.renderOrder=1000
  globe.layers.enable(5)
  return globe.material.uniforms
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
    fragmentShader:`${skySampling}\nuniform sampler2D sky;uniform float opacity;varying vec3 ray;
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
  let sphere,fields,active,skyControl,showingGlobe=false
  let tractor,fence,walkAssets,disc,cabin,cabinMaps,cabinMotion,overlook,look=0,elevation=0
  function available(){
    if(!fence)return true
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return false
    gl.deleteSync(fence)
    fence=null
    return true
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
  const target=new T.Vector3(),eye=new T.Vector3(),local=new T.Vector3()
  // Changing the drawing buffer after a render clears that frame. Defer the
  // change until we can draw, even if a previous GPU fence is still pending.
  let resizePending=true,canvasWidth=0,canvasHeight=0
  function requestResize(){resizePending=true}
  function resize() {
    const w=canvasEl.clientWidth, h=canvasEl.clientHeight
    if(!w||!h)return
    resizePending=false
    canvasWidth=w
    canvasHeight=h
    device.setPixelRatio(Math.min(devicePixelRatio,level,(software ? 1360 : 2100)/w))
    device.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(requestResize).observe(canvasEl)
  window.addEventListener('resize',requestResize)
  function resetOrbit(hangar=false,view='external',analysis=false) {
    inspectFlow=analysis&&view==='external'
    if(inspectFlow){orbit=-2.21;radius=112;tilt=.49;return}
    if(view==='profile'){orbit=Math.PI/2;tilt=.035;radius=85;return}
    if(view==='terminal'){orbit=0;tilt=0;radius=176;return}
    orbit=view==='tail'?.095:view==='engine'?(hangar?3.615:2.02):view==='side'?2.509:hangar?2.53:high?.541:.60
    radius=view==='tail'?111:view==='side'?222:hangar?87:high?81:97
    tilt=view==='tail'?-.088:view==='engine'?(hangar?-.078:-.195):view==='side'?-.036:hangar?.062:high?.133:.211
  }
  function clear() {
    if(!scene)return
    if(fence)gl.deleteSync(fence)
    fence=null
    // An interrupted open may not have installed the lights or probe yet.
    scene.userData.sky?.dispose()
    scene.userData.ridge?.dispose()
    scene.environment?.dispose()
    sun?.shadow.dispose()
    lens?.dispose()
    lens=null
    indoor?.dispose()
    indoor=null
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
    dispose(scene)
    scene.clear()
    scene=sun=landing=tractor=null
    world=plane=clouds=shadow=walkAssets=disc=cabin=cabinMaps=overlook=null
    device.renderLists.dispose()
  }
  async function installPlane(a,hangar,sunset){
    const previous=plane
    const next=airframe({model:a.model,livery:a.livery,sky:scene.userData.sky,ridge:scene.userData.ridge,
      hk:a.region.id==='hk',environment:scene.environment,dusk,sunset,hangar,station:a.s,
      skyControl,light:sun.userData.offset})
    try{await next.ready}
    catch(error){dispose(next.root);throw error}
    if(previous)dispose(previous.root)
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
    world=a.route?{...geo}:geo
    const mapWorld=world
    mapWorld.observe=()=>mapWorld.orbit??=orbitRenderer(a,weather,software,{region:a.region,photo:mapWorld.photo})
    mapWorld.endObservation=()=>{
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
    scene.environment=probe(sky,hangar,software,materials,road)
    scene.environmentIntensity=dusk?.17:hangar?1.01:sunset?.69:.92
    if(geo.ground&&!a.route)scene.add(geo.ground)
    const ambient=new T.HemisphereLight(dusk?0x9bb9ff:sunset?0xc1d4ff:hangar?0xe0edff:0xf1f2ff,dusk?0xcda980:sunset?0x4a5775:0xae9c86,dusk?.7:hangar?.52:1.02)
    scene.add(ambient)
    sun=new T.DirectionalLight(dusk?0xbac7ff:sunset?0xffb279:hangar?0xffead4:0xffdcb5,dusk?.61:hangar?1.37:sunset?2.85:2.18)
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
    } else if(a.route){
      // Pre-stage both fixed airport scenes. No camera, airframe, physics
      // clock or user input is rebuilt at the change of navigation origin.
      fields=new Map()
      scene.userData.aggregate=road
      const [destination,terrain]=await Promise.all([geography(regions.tokyo),earth(scene,a,dusk,sunset,software,materials,sun.userData.offset)])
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
        const water=ocean(root,region,weather,true)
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
      sea=ocean(scene,a.region,weather)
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
    clouds=cloudDeck(scene,puff,sky,sunset,dusk)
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
    skyControl.north.value=shift
    scene.environmentRotation.y=shift*2*Math.PI
    if(region.id==='tokyo'){
      const up=new T.Vector3(0,1,0)
      sun.userData.offset.applyAxisAngle(up,shift*2*Math.PI)
      for(const light of scene.children)if(light.isDirectionalLight&&light!==sun)
        light.position.applyAxisAngle(up,shift*2*Math.PI)
    }
  }
  async function prepareCabin(a,walking=false){
    const day=clamp((scene.environmentIntensity-.17)*1.33,0,1)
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
    const next=await walkScene(scene,a,plane,disc,cabin,cabinMaps)
    walkAssets?.reflection?.dispose()
    walkAssets?.terminal?.dispose()
    walkAssets={...next,region:a.region}
    // The gate already owns the boarding queue and its character meshes.
    // Reuse them while the player walks to either deck at the stand.
    if(next.sources)await prepareCabin(a)
  }
  function frame(a,view,analysis,hangar,vectors,walk=null,observer=null) {
    if(!world)return
    // A pointer event or a paused redraw can precede ResizeObserver
    // delivery after rotating the device. Never project using the old aspect.
    if(resizePending||canvasEl.clientWidth!==canvasWidth||canvasEl.clientHeight!==canvasHeight)resize()
    if(observer?.mix===1&&world.orbit?.ready){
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
    const guest=!!onboard||view==='cockpit'&&deck.guest!=null&&!!cabin
    if(!onboard)cabinMotion?.hide()
    walkAssets?.show(!!onFoot,guest)
    if(observer)overlook??=worldScenery(active?.root||scene,world,a,dusk)
    if(observer)walkAssets?.exterior(onFoot)
    showStations(scene.userData,onFoot?.jetway?a.ground.stand:-1,observer)
    overlook?.(observer)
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
    clouds(observer?{h:observer.y,time:a.time}:a)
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
        if(!hangar)local.copy(plane.outerEngine.position)
        else if(a.model==='a380')local.set(16.75,-2.91,-6.45)
        else local.set(13.47,-2.81,-5.1)
        local.applyQuaternion(plane.root.quaternion)
        target.add(local)
      }
      if(view==='profile')target.y+=3.3
      if(view==='tail')target.y+=a.model==='a380'?6.32:4.16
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
      camera.fov=inspectFlow?31:view==='engine'&&!hangar?25:hangar?Math.min(104,(view==='engine'?25.9:37)/Math.max(.35,Math.pow(narrow,.72))):view==='tail'?24:view==='side'?10.55:high?32:41
    }
    camera.near=walk||guest?.058:view==='engine'?.22:hangar?.15:view==='cockpit'?clamp(2+a.h*.058,2,45):view==='wing'?6.1:9
    if(observer)camera.near=clamp(Math.min(observer.range*.22,observer.y*.34),.8,1500)
    camera.far=walk?19000:hangar?510:94000
    const telephoto=view==='side'&&!dusk&&a.h<180
    const ambientHaze=!hangar&&!dusk&&!high?(1-T.MathUtils.smoothstep(a.h,80,1100))*(a.region.id==='hk'?.000042:.000108):0
    scene.fog.density=telephoto?.00092:observing?(dusk?.00053:.00063):scene.userData.density+ambientHaze
    scene.fog.color.setHex(telephoto?0x687380:observing&&!dusk?0x96a8b8:ambientHaze&&a.region.id==='hk'?0x91a8bb:scene.userData.horizon)
    if(observer){
      const low=1-T.MathUtils.smoothstep(observer.y,70,2800)
      scene.fog.density=dusk?.000059+low*.000134:.000043+low*.000085
      scene.fog.color.setHex(dusk?0x1c3047:scene.userData.horizon)
    }
    if(sphere){
      const highAir=T.MathUtils.smoothstep(camera.position.y,470,9800)
      camera.far=walk?19000:94000+highAir*345000
      scene.fog.density=T.MathUtils.lerp(scene.fog.density,dusk?.000023:.000011,highAir)
      if(observer)scene.fog.density/=Math.max(1,observer.y/27000)
      sphere.draw(camera,observer,observing)
    }
    sea?.update(sphere&&(observer||observing)?{time:a.time,x:observer?.x||0,s:observer?.s||0}:a)
    camera.updateProjectionMatrix()
    if(cabin?.visible){
      cabin.userData.detail(camera)
      if(guest||walk?.jetway)cabin.userData.riders?.(a,camera,walkAssets?.aboard(),walk?.boardTime)
      else if(cabin.userData.riders)cabin.getObjectByName('seated-travellers').visible=false
    }
    plane.view(camera)
    spray?.(a)
    mirror?.draw(device,scene,camera,hangar||a.h<50&&view!=='cockpit'&&!walk&&!observer,a)
    walkAssets?.reflection?.draw(device,camera,concourse,software)
    if(inTerminal){
      walkAssets.terminal.draw(device,camera,walk,software)
      // Submit the mirror while the CPU prepares the main hall. This avoids
      // bursts of back-to-back frames on integrated GPUs without waiting.
      if(!software)gl.flush()
    }
    const closeUp=view==='engine'
    const useLens=level>=1&&(telephoto||closeUp||observing)
    if(useLens)lens??=photographicLens(device)
    const interior=useStationLens(level,walk?.zone)
    if(interior)indoor??=stationLens(device,level)
    if(interior&&indoor)indoor.draw(scene,camera,walk,dusk)
    else if(useLens&&lens){
      const focus=observing?350:closeUp?camera.position.distanceTo(target)-1.95:camera.position.distanceTo(plane.root.position)
      lens.draw(scene,camera,focus,closeUp||observing?0:a.air.airspeed,closeUp,observing)
    }else if(view==='cockpit'&&!guest&&!software)deck.outside(device,scene,camera)
    else device.render(scene,camera)
    if(view==='cockpit'&&!guest)deck.draw(device,a)
    if(observer)world.orbit?.draw(device,observer,camera.aspect)
    finishFrame(view,hangar)
  }
  function finishFrame(view,hangar){
    canvasEl.dataset.camera=view
    if(software&&!hangar){
      if(fence)gl.deleteSync(fence)
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
    }
  }
  return {
    repaint(design){plane?.repaint(design)},
    open,frame,clear,prepareCabin,prepareWalk,prepareOnboard,resize:requestResize,resetOrbit,available,
    terrainChanged(){return world?.orbit?.needsRefresh()||!showingGlobe&&sphere?.needsRefresh()},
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
