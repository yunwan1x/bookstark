import * as T from 'three'
import {trucksFor} from '../sim/runway.js'
import {a380} from '../sim/models.js'
import {sprayHz,sprayTicks} from '../sim/wet-trail.js'
import {runwayBed} from './runway-surface.js'

// A short chord through each main bogie's latest loaded spray samples. The
// four paths can start and stop independently in a bank or a bounce. Keep
// these on the CPU to avoid sending the full 120 Hz history to every pixel.
export function wheelPaths(){
  const axes=Array.from({length:4},()=>new T.Vector4())
  const spans=Array.from({length:4},()=>new T.Vector4())
  function update(a){
    const trail=a.ground?.trail,tick=Math.round(a.time*sprayHz)
    if(!trail||tick<trail.last||tick-trail.last>=sprayTicks)return 0
    const {head,poses,loads}=trail,trucks=trucksFor(a)
    let visible=false
    for(let i=0;i<4;i++){
      const span=spans[i]
      span.set(0,0,0,0)
      let start=-1,end=-1,pressure=0
      for(let age=0;age<sprayTicks;age++){
        const load=loads[4*((head+sprayTicks-age)%sprayTicks)+i]
        if(load>.0001){
          if(start<0)start=age
          end=age
          pressure+=load
        }else if(start>=0)break
      }
      if(end<=start)continue
      const first=4*((head+sprayTicks-start)%sprayTicks)
      const last=4*((head+sprayTicks-end)%sprayTicks)
      const [x,z]=trucks[i]
      const c=Math.cos(poses[first+2]),s=Math.sin(poses[first+2])
      const u=poses[first]+x*c-z*s,v=poses[first+1]+x*s+z*c
      const cos=Math.cos(poses[last+2]),sin=Math.sin(poses[last+2])
      const dx=poses[last]+x*cos-z*sin-u,dz=poses[last+1]+x*sin+z*cos-v
      const length=Math.hypot(dx,dz)
      if(length<.01)continue
      axes[i].set(u,v,dx/length,dz/length)
      span.set(length,start/sprayTicks,(end-start)/(length*sprayTicks),
        Math.min(1,pressure*7/(end-start+1)))
      visible=true
    }
    return visible?(a.model==='a380'?a380.mainHalfTrack:.595):0
  }
  return {axes,spans,update}
}

const surface=`${runwayBed}
  // The tyre pair displaces the top film. Surface colour and roughness
  // recover progressively behind the wheels over the life of the spray.
  float wipe=0.;
  if(twinOffset>0.&&min(footprint.x,footprint.y)<1.5){
    for(int i=0;i<4;i++){
      vec4 axis=wheelAxis[i],span=wheelSpan[i];
      vec2 delta=field-axis.xy;
      float aft=dot(delta,axis.zw);
      float side=abs(dot(delta,vec2(axis.w,-axis.z)));
      // A grazing pixel can be metres long and still resolve both tyres.
      float width=.085+dot(footprint,abs(axis.wz));
      float reach=.19+.5*dot(footprint,abs(axis.zw));
      float tread=clamp(.5+(.207-abs(side-twinOffset))/width,0.,min(1.,.414/width));
      float track=smoothstep(-reach,reach,aft)*(1.-smoothstep(span.x-reach,span.x+reach,aft));
      float refill=1.-smoothstep(.05,1.,span.y+aft*span.z);
      wipe=max(wipe,span.w*track*tread*refill*(1.-smoothstep(.55,1.5,width)));
    }
  }

  // Linear mean of tarmac.webp is .098. Keep the low regions stationary
  // between views and filter the broader drainage pattern at long range.
  vec2 basinUV=mat2(.126,-.011,.013,.057)*vMapUv+vec2(.46,.21);
  float lod=3.8+log2(max(1.,max(footprint.x*.9,footprint.y*.46)));
  float basin=textureLod(map,basinUV,lod).r;
  float ripple=texture2D(map,vMapUv*vec2(.41,.24)+vec2(.17,.81)).r;
  float level=.48+14.*(.098-basin)+2.4*(.098-grit)+1.7*(.098-ripple);
  // An estimated shallow crown drains to the edges. Rubber-filled grooves
  // shed less water and worn areas are smoother under the same film.
  float water=clamp(level+.13*smoothstep(1.,28.,across)+.23*rubber-.43*joint-.29*groove-.56*wipe,0.,1.);
  float roughnessFactor=clamp(.53-.305*water-.056*rubber+.072*joint+.045*groove,.17,.62);
  #ifdef RUNWAY_PAINT
    // Water still returns skylight on the paint. Aggregate darkens the
    // recesses where repeated wheel passes wear through the pigment.
    float loss=(1.-smoothstep(.034,.103,grit))*(.21+.44*rubber);
    vec3 paint=diffuse*(.645+.205*smoothstep(.018,.19,grit));
    diffuseColor.rgb=mix(paint,diffuseColor.rgb,loss);
    roughnessFactor=min(.66,roughnessFactor+.052*(1.-water));
  #endif
  diffuseColor.rgb*=(1.-.53*rubber)*(1.-.19*water)*(1.-.34*joint-.24*groove);
`

