import * as T from 'three'
import {chines} from './engine-mount.js'

// Engine stations on the two wing lofts, in wing space. The saddle masks
// the lower hemisphere locally. Keep the upper walkways and remote tail
// surfaces clear even though they share the same wing/leading materials.
export const saddleContact=`
  float spanStation=abs(p.x);
  if(localUp<0. && spanStation>9.5 && spanStation<27.){
    float outerPod=step(17.,spanStation);
    vec2 arm=mix(mix(vec2(11.4,-1.912),vec2(21.8,5.576),outerPod),
                 mix(vec2(14.8,-3.45),vec2(25.7,4.754),outerPod),airbus);
    float along=p.z-arm.y;
    float distanceX=abs(spanStation-arm.x);
    float belly=smoothstep(.04,.54,-localUp)*smoothstep(-.55,.05,along);
    float tailFade=1.-smoothstep(2.34,4.36,along);
    float shoulder=max(0.,distanceX-.335*tailFade);
    ao*=1.-belly*tailFade*(.49*exp(-6.3*shoulder)+.128*exp(-1.8*distanceX));
  }
`

const chart=chines.map(c=>'vec4('+[c.fore,c.aft,c.angle,c.rake].join(',')+')')

// Stationary chine and fairing, moving reverse cowl. Source and observer
// directions still come from the scene's shadow map and reflection probe.
export const nacelleContact=`
  float caseZ=p.z+mountPose.y*step(.032001,p.z);
  float axle=abs(p.x);
  float above=smoothstep(.3,1.7,p.y);
  float crownWidth=.078+.181*smoothstep(-1.21,-.32,caseZ)+.076*smoothstep(0.,1.56,caseZ);
  float behind=smoothstep(mix(-1.13,-1.24,airbus),-.75,caseZ);
  float collar=max(0.,axle-crownWidth);
  ao=1.-above*(.115+.121*smoothstep(-.97,1.32,caseZ)+
    behind*(.34*exp(-3.88*collar)+.266*exp(-28.*collar)));
  // Only one side carries a chine. Its root traces the same varying
  // radius and rake as the mesh and cannot slide onto the reverser.
  if(p.x*mountPose.x<0. && caseZ<.01 && p.y>.42){
    vec4 shoe=mix(${chart[0]},${chart[1]},airbus);
    float inclination=shoe.z+shoe.w*(caseZ+1.);
    float chord=clamp((caseZ-shoe.x)/(shoe.y-shoe.x),0.,1.);
    float foot=abs(p.y*cos(inclination)-axle*sin(inclination));
    float seat=max(0.,foot-mix(${chines[0].root},${chines[1].root},airbus)*sqrt(4.*chord*(1.-chord)));
    float fore=smoothstep(shoe.x-.093,shoe.x+.145,caseZ);
    float aft=1.-smoothstep(shoe.y-.238,shoe.y+.076,caseZ);
    ao*=1.-fore*aft*(.316*exp(-22.*seat)+.213*exp(-5.1*foot));
  }
`

// Paint follows the existing livery. Metal shields and the upper fairing
// vary with installation. The lower doubler, flush access panel and rivet
// spacing are photographic estimates in unscaled nacelle metres.
const metalwork=`
  float mountShade=1.,skinMetal=0.,skinMatte=0.,skinJoint=0.;
  if(railPoint.w>3.5){
    vec3 spot=railPoint.xyz;
    float pixel=max(.00025,max(length(dFdx(spot)),length(dFdy(spot))));
    float closeView=1.-smoothstep(.009,.043,pixel);
    float z=spot.z;
    if(railPoint.w>5.5){
      float span=railPoint.w-6.;
      vec3 livery=mix(chinePaint,vec3(.892,.91,.862),bareChine);
      float tip=smoothstep(.836,.997,span);
      float shoe=1.-smoothstep(.001,.16,span);
      mountShade=1.-.391*shoe;
      skinMetal=.094+.37*tip;
      skinMatte=.294+.096*shoe-.103*tip;
      // Preserve the alloy's fine grain across the painted blade.
      diffuseColor.rgb*=mix(livery,vec3(.675,.701,.747),.38*tip);
    }else{
      float h=railPoint.w-4.;
      float outerPod=step(17.,abs(mountPose.x));
      float nose=mix(mix(3.188,2.796,outerPod),mix(2.564,1.807,outerPod),airbus);
      float chord=z-nose+spot.x*mix(.72,.685,airbus);
      float wingLip=1.-smoothstep(-.068,.37,-chord);
      float wingBase=.911-.355*smoothstep(-.068,.824,chord);
      float underWing=smoothstep(wingBase-.284,wingBase+.115,h)*wingLip;

      // The sleeve leaves a narrower, dark stationary stack behind when
      // extended. Move the aft edge of the contact with the actual sleeve.
      float station=z-(z>.032?mountPose.y:0.);
      float radius=station<.032?1.709-.041*max(0.,station+1.08):
        1.666-.101*station-.018*station*station;
      if(z>.032 && station<.032)radius=1.634-.103*z;
      float caseEnd=mix(1.702,1.841,airbus)+mountPose.y;
      float beside=1.-smoothstep(caseEnd-.079,caseEnd+.11,z);
      float gap=max(0.,length(spot.xy)-radius);
      float shadow=beside*(.362*exp(-31.*gap)+.231*exp(-7.72*gap));
      mountShade=(1.-shadow)*(1.-.48*underWing);

      // A darker panel rises from the exhaust side of the A380 saddle.
      // The 747 has a narrower heat shield and a longer painted cheek.
      float start=mix(1.422,1.091,airbus);
      float bend=smoothstep(start,start+.64,z);
      float hem=mix(.145,.336,airbus)+.138*bend-.16*smoothstep(2.77,3.75,z);
      float width=clamp(pixel,.001,.072);
      float rear=smoothstep(start-width,start+width,z)*(1.-smoothstep(3.45,3.83,z));
      float shield=rear*(1.-smoothstep(hem-width,hem+width,h));
      float crown=smoothstep(.764,.861,h)*(1.-smoothstep(-.18,1.33,z));
      float trim=1.-smoothstep(.026,.093+width,gap);
      float lower=beside*trim;
      float metal=max(max(lower,shield),crown*mix(.17,.94,airbus));
      vec3 alloy=mix(vec3(.677,.655,.626),vec3(.34,.345,.361),airbus);
      diffuseColor.rgb*=mix(vec3(.978,.99,1.025),alloy,metal);
      skinMetal=mix(.188,.706,metal);
      skinMatte=.348-.131*metal+.103*shield;
      // Do not resolve a row of fasteners below its sampling footprint.
      if(closeView>0.){
        float divider=min(abs(z-start),abs(z-mix(2.825,2.421,airbus)));
        float band=min(abs(h-hem)*1.14,abs(h-.083)*1.18);
        float edge=min(divider,mix(2.,band,rear));
        vec2 d=abs(spot.zy-vec2(mix(2.167,1.844,airbus),1.595))-vec2(.241,.083);
        float hatch=length(max(d,vec2(0.)))+min(0.,max(d.x,d.y))-.032;
        float fastener=length(vec2(.062*(fract(z/.062)-.5),band-.027));
        float head=(1.-smoothstep(.003,.006+width,fastener))*rear*
          (1.-smoothstep(.003,.014,width));
        float groove=min(edge,abs(hatch));
        float line=(1.-smoothstep(.001,.004+width,groove))*min(1.,.008/width);
        skinJoint=closeView*(.48*line+.49*head);
        diffuseColor.rgb*=1.-.047*closeView*(1.-smoothstep(-width,width,hatch));
        skinMatte+=.164*skinJoint;
      }
    }
  }else{
    vec3 p=railPoint.xyz;
    float localUp=mountPose.x;
    float ao=1.;
    ${saddleContact}
    mountShade=ao;
  }
`

