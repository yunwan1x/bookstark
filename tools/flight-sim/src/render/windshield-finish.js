import {deckTransmission} from './windshield-depth.js'
import * as T from 'three'
import {rainExposure} from '../sim/rain.js'
import {skySampling} from './sky-sampling.js'
import {rainCeiling} from './shower.js'
import {paneRain,windowRain} from './window-rain.js'
import {sweepHistory} from './wiper-drive.js'
import {sillSeat} from './exterior-wipers.js'
import {mistOptics,paneMist} from './pane-mist.js'

// The exterior glass and paint see the same diffuse surroundings when
// the aircraft enters a bank. A separate cloud between it and the sun
// can extinguish the solar disk without erasing the local horizon.
export const cloudReflection=`
  vec3 cloudReflection(vec3 ray,float evening){
    vec3 lower=mix(vec3(.10,.14,.19),vec3(.082,.066,.083),evening);
    vec3 upper=mix(vec3(.24,.31,.42),vec3(.176,.153,.208),evening);
    return mix(lower,upper,.5+.5*ray.y);
  }`

// These six panes belong to the exterior hull. The pilot's looking-through
// view has its own depth mask, animated blade meshes and wiper histories.
// The outdoor shader samples the same sky and wind-driven ceiling as the
// dome, while the indoor shader sees the pre-existing bay probe.
function outdoors(sunset,rain){
  return `
    ${skySampling}
    ${rain?rainCeiling:''}
    uniform float glassNorth;
    uniform vec3 glassSun,glassHaze;
    ${!rain?cloudReflection+'\nuniform sampler2D glassCoast;uniform float glassLower;uniform vec2 glassCloud;':''}
    vec3 glassScene(vec3 ray){
      float az=atan(ray.z,ray.x)/6.2831853+.5+glassNorth;
      float v=asin(clamp(ray.y,-1.,1.))/3.1415926;
      float evening=${sunset?'1.':'0.'};
      vec2 uv=skyCoords(az,v,evening);
      vec3 radiance=${sunset?'eveningSky(glassSky,glassCoast,uv,az,v,cameraPosition.y,1.34,-1.)':'skyTone(panorama(glassSky,uv,1.34),evening)'};
      ${rain?'radiance*=vec3(.027,.036,.067);':''}
      vec3 ground=mix(vec3(.084,.079,.078),vec3(.112,.18,.261),smoothstep(150.,4200.,cameraPosition.y));
      ${rain?'ground*=.14;':''}
      ${sunset?`
      vec3 deck=mix(vec3(.077,.125,.178),radiance,smoothstep(-.152,-.066,v));
      ground=mix(ground,deck,smoothstep(5500.,9150.,cameraPosition.y));`:''}
      vec3 horizon=mix(ground,glassHaze,smoothstep(-.104,-.005,v));
      float skyView=smoothstep(-.008,.036-.016*evening,v);
      radiance=mix(horizon,radiance,skyView);
      ${!rain&&!sunset?`
      float low=glassLower*(1.-smoothstep(260.,1300.,cameraPosition.y))*(1.-smoothstep(.116,.184,v));
      vec3 coast=panorama(glassCoast,vec2(4.*az-.08,.012+5.38*v),1.34);
      radiance=mix(radiance,coast,low*smoothstep(-.004,.018,v));`:''}
      ${rain?'return ceiling(radiance,ray);':`
      radiance=mix(radiance,cloudReflection(ray,evening),glassCloud.x);
      ${sunset?'radiance+=sunsetLight(ray,glassSun)*glassCloud.y*skyView;':''}
      return radiance;`}
    }`
}