const light=`
  float grazing=1.-clamp(cameraPosition.y/max(1.,length(vViewPosition)),0.,1.);
  float sheen=(.065+.45*grazing*grazing)*(.32+.74*water)*(1.-.31*joint-.24*groove);
  // Low-cost views still receive the cool sky and the warmer horizon of
  // the airport's hemisphere light, without sampling a dormant framebuffer.
  #if NUM_HEMI_LIGHTS > 0
    vec3 sky=mix(hemisphereLights[0].skyColor,hemisphereLights[0].groundColor,.52*grazing*grazing);
    outgoingLight=mix(outgoingLight,sky*.105,sheen*.52);
  #endif
  if(activeReflection>.5){
    vec2 uv=gl_FragCoord.xy/screenSize;
    uv.y=1.-uv.y;
    float z=texture2D(runwayDepth,uv).r;
    float depth=runwayClip.x*runwayClip.y/mix(runwayClip.y,runwayClip.x,z);
    float height=max(0.,cameraPosition.y*(depth/max(.01,vViewPosition.z)-1.));
    float spread=smoothstep(.018,1.48,height);
    vec2 shift=(vec2(grit,ripple)-.098)*vec2(.138*screenSize.y/screenSize.x,.249);
    shift*=spread*(1.-.55*water)*smoothstep(vec2(0.),vec2(.052),min(uv,1.-uv));
    vec4 reflected=textureLod(floorReflection,uv+shift,.49+spread*(2.52-1.36*water));
    // Clear alpha is zero. Filtered colour already includes its coverage.
    outgoingLight+=(reflected.rgb-outgoingLight*reflected.a)*sheen*approachLamp.w;
  }
  if(approachAircraft.w>.001){
    vec2 delta=field-approachAircraft.xy;
    vec2 heading=vec2(sin(approachAircraft.z),-cos(approachAircraft.z));
    float ahead=dot(heading,delta)-approachLamp.z;
    float side=abs(dot(vec2(-heading.y,heading.x),delta));
    float radius=1.8+max(ahead,0.)*.129;
    float lateral=(side-4.85)/radius;
    float height=approachLamp.x-ahead*(.098-approachLamp.y);
    float vertical=height/(.3+.103*max(0.,ahead));
    float focus=exp(-lateral*lateral-vertical*vertical);
    float fade=smoothstep(2.,22.,ahead)*(1.-smoothstep(91.,203.,ahead));
    float beam=(.089+.67*grit)*(.86+.36*water)*(1.-.30*joint-.36*rubber-.19*groove);
    outgoingLight+=vec3(1.,.896,.717)*beam*approachAircraft.w*focus*fade;
  }
  #include <opaque_fragment>
`

// The colour bands and the two numeral masks must sample exactly the
// same cuts, rubber, displaced water and mirror as the surrounding asphalt.
// Bake each marking into airport-relative UVs. This also handles the
// reciprocal designator, whose local axes face the opposite direction.
export function wetMarking(strip,object,glyph){
  const {material,geometry}=object
  if(glyph){
    geometry.setAttribute('letter',geometry.attributes.uv)
    material.userData.textures=[glyph]
  }
  const {position}=geometry.attributes,point=new T.Vector3()
  const uv=new T.BufferAttribute(new Float32Array(position.count*2),2)
  object.updateMatrix()
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(object.matrix)
    uv.setXY(i,point.x/18,-point.z/18)
  }
  geometry.setAttribute('uv',uv)
  const {map,roughnessMap,bumpMap}=strip.material
  Object.assign(material,{map,roughnessMap,bumpMap,bumpScale:.046})
  const list=strip.userData.runwayPaint??=[]
  list.push({material,glyph})
  object.receiveShadow=true
}

export function wetRunway(floor,reflection){
  const aircraft={value:new T.Vector4()},lamp={value:new T.Vector4()}
  const paths=wheelPaths(),offset={value:0}
  const state={...reflection,approachAircraft:aircraft,approachLamp:lamp,twinOffset:offset,
    wheelAxis:{value:paths.axes},wheelSpan:{value:paths.spans},rubberEnds:{value:floor.userData.rubberEnds}}
  function coat(material,paint,glyph){
    material.customProgramCacheKey=()=>glyph?'wet-number':paint?'wet-paint':'wet-runway'
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,state)
      if(glyph){
        shader.uniforms.glyphMap={value:glyph}
        shader.vertexShader='attribute vec2 letter;varying vec2 glyphUV;\n'+
          shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n glyphUV=letter;')
        shader.fragmentShader='uniform sampler2D glyphMap;varying vec2 glyphUV;\n'+
          shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            diffuseColor.a*=texture2D(glyphMap,glyphUV).a;
            if(diffuseColor.a<.004)discard;`)
      }
      shader.fragmentShader=`
        ${paint?'#define RUNWAY_PAINT':''}
        uniform sampler2D floorReflection;
        uniform highp sampler2D runwayDepth;
        uniform float activeReflection,twinOffset;
        uniform vec2 screenSize,runwayClip;
        uniform vec4 approachAircraft,approachLamp,rubberEnds,wheelAxis[4],wheelSpan[4];
      `+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',surface)
        .replace('#include <opaque_fragment>',light)
    }
  }
  coat(floor.material,false)
  for(const {material,glyph} of floor.userData.runwayPaint??[])coat(material,true,glyph)
  return a=>{
    const lit=a.system.bus&&a.system.landing
    aircraft.value.set(a.x,-a.s,a.yaw,lit?1-T.MathUtils.smoothstep(a.h,6,29):0)
    lamp.value.set(4.57+a.h,a.pitch,a.model==='a380'?10.75:6.66,1-T.MathUtils.smoothstep(a.h,31,50))
    offset.value=paths.update(a)
  }
}
