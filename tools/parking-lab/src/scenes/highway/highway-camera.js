import * as T from 'three'
import {nearestStructure} from './highway-route.js'
import {wetReflection} from '../free/wet-road.js'
import {overpass} from './highway-junction.js'
import {roadPose} from './highway-sim.js'

// Positions below are in this frame's floating road coordinates. Store the
// speed of each visible vehicle rather than integrating optical flow between
// frames. This makes a 1/800 s exposure independent of the display frame rate
// and prevents trails on the dashboard, mirrors or a car pacing the driver.
const maxNear=9
const fullVertex=`
varying vec2 coord;
void main(){
  coord=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`
const scatter=`
uniform sampler2D image;
uniform vec2 stepUV;
varying vec2 coord;
void main(){
  vec3 sum=vec3(0.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec3 sampleRGB=texture2D(image,coord+stepUV*vec2(float(i),float(j))*2.31).rgb;
    sum+=min(sampleRGB,vec3(2.6));
  }
  gl_FragColor=vec4(sum/9.,1.);
}`

const develop=`
uniform sampler2D image,depthImage,scatterImage;
uniform mat4 inverseProjection,worldFromEye,eyeProjection;
uniform vec2 stepUV;
uniform vec4 vehicles[${maxNear}],bounds[${maxNear}],bridge;
uniform vec3 vertical[${maxNear}];uniform float bridgeY,skew;
uniform int count;
uniform float duration,practice;
uniform bool singleSample;
varying vec2 coord;
vec3 reconstruct(vec2 uv,float z){
  vec4 p=inverseProjection*vec4(uv*2.-1.,z*2.-1.,1.);
  return p.xyz/p.w;
}
float distanceZ(vec2 uv){
  float z=texture2D(depthImage,uv).r;
  return 1./max(.0001,inverseProjection[2][3]*(z*2.-1.)+inverseProjection[3][3]);
}
float tone(vec3 c){return sqrt(max(0.,dot(c,vec3(.21,.72,.07))));}
// A one-pixel stair has a transition both along and across its edge.
// Use both sides of the pixel, including steps between derivative quads.
// Straight edges, fine isolated strokes and coplanar dials keep their ink.
vec3 resolveStep(vec3 c,float z){
  // The main image and this pass have the same resolution. Fetch exact
  // neighbours without four-way filtering or texture LOD calculations.
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(image,0);
  if(p.x<2||p.y<2||p.x>=size.x-2||p.y>=size.y-2)return c;
  const ivec2 x=ivec2(1,0),y=ivec2(0,1);
  vec3 l=texelFetch(image,p-x,0).rgb,r=texelFetch(image,p+x,0).rgb;
  vec3 b=texelFetch(image,p-y,0).rgb,t=texelFetch(image,p+y,0).rgb;
  vec2 lr=vec2(tone(l),tone(r)),bt=vec2(tone(b),tone(t));
  bool horizontal=abs(bt.y-bt.x)>abs(lr.y-lr.x);
  vec2 across=horizontal?bt:lr,along=horizontal?lr:bt;
  float m=tone(c);
  bool forward=abs(across.y-m)>abs(across.x-m);
  float jump=(forward?across.y:across.x)-m;
  if(abs(jump)<.045)return c;
  vec2 normal=vec2(horizontal?y:x)*stepUV*(forward?1.:-1.);
  float strength=smoothstep(.045,.155,abs(jump));
  if(z<2.6)strength*=smoothstep(.002,.012,abs(distanceZ(coord+normal)-z)/max(.05,z));
  if(strength<.01)return c;
  vec2 end=clamp((along-m)/jump,0.,1.);
  ivec2 span=2*(horizontal?x:y);
  vec2 outer=vec2(tone(texelFetch(image,p-span,0).rgb),tone(texelFetch(image,p+span,0).rgb));
  end=.19*end+.13*clamp((outer-m)/jump,0.,1.);
  float amount=abs(end.x-end.y)*strength;
  if(amount<.001)return c;
  vec3 other=horizontal?(forward?t:b):(forward?r:l);
  vec3 mixed=mix(sqrt(max(c,vec3(0.))),sqrt(max(other,vec3(0.))),amount);
  return mixed*mixed;
}
#ifdef STREET_LENS
uniform bool wet;
${wetReflection}
#endif
// Depth-paired horizon test. Reject disocclusions across the sky, lettering
// and distant objects, and avoid darkening a planar wall viewed obliquely.
float contact(vec2 uv,vec2 delta,float z,float r){
  vec2 dz=z-vec2(distanceZ(uv-delta),distanceZ(uv+delta));
  vec2 p=smoothstep(vec2(.017*r),vec2(.57*r),dz);
  vec2 fade=1.-smoothstep(vec2(.9*r),vec2(5.*r),abs(dz));
  return (p.x*fade.x+p.y*fade.y)*smoothstep(.03*r,.43*r,dz.x+dz.y);
}
vec3 worldSpeed(vec4 v,vec3 slopes){return normalize(vec3(sin(v.z),slopes.y,-cos(v.z)))*v.w;}
vec2 trail(vec3 world,vec3 eye,float z,out float scenery){
  scenery=0.;
  if(duration<=0.||z>110.)return vec2(0.);
  vec3 speed=worldSpeed(vehicles[0],vertical[0]);
  scenery=1.;
  for(int i=0;i<${maxNear};i++){
    if(i>=count)break;
    vec4 car=vehicles[i];
    vec2 off=world.xz-car.xy;
    if(dot(off,off)>bounds[i].w)continue;
    vec2 uv=abs(mat2(cos(car.z),-sin(car.z),sin(car.z),cos(car.z))*off);
    float aft=dot(off,vec2(-sin(car.z),cos(car.z)));
    float right=dot(off,vec2(cos(car.z),sin(car.z)));
    float above=world.y-vertical[i].x+vertical[i].y*aft-vertical[i].z*right;
    if(uv.x<bounds[i].x&&uv.y<bounds[i].y&&above>.025&&above<bounds[i].z){
      scenery=0.;
      if(i==0)return vec2(0.);
      speed-=worldSpeed(car,vertical[i]);
      break;
    }
  }
  vec4 shift=eyeProjection*vec4(speed*duration,0.);
  vec2 delta=(shift.xy*.5-(coord-.5)*shift.w)/max(.5,z);
  float len=length(delta/stepUV);
  return delta*min(1.,9./max(1.,len));
}
void main(){
  float depth=texture2D(depthImage,coord).r;
  vec3 eye=reconstruct(coord,depth);
  float z=-eye.z;
  vec4 pixel=texture2D(image,coord);
  vec3 col=pixel.rgb;
  if(singleSample)col=resolveStep(col,z);
  #ifdef STREET_LENS
    if(wet)col=wetRoad(col,eye,z,1.-pixel.a);
  #endif
  #ifndef PARKING_LENS
  vec3 world=(worldFromEye*vec4(eye,1.)).xyz;
  float scenery;
  vec2 flow=trail(world,eye,z,scenery);
  if(dot(flow/stepUV,flow/stepUV)>.13){
    // Short shutter. A depth gate prevents a background rail from dragging
    // the A pillar, a mirror rim or a foreground vehicle into its trail.
    // Fast shoots in front of a light-coloured truck can cross nine
    // pixels during one exposure. Integrate at no more than a pixel per
    // tap, otherwise alternating pixels survive as a comb along the edge.
    float sum=1.;
    float travel=length(flow/stepUV);
    float halfCount=clamp(ceil((travel-1.)*.5),1.,4.);
    vec2 increment=flow/(2.*halfCount+1.);
    for(int i=-4;i<=4;i++){
      if(i==0||abs(float(i))>halfCount)continue;
      vec2 pt=coord+increment*float(i);
      float neighbour=distanceZ(pt);
      float blend=1.-smoothstep(.04,.19,abs(neighbour-z)/max(.25,z));
      // Moving leaves cross the background during an exposure. Give the
      // more distant surface weight along their trail, but never pull
      // a closer pillar or door frame into a passing object.
      float sweep=scenery*smoothstep(1.5,6.5,travel);
      blend=max(blend,.47*sweep*smoothstep(.96,1.08,neighbour/z));
      blend*=1.-.63*smoothstep(.12,.5,abs(float(i))/(2.*halfCount+1.));
      col+=texture2D(image,pt).rgb*blend;
      sum+=blend;
    }
    col/=sum;
  }
  if(duration>0.&&z>2.65){
    // A leaf or rail can move across a more distant surface during the
    // exposure. Sampling only the background velocity leaves cut-out teeth
    // on the truck behind the hedge. Gather approaching foreground samples
    // along the camera's projected path, with their own exposure lengths.
    vec4 motion=eyeProjection*vec4(worldSpeed(vehicles[0],vertical[0])*duration,0.);
    vec2 path=(motion.xy*.5-(coord-.5)*motion.w)/stepUV;
    float extent=length(path);
    if(extent>4.8){
      vec2 axis=stepUV*path/extent;
      vec3 overlay=vec3(0.);
      float alpha=0.;
      for(int j=0;j<8;j++){
        float offset=float(j)-3.5;
        vec2 pt=coord+offset*axis;
        float front=distanceZ(pt);
        // The dashboard, mirror shells and cabin move with the eye.
        if(front<2.26||front>min(13.,z*.84))continue;
        float len=min(9.,extent/front);
        float mask=1.-smoothstep(.16,.51,abs(offset)/max(1.,len));
        float w=mask*smoothstep(1.4,5.8,len)/max(3.,len);
        overlay+=texture2D(image,pt).rgb*w;
        alpha+=w;
      }
      col=mix(col,overlay/max(.001,alpha),min(.59,alpha)*.79);
    }
  }
  #endif
  if(z<48.){
    float r=clamp(z*stepUV.y*7.,.005,.32);
    float occ=contact(coord,stepUV*vec2(2.75,.0),z,r)
      +contact(coord,stepUV*vec2(.0,2.75),z,r)
      +contact(coord,stepUV*vec2(4.8,4.8),z,2.*r)
      +contact(coord,stepUV*vec2(-4.8,4.8),z,2.*r);
    // At steep grazing angles, adjacent hood pixels differ by centimetres
    // in depth even on an unbroken sheet. Suppress those false occluders.
    occ*=mix(.24,1.,smoothstep(1.24,3.1,z));
    // Each opposite pair can contribute twice. Keep a small gap in a
    // canopy or a window recess lit even when all eight taps are nearer.
    float thickness=(practice>.5?.176:.121)*occ*(1.-smoothstep(18.,48.,z));
    col*=exp(-thickness);
  }
  #ifndef PARKING_LENS
  vec2 axis=bridge.zw,delta=world.xz-bridge.xy;
  float lateral=dot(delta,vec2(-axis.y,axis.x))+7.125;
  float longitudinal=dot(delta,axis)-skew*lateral;
  float relativeY=world.y-bridgeY;
  float roof=(practice>.5?0.:1.)*(1.-smoothstep(3.2,11.,abs(longitudinal)))*(1.-smoothstep(34.,45.,abs(lateral)))
           *(1.-smoothstep(6.32,7.77,relativeY));
  float pier=min(abs(lateral),abs(abs(lateral)-24.875));
  float corner=length(vec2(pier,abs(longitudinal)-3.12));
  col*=1.-.282*roof-.34*roof*(1.-smoothstep(.54,2.31,corner))*(1.-smoothstep(.01,1.42,relativeY));
  #endif
  vec2 st=stepUV*8.;
  vec3 spill=texture2D(scatterImage,coord).rgb*.36;
  spill+=(texture2D(scatterImage,coord+st).rgb+texture2D(scatterImage,coord-st).rgb
       +texture2D(scatterImage,coord+vec2(st.x,-st.y)).rgb+texture2D(scatterImage,coord+vec2(-st.x,st.y)).rgb)*.16;
  // Daylight veiling glare and a very shallow lens fall-off. The luminous
  // surfaces stay linear until this final full-resolution display transform.
  vec2 edge=coord-.5;
  float radius=dot(edge,edge);
  float luma=dot(col,vec3(.21,.72,.07));
  col=mix(col,vec3(luma),.085);
  col=col*vec3(1.02,1.005,.955)*(1.-.53*radius*radius);
  col+=spill*.026+max(spill-vec3(.46),vec3(0.))*.052+vec3(.0027,.0030,.0033);
  if(practice>.5){
    // Indoor strip lights have a colder spectrum and the garage has no
    // daylight sky. Keep dark leather dark and preserve the white paint.
    if(practice<1.5){
      float luminance=dot(col,vec3(.21,.72,.07));
      col=mix(col,vec3(luminance),.116)*vec3(.953,.977,1.027);
      col+=max(spill-vec3(.24),vec3(0.))*.13;
      col=col/(1.+.21*max(col-.59,vec3(0.)));
    }else{
      col*=vec3(1.011,1.,.989);
    }
  }
  gl_FragColor=vec4(max(col,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  gl_FragColor.rgb+=vec3(.0048*dither);
}`

