import * as T from 'three'
import {photo,surfaceMap,relief} from '../highway/highway-texture.js'

// City wear is a linear three-channel texture: a wide aerial road scan,
// fine mottling and isolated broken aggregate. Use different metric scales
// for these layers and the original highway normal map.
export function asphalt(textures,journey=false){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    map:photo(textures.motorway,8),roughnessMap:surfaceMap(textures.motorwaySurface),metalness:0})
  if(journey)mat.defines={...mat.defines,JOURNEY_TRACKS:1}
  const wearMap=surfaceMap(textures.city_wear)
  mat.userData.wear=wearMap
  mat.addEventListener('dispose',()=>wearMap.dispose())
  mat.onBeforeCompile=shader=>{
    shader.uniforms.cityWear={value:wearMap}
    if(journey){
      shader.vertexShader='attribute float level; varying float laneWidth;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        laneWidth=level;
      `)
      shader.fragmentShader='varying float laneWidth;\n'+shader.fragmentShader
    }
    shader.fragmentShader='uniform sampler2D cityWear;\n'+shader.fragmentShader
      .replace('void main() {',relief+'void main() {')
      .replace('#include <map_fragment>',`
        vec2 uv=vMapUv;
        vec4 surface=texture2D(roughnessMap,uv);
        vec3 stone=texture2D(map,uv).rgb;
        float cover=1.-smoothstep(16.,82.,abs(vViewPosition.z));
        vec2 sheet=uv*vec2(.207,.164);
        float tyre=texture2D(cityWear,sheet+vec2(.243,.16)).r-.5;
        vec3 pores=texture2D(cityWear,uv*vec2(1.06,1.24)+.29).rgb;
        vec2 scatter=texture2D(cityWear,vec2(-uv.y,uv.x)*.439+.61).gb;
        float wear=smoothstep(.21,.66,scatter.y+.44*tyre);
        float dirt=(pores.g-.5)*.49+(scatter.x-.5)*.54+tyre*.85;
        vec3 bitumen=mix(stone,vec3(.093,.096,.101),.34);
        bitumen*=vec3(.946,.945,.94)+dirt;
        bitumen*=mix(vec3(.83,.81,.79),vec3(1.),wear);
        #ifdef JOURNEY_TRACKS
          // Street UVs are surveyed from the centreline, in 6.2 m tiles.
          // World-projected junction aprons have zero lane width.
          vec2 m=uv*6.2;
          float width=abs(laneWidth);
          float centre=laneWidth<0.?0.:width*.5;
          float x=abs(m.x+.09*sin(m.y*.27)+.13*tyre);
          float across=min(abs(x-centre),abs(x-centre-width));
          float rubber=1.-smoothstep(.052,.36+.12*pores.g,abs(across-.804));
          float strip=1.-smoothstep(.26,1.38,abs(across-.803));
          float faded=clamp(.79+tyre*.83+(pores.b-.5)*.41,.18,1.08);
          float rut=(.169*rubber+.121*strip)*faded*cover*step(.5,width);
          float seal=smoothstep(.53,.78,scatter.y+.28*tyre)*cover;
          bitumen*=1.-rut-.14*seal;
          bitumen+=vec3(.014,.011,.007)*smoothstep(.65,.95,pores.b+tyre)*cover;
        #endif
        diffuseColor.rgb*=bitumen*mix(1.,surface.a,cover*.41);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(surface.b-.072*wear+.18*tyre,.59,.995);
        #ifdef JOURNEY_TRACKS
          roughnessFactor=clamp(roughnessFactor-.36*rut-.076*seal,.47,.995);
        #endif
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=reliefNormal(normal,uv,surface.rg,.37*cover);
      `)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        reflectedLight.indirectSpecular*=.67;
      `)
  }
  return mat
}
