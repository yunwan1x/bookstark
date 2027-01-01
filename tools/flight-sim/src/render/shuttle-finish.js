import * as T from 'three'
import atlasUrl from '../../assets/shuttle-detail.webp'

import {mesh,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'

let atlas
export async function prepareShuttle(){
  if(!atlas){
    atlas=new Image()
    atlas.src=atlasUrl
  }
  await atlas.decode()
}

function sheet(w,h){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c.getContext('2d')
}
function texture(c){
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// UVs follow metres, not individual triangles. The lower body and the
// roof share one atlas. Keep the glazing clear of painted grime and seams.
export function coachwork(geometry,dusk){
  const c=sheet(2048,512),rand=randomSequence(714)
  const x=v=>1024+v*160,y=v=>512-v*160
  const band=c.createLinearGradient(0,0,0,512)
  for(const [v,col] of [[0,'#bac1c5'],[.05,'#ffffff'],[.1,'#b2bdc7'],[.57,'#cdd6da'],[.64,'#9ba7b0'],[.66,'#fbfcfd'],[.76,'#dee3e6'],[.77,'#b9bcb9'],[.79,'#ffffff'],[.85,'#d7d9d7'],[.9,'#737b80'],[1,'#343838']])band.addColorStop(v,col)
  c.fillStyle=band;c.fillRect(0,0,2048,512)
  // Fine road spray is concentrated near both axles. Bake before upload.
  for(let n=0;n<11000;n++){
    const u=rand()*2048,v=rand()**2
    const near=Math.min(Math.abs(u-x(-3.24)),Math.abs(u-x(2.59)))
    c.globalAlpha=.33+.67*Math.max(0,1-near/230)
    c.fillStyle=n%4?'#46362921':'#f1e1cf42'
    c.fillRect(u,y(.285+.65*v),rand()*3+.5,rand()*1.9+.5)
  }
  c.globalAlpha=1
  for(const u of [-3.24,2.59]){
    const ao=c.createRadialGradient(x(u),y(.48),80,x(u),y(.48),125)
    ao.addColorStop(0,'#282727e3');ao.addColorStop(.52,'#5a45362e');ao.addColorStop(1,'#48372800')
    c.fillStyle=ao;c.fillRect(x(u)-130,y(.48)-130,260,260)
  }
  const seam=(u,v,w,h)=>{
    c.fillStyle='#25303ab8';c.fillRect(u,v,w,h)
    c.fillStyle='#ffffff96';c.fillRect(u+w,v,1,h)
  }
  for(const u of [-5.65,-5.14,-3.91,-2.47,-1.93,.67,1.44,1.94,3.34,5.43]){
    seam(x(u),y(1.16),1.6,135)
    for(const h of [.48,.839,1.104]){
      c.fillStyle='#39434c';c.fillRect(x(u)+4,y(h),3,3)
      c.fillStyle='#d4dbe0';c.fillRect(x(u)+4,y(h),2,1)
    }
    c.fillStyle='#483f3830';c.fillRect(x(u)-3,y(.89),3,rand()*48)
  }
  for(let i=0;i<2048;i+=37){
    c.fillStyle='#39404b';c.fillRect(i,y(2.944),2,2)
    c.fillStyle='#ffffff99';c.fillRect(i,y(2.944)-1,2,1)
  }
  for(const v of [.403,.438,1.126,2.92,3.016]){
    c.fillStyle='#1327388a';c.fillRect(0,y(v),2048,2)
    c.fillStyle='#ffffff92';c.fillRect(0,y(v)-1,2048,1)
  }
  const {position,uv,normal}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const u=Math.abs(normal.getX(i))>.7?position.getZ(i):position.getX(i)
    uv.setXY(i,.5+u/12.8,position.getY(i)/3.2)
  }
  // Green is lacquer roughness, red carries only pressed seams for bump.
  // Painted stripes and dust do not emboss the body.
  const mask=sheet(1024,256)
  mask.fillStyle='#ff5200';mask.fillRect(0,0,1024,256)
  const dust=mask.createLinearGradient(0,160,0,235)
  dust.addColorStop(0,'#ff4900');dust.addColorStop(1,'#ffbb00')
  mask.fillStyle=dust;mask.fillRect(0,160,1024,96)
  mask.fillStyle='#119500'
  for(const u of [-5.65,-5.14,-3.91,-2.47,-1.93,.67,1.44,1.94,3.34,5.43])
    mask.fillRect(x(u)/2,y(1.16)/2,1,68)
  const data=texture(mask)
  data.colorSpace=T.NoColorSpace
  return new T.MeshPhysicalMaterial({vertexColors:true,map:texture(c),bumpMap:data,bumpScale:.0016,
    roughnessMap:data,roughness:1,metalness:.08,clearcoat:.68,clearcoatRoughness:.21,
    side:T.DoubleSide,emissive:dusk?0x080b11:0})
}

// At the two fixed inspection angles the reflected camera only moves
// with the parked vehicle or the viewport. Reuse a single small capture.
// Never render the shuttle into its own material.
function apronReflection(bus,scene,mat){
  const camera=new T.PerspectiveCamera(),aim=new T.Vector3(),origin=new T.Vector3()
  const uniforms={apronMap:{value:null},apronProjection:{value:new T.Matrix4()},apronSide:{value:0}}
  let target,key
  const draw=(device,eye)=>{
    uniforms.apronSide.value=0
    if(!bus.visible||!bus.parent.visible||!bus.userData.inspect)return
    bus.getWorldPosition(origin)
    const z=origin.z-1.43
    if(eye.position.z>=z||eye.position.distanceToSquared(origin)>22**2)return
    const stamp=[...eye.position.toArray(),...eye.quaternion.toArray(),eye.aspect,eye.fov,z].join('/')
    if(stamp!==key){
      if(!target){
        target=new T.WebGLRenderTarget(640,320,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
        target.addEventListener('dispose',()=>{key=undefined})
      }
      camera.copy(eye,false)
      camera.position.z=2*z-eye.position.z
      eye.getWorldDirection(aim)
      aim.z*=-1
      camera.lookAt(aim.add(camera.position))
      camera.updateMatrixWorld()
      uniforms.apronProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const previous=device.getRenderTarget()
      const people=bus.parent.userData.rampPeople
      const visible=people?.visible
      if(people)people.visible=false
      key=undefined
      bus.visible=false
      try{
        device.setRenderTarget(target)
        device.render(scene,camera)
        uniforms.apronMap.value=target.texture
        key=stamp
      }finally{
        if(people)people.visible=visible
        bus.visible=true
        device.setRenderTarget(previous)
      }
    }
    uniforms.apronSide.value=z
  }
  scene.userData.shuttleMirror=draw
  mat.addEventListener('dispose',()=>{
    target?.dispose()
    if(scene.userData.shuttleMirror===draw)delete scene.userData.shuttleMirror
  })
  return uniforms
}

export function shuttleGlass(root,dusk){
  let scene=root
  while(scene.parent)scene=scene.parent
  const mat=new T.MeshStandardMaterial({color:0x17374b,transparent:true,opacity:.39,
    roughness:.135,metalness:.21,depthWrite:false,side:T.DoubleSide})
  mat.forceSinglePass=true
  const sky=scene.userData.sky
  if(!sky)return mat
  const reflected=apronReflection(root,scene,mat)
  // A thin film clings to the glass. Use window coordinates so beads
  // remain on the doors when they slide and on the bus when it moves.
  if(dusk){
    const c=sheet(512,512),rand=randomSequence(1281)
    c.fillStyle='#808080';c.fillRect(0,0,512,512)
    for(let i=0;i<1650;i++){
      const x=rand()*512,y=rand()*512,r=.4+rand()**5*2.8
      const g=c.createLinearGradient(x,y-r,x,y+r)
      g.addColorStop(0,'#353535');g.addColorStop(.75,'#999999');g.addColorStop(1,'#fafafa')
      c.fillStyle=g;c.beginPath();c.ellipse(x,y,r*.78,r,0,0,Math.PI*2);c.fill()
    }
    const film=texture(c)
    film.colorSpace=T.NoColorSpace
    film.wrapS=film.wrapT=T.RepeatWrapping
    mat.userData.textures=[film]
    reflected.busFilm={value:film}
  }
  mat.customProgramCacheKey=()=>dusk?'shuttle-wet':'shuttle-day'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,reflected)
    shader.uniforms.busSky={value:sky}
    shader.uniforms.busNight={value:+dusk}
    shader.vertexShader='varying vec2 pane; varying vec3 busPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      pane=vec2(position.x+position.z,position.y)*.79;
      busPoint=(vec4(-mvPosition.xyz,0.)*viewMatrix).xyz;
      busPoint=cameraPosition-busPoint;`)
    shader.fragmentShader='varying vec2 pane; uniform sampler2D busFilm; varying vec3 busPoint;uniform sampler2D apronMap,busSky; uniform mat4 apronProjection;uniform float apronSide;uniform float busNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float bead=${dusk?'texture2D(busFilm,pane).r-.502':'0.'};
      vec3 eye=normalize(vViewPosition);
      float fresnel=pow(1.-abs(dot(eye,normal)),3.);
      vec3 r=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      r.y+=bead*.1;
      float height=busPoint.y;
      float yaw=atan(r.z,r.x)/6.283185+.5;
      float v=asin(clamp(r.y,-1.,1.))/3.141593;
      vec3 clouds=texture2D(busSky,vec2(2.*yaw+.06,.497+1.8*max(v,.0))).rgb;
      vec3 ground=vec3(.112,.136,.15)*(.72+.28*smoothstep(-.2,0.,v));
      vec3 env=mix(ground,clouds,smoothstep(-.008,.024,v))*vec3(.65,.81,.96);
      float facing=abs(inverseTransformDirection(normal,viewMatrix).z);
      float local=0.;
      if(apronSide!=0. && facing>.95 && abs(busPoint.z-apronSide)<.18){
        vec4 clip=apronProjection*vec4(busPoint,1.);
        vec2 sampleUV=.5+.5*clip.xy/clip.w+vec2(.009,.028)*bead;
        vec2 edge=min(sampleUV,1.-sampleUV);
        local=smoothstep(.0,.03,min(edge.x,edge.y));
        env=mix(env,texture2D(apronMap,sampleUV).rgb*vec3(.82,.92,1.),local);
      }
      float gasket=smoothstep(1.21,1.34,height)*(1.-smoothstep(2.48,2.7,height));
      float coeff=mix(.40,.12,busNight)+fresnel*.36+.06*local;
      outgoingLight=(outgoingLight*.54+env*coeff)*(.4+.6*gasket);
      outgoingLight+=vec3(.61,.72,.83)*max(0.,bead);
      diffuseColor.a=clamp(mix(.45,.34,busNight)+fresnel*.38+local*.075+.16*(1.-gasket),.26,.88);
      #include <opaque_fragment>`)
  }
  return mat
}

