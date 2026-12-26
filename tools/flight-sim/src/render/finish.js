import * as T from 'three'
import {signature,markings} from './livery.js'
import enamelUrl from '../../assets/fuselage.webp'
import metalUrl from '../../assets/metal.webp'

// Extra coating detail has its own scale, independent of the livery UVs.
// Use model-space coordinates for the permanent darkening at the wing saddles,
// undercarriage bays and pylon attachments. Moving cast shadows remain separate.
const types={
  body:{
    tex:'vec2(p.z/8.9,p.y/4.46)',
    contact:`float fillet=exp(-.35*abs(p.z-1.2)*.33-1.78*abs(p.y+.35));
      float wells=exp(-.24*abs(p.z-4.)-2.*abs(p.y+2.86))+
                  exp(-.88*abs(p.z+27.)-2.*abs(p.y+2.91));
      float tailplane=exp(-.39*abs(p.z-28.)-3.*abs(p.y-2.13));
      ao=1.-.51*fillet-.34*wells-.49*tailplane;`
  },
  nacelle:{
    tex:'vec2(p.z*.28,atan(p.x,p.y)*.62)',
    contact:`ao=1.-.6*exp(-2.6*abs(p.x)-2.4*abs(p.y-1.62))*
      smoothstep(-1.75,-.39,p.z);
      ao*=1.-.19*smoothstep(.3,1.7,p.y);`
  },
  wing:{
    tex:'vec2(p.x*.21,p.z*.36)',
    contact:`float rootDist=max(abs(p.x)-3.2,0.);
      float mount=min(length(p.xz-vec2(11.4,-2.)),length(p.xz-vec2(21.8,6.)));
      ao=(1.-.44*exp(-rootDist*.61))*(1.-.37*exp(-1.4*mount));`
  },
  rim:{tex:'vMapUv*vec2(4.,1.4)',metal:true,
    contact:`ao=.255+.745*smoothstep(.045,.61,vMapUv.y);` },
  edge:{tex:'vec2(p.x/3.,p.z*.79)',metal:true},
  fin:{tex:'p.zy/4.5'}
}

