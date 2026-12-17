import {printMap,printReady,printShader} from './fleet-art.js';
import {waterState} from '../roads/road-water.js';
import {atmosphere} from '../environment/atmosphere.js';

const finishes={car_tire:1,car_headlight:2,car_taillight:2,car_paint:3,car_glass:3};

export function vehicleSurface(material){
  const finish=finishes[material.name];
  if(finish)material.defines={...material.defines,MZ_VEHICLE_SURFACE:finish};
  return material;
}

export function applyVehicleSurface(shader,material){
  const finish=material.defines?.MZ_VEHICLE_SURFACE;
  if(!finish)return;
  const color='#include <color_fragment>',roughness='#include <roughnessmap_fragment>',start='#include <begin_vertex>';
  shader.vertexShader='varying vec3 vehicleSurfacePoint;\n'+shader.vertexShader.replace(start,start+'\nvehicleSurfacePoint=position;');
  shader.fragmentShader='varying vec3 vehicleSurfacePoint;\n'+shader.fragmentShader;
  if(finish===1){
    shader.fragmentShader=shader.fragmentShader.replace(color,color+`
      vec3 tyre=vehicleSurfacePoint;
      float radius=length(tyre.yz),across=abs(tyre.x);
      float tyreRange=1.-smoothstep(2.6,8.6,distance(cameraPosition,districtSurfacePosition));
      float wear=0.;
      if(tyreRange>.001){
        float tread=tyreRange*smoothstep(.86,.965,radius)*(1.-smoothstep(.246,.328,across));
        float travel=atan(tyre.z,tyre.y)*.15915494;
        float divide=min(abs(across-.064),abs(across-.183));
        float grooves=1.-smoothstep(.008,.024,divide);
        float phase=fract(travel*46.+across*5.4+(tyre.x<0.?.5:0.));
        float crossGroove=(1.-smoothstep(.044,.14,abs(phase-.5)))*smoothstep(.048,.13,across);
        float treadEdge=smoothstep(.014,.027,divide)*(1.-smoothstep(.037,.057,divide));
        float bead=(1.-smoothstep(.007,.026,abs(radius-.737)))*smoothstep(.28,.36,across)*tyreRange;
        float shoulder=(1.-smoothstep(.008,.022,abs(radius-.885)))*smoothstep(.26,.34,across)*tyreRange;
        wear=tread*max(.58*grooves,.43*crossGroove);
        diffuseColor.rgb*=1.-wear+.36*tread*treadEdge+.21*bead+.16*shoulder;
      }
    `).replace(roughness,roughness+'\nroughnessFactor=clamp(roughnessFactor+wear*.15,.04,1.);');
    return;
  }
  if(finish===2){
    const light='#include <emissivemap_fragment>';
    shader.fragmentShader=shader.fragmentShader.replace(color,color+`
      float lensRange=1.-smoothstep(4.5,16.,distance(cameraPosition,districtSurfacePosition));
      float ribs=sin(vehicleSurfacePoint.x*104.0+vehicleSurfacePoint.y*22.0);
      float flutes=smoothstep(-.68,.74,ribs)*lensRange;
      float reflector=(.74+.23*flutes+.15*(1.-lensRange));
      diffuseColor.rgb*=.91+.22*flutes;
    `).replace(light,light+'\ntotalEmissiveRadiance*=reflector;');
    return;
  }
  if(material.defines?.MZ_ROAD_DUST){
    shader.uniforms.mzPrintMap=printMap;
    shader.uniforms.mzPrintReady=printReady;
    shader.uniforms.mzWells=material.wheelWells??{value:[0,0,0]};
    shader.uniforms.mzPattern=material.paintPattern??{value:[0,0,0]};
    shader.uniforms.mzWrapShape=material.wrapShape??{value:[1,0,1,0]};
    shader.uniforms.mzWear=material.bodyWear??{value:0};
    shader.uniforms.mzCampaign=material.fleetPrint??{value:[0,0,0]};
    shader.uniforms.mzPrintParams=material.printParams??{value:[0,0,0,1]};
    shader.uniforms.mzPrintInk=material.printInk??{value:[0,0,0]};
    shader.fragmentShader='uniform sampler2D mzPrintMap; uniform float mzPrintReady; uniform vec3 mzCampaign,mzPrintInk,mzWells; uniform vec4 mzPrintParams,mzWrapShape; uniform float mzWear;\n'+printShader+shader.fragmentShader;
  }
  // A sky/ground split on the clear coat follows the mesh normal and time
  // of day. It needs no per-car cubemap renders or environment asset.
  shader.uniforms.mzBodyDay=atmosphere.day;
  shader.fragmentShader='uniform float mzBodyDay;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 coatV=normalize(vViewPosition);
    vec3 coatR=reflect(-coatV,normal)*mat3(viewMatrix);
    float rim=pow(clamp(1.-abs(dot(normal,coatV)),0.,1.),3.);
    float shine=1.-smoothstep(16.,56.,length(vViewPosition));
    vec3 glaze=mix(vec3(.098,.089,.073),vec3(.415,.604,.824),smoothstep(-.08,.17,coatR.y));
    glaze+=vec3(.18,.169,.135)*(1.-smoothstep(.02,.19,abs(coatR.y-.19)));
    float curve=1.-smoothstep(.005,.058,abs(coatR.y-.135));
    glaze+=vec3(.69,.67,.64)*curve;
    outgoingLight+=glaze*shine*(.114+.886*mzBodyDay)*(${material.name==='car_glass'?'.123+.375*rim':'.042+.182*rim'})*(1.-roadDust);
    #include <opaque_fragment>
  `);
  shader.uniforms.mzVehicleRain=waterState.open;
  shader.fragmentShader='uniform float mzVehicleRain;\n'+shader.fragmentShader.replace(color,color+`
    float coatRain=0.,roadDust=0.;
    #ifdef MZ_ROAD_DUST
      if(mzCampaign.x>0.){
        vec3 bodyPoint=vehicleSurfacePoint*mzCampaign.x+vec3(0.,mzCampaign.yz);
        if(mzPattern.x>.5||mzPrintReady>.5||mzPrintParams.x>=8.)
          diffuseColor.rgb=streetWrap(mzPrintMap,bodyPoint,mzPrintParams,mzPrintInk,mzWrapShape,diffuseColor.rgb);
        float axle=bodyPoint.z>0.?mzWells.x:mzWells.y;
        float rim=distance(bodyPoint.yz,vec2(mzWells.z,axle))-mzWells.z;
        float liner=(1.-smoothstep(.053,.07,rim))*smoothstep(.52,.59,abs(bodyPoint.x));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.023,.025,.028),liner);
      }
      if(mzWear>.001){
        vec3 shell=vehicleSurfacePoint;
        float scuff=abs(shell.y+.169+.024*sin(15.*shell.z)+.008*sin(53.*shell.z));
        float scratch=(1.-smoothstep(.001,.008+fwidth(scuff),scuff))*smoothstep(.3,.42,abs(shell.x));
        float chip=smoothstep(.86,.99,abs(shell.z))*smoothstep(.14,.33,abs(shell.x));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.215,.20),mzWear*clamp(.93*scratch+chip,0.,1.));
      }
      float dustRange=1.-smoothstep(6.,22.,distance(cameraPosition,districtSurfacePosition));
      if(dustRange>.001 && mzCityAtlasReady>.5){
        // Quantized body-shell coordinates remain fixed when the vehicle moves or turns.
        vec3 body=vehicleSurfacePoint;
        vec3 plane=abs(normalize(cross(dFdx(body),dFdy(body))+vec3(.000001)));
        float sill=(1.-smoothstep(-.215,-.075,body.y))*(1.-smoothstep(.35,.84,plane.y));
        vec2 tile=vec2(body.z*2.65+body.x*.74,body.y*4.1-body.z*.92);
        vec2 mirror=.012+.976*(1.-abs(2.*fract(tile*.5)-1.));
        float flecks=textureGrad(mzCityAtlas,vec2(0.,.5)+mirror*vec2(.25,.5),
          dFdx(tile)*vec2(.25,.5),dFdy(tile)*vec2(.25,.5)).r;
        float wheelArc=exp(-16.*abs(abs(body.z)-.61));
        float spray=smoothstep(.38,.68,flecks+.13*wheelArc);
        roadDust=dustRange*sill*(.089+.16*spray+.05*wheelArc);
        vec3 dirt=mix(vec3(.26,.21,.145),vec3(.122,.107,.087),mzVehicleRain);
        diffuseColor.rgb=mix(diffuseColor.rgb,dirt,roadDust);
      }
    #endif
    if(mzVehicleRain>.045){
      float range=1.-smoothstep(1.8,7.2,distance(cameraPosition,districtSurfacePosition));
      if(range>.001){
        vec3 pt=vehicleSurfacePoint,axis=abs(normalize(cross(dFdx(pt),dFdy(pt))+vec3(.00001)));
        vec2 dropUV=axis.y>max(axis.x,axis.z)?pt.xz:vec2(axis.x>axis.z?pt.z:pt.x,pt.y);
        dropUV*=vec2(107.,145.);
        vec2 id=floor(dropUV);
        float seed=fract(42.521*fract(dot(id,vec2(.1737,.0541))));
        vec2 p=fract(dropUV)-vec2(.3+seed*.4,.29+fract(seed*31.)*.42);
        float aa=clamp(max(length(dFdx(dropUV)),length(dFdy(dropUV))),.014,.44);
        float radius=.09+seed*.083;
        float drop=(1.-smoothstep(radius-aa*.31,radius+aa*.43,length(p)))*step(seed,mzVehicleRain*.53);
        float glint=(1.-smoothstep(radius*.40,radius*.80+aa*.3,length(p-vec2(-.028,.045))))*drop;
        coatRain=drop*range;
        diffuseColor.rgb=mix(diffuseColor.rgb*.79,vec3(.50,.62,.67),glint*.46*range)*coatRain+diffuseColor.rgb*(1.-coatRain);
      }
    }
  `).replace(roughness,roughness+`
    roughnessFactor=clamp(mix(roughnessFactor,max(.065,roughnessFactor*.49),coatRain)+roadDust*.65,.04,1.);
  `).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
    #if defined(USE_CLEARCOAT) && defined(MZ_ROAD_DUST)
      material.clearcoat*=1.-roadDust*1.35;
      material.clearcoatRoughness=clamp(material.clearcoatRoughness+roadDust*.52,.04,1.);
    #endif
  `);
}
