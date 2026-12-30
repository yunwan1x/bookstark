import * as T from 'three'
import {cloudPass} from './cloud-pass.js'
import {bottom,top,rainExtinction,densityShader,rainBank,cloudVisibility} from './rain-column.js'
export {rainBank,rainIllumination,cloudVisibility} from './rain-column.js'

const smooth=T.MathUtils.smoothstep

// Only the two aircraft-follow cameras change framing in low visibility.
// Preserve the angular size at the focus plane, bounded for portrait views.
// Keep the requested zoom factor and leave at least the wingspan radius.
export function cloudChase(range,fov,zoom,density){
  const mix=smooth(density*range/zoom,.51,1.94)
  if(mix===0)return {distance:range,fov}
  const reach=Math.max(46,1.34/density)
  const near=Math.min(range,Math.max(44,reach*zoom))
  const distance=T.MathUtils.lerp(range,near,mix)
  const angle=Math.atan(Math.tan(fov*Math.PI/360)*range/distance)*360/Math.PI
  return {distance,fov:Math.min(106,angle)}
}

// Silhouette stations from the two wing, fin and stabilizer lofts. A
// close camera magnifies the nearer wing and tail more than the reference
// plane. Reserve clearance in screen space for those points, accounting
// for pitch, bank and the current orbit. Keep deliberate close-ups intact.
const tips=[
  [[0,0,-38.2],[0,2.1,38.2],[0,13.9,36.2],[14,3.2,36],[34.3,5,16.6]],
  [[0,0,-36.4],[0,3.2,36.4],[0,18.6,34.1],[15.2,4.8,35.8],[39.9,6,17.9]]
]
const localPoint=new T.Vector3(),back=new T.Quaternion()
export function fitCloudChase(camera,root,wide,zoom,amount){
  const gain=smooth(amount,0,.12)*smooth(zoom,.7,1)
  if(!gain)return
  const aspect=camera.aspect,tan=Math.tan(camera.fov*Math.PI/360)
  // Keep a portrait lens below 118 degrees. The nearby fin can occupy
  // one side of the frame while the opposite side is almost empty.
  // Intersect each point's permitted horizontal camera interval before
  // pulling back, so the near end stays visible through the mist.
  const cone=Math.max(tan,Math.min(tan*1.26,Math.tan(59*Math.PI/180)))
  const horizontal=.925*aspect*cone,limit=9*(1-smooth(aspect,.5,1.18))
  back.copy(camera.quaternion).invert()
  let pull=0,angle=tan,left=-Infinity,right=Infinity
  for(const [x,y,z] of tips[+wide]){
    for(let side=x?-1:1;side<=1;side+=2){
      const p=localPoint.set(x*side,y,z).applyQuaternion(root.quaternion)
        .add(root.position).sub(camera.position).applyQuaternion(back)
      const edge=Math.max(Math.abs(p.x)/aspect,Math.abs(p.y))/.925
      angle=Math.max(angle,edge/Math.max(.1,-p.z))
      pull=Math.max(pull,Math.abs(p.y)/(.925*cone)+p.z)
      left=Math.max(left,p.x+horizontal*p.z)
      right=Math.min(right,p.x-horizontal*p.z)
    }
  }
  pull=Math.max(pull,(left-right)/2/horizontal,(left-limit)/horizontal,(-right-limit)/horizontal)
  const slide=Math.max(0,left-horizontal*pull)+Math.min(0,right+horizontal*pull)
  const fov=Math.atan(Math.min(cone,angle))*360/Math.PI
  camera.fov+=gain*(fov-camera.fov)
  camera.translateX(gain*slide)
  camera.translateZ(gain*pull)
}

