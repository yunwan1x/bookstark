import * as T from 'three'

// The concourse lights, painted signs and sky are captured in linear light.
// Only the final pass is display-referred. Keep the HUD out of both targets.
const vertex=`varying vec2 uv0;
void main(){
  uv0=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`

export function useStationLens(quality,zone){
  return quality>=1&&zone==='terminal'
}
// Reciprocal near/far keep precision for the far end of a long hall.
const depth=`
uniform sampler2D depthMap;
uniform vec2 reciprocal,ray;
float viewDepth(vec2 xy){
  return 1./mix(reciprocal.x,reciprocal.y,texture2D(depthMap,xy).r);
}
vec3 pointAt(vec2 xy,float z){
  return vec3((xy*2.-1.)*ray*z,-z);
}
`
// A small neighbourhood of the resolved depth image gives contact in
// corners and under moving luggage without duplicating any scene geometry.
const contact=`${depth}
varying vec2 uv0;
uniform vec2 pixel;
// Coordinates at the centre of half-resolution texels land on full-resolution
// texel boundaries. Always fetch integer taps and unproject their true centres.
// Otherwise the reconstructed tangent will alternate between flat and steep.
vec3 viewPoint(ivec2 xy){
  ivec2 at=clamp(xy,ivec2(0),textureSize(depthMap,0)-1);
  float z=1./mix(reciprocal.x,reciprocal.y,texelFetch(depthMap,at,0).r);
  return pointAt((vec2(at)+.5)*pixel,z);
}
vec3 tangentAt(ivec2 xy,vec3 centre,ivec2 delta){
  vec3 a=centre-viewPoint(xy-delta);
  vec3 b=viewPoint(xy+delta)-centre;
  return abs(a.z)<abs(b.z)?a:b;
}
void main(){
  ivec2 centre=ivec2(gl_FragCoord.xy)*2;
  vec3 p=viewPoint(centre);
  float z=-p.z;
  float sum=0.;
  if(z<46.){
    vec3 n=cross(tangentAt(centre,p,ivec2(1,0)),tangentAt(centre,p,ivec2(0,1)));
    n*=inversesqrt(max(1e-18,dot(n,n)));
    float spin=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec2 axis=vec2(cos(spin),sin(spin));
    float radius=clamp(.157+.042*z,.175,.68);
    vec2 rangePx=min(.5*radius/(ray*z*pixel),vec2(64.));
    for(int i=0;i<STEPS;i++){
      float t=(float(i)+.7)/float(STEPS);
      ivec2 at=centre+ivec2(round(rangePx*axis*(.057+.943*t*t)));
      vec3 d=viewPoint(at)-p;
      float r2=dot(d,d);
      float offset=.002+.00071*z;
      float occlusion=max(0.,(dot(n,d)-offset)*inversesqrt(max(.000001,r2))-.045);
      sum+=occlusion*(1.-smoothstep(.05,1.,r2/(radius*radius)));
      axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
    }
  }
  float amount=min(.62,sum*(2.84/float(STEPS)))*(1.-smoothstep(19.,46.,z));
  gl_FragColor=vec4(amount,z,0.,1.);
}`
// Prefilter only over-exposed sources (light tubes and lenses). Sampling the
// quarter-resolution mip chain gives soft glare without blurring the base.
const highlights=`
uniform sampler2D frame;
uniform vec2 pixel;
varying vec2 uv0;
vec3 hot(vec2 d){
  vec3 raw=texture2D(frame,uv0+d*pixel).rgb;
  float peak=max(raw.r,max(raw.g,raw.b));
  return min(raw,vec3(4.))*smoothstep(.90,1.84,peak);
}
void main(){
  vec3 c=hot(vec2(-1.,-1.))+hot(vec2(1.,1.))+hot(vec2(1.,-1.))+hot(vec2(-1.,1.));
  gl_FragColor=vec4(.25*c,1.);
}`
const output=`${depth}
uniform sampler2D frame,occlusionMap,brightSpots;
uniform float night;
varying vec2 uv0;
// Bilateral reconstruction rejects samples across passenger silhouettes.
float contactAt(float z){
  if(z>46.)return 0.;
  ivec2 size=textureSize(occlusionMap,0);
  vec2 pos=.5*gl_FragCoord.xy+.25;
  float weight=.017,sum=0.;
  float tolerance=.019+.009*z;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    ivec2 at=clamp(ivec2(pos)+ivec2(i,j),ivec2(0),size-1);
    vec2 delta=vec2(at)+.5-pos;
    vec2 val=texelFetch(occlusionMap,at,0).rg;
    float d=(z-val.g)/tolerance;
    float k=max(.0,1.-.31*dot(delta,delta))/(1.+d*d);
    weight+=k;
    sum+=k*val.r;
  }
  return sum/weight;
}
void main(){
  vec3 radiance=texture2D(frame,uv0).rgb;
  float z=viewDepth(uv0);
  float ao=contactAt(z);
  radiance*=1.-ao*vec3(1.,.97,.915);
  // Slightly lower direct glare against the darker interior.
  float luma=dot(radiance,vec3(.2126,.7152,.0722));
  radiance*=mix(1.025,.924,smoothstep(.34,2.25,luma));
  vec3 haze=mix(vec3(.524,.598,.701),vec3(.114,.134,.177),night);
  float falloff=smoothstep(16.,140.,z);
  radiance=mix(radiance,haze,falloff*mix(.151,.158,night));
  vec3 glow=textureLod(brightSpots,uv0,.53).rgb*.68+textureLod(brightSpots,uv0,2.11).rgb*.32;
  radiance+=glow*mix(.163,.362,night);
  gl_FragColor=vec4(radiance,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function stationLens(device,quality){
  if(!device.extensions.has('EXT_color_buffer_float'))return
  const size=new T.Vector2()
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const quad=new T.PlaneGeometry(2,2)
  const buffer=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),
    samples:Math.min(4,device.capabilities.maxSamples)
  })
  // Contact shading stores two half-floats per sample, occlusion and depth.
  const shading=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false})
  const glare=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const uniforms={
    brightSpots:{value:glare.texture},
    occlusionMap:{value:shading.texture},pixel:{value:new T.Vector2()},
    depthMap:{value:buffer.depthTexture},
    reciprocal:{value:new T.Vector2()},ray:{value:new T.Vector2()},
    frame:{value:buffer.texture},night:{value:0}}
  const pass=(fragmentShader,toneMapped)=>{
    const m=new T.ShaderMaterial({vertexShader:vertex,fragmentShader,uniforms,
      depthWrite:false,depthTest:false,toneMapped})
    const surface=new T.Mesh(quad,m)
    surface.frustumCulled=false
    return surface
  }
  const ao=pass(contact,false)
  ao.material.defines={STEPS:quality>1?16:10}
  const threshold=pass(highlights,false)
  const finish=pass(output,true)
  return {
    draw(scene,eye,walk,wet){
      device.getDrawingBufferSize(size)
      buffer.setSize(size.x,size.y)
      shading.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
      glare.setSize(Math.ceil(size.x/4),Math.ceil(size.y/4))
      uniforms.pixel.value.set(1/size.x,1/size.y)
      uniforms.reciprocal.value.set(1/eye.near,1/eye.far)
      const p=eye.projectionMatrix.elements
      uniforms.ray.value.set(1/p[0],1/p[5])
      uniforms.night.value=+!!wet
      const previous=device.getRenderTarget()
      try{
        device.setRenderTarget(buffer)
        device.render(scene,eye)
        // Start the multisampled colour pass before preparing the lens passes.
        device.getContext().flush()
        device.setRenderTarget(shading)
        device.render(ao,camera)
        device.setRenderTarget(glare)
        device.render(threshold,camera)
      }finally{device.setRenderTarget(previous)}
      device.render(finish,camera)
    },
    dispose(){
      buffer.dispose()
      shading.dispose()
      ao.material.dispose()
      threshold.material.dispose()
      glare.dispose()
      finish.material.dispose()
      quad.dispose()
    }
  }
}
