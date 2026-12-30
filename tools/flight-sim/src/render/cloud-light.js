import * as T from 'three'
import {cloudEncoding} from './cloud-codec.js'

// The storm pass has already integrated the view rays. Near objects must
// use that same incident colour when their visibility tends to zero.
// Otherwise even an invisible wing leaves a flat grey cut-out in the mist.
// Travel is radial. Additive lamps have their own extinction, never fog RGB.
const haze=`
  #if defined(USE_FOG) && defined(FOG_EXP2)
    float depthPath=fogDensity*vFogDepth;
    float cloudFactor=1.-exp(-depthPath*depthPath);
    vec3 scattered=fogColor;
    if(cloudScreen.z>.001&&cloudFactor>.001){
      vec4 v=cloudSample(scatterField,gl_FragCoord.xy*cloudScreen.xy);
      vec3 nearLight=mix(decodeCloud(v),scatterBase,cloudScreen.w);
      // Apply exactly the same kernel, linear-light blend and opacity as
      // the sky. In a gap the unscattered part tends to ordinary fog.
      float coverage=mix(v.a,1.,cloudScreen.z);
      vec3 targetLight=linearToOutputTexel(vec4(nearLight,1.)).rgb;
      scattered=mix(scattered,targetLight,coverage);
    }
    gl_FragColor.rgb=mix(gl_FragColor.rgb,scattered,cloudFactor);
  #else
    #include <fog_fragment>
  #endif`

export function aircraftHaze(colour){
  const seen=new WeakSet()
  const texture={value:null},screen={value:new T.Vector4(0,0,0,0)}
  function bind(material){
    if(!material?.fog||seen.has(material)||material.blending===T.AdditiveBlending||
      material.isShaderMaterial||material.isSpriteMaterial)return
    seen.add(material)
    const before=material.onBeforeCompile,key=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>key+'-cloud-path'
    material.onBeforeCompile=function(shader,...args){
      before.call(this,shader,...args)
      if(!shader.fragmentShader.includes('#include <fog_fragment>'))return
      Object.assign(shader.uniforms,{cloudScreen:screen,scatterField:texture,scatterBase:colour})
      shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',`
        #ifdef USE_FOG
          vFogDepth=length(mvPosition.xyz);
        #endif`)
      shader.fragmentShader=cloudEncoding+'uniform highp sampler2D scatterField; uniform vec4 cloudScreen; uniform vec3 scatterBase;\n'+
        shader.fragmentShader.replace('#include <fog_fragment>',haze)
    }
  }
  return {
    attach(root){
      root.traverse(({material})=>{
        if(Array.isArray(material))material.forEach(bind)
        else bind(material)
      })
    },
    update(source,size,amount,uniformPart){
      texture.value=amount>.001?source:null
      screen.value.set(1/Math.max(1,size.x),1/Math.max(1,size.y),amount,uniformPart)
    },
    reset(){
      texture.value=null
      screen.value.set(0,0,0,0)
    }
  }
}