// MAX_SAMPLES is not specific to HDR. Only request a count available for
// both the colour attachment and the 24-bit depth attachment on this GPU.
export function sampleCount(renderer,hdr,preferred=4){
  const max=Math.min(preferred,renderer.capabilities.maxSamples??0)
  if(max<2)return 0
  const gl=renderer.getContext?.()
  if(!gl?.getInternalformatParameter)return max
  const counts=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)??[])
  const depths=counts(gl.DEPTH_COMPONENT24)
  const color=counts(hdr?gl.RGBA16F:gl.RGBA8)
  const choices=color.filter(k=>k>1&&k<=renderer.capabilities.maxSamples&&depths.includes(k))
  // Several drivers only expose a four-sample buffer even when requesting two.
  const best=Math.max(0,...choices.filter(k=>k<=max))
  if(best)return best
  return choices.includes(4)?4:0
}
export function drivingCamera(renderer,car,highPrecision,parking=false,journey=null){
  const type=highPrecision?T.HalfFloatType:T.UnsignedByteType
  const depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const samples=sampleCount(renderer,highPrecision)
  const target=new T.WebGLRenderTarget(1,1,{type,depthTexture,samples})
  const glare=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
  const vectors=()=>Array.from({length:maxNear},()=>new T.Vector4())
  const uniforms={
    image:{value:target.texture},depthImage:{value:depthTexture},scatterImage:{value:glare.texture},singleSample:{value:false},
    inverseProjection:{value:null},worldFromEye:{value:null},eyeProjection:{value:new T.Matrix4()},
    duration:{value:0},stepUV:{value:new T.Vector2()},bridge:{value:new T.Vector4()},
    bridgeY:{value:0},skew:{value:0},vertical:{value:Array.from({length:maxNear},()=>new T.Vector3())},
    count:{value:0},vehicles:{value:vectors()},bounds:{value:vectors()},practice:{value:0}
  }
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const screen=new T.PlaneGeometry(2,2)
  function stage(fragmentShader,uniforms){
    const mat=new T.ShaderMaterial({vertexShader:fullVertex,fragmentShader,uniforms,depthWrite:false,depthTest:false})
    const full=new T.Mesh(screen,mat);full.frustumCulled=false
    return full
  }
  const bloom=stage(scatter,{stepUV:uniforms.stepUV,image:uniforms.image})
  const view=stage(develop,uniforms)
  // A parking lens always uses zero shutter travel and no overpass.
  // Specialise the program once, keeping contact, glare and colour intact.
  if(parking)view.material.defines.PARKING_LENS=1
  if(journey){
    view.material.defines.STREET_LENS=1
    uniforms.wet={value:false}
    uniforms.wetHaze={value:new T.Color()}
  }
  function vehicle(i,v,w,l,h){
    uniforms.vertical.value[i].set(v.y||0,Math.tan(v.gradeAngle||0),Math.tan(v.bankAngle||0)/Math.cos(v.gradeAngle||0))
    uniforms.vehicles.value[i].set(v.x,v.z,v.yaw,v.v)
    uniforms.bounds.value[i].set(w/2+.33,l/2+.105,h+.11,(l*l+w*w)*.25+3)
  }
  return {render(scene,eye,sim,stopped,practice=0,compact=false){
    const w=renderer.domElement.width,h=renderer.domElement.height
    const coverage=compact?0:samples
    uniforms.singleSample.value=coverage===0
    if(target.samples!==coverage){target.dispose();target.samples=coverage}
    target.setSize(w,h)
    glare.setSize(Math.ceil(w/6),Math.ceil(h/6))
    // A framebuffer resize can reattach the depth image.
    uniforms.depthImage.value=target.depthTexture
    uniforms.stepUV.value.set(1/w,1/h)
    uniforms.practice.value=practice
    if(journey){
      uniforms.wet.value=!!scene.fog&&(journey.weather==='wet'||journey.weather==='rain'||journey.weather==='storm')
      if(scene.fog)uniforms.wetHaze.value.copy(scene.fog.color)
    }
    uniforms.duration.value=stopped||practice?0:1/800
    if(!practice){
      vehicle(0,sim.ego,car.w,car.l,car.h)
      let n=1
      for(const v of sim.traffic)if(n<maxNear&&Math.abs(v.s-sim.ego.s)<39)
        vehicle(n++,v,v.w,v.l,v.h??(v.type==='truck'?3.85:1.91))
      uniforms.count.value=n
      if(sim.city){
        // Keep the motorway's synthetic under-deck occlusion outside
        // the urban frustum, including rays reconstructed at sky depth.
        uniforms.bridge.value.set(0,-1e5,0,-1)
        uniforms.skew.value=0
        uniforms.bridgeY.value=-1e5
      }else{
        const s=sim.ego.s
        const site=overpass(sim,nearestStructure(s))
        const b=(sim.network?.pose??roadPose)(site.bridge,0,s)
        uniforms.skew.value=site.skew
        uniforms.bridgeY.value=b.y
        uniforms.bridge.value.set(b.x,b.z,Math.sin(b.yaw),-Math.cos(b.yaw))
      }
    }
    renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,eye)
    if(compact)renderer.getContext().flush()
    uniforms.inverseProjection.value=eye.projectionMatrixInverse
    uniforms.worldFromEye.value=eye.matrixWorld
    uniforms.eyeProjection.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    renderer.setRenderTarget(glare);renderer.render(bloom,camera)
    renderer.setRenderTarget(null);renderer.clear();renderer.render(view,camera)
  },dispose(){
    target.dispose();glare.dispose()
    screen.dispose();view.material.dispose();bloom.material.dispose()
  }}
}
