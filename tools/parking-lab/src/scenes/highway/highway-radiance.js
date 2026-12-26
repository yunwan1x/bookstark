import * as T from 'three'

// A forward-facing radiance capture is centred on the paint, rather than
// the driver's eye. The body and the interior never sample themselves. Use
// the depth at the first hit for local parallax on a passing lorry or a beam.
export const paintProbe=`
uniform sampler2D captureRGB,captureZ;
uniform mat4 probeMatrix;
uniform float captureOn;
vec3 reflectedView(vec3 p,vec3 r,vec3 fallback){
  if(captureOn<.5)return fallback;
  vec4 direction=probeMatrix*vec4(r,0.);
  vec2 q=.5+.5*direction.xy/max(.03,direction.w);
  // Near the top of a fender, a single pixel may span dozens of pixels
  // in the reflected image. Integrate along that tangent, retaining a
  // sharper sample across it. Take derivatives before the border tests.
  vec2 du=dFdx(q),dv=dFdy(q);
  vec2 size=vec2(textureSize(captureRGB,0));
  float a=length(du*size),b=length(dv*size);
  float major=max(a,b),minor=min(a,b);
  if(direction.w<=.03)return fallback;
  vec2 border=min(q,1.-q);
  float blend=smoothstep(.003,.091,min(border.x,border.y));
  if(blend<.001)return fallback;
  float depth=texture2D(captureZ,q).r;
  float metres=.128*1110./max(.10,1110.-depth*(1110.-.128));
  vec4 origin=probeMatrix*vec4(p,1.);
  vec4 hit=origin+direction*max(.15,(metres-origin.w)/direction.w);
  vec2 corrected=.5+.5*hit.xy/max(.04,hit.w);
  vec2 shift=clamp(corrected-q,vec2(-.065),vec2(.065));
  // Do not drag the edge of a nearer vehicle across the sky.
  float check=texture2D(captureZ,q+shift).r;
  float valid=1.-smoothstep(.013,.033,abs(check-depth));
  q+=shift*valid;
  float level=clamp(log2(max(1.,max(major*.24,minor*.91))),1.06,4.75);
  vec3 capture=textureLod(captureRGB,clamp(q,.002,.998),level).rgb;
  if(major>2.3){
    vec2 u=(a>b?du:dv)*min(1.,48./major);
    vec3 pair=textureLod(captureRGB,q-u*.21,level).rgb+textureLod(captureRGB,q+u*.21,level).rgb;
    vec3 outer=textureLod(captureRGB,q-u*.401,level).rgb+textureLod(captureRGB,q+u*.401,level).rgb;
    capture=mix(capture,capture*.28+pair*.225+outer*.135,smoothstep(2.3,5.9,major));
  }
  return mix(fallback,capture,blend);
}
`
export function reflectionCamera(car,highPrecision){
  const lens=new T.PerspectiveCamera(102,2,.128,1110)
  const target=new T.WebGLRenderTarget(512,256,{
    type:highPrecision?T.HalfFloatType:T.UnsignedByteType,
    depthTexture:new T.DepthTexture(512,256,T.UnsignedIntType),
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const uniforms={captureRGB:{value:target.texture},captureZ:{value:target.depthTexture},
    probeMatrix:{value:new T.Matrix4()},captureOn:{value:0}}
  return {uniforms,draw(paint,state,config,width,compact=false){
    const {x,y=0,z,yaw,gradeAngle=0,bankAngle=0}=state.pose??state.highway.ego
    const external=config.view===2
    uniforms.captureOn.value=0
    if(config.expand>=0||!external&&Math.abs(config.look)>1.58)return
    const distance=external?.02:car.l*.337
    const w=compact||width<850?512:width>1540?1024:832
    target.setSize(w,w/2)
    lens.rotation.set(gradeAngle,-yaw,bankAngle,'YXZ')
    lens.position.set(0,car.h*(external?.978:.536),-distance).applyQuaternion(lens.quaternion)
    lens.position.x+=x;lens.position.y+=y;lens.position.z+=z
    lens.rotateX(.451)
    lens.updateMatrixWorld(true)
    uniforms.probeMatrix.value.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse)
    paint(lens,target,false)
    uniforms.captureZ.value=target.depthTexture
    uniforms.captureOn.value=1
  },dispose(){target.dispose()}}
}
