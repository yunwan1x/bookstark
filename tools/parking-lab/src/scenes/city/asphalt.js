import * as T from 'three'
import {photo,surfaceMap,relief} from '../highway/highway-texture.js'

// Keep the full-resolution expressway aggregate. Rotate a second octave
// over it to break the repetition of the bitumen, but leave painted arrows
// and signs legible. The packed surface is linear data, not an sRGB photo.
export function asphalt(textures){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    map:photo(textures.motorway,8),roughnessMap:surfaceMap(textures.motorwaySurface),metalness:0})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('void main() {',relief+'void main() {')
      .replace('#include <map_fragment>',`
        vec2 uv=vMapUv;
        vec4 surface=texture2D(roughnessMap,uv);
        vec3 stone=texture2D(map,uv).rgb;
        vec3 broad=texture2D(map,uv.yx*vec2(-.193,.256)+.42).rgb;
        float grain=clamp(dot(broad,vec3(.33))-.095,-.048,.053);
        float cover=1.-smoothstep(18.,95.,abs(vViewPosition.z));
        float wear=.5+.5*sin(uv.y*.73+sin(uv.x*3.01));
        diffuseColor.rgb*=mix(stone,broad,.15)*(.95+grain*2.+.065*wear)*mix(1.,surface.a,cover*.56);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(surface.b-.075*wear,.59,.995);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=reliefNormal(normal,uv,surface.rg,.48*cover);
      `)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        reflectedLight.indirectSpecular*=.67;
      `)
  }
  return mat
}
