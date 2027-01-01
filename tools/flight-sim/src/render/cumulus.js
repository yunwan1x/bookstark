import * as T from 'three'
import {earthRadius} from '../sim/globe.js'
import {regions} from '../sim/regions.js'
import {weatherNoise} from './weather-layer.js'
import {cloudPass,coverAt} from './cloud-pass.js'

// Broken convection. The base and amount of cover are authored
// presets, not a sounding. WMO Cumulus mediocris typically has a level
// underside, with a few hundred metres to about 2 km of vertical growth.
const floor=1300,ceiling=3850,baseHeight=1590
const broad=38900,cell=11200,detail=3200
// Shared optical profile. Heights are relative to the column's own base
// and crest. The beam coefficient is a visual approximation per metre.
const mass=[.01,.32],lower=[-62,119],upper=[-215,128],beam=.00162
const limits=pair=>pair.map(v=>v.toFixed(3)).join(',')
const smooth=T.MathUtils.smoothstep
export function cumulusColumn(map,x,z,sunset){
  const sheet=coverAt(map,x/broad,z/broad)
  const body=coverAt(map,x/cell+.097*sheet,z/cell+.097*sheet)
  const edge=coverAt(map,x/detail+.062*body,z/detail+.062*body)
  const cover=.49*sheet+.36*body+.15*edge
  const strength=smooth(cover+(sunset?.045:0),.49,.66)
  const base=baseHeight-270*(sheet-.5)
  return {base,crest:base+170+1770*Math.sqrt(strength),strength}
}
function penetration(column,h){
  const {base,crest,strength}=column
  return smooth(strength,...mass)*smooth(h-base,...lower)*(1-smooth(h-crest,...upper))*(1-smooth(h,3550,ceiling))
}

// Query the moving field along the local sun ray, independent of the eye.
// Integrate a softened profile instead of moving the aircraft in and out
// of direct light every time it passes a turbulent filament.
export function cumulusLight(map,offset,p,light,sunset){
  if(p.y>=ceiling)return {contact:0,through:1}
  const x=p.x-offset.x,z=p.z-offset.y
  const column=cumulusColumn(map,x,z,sunset)
  const contact=penetration(column,p.y)
  const rise=Math.max(.05,light.y/light.length())
  const near=Math.max(0,floor-p.y),span=ceiling-p.y-near
  const samples=sunset?18:6
  let cloud=0
  for(let i=0;i<samples;i++){
    const dh=near+span*(i+.5)/samples
    const d=dh/Math.max(light.y,.001)
    const at=cumulusColumn(map,x+d*light.x,z+d*light.z,sunset)
    cloud+=penetration(at,p.y+dh)
  }
  return {contact,through:Math.exp(-beam*cloud*span/(samples*rise))}
}

// Shared with terrain shadows. Declare weather (sampler2D), dusk (float)
// and weatherFrameShader first. XZ are chart metres relative to weatherOrigin.
export const cumulusGLSL=`
  const vec3 periods=vec3(${broad}.,${cell}.,${detail}.);
  // Anchor the cloud base to cumulusColumn. The two slope channels
  // already in the sheet bend the smaller contours as the air rises.
  vec3 column(vec3 p,vec3 lod){
    vec2 m=p.xz;
    vec3 sheetMap=textureLod(weather,weatherUV(m,periods.x),lod.x).rgb;
    float sheet=sheetMap.r;
    float base=${baseHeight}.-270.*(sheet-.5);
    vec2 lean=(sheetMap.gb-.502)*430.*smoothstep(15.,1300.,p.y-base);
    float body=textureLod(weather,weatherUV(m+.41*lean,periods.y)+.097*sheet,lod.y).r;
    float edge=textureLod(weather,weatherUV(m+lean,periods.z)+.062*body,lod.z).r;
    float c=.49*sheet+.36*body+.15*edge+.045*dusk;
    float strength=smoothstep(.49,.66,c);
    return vec3(base,170.+1770.*sqrt(strength),strength);
  }
  float profile(vec3 field,float y){
    float bottom=y-field.x;
    return smoothstep(${limits(mass)},field.z)*smoothstep(${limits(lower)},bottom)
      *(1.-smoothstep(${limits(upper)},bottom-field.y))*(1.-smoothstep(3550.,${ceiling}.,y));
  }
`

