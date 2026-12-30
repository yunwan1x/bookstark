import {airframeWet} from './airframe-wet.js'
import {mountFinish,nacelleContact,saddleContact} from './mount-finish.js'
import {flapFinish} from './flap-finish.js'
import {windowRetainers} from './windshield-depth.js'
import {cargoCutout} from './cargo-opening.js'
import {cloudReflection,exteriorWindshield} from './windshield-finish.js'
import * as T from 'three'
import {markings} from './livery.js'
import {skySampling} from './sky-sampling.js'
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
                  exp(-.88*abs(p.z+mix(27.,31.395,airbus))-2.*abs(p.y+2.91));
      float tailplane=exp(-.39*abs(p.z-28.)-3.*abs(p.y-mix(2.13,2.8,airbus)));
      ao=1.-.51*fillet-.34*wells-.49*tailplane;`
  },
  nacelle:{
    tex:'vec2(p.z*.28,vMapUv.x*4.)',
    contact:nacelleContact
  },
  wing:{
    tex:'vec2(p.x*.21,p.z*.36)',
    contact:`float rootDist=max(abs(p.x)-3.2,0.);
      ao=1.-.44*exp(-rootDist*.61);
      ${saddleContact}`
  },
  rim:{tex:'vMapUv*vec2(4.,.54)',metal:true,
    contact:`ao=.255+.745*smoothstep(.045,.61,vMapUv.y);` },
  edge:{tex:'vec2(abs(p.x)/3.,(p.z-abs(p.x)*mix(.721,.749,airbus))*.54)',metal:true,contact:saddleContact},
  fin:{tex:'p.zy/4.5'}
}

// In fair weather the main light keeps a 15% diffuse fill under cloud.
// Correct the native gloss for that floor, without attenuating diffuse
// light, the environment probe or the intrinsic colour of a lit fitting.
// The night floods and hangar lights have their own lighting model.
function shadeGlints(material,cloud){
  if(!material?.isMeshStandardMaterial)return
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-solar'
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer)
    if(!shader.uniforms.filmCloud){
      shader.uniforms.filmCloud=cloud
      shader.fragmentShader='uniform vec2 filmCloud;\n'+shader.fragmentShader
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',`
      #include <lights_fragment_begin>
      float solarResponse=filmCloud.y/(.15+.85*filmCloud.y);
      reflectedLight.directSpecular*=solarResponse;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect*=solarResponse;
      #endif`)
  }
}

