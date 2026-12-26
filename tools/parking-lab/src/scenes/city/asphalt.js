import * as T from 'three'
import {photo,surfaceMap,relief} from '../highway/highway-texture.js'

// City wear is a linear three-channel texture: a wide aerial road scan,
// fine mottling and isolated broken aggregate. Use different metric scales
// for these layers and the original highway normal map.
export function asphalt(textures){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    map:photo(textures.motorway,8),roughnessMap:surfaceMap(textures.motorwaySurface),metalness:0})
  const wearMap=surfaceMap(textures.city_wear)
  mat.userData.wear=wearMap
  mat.addEventListener('dispose',()=>wearMap.dispose())
  mat.onBeforeCompile=shader=>{
    shader.uniforms.cityWear={value:wearMap}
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
        diffuseColor.rgb*=bitumen*mix(1.,surface.a,cover*.41);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(surface.b-.072*wear+.18*tyre,.59,.995);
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