// Route eyes are in a tangent plane through the HKG height datum. Keep
// the large radius out of differences in metres, including at grazing
// angles. A non-positive discriminant has no interval of positive length.
const sphericalClouds=`
  const float seaRadius=${earthRadius.toFixed(1)};
  const float chartRadius=seaRadius+${regions.hk.elevation};
  vec2 shellHits(float b,float level){
    float c=(eye.y-level)*(2.*chartRadius+eye.y+level);
    float disc=b*b-c;
    if(disc<=0.)return vec2(0.);
    // Use the root without cancellation, then the product of the roots.
    float q=-b-(b<0.?-1.:1.)*sqrt(disc);
    float other=c/q;
    return vec2(min(q,other),max(q,other));
  }
  vec3 station(vec3 delta){
    float tangent=eye.y+delta.y;
    float vertical=chartRadius+tangent;
    float across=dot(delta.xz,delta.xz);
    float radial=sqrt(vertical*vertical+across);
    float altitude=tangent+across/(radial+vertical);
    // The distant mesh samples the sea-level foot of the cloud column.
    return vec3(eye.xz+delta.xz*(seaRadius/radial),altitude).xzy;
  }
  vec3 stationLight(vec3 p){
    // Linearize the same projection over the short self-shadow ray.
    // Even at its 3050 m limit the unmodelled sag is below 0.74 m.
    vec2 up=(p.xz-eye.xz)/seaRadius;
    float rise=lightDirection.y*(1.-.5*dot(up,up))+dot(lightDirection.xz,up);
    vec2 drift=(lightDirection.xz-up*rise)*(seaRadius/(chartRadius+p.y));
    return vec3(drift,rise).xzy;
  }`