// Integrate extinction along the part of the camera ray that intersects
// the bank. Smaller steps at the front resolve nearby wisps without using
// a large step count over the entire horizon. No frame-to-frame jitter.
const integrate=`
  uniform sampler2D weather;
  uniform highp sampler3D turbulence;
  uniform vec3 eye,lightDirection;
  uniform vec3 haze;
  varying vec3 sight;
  uniform float nearMix,nearDensity;
  ${densityShader}
  // At full immersion the first visible light is inside one small
  // neighbourhood around the eye. Two scales of the advected 3-D
  // field modulate the sky and the haze seen in front of the aircraft.
  vec3 nearby(vec3 ray){
    float path=min(118.,1./max(.001,nearDensity));
    vec3 nearPoint=eye+ray*path*.62,farPoint=eye+ray*path*1.47;
    vec2 flow=textureLod(turbulence,weatherUVW(nearPoint,423.),.21).rg-.5;
    vec2 detail=textureLod(turbulence,weatherUVW(farPoint,185.).zxy+.095*flow.x,.68).rg-.5;
    float wisp=dot(flow,vec2(.58,.30))+dot(detail,vec2(.21,.16));
    float up=.106*ray.y+.132*dot(ray,lightDirection);
    return haze*clamp(.99+up+wisp,.63,1.52);
  }
  void main(){
    vec3 ray=normalize(sight);
    vec4 localColor=vec4(0.);
    if(nearMix>.001){
      localColor=vec4(sqrt(nearby(ray)),1.);
      if(nearMix>.999){gl_FragColor=localColor;return;}
    }
    float slope=(ray.y<0.?-1.:1.)*max(abs(ray.y),.0001);
    vec2 span=(vec2(${bottom}.,${top}.)-eye.y)/slope;
    float start=max(0.,min(span.x,span.y));
    float travel=min(min(52000.,max(span.x,span.y))-start,11800.);
    if(travel<=0.){gl_FragColor=vec4(0.);return;}
    vec3 radiance=vec3(0.);
    float glint=pow(max(dot(ray,lightDirection),0.),4.);
    vec3 seed=fract(gl_FragCoord.xyx*vec3(.1031,.11369,.13787));
    seed+=dot(seed,seed.yzx+19.19);
    float phase=fract((seed.x+seed.y)*seed.z);
    float trans=1.,last=start;
    for(int i=0;i<STEPS;i++){
      float f=float(i+1)/float(STEPS);
      float next=start+travel*f*(.08+.92*f);
      float dist=mix(last,next,.36+.28*phase);
      vec3 point=eye+ray*dist;
      float lod=max(0.,log2(max(dist,1.)/5100.));
      vec3 field=density(point,lod);
      float extinction=field.x*${rainExtinction};
      float intercept=trans*(1.-exp(-extinction*(next-last)));
      if(intercept>.0001){
        // Sample up-light extinction separately from the viewing path.
        // The lower deck receives dim warm bounce from the airport.
        float high=smoothstep(.36,1.05,field.y);
        float under=1.-smoothstep(-.08,.4,field.y);
        float lit=rainTransmission(point,lightDirection,lod,field.x)*(.78+.68*glint);
        vec3 light=mix(vec3(.025,.033,.047),vec3(.044,.061,.087),high);
        light+=vec3(.037,.022,.013)*under;
        light+=vec3(.146,.183,.242)*lit*(.16+.84*high);
        light*=clamp(.84+field.z+.12*ray.y-.24*field.x,.38,1.48);
        light=mix(light,haze,smoothstep(1600.,17100.,dist));
        radiance+=intercept*light;
      }
      trans-=intercept;
      last=next;
      if(trans<.009)break;
    }
    // Keep precision in the dark end of the portable RGBA8 buffer.
    float fade=1.-smoothstep(12800.,36400.,start);
    gl_FragColor=mix(encodeCloud(radiance,trans,fade),localColor,nearMix);
  }
`

export function rainVolume(scene,weather,quality,software,light=new T.Vector3(74,112,-48)){
  const cloudColor=new T.Color(),baseColor=new T.Color(0x2e3036),crestColor=new T.Color(0x394758)
  return cloudPass(scene,weather,quality,software,light,{
    name:'Wet-night storm layer',integrate,localLight:true,
    prepare(eye,far,erosion){
      const bank=rainBank(weather.image,eye.x,eye.z,eye.y,erosion)
      const local=cloudVisibility(bank,far)
      scene.fog.density=Math.hypot(scene.fog.density,local.density)
      cloudColor.copy(baseColor).lerp(crestColor,smooth(eye.y,bank.base,bank.crest))
      scene.fog.color.lerp(cloudColor,bank.contact)
      return {weight:bank.weight,far:local.far,density:local.density}
    }
  })
}
