import {cloudEncoding} from './cloud-codec.js'
import {weatherFrameShader} from './weather-coordinates.js'
export {cloudEncoding} from './cloud-codec.js'
import {aircraftHaze} from './cloud-light.js'
import * as T from 'three'
import {cloudErosion} from './weather-layer.js'

// Bilinear sample of the periodic weather texture. Field sizes are powers
// of two and pixel centres sit half a texel inside each cell.
export function coverAt({width:n,data},x,y){
  const u=x*n-.5,v=y*n-.5,i=Math.floor(u),j=Math.floor(v)
  const fx=u-i,fy=v-j,mask=n-1
  const row=k=>{
    const offset=(k&mask)*n
    return data[4*(offset+(i&mask))]*(1-fx)+data[4*(offset+((i+1)&mask))]*fx
  }
  return (row(j)*(1-fy)+row(j+1)*fy)/255
}
// One small offscreen integration target per active weather system. The
// opaque world is never redrawn. A broken cloud field additionally tracks
// its visible distance to resolve far objects through the gaps.
export function cloudPass(scene,weather,quality,software,light,{name,integrate,prepare,depth=false,localLight=false}){
  const low=quality<1
  const steps=low?19:software?32:quality>1?52:36
  const maxSide=low?216:software?320:quality>1?672:448
  // Keep the distribution of samples and the reconstruction filter
  // paired. Rain integrates a continuous layer without the range target.
  const strata=depth?{CUMULUS_STRATA:low?5:4}:{}
  const pass=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const buffer=new T.WebGLRenderTarget(1,1,{depthBuffer:false,count:depth?2:1})
  if(depth)buffer.textures[1].format=T.RGFormat
  const uniforms={
    weather:{value:weather},weatherOrigin:{value:new T.Vector2()},
    turbulence:{value:null},haze:{value:scene.fog.color},
    lightDirection:{value:new T.Vector3()},
    eye:{value:new T.Vector3()},viewRotation:{value:new T.Matrix3()},invProj:{value:new T.Matrix4()}
  }
  const scattering=localLight?aircraftHaze(uniforms.haze):null
  if(localLight)Object.assign(uniforms,{nearMix:{value:0},nearDensity:{value:0}})
  const turbulence=()=>uniforms.turbulence.value??=cloudErosion(low?32:64)
  const geometry=new T.PlaneGeometry(2,2)
  const material=new T.ShaderMaterial({
    uniforms,defines:{STEPS:steps,...strata},depthTest:false,depthWrite:false,
    vertexShader:`
      uniform mat4 invProj;
      uniform mat3 viewRotation;
      varying vec3 sight;
      void main(){
        gl_Position=vec4(position.xy,0.,1.);
        sight=viewRotation*(invProj*gl_Position).xyz;
      }`,
    fragmentShader:cloudEncoding+weatherFrameShader+integrate
  })
  const quad=new T.Mesh(geometry,material)
  quad.frustumCulled=false
  pass.add(quad)
  const opacity={value:0},obscured={value:0},uniformPart={value:0}
  const veil=new T.Mesh(geometry,new T.ShaderMaterial({
    defines:strata,
    uniforms:{storm:{value:buffer.texture},strength:opacity,veilFog:uniforms.haze,obscured,uniformPart,
      ...(depth?{depthMap:{value:buffer.textures[1]},invProj:uniforms.invProj}:{})},
    depthWrite:false,transparent:true,
    vertexShader:`
      varying vec2 tex;
      void main(){
        tex=uv;
        // Keep the aircraft, cockpit and other nearby opaque geometry in
        // front. Their path to the eye is handled by the near fog instead.
        vec4 d=projectionMatrix*vec4(0.,0.,-370.,1.);
        gl_Position=vec4(position.xy,d.z/d.w,1.);
      }`,
    fragmentShader:`
      ${cloudEncoding}
      uniform sampler2D storm;
      uniform float strength,obscured,uniformPart;
      uniform vec3 veilFog;
      ${depth?'uniform sampler2D depthMap;uniform mat4 invProj,projectionMatrix;':''}
      varying vec2 tex;
      void main(){
        vec4 sampleColor=cloudSample(storm,tex);
        ${depth?`
        // Range is square-root encoded to favour nearby mist. Project
        // the weighted cloud distance, so a ridge or a terminal in front
        // of a distant bank still occludes it at the skyline.
        float distanceToCloud=decodeRange(cloudSample(depthMap,tex).rg,sampleColor.a);
        vec3 d=normalize((invProj*vec4(tex*2.-1.,0.,1.)).xyz);
        vec4 clip=projectionMatrix*vec4(0.,0.,-max(90.,distanceToCloud)*abs(d.z),1.);
        gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,1.);`:''}
        vec3 cloud=decodeCloud(sampleColor);
        // Once a nearby surface is lost in the local fog, the sky behind
        // it must converge to the same colour or a hard silhouette remains.
        gl_FragColor=vec4(mix(cloud,veilFog,uniformPart),mix(sampleColor.a,1.,obscured)*strength);
        #include <colorspace_fragment>
      }`
  }))
  veil.visible=false
  veil.frustumCulled=false
  veil.name=name
  veil.renderOrder=100
  scene.add(veil)
  const size=new T.Vector2()
  // Paused camera redraws (including instrument changes) have identical
  // rays and weather. Never reuse the image while either one is moving.
  const lastEye=new T.Vector3(),lastHaze=new T.Color(),lastLight=new T.Vector3(),lastOrigin=new T.Vector2()
  const absolute=new T.Vector3(),axes=new T.Matrix3(),origin=uniforms.weatherOrigin.value
  const lastRotation=new T.Matrix3(),lastProjection=new T.Matrix4()
  let valid=false,canvas,frame
  const invalidate=()=>{valid=false}
  return {
    uploadRoot:pass,
    get visible(){return veil.visible},
    get erosion(){return turbulence().image},
    attach:scattering?.attach,
    prepare(camera,offset,basis){
      frame=basis
      const p=camera.position,eye=uniforms.eye.value
      if(frame){
        // The CPU keeps the full geographic coordinates. A GPU ray starts
        // at the low part of the eye and wraps its integer origin by period.
        frame.point(p,absolute)
        origin.copy(frame.origin)
        eye.set(absolute.x-origin.x,absolute.y,absolute.z-origin.y)
      }else{
        origin.set(0,0)
        eye.set(p.x-offset.x,p.y,p.z-offset.y)
        absolute.copy(eye)
      }
      const {weight,far,density}=prepare(absolute,camera.far,localLight?turbulence().image:null)
      opacity.value=weight
      obscured.value=1-Math.exp(-((density*92)**2))
      uniformPart.value=obscured.value
      if(localLight){
        const strength=T.MathUtils.smoothstep(obscured.value,.52,.965)
        uniforms.nearMix.value=strength
        uniforms.nearDensity.value=density
        uniformPart.value*=1-strength
      }
      veil.visible=weight>0
      if(!veil.visible)scattering?.reset()
      return far
    },
    draw(device,camera){
      if(!veil.visible)return
      turbulence()
      uniforms.lightDirection.value.copy(light).normalize()
      camera.updateMatrixWorld()
      uniforms.viewRotation.value.setFromMatrix4(camera.matrixWorld)
      if(frame?.angle){
        const c=Math.cos(frame.angle),s=Math.sin(frame.angle)
        axes.set(c,0,s,0,1,0,-s,0,c)
        uniforms.viewRotation.value.premultiply(axes)
        uniforms.lightDirection.value.applyMatrix3(axes)
      }
      uniforms.invProj.value.copy(camera.projectionMatrixInverse)
      device.getDrawingBufferSize(size)
      scattering?.update(buffer.texture,size,obscured.value,uniformPart.value)
      const scale=Math.min(.5,maxSide/Math.max(size.x,size.y))
      const width=Math.max(1,Math.round(size.x*scale)),height=Math.max(1,Math.round(size.y*scale))
      if(canvas!==device.domElement){
        canvas?.removeEventListener('webglcontextrestored',invalidate)
        canvas=device.domElement
        canvas?.addEventListener('webglcontextrestored',invalidate)
        invalidate()
      }
      if(valid&&buffer.width===width&&buffer.height===height&&
        lastEye.equals(uniforms.eye.value)&&lastOrigin.equals(origin)&&
        lastLight.equals(uniforms.lightDirection.value)&&lastHaze.equals(scene.fog.color)&&
        lastRotation.equals(uniforms.viewRotation.value)&&lastProjection.equals(uniforms.invProj.value))return
      invalidate()
      buffer.setSize(width,height)
      const previous=device.getRenderTarget()
      const face=device.getActiveCubeFace?.(),mip=device.getActiveMipmapLevel?.()
      try{
        device.setRenderTarget(buffer)
        device.render(pass,lens)
        lastEye.copy(uniforms.eye.value)
        lastOrigin.copy(origin)
        lastLight.copy(uniforms.lightDirection.value)
        lastHaze.copy(scene.fog.color)
        lastRotation.copy(uniforms.viewRotation.value)
        lastProjection.copy(uniforms.invProj.value)
        valid=true
      }
      finally{device.setRenderTarget(previous,face,mip)}
    },
    dispose(){
      canvas?.removeEventListener('webglcontextrestored',invalidate)
      invalidate()
      scattering?.reset()
      veil.removeFromParent()
      uniforms.turbulence.value?.dispose()
      buffer.dispose()
      material.dispose()
      veil.material.dispose()
      geometry.dispose()
    }
  }
}
