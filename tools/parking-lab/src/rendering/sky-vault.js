import * as T from 'three'
import {photo} from '../scenes/highway/highway-texture.js'
import {skySample} from '../scenes/highway/highway-weather.js'

// The far silhouettes and the sky must converge to the same cloud colour
// along a ray, even where the sun and panorama cross a tile boundary.
export const skyLight=skySample+`uniform sampler2D sky;uniform float rotation;uniform vec3 haze;
#ifdef JOURNEY_WEATHER
  uniform vec3 skyColor;
  uniform float cloud;
#endif
vec3 exposeSky(vec3 col,float elevation){
  // Restore daylight luminance in the brightest photographic highlights.
  col*=vec3(1.25,1.31,1.38)+.42*pow(col,vec3(2.));
  #ifdef JOURNEY_WEATHER
    // Expose both the vault and newly uncovered sky in a reflection
    // before blending in the already lit haze.
    float light=dot(col,vec3(.21,.72,.07));
    vec3 overcast=vec3(.66,.73,.79)*(.37+.47*min(light,1.));
    col=mix(col,overcast,cloud)*skyColor;
  #endif
  return mix(haze,col,smoothstep(-.025,.118,elevation));
}
`
export const daylightSky=skyLight+`
vec3 vaultRadiance(vec3 d){
  vec2 uv=atmosphereUV(d,rotation);
  // The longitude of adjacent pixels can jump by one full turn
  // at atan's branch cut. Keep their footprint local for mipmapping.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
  return exposeSky(textureGrad(sky,uv,dx,dy).rgb,d.y);
}
`

// The horizon is actual city or terrain geometry. The panorama supplies
// only the sky, at infinity, for all lenses and reflection captures.
export function skyVault(image,azimuth,haze){
  const map=photo(image,4,false)
  map.wrapS=T.RepeatWrapping
  const skyDrift={value:new T.Vector2()}
  const sky=new T.Mesh(new T.SphereGeometry(1200,48,32),new T.ShaderMaterial({
    depthWrite:false,side:T.BackSide,
    uniforms:{skyDrift,sky:{value:map},rotation:{value:.594-azimuth/(Math.PI*2)},haze:{value:haze}},
    vertexShader:`varying vec3 direction;
      void main(){
        direction=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:daylightSky+`varying vec3 direction;
      void main(){
        gl_FragColor=vec4(vaultRadiance(normalize(direction)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=4
  return {sky,map,skyDrift}
}