const indoors=`
  uniform float glassStation;
  vec3 glassScene(vec3 ray){
    // Parallax correction for a reflection seen from the aircraft's nose.
    vec3 bay=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz+vec3(0.,0.,glassStation);
    vec3 side=step(vec3(0.),ray)*2.-1.;
    vec3 plane=(mix(vec3(-108.,0.,-108.),vec3(108.,33.75,108.),step(vec3(0.),ray))-bay)/
               (side*max(abs(ray),vec3(.0001)));
    vec3 hit=bay+ray*min(plane.y,min(plane.x,plane.z));
    vec3 d=normalize(hit-vec3(0.,7.,0.));
    vec2 uv=vec2(.5+atan(d.z,d.x)/6.2831853,.5+asin(clamp(d.y,-1.,1.))/3.1415926);
    vec3 roof=texture2D(glassSky,uv,.64).rgb;
    float line=abs(fract(hit.z/18.)-.5);
    float aa=min(.13,fwidth(hit.z/18.));
    float skylight=(1.-smoothstep(.043,.157+aa,line))*smoothstep(33.6,33.74,hit.y);
    float post=smoothstep(.019,.081,abs(fract(hit.x/3.2)-.5));
    return roof*.74+skylight*(.24+.76*post)*vec3(.91,.875,.807);
  }`

// The night panorama contains the sky and moving cloud base. Local lights
// only exist in the renderer's physical pass. Preserve their directional
// highlights and the broad environment response in the main and mirror
// views. Diffuse spill reaches the deck through the laminate. Specular
// returns sit ahead of the inner fog and are independent of wipe history.
const nightReturn=`
  vec3 localGlints=reflectedLight.directSpecular;
  vec3 broadLight=reflectedLight.indirectSpecular;
  #ifdef USE_CLEARCOAT
    localGlints+=material.clearcoat*clearcoatSpecularDirect;
    broadLight+=material.clearcoat*clearcoatSpecularIndirect;
  #endif
  returned+=localGlints+broadLight*(1.-reflection);
  // A small wet-surface scatter is still visible in front of the
  // occupants. Keep its brightness tied to the apron and clear sky.
  returned+=.08*reflectedLight.directDiffuse;
`

const laminate=rain=>`
  vec3 look=normalize(vViewPosition);
  vec3 ray=inverseTransformDirection(reflect(-look,normal),viewMatrix);
  vec3 outside=glassScene(ray);
  // Unpolarised dielectric air/glass boundary, index 1.5. The second
  // reflection traverses the tinted plies twice. Thickness and absorption
  // approximate a laminated assembly, not a manufacturer specification.
  float ci=clamp(dot(look,normal),.001,1.);
  float ct=sqrt(1.-(1.-ci*ci)/2.25);
  float rs=(ci-1.5*ct)/(ci+1.5*ct),rp=(1.5*ci-ct)/(1.5*ci+ct);
  float reflection=.5*(rs*rs+rp*rp);
  vec3 passTint=exp(-vec3(.226,.105,.13)/ct);
  vec3 transmit=(1.-reflection)*passTint;
  // Convert each panel's own UVs to surface distance. Refract towards
  // the inner seal so it appears behind the face ply at oblique angles.
  vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
  vec3 du=cross(dy,normal),dv=cross(normal,dx);
  float determinantUV=dot(dx,du);
  float inv=sign(determinantUV)/max(1.e-10,abs(determinantUV));
  vec3 gu=(dFdx(paneUV.x)*du+dFdy(paneUV.x)*dv)*inv;
  vec3 gv=(dFdx(paneUV.y)*du+dFdy(paneUV.y)*dv)*inv;
  vec2 metres=1./clamp(vec2(length(gu),length(gv)),.28,5.);
  vec3 through=refract(-look,normal,1./1.5);
  vec2 inner=paneUV+.023*vec2(dot(gu,through),dot(gv,through))/ct;
  vec2 reveal=min(inner,1.-inner)*metres;
  vec2 edge=min(paneUV,1.-paneUV)*metres;
  float back=min(reveal.x,reveal.y),front=min(edge.x,edge.y);
  float pixel=max(.0007,.64*max(length(dx),length(dy)));
  float opening=smoothstep(.013-pixel,.019+pixel,back);
  float gasket=smoothstep(.002-pixel,.007+pixel,front);
  float trace=1.-smoothstep(.001,.0026+pixel,abs(back-.012));
  trace*=1.-smoothstep(.003,.018,pixel);
  // Exterior irradiance on the opening reaches the interior through
  // the tinted pane. Do not multiply by the dark paint of the glass.
  // Allow for the deck's limited solid angle and a second pass of the
  // laminate when the cabin is seen from outside.
  vec3 apronSpill=${rain?'(.75*RECIPROCAL_PI*irradiance+.11*reflectedLight.directDiffuse)*transmit':'vec3(0.)'};
  vec3 backing=behindPane(look,ct,pixel,apronSpill);
  vec3 seal=vec3(.006,.008,.009)+vec3(.093,.054,.021)*trace*glassLight;
  // Inboard droplets obscure the transmitted flight deck once and the
  // inner reflection twice. The air/outer ply reflection stays sharp.
  // Dephase the side panes along the cheek without disturbing the paired
  // forward views. The path inside the laminate grows at grazing angles.
  float mistSide=sign(panePoint.x)*(1.+.052*max(0.,panePoint.z+32.45));
  float clearFraction=mistTransmission(inner,reveal,pixel,mistSide,1./ct);
  if(clearFraction<1.){
    vec3 fogReturn=glassLight*(vec3(1.,.985,.94)*(.032+.085*glassLight)+min(outside,vec3(.4))*.17);
    fogReturn+=vec3(1.,.71,.42)*(.073*glassCabin.x+.014*glassCabin.y);
    backing=mix(fogReturn,backing,clearFraction);
  }
  vec3 returned=outside*reflection*(1.+transmit*transmit*opening*clearFraction*clearFraction);
  ${rain?nightReturn:''}
  outgoingLight=mix(seal,backing,opening)*transmit+returned;
  outgoingLight=mix(seal*.66,outgoingLight,gasket);
`