function shade(sunset,world){
  const interval=world?`
    float b=(chartRadius+eye.y)*ray.y;
    vec2 outer=shellHits(b,${ceiling}.);
    float start=max(0.,outer.x);
    float stop=min(78000.,outer.y);
    // A shallow descent can leave the shell below its base and re-enter
    // it. Integrate the two segments on one distance axis, excluding the
    // clear middle from extinction while retaining true range for depth.
    vec2 inner=shellHits(b,${floor}.);
    float gate=max(start,inner.x);
    float gap=max(0.,min(stop,inner.y)-gate);
    float span=stop-start-gap;`:`
    float slope=(ray.y<0.?-1.:1.)*max(abs(ray.y),.0001);
    vec2 hits=(vec2(${floor}.,${ceiling}.)-eye.y)/slope;
    float start=max(0.,min(hits.x,hits.y));
    float span=min(78000.,max(hits.x,hits.y))-start;`
  return `
  uniform sampler2D weather;
  uniform highp sampler3D turbulence;
  uniform vec3 eye,lightDirection,haze;
  varying vec3 sight;
  layout(location=1) out vec4 rangeMap;
  const float dusk=${sunset?'1.':'0.'};
  ${cumulusGLSL}
  ${world?sphericalClouds:''}
  const vec2 eddies=vec2(4170.,1130.);
  // Fixed orthonormal frames keep the two eddy lattices independent.
  const mat3 domeAxes=mat3(.8,0.,.6, 0.,1.,0., -.6,0.,.8);
  const mat3 rimAxes=mat3(.36,.48,-.8, -.8,.6,0., .48,.64,.6);
  vec3 domeShift,rimShift;
  // For a rational rotation N/q, rotating the remainder modulo P alone
  // would jump when the origin changes. Reduce by qP, rotate with integer
  // coefficients, then wrap all three axes (including the tilted rim's Y).
  vec3 rotatedShift(mat3 axes,float q,float period){
    float span=q*period;
    vec2 high=mod(weatherOrigin,vec2(span));
    vec3 projected=round(axes[0]*q)*high.x+round(axes[2]*q)*high.y;
    return mod(projected,vec3(span))/q;
  }
  vec3 cloud(vec3 p,vec3 lod,vec2 grain,float erosion){
    vec3 field=column(p,lod);
    if(field.z<=${mass[0]})return vec3(0.);
    vec3 dome=domeAxes*p+domeShift;
    vec2 billow=textureLod(turbulence,dome/eddies.x,grain.x).rg-.5;
    float growth=smoothstep(${limits(mass)},field.z);
    // A cross section narrows near the foot and bulges around rising
    // cells. Vary the lateral contour as well as the height, leaving the
    // dense interior and the gaps in the parent field intact.
    float t=clamp((p.y-field.x)/field.y,0.,1.);
    float shoulder=4.*t*(1.-t);
    float lobe=clamp(1.37*billow.g+1.08*billow.r,-.62,.62);
    float flank=1.-smoothstep(.27,.81,field.z);
    float spread=.12*shoulder-.084+(.42+.17*shoulder)*lobe;
    field.z=clamp(field.z+spread*flank*smoothstep(${mass[0]},.14,field.z),0.,1.);
    field.x+=growth*(60.*billow.r+34.*billow.g);
    field.y+=growth*(504.*billow.r+358.*billow.g);
    float density=profile(field,p.y);
    // Entrainment also dilutes the lower-resolution sidewalls. Only
    // resolve small eddies where the ray can distinguish them.
    float fringe=1.-smoothstep(.26,.72,field.z);
    density*=1.-fringe*.39*smoothstep(-.14,.48,-lobe);
    float margin=erosion*density*(1.-density+.24*fringe*density);
    if(margin>.0001){
      vec3 rim=rimAxes*p+rimShift;
      vec2 curl=textureLod(turbulence,rim/eddies.y+.17*vec3(billow,-billow.r),grain.y).rg;
      float dry=1.-smoothstep(.24,.74,dot(curl,vec2(.57,.43)));
      density-=margin*dry;
      lobe+=.44*margin*(.5-dry);
    }
    return vec3(density,(p.y-field.x)/max(180.,field.y),lobe);
  }
  void main(){
    vec3 ray=normalize(sight);
    // Measure the angular footprint in the integration buffer before
    // diverging rays return. Resolve each field at its own physical scale.
    float angle=max(length(dFdx(ray)),length(dFdy(ray)));
    vec3 coverageBias=log2(float(textureSize(weather,0).x)/periods);
    vec2 grainBias=log2(float(textureSize(turbulence,0).x)/eddies);
    ${interval}
    float travel=min(span,mix(16400.,37500.,smoothstep(1000.,18700.,start)));
    rangeMap=vec4(0.);
    if(travel<1.){gl_FragColor=vec4(0.);return;}
    domeShift=rotatedShift(domeAxes,5.,eddies.x);
    rimShift=rotatedShift(rimAxes,25.,eddies.y);
    vec3 radiance=vec3(0.);
    float sun=dot(ray,lightDirection);
    float phase=.6975/pow(max(.20,1.3025-1.10*sun),1.5);
    // A shaded tower sees diffuse skylight. Only the light that crossed
    // the bank should turn its cap and the forward-scattering rim amber.
    vec3 skylight=mix(vec3(.285,.369,.47),vec3(.076,.072,.127),dusk);
    vec3 bounce=mix(vec3(.151,.15,.143),vec3(.114,.083,.054),dusk);
    vec3 direct=mix(vec3(.79,.755,.69),vec3(1.,.436,.135),dusk);
    float forward=max(0.,sun);
    float rim=.46*pow(forward,46.);
    vec3 horizon=mix(vec3(.101,.068,.115),vec3(.445,.206,.112),pow(forward,4.));
    vec3 air=mix(haze,horizon,dusk);
    // Keep the phases fixed while the air mass moves. With long steps,
    // cover the five fifths of the interval with the central ray and
    // its four axial neighbours. This prevents alignment with shelves
    // on the low-resolution target. Otherwise cover four quarters in
    // every 2 x 2 group, with adjacent rays in opposite halves.
    vec2 pixel=floor(gl_FragCoord.xy);
    #if CUMULUS_STRATA == 5
      float stratum=(mod(dot(pixel,vec2(-2.,1.)),5.)+.5)/5.;
      const float longitudinal=.12;
    #else
      float stratum=.125+.25*mod(pixel.y,2.)+.5*mod(pixel.x+pixel.y,2.);
      const float longitudinal=.18;
    #endif
    float trans=1.,prev=start,moment=0.;
    for(int i=0;i<STEPS;i++){
      float u=float(i+1)/float(STEPS);
      // Stretch only the outer steps of a long route ray. Keep the first
      // samples near the pilot while reaching the distant mesh's fade.
      float next=start+travel*u*mix(.26+.74*u,1.,smoothstep(0.,8300.,start))${world?'+(span-travel)*u*u*u':''};
      float distanceToCloud=mix(prev,next,stratum);
      ${world?`distanceToCloud+=gap*step(gate,distanceToCloud);
      vec3 p=station(ray*distanceToCloud);`:'vec3 p=eye+ray*distanceToCloud;'}
      // Neighbouring rays now share the longitudinal footprint. Retain
      // the angular bound so remote cloud tops do not alias in motion.
      float footprint=max(angle*distanceToCloud,longitudinal*(next-prev)*smoothstep(0.,1800.,distanceToCloud));
      float scale=log2(max(1.,footprint));
      vec3 lod=max(vec3(0.),coverageBias+scale);
      vec2 grain=max(vec2(0.),grainBias+scale);
      vec3 layer=cloud(p,lod,grain,1.-smoothstep(44.,132.,footprint));
      float intercepted=trans*(1.-exp(-.0061*layer.x*(next-prev)));
      if(intercepted>.0001){
        // A short sample on the sun-facing dome and a broad one through
        // the next bank. Bound the two intervals by the layer top. Use the
        // aircraft's extinction law and omit tiny wisps from the shadow.
        vec3 sunward=${world?'stationLight(p)':'lightDirection'};
        float path=clamp((${ceiling}.-p.y)/max(.05,sunward.y),0.,3050.);
        float front=min(500.,path*.5);
        vec3 nearPoint=p+sunward*(front*.5);
        vec3 nearCloud=cloud(nearPoint,max(lod,coverageBias+log2(76.)),max(grain,grainBias+log2(76.)),0.);
        vec3 farPoint=p+sunward*((front+path)*.5);
        vec3 bank=column(farPoint,max(lod,coverageBias+log2(196.)));
        float shade=profile(bank,farPoint.y);
        float sunlight=exp(-${beam}*(front*nearCloud.x+(path-front)*shade));
        float high=smoothstep(-.12,1.01,layer.y);
        // The short optical-depth sample doubles as a directional
        // difference. Recesses between lobes see less of the diffuse
        // sky, even in a bank whose direct beam is fully extinguished.
        float facing=clamp(layer.x-nearCloud.x+.48*(layer.z-nearCloud.z*nearCloud.x),-1.,1.);
        float exposure=clamp(.98+.58*layer.z+.16*facing,.52,1.37);
        float skyView=(.56+.71*high+.12*(1.-layer.x))*exposure;
        float scatter=(.43+.57*high)*(.475+.126*phase);
        // A second, softer lobe approximates light scattered through the
        // cloud mass. It loses energy more slowly than the direct beam.
        vec3 source=skylight*skyView+bounce*sqrt(sunlight)*(.54+.46*high)*mix(1.,exposure,.48);
        source+=direct*sunlight*(scatter*(1.+.21*facing)+rim*(1.-.67*layer.x));
        float farHaze=1.-exp(-distanceToCloud*mix(.000022,.000017,dusk));
        radiance+=intercepted*mix(source,air,farHaze);
        moment+=distanceToCloud*intercepted;
      }
      prev=next;
      trans-=intercepted;
      if(trans<.007)break;
    }
    if(trans>=.999){gl_FragColor=vec4(0.);return;}
    float range=moment/(1.-trans);
    float fade=1.-smoothstep(43100.,75900.,range);
    gl_FragColor=encodeCloud(radiance,trans,fade);
    rangeMap=vec4(encodeRange(range,gl_FragColor.a),0.,0.);
  }`
}