const pose='varying vec2 mountPose;\n'
const rail='varying vec4 railPoint;\n'

function attach(shader,m,wide,pylon){
  const mounts=m.pylon?.userData.mounts,zero=new T.Vector3()
  shader.uniforms.mountOrigin={value:mounts?.origin||zero}
  shader.uniforms.sleevePose={value:mounts?.sleeves||Array(4).fill(zero)}
  const vary=pose+(pylon?rail:'')
  // The arm is stable through roll, wing flex and reverse travel. Sign
  // the axis back into aircraft space for the mirrored starboard rail.
  shader.vertexShader=vary+'uniform vec3 mountOrigin,sleevePose[4];\n'+shader.vertexShader
    .replace('#include <project_vertex>',`
      #include <project_vertex>
      ${pylon?`railPoint=vec4(position,uv.y);
      mountPose=vec2(normal.y,0.);
      if(uv.y>3.5){`:''}
        float arm=dot(modelMatrix[3].xyz-mountOrigin,normalize(modelMatrix[0].xyz));
        ${pylon?'float handed=sign(determinant(mat3(modelMatrix)));arm*=handed;':''}
        int slot=int(step(17.,abs(arm))+2.*step(0.,arm));
        mountPose=vec2(arm,sleevePose[slot].z);
        ${pylon&&shader.uniforms.wetLoad?`
          // The chine sits outside the narrow pylon chart. Both use the
          // parent's wet load. Mirror the unrolled saddle with its X axis
          // so downhill runoff remains downhill on the starboard cheek.
          wetLocal.w=sign(arm)*(1.+step(17.,abs(arm)));
          if(uv.y>5.5)wetLocal.z+=3.39*wetLocal.w;
          else wetLocal.y*=handed;`:''}
      ${pylon?'}':''}`)
  shader.fragmentShader=vary+shader.fragmentShader
  if(!pylon)return
  shader.uniforms.airbus={value:+wide}
  shader.uniforms.chinePaint={value:m.fin?.color||new T.Color(0xf4f4ee)}
  shader.uniforms.bareChine=m.bareCowling||{value:0}
  // The fractional UV tag encodes section height, not a colour coordinate.
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    if(uv.y>3.5){
      vec2 sheet=uv.y>5.5?vec2(position.z*.34,(uv.y-6.)*.18+position.y*.07):
                           vec2(uv.x,position.z*.2);
      #ifdef USE_MAP
        vMapUv=sheet;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv=sheet;
      #endif
    }`)
  shader.fragmentShader='uniform vec3 chinePaint;uniform float airbus,bareChine;\n'+shader.fragmentShader
    .replace('#include <map_fragment>','#include <map_fragment>\n'+metalwork)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(railPoint.w>3.5)roughnessFactor=skinMatte;')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nif(railPoint.w>3.5)metalnessFactor=skinMetal;')
    .replace('#include <opaque_fragment>','outgoingLight*=mountShade*(1.-skinJoint);\n#include <opaque_fragment>')
}

// Wrap last so the mount keeps wet normals, cloud response and the
// scene's directional lighting. No second sun or additional sampler.
export function mountFinish(m,wide){
  for(const mat of [m.pylon,m.nacelle]){
    if(!mat?.isMeshStandardMaterial)continue
    const pylon=mat===m.pylon,previous=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>(pylon?'saddle-':'case-')+key
    mat.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer)
      attach(shader,m,wide,pylon)
    }
  }
}