export async function surfaceFinish(m,lighting){
  if(!lighting)return
  const {sky,ridge,environment,dusk,sunset,hangar,hk}=lighting
  const loader=new T.TextureLoader(),lettering=m.signature
  const [enamel,metal]=await Promise.all([loader.loadAsync(enamelUrl),loader.loadAsync(metalUrl)])
  for(const tex of [enamel,metal]){
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=4
  }
  if(m.frame)windowRetainers(m.frame,lighting.model==='a380')
  if(m.glass)m.syncWindshield=exteriorWindshield(m.glass,lighting)
  const coat=(material,role)=>{
    const recipe=types[role]
    const grain=recipe.metal?metal:enamel
    material.userData.textures=markings[role]?[grain,lettering]:[grain]
    material.customProgramCacheKey=()=> 'paint-'+role
    material.onBeforeCompile=shader=>{
      // Hinged panels use the original paint atlas, without punching a
      // second opening into their own mesh. Only film coordinates move.
      const panel=!!shader.uniforms.panelStation
      Object.assign(shader.uniforms,{
        airbus:{value:Number(lighting.model==='a380')},badge:m.badge,bareCowling:m.bareCowling,titleFrame:m.titleFrame,boarding:panel?{value:0}:lighting.door,holdOpen:panel?{value:0}:lighting.hold,signature:{value:lettering},grainMap:{value:grain},
        bayStation:{value:lighting.station||0},
        opticalSky:{value:hangar?environment:sky},
        opticalCoast:sunset&&lighting.skyControl?.coast||{value:ridge},
        filmCloud:lighting.skyControl?.cloudLight||{value:new T.Vector2(0,1)},
        filmNorth:lighting.skyControl?.north||{value:0},
        filmHills:lighting.skyControl?.highlands||{value:+hk},
        filmSun:lighting.skyControl?.solarVector||{value:lighting.light||new T.Vector3(74,112,-48)},
        lightingMode:{value:new T.Vector4(+dusk,+sunset,+hangar,0)}
      })
      shader.vertexShader=(panel?'uniform vec3 panelStation;\n':'')+'varying float sideSign,localUp;varying vec3 metalLocal,filmWorld;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nsideSign=sign(determinant(mat3(modelMatrix)));metalLocal=position;localUp=normal.y;filmWorld=(modelMatrix*vec4(position,1.)).xyz;'+(panel?'metalLocal+=panelStation;':''))
      shader.fragmentShader=`
        ${skySampling}
        ${cloudReflection}
        uniform float boarding,holdOpen,airbus,badge,bayStation,bareCowling,filmNorth,filmHills;
        uniform vec3 filmSun;
        uniform vec2 filmCloud;
        uniform sampler2D signature,grainMap,opticalSky,opticalCoast;
        varying float sideSign,localUp;
        uniform vec4 lightingMode,titleFrame;
        varying vec3 metalLocal,filmWorld;
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 p=metalLocal;
        ${role==='body'&&!panel?cargoCutout+'if(boarding>.5&&p.x< -2.76&&abs(p.z+27.7)<.625&&p.y>-.54&&p.y<1.6)discard;':''}
        ${markings[role]||''}
        float ao=1.;
        ${recipe.contact||''}
        vec2 grainCoord=${recipe.tex};
        float grain=texture2D(grainMap,grainCoord).r;
        float variation=grain-${recipe.metal?'.74':'.88'};
        ${recipe.metal?`
        // Follow the rolled circumference or swept span. The coarse pass
        // survives at aircraft scale, the fine brush resolves only up close.
        float brushFade=1.-smoothstep(.008,.061,fwidth(grainCoord.y));
        float polish=texture2D(grainMap,grainCoord*vec2(2.,4.1)+vec2(.17,.31)).r-.74;
        float brush=clamp(variation*.54+polish*brushFade*.65,-.10,.10);
        float crown=${role==='rim'?'smoothstep(.445,.65,vMapUv.y)*(1.-smoothstep(.75,.995,vMapUv.y))':'1.'};
        variation=brush+.047*crown-.025;
        `:''}
        diffuseColor.rgb*=clamp(1.+variation*2.78,.47,1.14)*ao;
        ${role==='wing'?`
        // Walkway paint and elliptical fuel access plates use wing stations.
        // Use derivative filtering as they recede into the distance.
        float span=abs(p.x);
        float le=mix(.721*span-10.13,.749*span-14.57,airbus);
        float depth=p.z-le;
        float chord=mix(max(1.3,14.81-.386*span),max(2.5,16.98-.37*span),airbus);
        float portion=depth/chord;
        float aa=clamp(fwidth(depth),.005,.12);
        float area=smoothstep(4.,5.,span)*(1.-smoothstep(25.,29.,span))*
                   smoothstep(.12,.2,portion)*(1.-smoothstep(.7,.78,portion));
        if(localUp>.4){
          float border=min(abs(portion-.267),abs(portion-.618))*chord;
          float lane=(1.-smoothstep(.014,.026+aa,border))*(1.-smoothstep(.05,.26,aa));
          float path=smoothstep(.266,.276,portion)*(1.-smoothstep(.606,.619,portion));
          float foot=texture2D(grainMap,vec2(span*.335,depth*.63)).r;
          diffuseColor.rgb*=1.-area*(.71*lane+path*clamp(.135+(1.-foot)*.39,.1,.29));
          variation-=area*path*.155;
        }else if(localUp<-.4){
          float station=floor((span-.48)/1.72+.5)*1.72+.48;
          vec2 hatch=vec2((span-station)/.293,(depth-.405*chord)/.43);
          float radial=length(hatch);
          float rim=1.-smoothstep(.008,.023+aa*2.,abs(radial-1.));
          float angle=atan(hatch.x,hatch.y);
          float studs=(1.-smoothstep(.018,.047+aa*2.,abs(radial-.873)))*
            smoothstep(.67,.98,cos(angle*18.))*(1.-smoothstep(.014,.071,aa));
          float recess=1.-smoothstep(.53,1.,radial);
          float drip=exp(-83.*abs(hatch.x-.63))*smoothstep(.8,1.,hatch.y)*(1.-smoothstep(1.,3.1,hatch.y));
          // The access cover interrupts the alloy sheet's rivet lines.
          float cover=(1.-smoothstep(.962,1.01,radial))*area;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.383,.405)*ao*(.93+.29*grain),cover);
          diffuseColor.rgb*=1.-area*(rim*.52+recess*.083+studs*.54+drip*.23);
          variation+=area*(recess*.09-rim*.18);
        }`:''}
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-variation*.92,.12,.57);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        ${recipe.metal?`
        vec3 brushAxis=dFdy(vViewPosition)*dFdx(grainCoord.y)-dFdx(vViewPosition)*dFdy(grainCoord.y);
        vec3 crossBrush=cross(normal,brushAxis);
        crossBrush*=inversesqrt(max(dot(crossBrush,crossBrush),1.e-17));
        normal=normalize(normal+crossBrush*brush*brushFade*.18);
        vec3 brushWorld=(vec4(crossBrush,0.)*viewMatrix).xyz;`:''}
      `).replace('#include <opaque_fragment>',`
        // Match the clear coat to the view direction, the surrounding sky and
        // the warm lower horizon. The filtered environment supplies the broad lobe.
        vec3 V=normalize(vViewPosition);
        vec3 r=inverseTransformDirection(reflect(-V,normal),viewMatrix);
        float grazing=pow(1.-clamp(dot(V,normal),0.,1.),3.);
        float u=atan(r.z,r.x)/6.2831853+.5+filmNorth;
        float v=asin(clamp(r.y,-1.,1.))/3.1415926;
        float heightMix=smoothstep(100.,2700.,cameraPosition.y);
        float night=lightingMode.x, dusk=lightingMode.y, indoor=lightingMode.z;
        vec2 coords=skyCoords(u,v,dusk);
        float filmBlur=1.2+4.8*roughnessFactor;
        // Derivatives of a brushed normal change by an entire mip across
        // adjacent quads. Filter the broad reflection by lobe width and the
        // smooth geometric curvature. The brush still tilts the highlight.
        ${recipe.metal?`
        float coatFootprint=.012+.21*roughnessFactor*roughnessFactor+.57*length(fwidth(nonPerturbedNormal));
        float filmLevel=log2(max(1.,min(.21,coatFootprint)*float(textureSize(opticalSky,0).y)));
        `:'float filmLevel=-1.;'}
        vec3 image=dusk>.5?eveningSky(opticalSky,opticalCoast,coords,u,v,cameraPosition.y,filmBlur,filmLevel)
          :skyTone(skyTexel(opticalSky,coords,filmBlur,filmLevel),dusk);
        // Intersect the reflected ray with the truss height or the wall,
        // keeping the window bands fixed in the bay while the camera pans.
        if(indoor>.5){
          image=texture2D(opticalSky,vec2(fract(u),.48+v),1.25).rgb;
          vec3 bay=filmWorld+vec3(0.,0.,bayStation);
          vec3 side=mix(vec3(-1.),vec3(1.),step(vec3(0.),r));
          vec3 reach=(side*vec3(108.,33.75,108.)-bay)/(side*max(abs(r),vec3(.0001)));
          float dist=min(reach.x,reach.z);
          vec3 wall=bay+dist*r;
          float row=reach.x<reach.z?wall.z:wall.x;
          float post=smoothstep(.019,.044,abs(fract(row/9.+.5)-.5));
          float transom=smoothstep(.036,.132,abs(fract(wall.y/7.83+.15)-.5));
          float strip=smoothstep(8.,13.,wall.y)*(1.-smoothstep(31.,34.,wall.y));
          float ribs=.16+.84*post*transom;
          vec3 glazing=vec3(.7,.845,1.)*strip*ribs;
          if(r.y>.016&&reach.y<dist){
            vec3 roof=bay+reach.y*r;
            float blur=min(fwidth(roof.z/18.)*.62,.14);
            float slit=(1.-smoothstep(.042,.184+blur,abs(fract(roof.z/18.)-.5)))*(.94-2.3*blur);
            float muntin=smoothstep(.016,.085,abs(fract(roof.x/3.2)-.5));
            glazing=vec3(1.,.988,.89)*slit*(.25+.75*muntin);
          }
          image=image*.61+glazing*.82;
        }
        vec3 hills=texture2D(opticalCoast,vec2((u-.852)*10.8+.45,.086+14.3*v),1.2).rgb;
        float band=smoothstep(-.004,.001,v)*(1.-smoothstep(.048,.073,v))*
          (1.-smoothstep(.037,.092,abs(u-.852)));
        image=mix(image,hills,filmHills*band*(1.-heightMix)*(1.-indoor)*(1.-dusk));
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
        float belowClouds=dusk*smoothstep(5500.,9150.,cameraPosition.y);
        lower=mix(lower,mix(vec3(.077,.125,.178),image,smoothstep(-.152,-.066,v)),belowClouds);
        image=mix(image,lower,(1.-smoothstep(-.093,.008,v))*(1.-indoor));
        // Inside opaque cloud the lacquer reflects diffuse water droplets,
        // not a second copy of the bright open sky or a hard horizon.
        image=mix(image,cloudReflection(r,dusk),filmCloud.x);
        float horizonView=1.-filmCloud.x;
        vec3 sunlight=normalize(filmSun);
        vec3 coatWorldNormal=inverseTransformDirection(normal,viewMatrix);
        float facing=smoothstep(-.024,.14,dot(coatWorldNormal,sunlight));
        float angle=max(0.,dot(r,sunlight));
        // The brushed finish spreads light across the grain. Keep the
        // broad environment lobe separate from this solar reflection.
        vec3 difference=r-sunlight;
        float spread=.035+roughnessFactor*roughnessFactor;
        float error2=dot(difference,difference);
        ${recipe.metal?`
        float across=dot(difference,brushWorld);
        error2=max(0.,error2-.78*across*across);`:''}
        float lobe=1./(1.+error2/(spread*spread));
        float shine=(lobe*lobe*(1.25+.6*dusk)+.18*pow(angle,24.))*facing;
        shine*=filmCloud.y*clamp(1.+variation*3.,.58,1.21);
        float spec=${recipe.metal?'.38':'.064'}+${recipe.metal?'.44':'.285'}*grazing;
        // A low sun reflects off the long crown of a swept wing and the
        // clear lacquer. Retain a blue skylight fill on the away side.
        vec3 skyLight=(image*spec+shine*vec3(1.1,.79,.53)*(.62+.74*dusk)*(1.-indoor));
        skyLight*=mix(1.,.104,night)*ao;
        float under=smoothstep(.02,.55,-coatWorldNormal.y);
        float darkPaint=1.-smoothstep(.05,.28,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
        vec3 bounced=vec3(.003,.009,.022)*darkPaint*(.42+.58*under);
        bounced+=under*lower*darkPaint*.064;
        // Cool sky along exposed edges and a warm runway reflection below.
        bounced+=night*(1.-indoor)*(.029*vec3(.55,.73,1.)*grazing+
          .074*surface*localGround*under);
        bounced*=mix(1.,.57,night);
        float glancing=exp(-41.*abs(v+.08));
        bounced+=vec3(.099,.081,.063)*glancing*(1.-night)*(.28+.72*under)*horizonView;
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
        vec3 toned=outgoingLight/(1.+outgoingLight*${role==='edge'?'1.2':'2.24'});
        float patchTone=clamp(.76+variation*3.2,.42,.98);
        // A low sun makes an elongated highlight on the cambered panels.
        float elevation=r.y-sunlight.y;
        float streak=pow(angle,14.)*exp(-85.*elevation*elevation);
        vec3 spark=vec3(1.,.575,.222)*(lobe*lobe+.42*streak)*patchTone*facing*filmCloud.y;
        outgoingLight=mix(outgoingLight,toned*vec3(.88,.94,1.09)+spark*.64,dusk*(1.-indoor));
        float angleTint=exp(-7.*abs(r.y-.112))*horizonView;
        float freeAir=(1.-indoor)*(1.-night)*(1.-dusk);
        vec3 aluminium=outgoingLight*vec3(.68,.78,.92)+vec3(.21,.228,.24)*angleTint;
        outgoingLight=mix(outgoingLight,aluminium,freeAir*(.62+.38*grazing));`:''}
        ${role==='nacelle'||role==='body'?`
        // The hangar probe already includes the roof trusses and windows.
        float horizontal=exp(-5.4*abs(r.y-.14));
        float sideSun=pow(max(0.,dot(normalize(r.xz+vec2(.00001)),normalize(sunlight.xz))),3.);
        // The warm horizon remains visible in a remote shadow. Only the
        // directional component follows the beam through the cloud bank.
        float solarAmber=.055*.55*facing+.36*sideSun*(.45+.55*facing);
        vec3 amber=vec3(1.,.422,.136)*horizontal*(.055*.45*horizonView+solarAmber*filmCloud.y);
        outgoingLight+=dusk*(1.-indoor)*ao*(amber+vec3(.025,.038,.072)*grazing);
        float warmBounce=exp(-19.*abs(r.y-.072))*smoothstep(-.12,.51,dot(coatWorldNormal,sunlight))*filmCloud.y;
        outgoingLight+=vec3(1.,.57,.29)*warmBounce*(.075+.15*dusk)*ao*(1.-indoor)*(1.-night);
        outgoingLight+=image*indoor*ao*(.064+.15*grazing);
        outgoingLight*=mix(1.,mix(.59,1.036,smoothstep(-.74,.31,coatWorldNormal.y)),indoor);`:''}
        ${markings[role]?`
        // Maintain red lacquer chroma in diffuse daylight while leaving the
        // white lettering, chrome and bright specular reflections neutral.
        float painted=smoothstep(.105,.36,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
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
  if(!dusk&&!hangar&&lighting.skyControl?.cloudLight){
    const skins=[m.body,m.nacelle,m.intake,m.leading,m.wing,m.fin,m.pylon,m.spoiler,m.frame]
    if(m.wing&&m.spoiler)skins.push(flapFinish(m))
    for(const mat of skins)shadeGlints(mat,lighting.skyControl.cloudLight)
  }
  m.syncAirframeWet=airframeWet(m,lighting)
  mountFinish(m,lighting.model==='a380')
}