export async function surfaceFinish(m,lighting){
  if(!lighting)return
  const {sky,ridge,environment,dusk,sunset,hangar,hk}=lighting
  const loader=new T.TextureLoader(),lettering=signature()
  const [enamel,metal]=await Promise.all([loader.loadAsync(enamelUrl),loader.loadAsync(metalUrl)])
  for(const tex of [enamel,metal]){
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=4
  }
  const coat=(material,role)=>{
    const recipe=types[role]
    const grain=recipe.metal?metal:enamel
    material.userData.textures=markings[role]?[grain,lettering]:[grain]
    material.customProgramCacheKey=()=> 'paint-'+role
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{
        boarding:lighting.door,signature:{value:lettering},grainMap:{value:grain},
        opticalSky:{value:hangar?environment:sky},
        opticalCoast:{value:ridge},
        lightingMode:{value:new T.Vector4(+dusk,+sunset,+hangar,+hk)}
      })
      shader.vertexShader='varying float sideSign;varying vec3 metalLocal,filmWorld;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nsideSign=sign(determinant(mat3(modelMatrix)));metalLocal=position;filmWorld=(modelMatrix*vec4(position,1.)).xyz;')
      shader.fragmentShader=`
        uniform float boarding;
        uniform sampler2D signature,grainMap,opticalSky,opticalCoast;
        varying float sideSign;
        uniform vec4 lightingMode;
        varying vec3 metalLocal,filmWorld;
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 p=metalLocal;
        ${role==='body'?'if(boarding>.5&&p.x< -2.76&&abs(p.z+27.7)<.625&&p.y>-.54&&p.y<1.6)discard;':''}
        ${markings[role]||''}
        float ao=1.;
        ${recipe.contact||''}
        vec2 grainCoord=${recipe.tex};
        float grain=texture2D(grainMap,grainCoord).r;
        float variation=grain-${recipe.metal?'.74':'.88'};
        diffuseColor.rgb*=clamp(1.+variation*2.78,.47,1.14)*ao;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-variation*.92,.12,.57);
      `).replace('#include <opaque_fragment>',`
        // Match the clear coat to the view direction, the surrounding sky and
        // the warm lower horizon. The filtered environment supplies the broad lobe.
        vec3 V=normalize(vViewPosition);
        vec3 r=inverseTransformDirection(reflect(-V,normal),viewMatrix);
        float grazing=pow(1.-clamp(dot(V,normal),0.,1.),3.);
        float u=atan(r.z,r.x)/6.2831853+.5;
        float v=asin(clamp(r.y,-1.,1.))/3.1415926;
        float heightMix=smoothstep(100.,2700.,cameraPosition.y);
        float night=lightingMode.x, dusk=lightingMode.y, indoor=lightingMode.z;
        vec2 coords=vec2(u,mix(.48,.395,dusk)+v);
        vec3 image=texture2D(opticalSky,coords,1.25).rgb;
        vec3 hills=texture2D(opticalCoast,vec2(u*4.,clamp(.1+v*6.,.01,.99)),1.2).rgb;
        float band=smoothstep(-.037,.008,v)*(1.-smoothstep(.07,.145,v));
        image=mix(image,hills,lightingMode.w*band*(1.-heightMix)*(1.-indoor)*(1.-dusk));
        vec3 lower=mix(vec3(.11,.094,.076),vec3(.22,.26,.32),heightMix);
        // Project the glossy lobe towards the runway. Its markings and lamps
        // travel across the curved paint as the aircraft and the camera move.
        vec2 footprint=filmWorld.xz+r.xz*max(0.,filmWorld.y)/max(.012,-r.y);
        float crossTrack=abs(footprint.x);
        float tarmac=1.-smoothstep(25.,42.,crossTrack);
        float stripe=exp(-.135*abs(crossTrack-29.));
        float centerDash=exp(-.45*crossTrack)*smoothstep(-.6,.65,sin(footprint.y*.1047));
        float passingLights=pow(max(0.,cos(footprint.y*.10472)),6.);
        vec3 surface=mix(vec3(.16,.17,.104),vec3(.131,.124,.128),tarmac);
        surface+=vec3(1.,.89,.65)*(.5*stripe+.27*centerDash+stripe*passingLights*1.55);
        float localGround=(1.-smoothstep(27.,255.,cameraPosition.y))*(1.-indoor);
        lower=mix(lower,surface,localGround);
        image=mix(image,lower,(1.-smoothstep(-.21,-.032,v))*(1.-indoor));
        float fogged=exp(-73.*abs(v+.021));
        image+=vec3(1.,.79,.56)*fogged*(1.-indoor)*.62;
        vec3 sunlight=normalize(mix(vec3(.519,.786,-.337),vec3(-.224,.178,-.961),dusk));
        float angle=max(0.,dot(r,sunlight));
        float shine=.72*pow(angle,96.)+.31*pow(angle,22.)+dusk*.78*pow(angle,38.);
        shine*=clamp(1.+variation*5.,.46,1.21);
        float spec=${recipe.metal?'.38':'.064'}+${recipe.metal?'.44':'.285'}*grazing;
        vec3 skyLight=(image*spec+shine*vec3(1.1,.79,.53)*(.62+.74*dusk)*(1.-indoor));
        skyLight*=mix(1.,.104,night)*ao;
        vec3 coatWorldNormal=inverseTransformDirection(normal,viewMatrix);
        float under=smoothstep(.02,.55,-coatWorldNormal.y);
        float darkPaint=1.-smoothstep(.05,.28,diffuseColor.r);
        vec3 bounced=vec3(.003,.009,.022)*darkPaint*(.42+.58*under);
        bounced+=under*lower*darkPaint*.064;
        // Cool sky along exposed edges and a warm runway reflection below.
        bounced+=night*(1.-indoor)*(.029*vec3(.55,.73,1.)*grazing+
          .074*surface*localGround*under);
        bounced*=mix(1.,.57,night);
        float glancing=exp(-41.*abs(v+.08));
        bounced+=vec3(.099,.081,.063)*glancing*(1.-night)*(.28+.72*under);
        vec3 baseLight=outgoingLight*mix(1.,.54,under*(1.-night));
        float shadowTint=1.-.31*darkPaint;
        skyLight*=mix(1.,.44,darkPaint)+.065*variation;
        // Suppress the daytime sky reflection on night approaches.
        baseLight*=mix(1.,mix(.79,1.06,smoothstep(.14,.56,diffuseColor.r)),night);
        // The duct screens the liner from the ceiling and the direct sun.
        float enclosure=${role==='rim'?'ao':'1.'};
        outgoingLight=(baseLight*shadowTint+skyLight+bounced*ao)*enclosure;
        ${role==='wing'||role==='edge'?`
        // Roll off the sharp grazing reflection. Individual panels still gather
        // a narrow warm lobe at their own reflection angle.
        vec3 toned=outgoingLight/(1.+outgoingLight*2.58);
        float patchTone=clamp(.76+variation*3.2,.42,.98);
        // A low sun makes an elongated highlight on the cambered panels.
        float elevation=r.y-sunlight.y;
        float streak=pow(angle,14.)*exp(-85.*elevation*elevation);
        vec3 spark=vec3(1.,.575,.222)*(pow(angle,255.)+.62*streak)*patchTone;
        outgoingLight=mix(outgoingLight,toned*vec3(.88,.94,1.09)+spark*.59,dusk*(1.-indoor));`:''}
        ${role==='nacelle'||role==='body'?`
        // The hangar probe already includes the roof trusses and windows.
        float warmBounce=exp(-19.*abs(r.y-.072))*smoothstep(-.12,.51,dot(coatWorldNormal,sunlight));
        outgoingLight+=vec3(1.,.57,.29)*warmBounce*(.075+.15*dusk)*ao*(1.-indoor)*(1.-night);
        outgoingLight+=image*indoor*ao*(.038+.09*grazing);`:''}
        ${markings[role]?`
        // Maintain red lacquer chroma in diffuse daylight while leaving the
        // white lettering, chrome and bright specular reflections neutral.
        float painted=smoothstep(.105,.36,diffuseColor.r-diffuseColor.g);
        float reflected=smoothstep(.18,.68,min(outgoingLight.g,outgoingLight.b));
        outgoingLight.gb*=mix(1.,.57,painted*(1.-reflected));
        outgoingLight.r*=1.+painted*.087;`:''}
        #include <opaque_fragment>`)
    }
  }
  coat(m.body,'body')
  coat(m.nacelle,'nacelle')
  coat(m.intake,'rim')
  coat(m.leading,'edge')
  coat(m.wing,'wing')
  coat(m.fin,'fin')
}