// Image coordinates in pixels, origin at the upper left. Inset all four
// edges so mip filtering doesn't introduce neighbouring atlas cells.
export function crop(x,y,w,h,reverse=false){
  const u=(x+3)/1254,v=1-(y+h-3)/1254,U=(x+w-3)/1254,V=1-(y+3)/1254
  return reverse?[U,v,u,v,u,V,U,V]:[u,v,U,v,U,V,u,V]
}

export function runningGear(root,dusk,step,gear=vehicleWheels()){
  const {map}=gear
  const lamps=surfaceBatch(),details=surfaceBatch()
  for(const k of [-1,1]){
    for(const i of [-1,1]){
      const face=(z,y)=>[6.19*k,y,i*(.873+z)]
      const uv=k===1?crop(632,34,611,266):crop(632,322,611,254)
      lamps.quad(face(-.233,.565),face(.233,.565),face(.233,.823),face(-.233,.823),0xffffff,uv)
    }
    const side=(x,y)=>[x,y,k*1.441]
    for(const [x,w] of [[-5.39,.447],[1.116,.616]]){
      details.quad(side(x-w/2,.764),side(x+w/2,.764),side(x+w/2,1.141),side(x-w/2,1.141),0xffffff,crop(2,627,622,626,k<0))
    }
    details.quad(side(-5.08,.752),side(-4.003,.752),side(-4.003,1.131),side(-5.08,1.131),0xbabec1,crop(634,630,608,445))
  }
  const lens=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.14,metalness:.25,
    emissiveMap:map,emissive:dusk?0xffffff:0x6b6b6b,emissiveIntensity:dusk?2.2:.65})
  mesh(root,lamps.geometry(),lens)
  const enamel=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.33,metalness:.08})
  mesh(root,details.geometry(),enamel)
  // Anti-slip floor tiles, leaving the yellow threshold exposed.
  const floor=surfaceBatch()
  for(let i=0;i<10;i++)for(let j=0;j<3;j++){
    const a=-5.84+1.168*i,b=a+1.168,z=-1.396+.93*j
    floor.quad([a,.388,z],[a,.388,z+.93],[b,.388,z+.93],[b,.388,z],0x9ba5b0,crop(634,632,607,611))
  }
  mesh(root,floor.geometry(),new T.MeshStandardMaterial({map,vertexColors:true,roughness:.91}))
  const tread=surfaceBatch()
  for(const k of [-1,1]){
    const a=k<0?-.704:0,b=a+.704
    tread.quad([a,.225,-.027],[b,.225,-.027],[b,.225,-.503],[a,.225,-.503],0xe7eaed,crop(636,634,600,480))
  }
  mesh(step,tread.geometry(),new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.87,bumpMap:map,bumpScale:.0015}))

  return gear
}

