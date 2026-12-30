// The high sky uses a cropped cloud photograph. Both the broad environment
// probe and the finer paint reflection use this projection in runway axes.
const day={repeat:2,offset:.06,horizon:.497,slope:1.8}
const dusk={repeat:3,offset:-.3443,horizon:.395,slope:3.68}
// Non-uniform angular coverage keeps the photographed bank wider to
// one side of the sun and avoids matching silhouettes at 120° intervals.
// The derivative stays positive and a full turn still spans three wraps.
const phase=u=>(u-.296)*(Math.PI*2/3)
export function eveningShade(u){
  const x=Math.max(0,Math.min(1,(.96-Math.cos(phase(u)))/1.37))
  return x*x*(3-2*x)
}
export function skyCoordinates(az,v,sunset){
  const p=sunset?dusk:day
  let u=az*p.repeat+p.offset
  if(sunset)u+=-.19*Math.sin(phase(u))+.073*(Math.cos(phase(u))-1)
  return [u,p.horizon+p.slope*v/(sunset?1+2*Math.max(-v,0):1)]
}

export const skySampling=`
  vec2 skyCoords(float az,float v,float evening){
    vec2 daylight=vec2(az*${day.repeat.toFixed(1)}+(${day.offset}),${day.horizon}+${day.slope}*v);
    vec2 eveningUV=vec2(az*${dusk.repeat.toFixed(1)}+(${dusk.offset}),${dusk.horizon}+${dusk.slope}*v/(1.+2.*max(-v,0.)));
    float phase=(eveningUV.x-.296)*2.0943951;
    eveningUV.x+=-.19*sin(phase)+.073*(cos(phase)-1.);
    return mix(daylight,eveningUV,evening);
  }
  vec3 skyTone(vec3 col,float evening){
    col*=mix(vec3(1.),vec3(.79,.92,1.22),evening);
    float luma=dot(col,vec3(.21,.72,.07));
    return mix(col,vec3(luma),.16*(1.-evening));
  }
  // Remove whole turns at the atan discontinuity before choosing a mip.
  vec3 panorama(sampler2D source,vec2 pos,float blur){
    vec2 gx=dFdx(pos),gy=dFdy(pos);
    gx.x-=floor(gx.x+.5);
    gy.x-=floor(gy.x+.5);
    return textureGrad(source,pos,gx*blur,gy*blur).rgb;
  }
  vec3 panorama(sampler2D source,vec2 pos){
    return panorama(source,pos,1.);
  }
  vec3 skyTexel(sampler2D source,vec2 pos,float blur,float level){
    if(level>=0.)return textureLod(source,pos,level).rgb;
    return panorama(source,pos,blur);
  }
  vec3 skySample(sampler2D source,vec2 pos,float blur,float level){
    vec3 original=skyTexel(source,pos,blur,level);
    float edge=fract(pos.x+.5)-.5;
    vec3 left=skyTexel(source,vec2(.934+.38*edge,pos.y),blur,level);
    vec3 right=skyTexel(source,vec2(.066+.38*edge,pos.y),blur,level);
    vec3 joined=mix(left,right,smoothstep(-.055,.055,edge));
    // The source disk would otherwise appear once per repeat and once
    // again on the underside of the cruise cloud sheet. Use adjacent
    // horizon light there and put the real disk on the directional ray.
    float d=length((vec2(fract(pos.x),pos.y)-vec2(.296,.394))*vec2(3.,1.));
    vec3 horizon=skyTexel(source,pos+vec2(.132,0.),blur,level);
    original=mix(horizon,original,smoothstep(.032,.209,d));
    vec3 skyColor=mix(joined,original,smoothstep(.017,.085,abs(edge)));
    float sideLight=1.-smoothstep(-.41,.96,cos((pos.x-.296)*2.0943951));
    return skyColor*mix(vec3(1.),vec3(.60,.55,.94),sideLight);
  }
  vec3 skySample(sampler2D source,vec2 pos,float blur){
    return skySample(source,pos,blur,-1.);
  }
  vec3 skySample(sampler2D source,vec2 pos){
    return skySample(source,pos,1.);
  }
  // The upper hemisphere has full azimuthal coverage. At altitude we
  // cross the photographed lower clouds, leaving the high sky unobscured.
  vec3 eveningSky(sampler2D highSky,sampler2D dome,vec2 highUV,float az,float v,float h,float blur,float level){
    float cruise=smoothstep(1100.,6100.,h);
    if(cruise>=1.)return skyTone(skySample(highSky,highUV,blur,level),1.);
    vec2 uv=vec2(az,2.*max(0.,v));
    // One full turn fits 4096 texels. The other photograph spans
    // about a third of a turn, so compensate on the rougher metals.
    vec3 overcast=skyTexel(dome,uv,blur,level>=0.?max(0.,level-.65):level);
    float forward=.5+.5*cos(6.2831853*(az-.213433));
    float tint=exp(-8.*max(0.,v))*(.33+.67*forward*forward);
    vec3 shade=max(vec3(0.),(overcast-vec3(.06,.054,.035))*vec3(.86,.94,1.06));
    vec3 warm=overcast*vec3(1.55,.76,.44);
    vec3 local=mix(shade,warm,tint);
    if(cruise<=0.)return local;
    return mix(local,skyTone(skySample(highSky,highUV,blur,level),1.),cruise);
  }
  vec3 sunsetLight(vec3 ray,vec3 light){
    // Solar angular diameter is approximately half a degree. Feather
    // the edge by a pixel so it survives distant, narrow displays.
    float radius=.00463;
    float dist=length(ray-normalize(light));
    float aa=clamp(.65*fwidth(dist),.00025,.005);
    float disc=1.-smoothstep(radius-aa,radius+aa,dist);
    vec3 halo=vec3(1.,.47,.114)*(.72*exp(-73.*dist)+.49*exp(-7.6*dist));
    return vec3(1.2,1.08,.93)*disc+halo;
  }`