const moisture=`
  // Invert the blade's rotating offset line. A point on the rubber is
  // R(theta) * (station, crank), not a radial line through the spindle.
  float forwardPane=step(.5,abs(sweepPoint.z));
  vec2 arm=mix(vec2(1.,0.),sweepPoint.xy,forwardPane);
  float radius=sqrt(max(.000001,dot(arm,arm)-wiperArc.z*wiperArc.z));
  float theta=atan(arm.y,arm.x)-atan(wiperArc.z,radius);
  float phase=theta/max(.001,wiperArc.w);
  float distanceToEnd=min(radius-wiperArc.x,wiperArc.y-radius);
  float distanceToStop=min(theta,wiperArc.w-theta)*radius;
  float feather=clamp(pixel,.002,.017);
  // The heel crosses the lower seal later than the tip. At a given
  // station pressure begins only once that section of rubber has seated.
  float seated=smoothstep(${sillSeat},${sillSeat}+.011,paneUV.y);
  float swept=forwardPane*seated*smoothstep(-feather,feather,min(distanceToEnd,distanceToStop));
  float recovery=texture2D(wiperHistory,vec2(clamp(phase,0.,1.),sweepPoint.z<0.?.25:.75)).r;
  float wiped=swept*(1.-recovery);
  // Coalesced water collects at the blade tips. Only locally resolved
  // beads carry this return, never a continuous strip of paint.
  float bank=1.-smoothstep(.003,.016+pixel,abs(distanceToEnd));
  float ribs=.29*sin(178.*radius+sin(7.*theta))+.18*sin(371.*radius);
  float clearBand=wiped*(1.-.75*bank)*(1.-recovery*ribs);
  // Side windows and unswept corners stay wet. On the forward panes,
  // air carries the water up and out. Half-speed keeps the wrap seamless.
  float amount=mix(panePoint.x<0.?paneLoad.x:paneLoad.y,faceWater,forwardPane);
  float wet=amount*(1.-clearBand)*(1.-smoothstep(.006,.022,pixel));
  vec2 m=mix(panePoint.zy,arm,forwardPane)+sign(panePoint.x)*.867;
  vec4 drift=paneFlow+forwardPane*vec4(-.5,.5,-.5,.5)*paneFlow.xxzz;
  float speed=length(drift.zw);
  vec2 dir=speed>.001?drift.zw/speed:vec2(0.,-1.);
  float supply=panePoint.x<0.?paneLoad.z:paneLoad.w;
  vec2 pin=paneDrops(m*54.,dir,0.,wet,pixel*54.,supply);
  vec2 run=paneDrops((m-drift.xy)*16.,dir,.15+.76*smoothstep(.015,.19,speed),wet,pixel*16.,0.);
  vec2 drop=run.x>pin.x?run:pin;
  // Preserve the same glass and cabin transmission between droplets.
  // A uniform haze elsewhere turns a perfectly clear wipe into a black
  // fan against a dark sky. The meniscus catches sky and cabin light.
  vec3 gleam=outside*1.58+vec3(.13,.19,.28)*glassLight+
             vec3(1.,.85,.69)*(.085*glassCabin.x+.023*glassCabin.y);
  vec3 water=mix(outgoingLight*.55,gleam,drop.y);
  outgoingLight=mix(outgoingLight,water,gasket*drop.x*.84);
`

