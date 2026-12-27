import * as T from 'three'
import source from '../../assets/faces.webp'

// The eight heads were rendered orthographically at 246 mm per square
// before adding detail. Match the eyes and lip line on each head in its
// original bind pose. Skinning then carries this projection with the head.
// Offsets are in the original 384px portraits. Only the central 264 by
// 320 pixels are packed, omitting the outer hair and empty background.
const offset=[[2,0],[-1,1],[-2,0],[1,0],[0,1],[1,-1],[2,-5],[0,-1]]
let atlas
async function texture(){
  if(!atlas)atlas=new T.TextureLoader().loadAsync(source).then(map=>{
    map.flipY=false
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    return map
  })
  return atlas
}
export async function faceSurface(material,id){
  const [du,dv]=offset[id-1]
  const origin=new T.Vector2(((id-1)%4)*264-60+du,Math.floor((id-1)/4)*320-24+dv)
  const map=material.portraitMap=await texture()
  material.customProgramCacheKey=()=>'traveller-portrait'
  material.onBeforeCompile=shader=>{
    shader.uniforms.portraitMap={value:map}
    shader.uniforms.portraitUV={value:origin}
    shader.vertexShader='varying vec3 headLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      headLocal=vec3((vec2(position.x,1.852-position.y)/.246+vec2(.5,0.))*384.,position.z);
    `)
    shader.fragmentShader='varying vec3 headLocal;\nuniform vec2 portraitUV;\nuniform sampler2D portraitMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      // Feather into the original ears, hairline and neck. The depth
      // test keeps the projected skin off the sides and back of the head.
      vec2 oval=(headLocal.xy-vec2(192.,184.))/vec2(124.,150.);
      float mask=(1.-smoothstep(.59,1.,dot(oval,oval)))*smoothstep(.044,.084,headLocal.z);
      if(mask>.001){
        vec3 face=texture2D(portraitMap,(headLocal.xy+portraitUV)/vec2(1056.,640.)).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*face,mask*.94);
      }
    `)
  }
}
