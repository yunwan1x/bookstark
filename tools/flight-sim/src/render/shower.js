import {weatherFrameShader} from './weather-coordinates.js'
import {apronTile,apronPigment,pavementBeam} from './runway-surface.js'

// The layer fades before the eye reaches the main volume.
export function showerState(time,flow,height,offset){
  const t=Math.min(1,Math.max(0,(height-820)/380))
  return {x:offset?.x??flow.x*time,z:offset?.y??flow.z*time,opacity:1-t*t*(3-2*t)}
}

export const rainCeiling=`
  ${weatherFrameShader}
  uniform vec4 weatherPose;
  uniform vec3 weatherEye;
  uniform sampler2D ceilingMap;
  uniform vec3 shower;
  vec3 ceiling(vec3 skyColor,vec3 ray){
    float elevation=max(.024,ray.y);
    // A mirror sees the same cloud field from a different observation
    // point. Reduce the camera delta before changing runway axes.
    vec2 axis=weatherPose.xy;
    mat2 turn=mat2(axis.x,-axis.y,axis.y,axis.x);
    vec2 world=weatherEye.xz+turn*(cameraPosition.xz-weatherPose.zw);
    vec2 direction=turn*ray.xz/elevation;
    float height=cameraPosition.y+weatherEye.y;
    vec2 base=world+direction*(1200.-height);
    vec2 top=world+direction*(1490.-height);
    vec3 bank=texture2D(ceilingMap,weatherUV(base,14600.)).rgb;
    vec3 scud=texture2D(ceilingMap,weatherUV(top,4220.)+bank.rr*.14).rgb;
    float curl=texture2D(ceilingMap,weatherUV(base,1150.)+scud.rr*.12).r;
    float coverage=smoothstep(.36,.65,.5*bank.r+.34*scud.r+.16*curl);
    // Warm airport glow catches the lower folds, fading into blue overhead.
    float bounce=exp(-3.8*elevation);
    vec3 light=mix(vec3(.014,.024,.047),vec3(.125,.097,.082),bounce);
    float relief=clamp(.77+.65*(bank.b-.5)+.54*(scud.g-.5)-.54*coverage,.16,1.18);
    float fade=smoothstep(.023,.156,ray.y)*shower.z;
    return mix(skyColor,light*relief,fade*(.44+.54*coverage));
  }
`

// Break up the shared planar reflection using fixed aggregate and slab
// drainage. Rain rings affect only pooled areas that resolve on screen.
export function wetConcrete(material,uniforms){
  const prepare=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    prepare(shader)
    Object.assign(shader.uniforms,uniforms)
    shader.fragmentShader=`
      uniform sampler2D apronMirror;
      uniform highp sampler2D apronDepth;
      ${pavementBeam}
      uniform float reflectApron,rainTime,apronPaint;
      uniform vec2 apronScreen,apronClip;
    `+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float grain=sampledDiffuseColor.g;
        float hollows=texture2D(map,vMapUv*.62+vec2(.71,.14),1.3).r;
        float basin=.59*stain+.29*hollows+.12*grain+.026*(slabTint-.5);
        float water=(1.-smoothstep(.361,.445,basin))*(1.-min(1.,joint*1.9));
        roughnessFactor=mix(.61,.175,water*water);
        vec3 marking=vec3(1.);
        if(apronPaint>.5){
          ${apronPigment}
          roughnessFactor+=.045*(1.-water);
          marking=mix(vec3(1.),pigment*1.8,(1.-loss)*(.93-.39*water));
        }
        diffuseColor.rgb*=1.-.36*water;`)
      .replace('#include <opaque_fragment>',`
        float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
        float sheen=water*(.16+.67*grazing*grazing);
        vec3 shine=vec3(.046,.067,.104);
        vec2 field=vMapUv*vec2(${apronTile}.,-${apronTile}.);
        vec2 pos=vMapUv*${2*apronTile}.;
        float detail=1.-smoothstep(.024,.21,length(fwidth(pos)));
        if(reflectApron>.5){
          vec2 mirrorUV=gl_FragCoord.xy/apronScreen;
          mirrorUV.y=1.-mirrorUV.y;
          // The eye reflected across y=0 sees the pavement at exactly the
          // main view's axial depth. How far beyond it is the reflected hit?
          // Fade distortion to zero where tyres and shoes touch the ground.
          float z=texture2D(apronDepth,mirrorUV).r;
          float depth=apronClip.x*apronClip.y/mix(apronClip.y,apronClip.x,z);
          float height=max(0.,cameraPosition.y*(depth/max(.01,vViewPosition.z)-1.));
          float spread=smoothstep(.015,1.32,height);
          float aspect=apronScreen.y/apronScreen.x;
          vec2 warp=vec2(grain-stain,hollows-grain)*vec2(.102*aspect,.218);
          vec2 tile=floor(pos);
          float seed=fract(sin(dot(tile,vec2(47.13,63.71)))*1337.);
          float age=fract(rainTime*(.83+.46*seed)+seed*17.);
          vec2 delta=fract(pos)-.5+.42*(vec2(seed,fract(seed*27.))-.5);
          float radius=length(delta);
          float edge=radius-.26*age;
          float ring=sin(edge*78.)*exp(-610.*edge*edge)*age*(1.-age)*detail;
          warp=warp*(1.-.37*water)+delta*ring*vec2(aspect,1.)*.24;
          warp*=spread*smoothstep(vec2(0.),vec2(.055),min(mirrorUV,1.-mirrorUV));
          // Explicit mip selection keeps moving, distorted samples from
          // washing out a contact edge through large screen derivatives.
          vec4 reflected=textureLod(apronMirror,mirrorUV+warp,.44+spread*(2.06-.82*water));
          shine=shine*(1.-reflected.a)+reflected.rgb;
          shine+=vec3(.073,.091,.112)*ring*spread;
        }
        outgoingLight=mix(outgoingLight,shine,sheen);
        // Mean linear apron G is .393, versus runway R .098. Match the
        // aggregate response at the boundary, not the two base colours.
        float response=(.089+.168*grain)*(.86+.36*water)*(1.-joint);
        outgoingLight+=landingBeam(field,response,0.)*marking;
        outgoingLight+=wetBeacon(field,water,roughnessFactor,response)*(1.-joint);
        #include <opaque_fragment>`)
  }
}