export function exteriorWindshield(glass,lighting){
  const {hangar,dusk,sunset,sky,environment,light,station,skyControl:control}=lighting
  if(!(hangar?environment:sky))return
  const rain=!!(!hangar&&dusk&&control?.ceilingMap?.value)
  const mist=paneMist(),flow=rain?windowRain():null
  const history=rain?sweepHistory(glass):null
  const wide=lighting.model==='a380',cabin=new T.Vector3(),legends=new T.Vector2()
  const uniforms={...mist.uniforms,glassCabin:{value:cabin},legendOutput:{value:legends},glassSky:{value:hangar?environment:sky},glassLight:{value:hangar?1:dusk?.13:sunset?.67:.91}}
  if(hangar)uniforms.glassStation={value:station||0}
  else Object.assign(uniforms,{
    glassNorth:control?.north||{value:0},
    glassHaze:control?.fogColor||{value:new T.Color(0xb8cde2)},
    glassSun:control?.solarVector||{value:light}
  })
  if(rain)Object.assign(uniforms,flow.uniforms,{faceWater:{value:0},
    wiperArc:{value:glass.userData.wiperArc??=new T.Vector4()},wiperHistory:{value:history.trail},
    weatherPose:control.weatherPose,weatherOrigin:control.weatherOrigin,weatherEye:control.weatherEye,
    shower:control.shower,ceilingMap:control.ceilingMap})
  if(!hangar&&!rain)Object.assign(uniforms,{glassCoast:control?.coast||{value:sky},
    glassLower:control?.lowerSky||{value:0},glassCloud:control?.cloudLight||{value:new T.Vector2(0,1)}})
  if(lighting.crew)Object.assign(uniforms,lighting.crew.uniforms)
  glass.customProgramCacheKey=()=> 'exterior-windshield-'+(wide?'380-':'748-')+
    (hangar?'bay':rain?'rain':sunset?'sunset':'day')+(lighting.crew?'-crew':'')
  glass.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    const varying='varying vec2 paneUV;varying vec3 panePoint;\n'+(rain?'varying vec3 sweepPoint;\n':'')
    shader.vertexShader=varying+'varying vec3 paneSight,paneNormal;\n'+(rain?'attribute vec3 wiperPlane;\n':'')+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npaneUV=uv;panePoint=position;paneNormal=normal;\n'+
      'paneSight=((modelMatrix*vec4(position,1.)).xyz-cameraPosition)*mat3(modelMatrix);'+(rain?'sweepPoint=wiperPlane;':''))
    // Place the functions after Three's built-in varyings and before main.
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`
      ${varying}
      uniform sampler2D glassSky;
      uniform float glassLight;
      ${hangar?indoors:outdoors(sunset,rain)}
      ${deckTransmission(wide,!!lighting.crew)}
      ${mistOptics}
      ${rain?'uniform float faceWater;uniform vec4 wiperArc;uniform sampler2D wiperHistory;'+paneRain:''}
      void main() {`).replace('#include <opaque_fragment>',
        laminate(rain)+(rain?moisture:'')+'\n#include <opaque_fragment>')
  }
  return a=>{
    const state=a.system.instruments
    mist.sync(state,wide)
    if(a.system.bus&&state){
      cabin.set(state.dome,state.flood,(state.dimPfd+state.dimNd+state.dimSys)/3)
      const output=Math.min(1.3,(a.system.lamps??1)*(state.backlight??1))
      legends.set(output,output*(state.overhead??1))
    }else{
      cabin.set(0,0,0)
      legends.set(0,0)
    }
    if(!rain)return
    uniforms.faceWater.value=state?.rainFilm??rainExposure(a)
    flow.sync(a.system.cabin?.windowWater)
    history.update(a)
  }
}