export function vehicleWheels(){
  const map=new T.Texture(atlas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  map.needsUpdate=true
  // A curved section across bead, tyre shoulder, pressed rim and hub.
  // Assign a material mask per radial band independently of the albedo.
  const wheel=surfaceBatch(),segments=48
  const section=[[.002,.016],[.106,.016],[.127,-.008],[.18,-.022],[.236,-.034],[.294,-.006],
    [.313,0],[.321,-.013],[.362,-.005],[.412,-.003],[.455,-.012],[.48,-.042]]
  const point=(r,z,i)=>[r*Math.cos(i*2*Math.PI/segments),r*Math.sin(i*2*Math.PI/segments),z]
  const project=([x,y])=>[(313+638*x)/1254,1-(308-638*y)/1254]
  for(let j=1;j<section.length;j++)for(let i=0;i<segments;i++){
    const corners=[point(...section[j-1],i),point(...section[j],i),point(...section[j],i+1),point(...section[j-1],i+1)]
    wheel.quad(...corners,0xffffff,corners.flatMap(project))
  }
  const material=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.78,metalness:.04})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float rimRadius=distance(vMapUv,vec2(.2496,.7544));
      float steel=smoothstep(.048,.065,rimRadius)*(1.-smoothstep(.155,.163,rimRadius));
      roughnessFactor=mix(.82,.31,steel);`).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=mix(.03,.57,steel);`)
  }
  return {map,wheel:wheel.geometry(),material}
}