export function cumulusVolume(scene,quality,software,light,sunset,world=false){
  const weather=weatherNoise()
  const shadeColor=new T.Color(sunset?0x6e677d:0xc0cddf)
  const layer=cloudPass(scene,weather,quality,software,light,{
    name:'Local cumulus',depth:true,integrate:shade(sunset,world),
    prepare(eye,far){
      const column=cumulusColumn(weather.image,eye.x,eye.z,sunset)
      const contact=penetration(column,eye.y)
      const density=contact*(.0049+.009*column.strength)
      scene.fog.density=Math.hypot(scene.fog.density,density)
      scene.fog.color.lerp(shadeColor,contact)
      const weight=smooth(eye.y,375,1370)*(1-smooth(eye.y,13900,20900))
      return {weight,density,far:density?Math.min(far,Math.max(460,3.5/density)):far}
    }
  })
  const offset=new T.Vector2(),still=new T.Vector2()
  const point=new T.Vector3(),source=new T.Vector3()
  return {
    weather,offset,uploadRoot:layer.uploadRoot,
    prepare(camera,flow,time,aircraft,drift,basis,airMass=basis){
      const displacement=drift??airMass?.offset
      if(displacement)offset.copy(displacement)
      else offset.set(time*flow.x,time*flow.z)
      // A remote eye uses its own tangent, but looking at another airport
      // must never move the aircraft's shadow or change its illumination.
      camera.far=layer.prepare(camera,offset,basis)
      if(layer.visible)camera.near=Math.min(camera.near,300)
      if(airMass){
        // point() has already removed the integrated displacement.
        airMass.point(aircraft,point)
        airMass.direction(light,source)
        return cumulusLight(weather.image,still,point,source,sunset)
      }
      return cumulusLight(weather.image,offset,aircraft,light,sunset)
    },
    draw:layer.draw,
    dispose(){
      layer.dispose()
      weather.dispose()
    }
  }
}
