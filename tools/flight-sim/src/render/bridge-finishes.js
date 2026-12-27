import * as T from 'three'

export function bridgeFinish(maps,name,options){
  return maps?.[3]?.(name,options)??new T.MeshStandardMaterial(options)
}

// Work in each sleeve's own coordinate system, including the 90 degree turn.
export function soffit(maps,wet){
  const mat=bridgeFinish(maps,'polymer',{metalness:.06,roughness:.74})
  mat.customProgramCacheKey=()=>'bridge-ceiling-'+wet
  mat.onBeforeCompile=shader=>{
    const vary='varying vec4 soffitPos;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      float run=length(instanceMatrix[2].xyz);
      soffitPos=vec4(position.x*length(instanceMatrix[0].xyz),
        position.z*run,max(0.,-normal.y),.5*run);
      #ifdef USE_MAP
        vMapUv=soffitPos.xy*2.;
        vNormalMapUv=vAoMapUv=vRoughnessMapUv=vMapUv;
      #endif`)
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float across=abs(soffitPos.x);
      float recess=smoothstep(1.02,1.39,across);
      float trim=1.-smoothstep(.021,.123,abs(across-.638));
      float margin=soffitPos.w-abs(soffitPos.y);
      float endLight=smoothstep(.045,.39,margin);
      float wash=exp(-7.*abs(across-.796))*(.46+.54*endLight);
      // Perforated acoustic sheet, 3 mm holes on 10 mm centres. Blend
      // to its open-area average when individual holes are subpixel.
      vec2 panel=soffitPos.xy*100.;
      float footprint=length(fwidth(panel));
      float hole=1.-smoothstep(.10,.20,length(fract(panel)-.5));
      float screen=mix(hole,.071,smoothstep(.12,.65,footprint));
      float cassette=1.-smoothstep(.52,.53,across);
      float shadow=.42*recess+.18*trim+.22*(1.-endLight);
      outgoingLight*=1.-soffitPos.z*(shadow+.52*cassette*screen);
      outgoingLight+=soffitPos.z*diffuseColor.rgb*vec3(1.,.91,.76)*
        (.046+${wet?'.69':'.42'}*wash);
      #include <opaque_fragment>`)
  }
  return mat
}

// The button LEDs share this draw. Apply the opal lens only to long fittings.
export function diffuser(){
  const mat=new T.MeshBasicMaterial({toneMapped:false})
  mat.onBeforeCompile=shader=>{
    const vary='varying vec3 lens;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float w=length(instanceMatrix[0].xyz),d=length(instanceMatrix[2].xyz);
      vec2 coord=w>d?position.zx:position.xz;
      lens=vec3(coord.x,coord.y*max(w,d),max(w,d));`)
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float edge=smoothstep(.26,.5,abs(lens.x));
      float endShade=1.-smoothstep(.006,.087,lens.z*.5-abs(lens.y));
      float flutes=cos(lens.x*100.53)*(1.-smoothstep(.013,.045,fwidth(lens.x)));
      outgoingLight*=1.+step(.72,lens.z)*(.045-.31*edge-.23*endShade+.031*flutes);
      #include <opaque_fragment>`)
  }
  return mat
}
