import {seasonUniform} from './district-mods.js';
import {citySurfaceUniforms} from './city-surfaces.js';
import {waterState} from './road-water.js';

const profiles={earth:0,turf:1,concrete:2,pavers:3};

export function taggedGround(key){
  if(/^(runyuan-soil|west-work-soil|lianhua-market-earth|mingzhu-(site-earth|earth-august|pit-floor)|eco-vegetation:penglai-field):/.test(key))return 'earth';
  if(/^(school-lawn|eco-park|eco-vegetation|central-woods|central-trim|surveyed-garden-grass|road-verge):/.test(key))return 'turf';
  if(/^(beihai-walk-edge|power-yard-paving|kurz-yard-concrete|dadi-courtyard-concrete|hitachi-shixin-concrete|midea-south-concrete|lianhua-market-concrete):/.test(key))return 'concrete';
  if(/^(beihai-walk-pavers|central-path|metro-forecourts-stone|oufeng-manxin-paving|oufeng-d-courtyard|campus-paving:huadi|sams-.*(?:paving|apron)):/.test(key))return 'pavers';
}

export function beihaiWalk(features,groundPolygon){
  const path=features.find(row=>row[0]==='road'&&row[1]==='88779522')?.[5];
  if(!path)return;
  // The straight part of Beihai Road west of Lianhua Road has a clear shoulder.
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1][0]<path[i][0]?[path[i-1],path[i]]:[path[i],path[i-1]];
    const start=Math.max(271,a[0]),end=Math.min(386,b[0]);
    if(end-start<.15)continue;
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const at=(x,offset)=>[x-offset*dz/length,a[1]+(x-a[0])*dz/dx+offset*dx/length];
    function strip(inner,outer,y,color,name){
      const ring=[at(start,inner),at(end,inner),at(end,outer),at(start,outer)];
      groundPolygon([...ring,ring[0]],y,y,color,name,[],0,true);
    }
    strip(3.58,3.92,.118,0xa6a398,'beihai-walk-edge');
    strip(3.92,6.21,.136,0xb8b3a7,'beihai-walk-pavers');
    strip(6.21,6.40,.141,0xa4a196,'beihai-walk-edge');
    strip(6.40,7.95,.096,0x909570,'road-verge');
  }
}

export function groundFinish(material,profile){
  material.defines={...material.defines,MZ_GROUND_FINISH:profiles[profile]};
  material.userData.groundFinish=profile;
  return material;
}

export function applyGroundFinish(shader,material){
  const profile=material.defines?.MZ_GROUND_FINISH;
  if(profile===undefined)return;
  const paved=profile>=profiles.concrete;
  Object.assign(shader.uniforms,citySurfaceUniforms,{groundMoisture:waterState.open,mzSeason:seasonUniform});
  const color='#include <color_fragment>',roughness='#include <roughnessmap_fragment>';
  shader.fragmentShader=`
    uniform sampler2D mzCityAtlas;
    uniform float mzCityAtlasReady,groundMoisture,mzSeason;
    float groundSeed(vec2 p){
      vec3 h=fract(vec3(p.xyx)*.1031);
      h+=dot(h,h.yzx+33.33);
      return fract((h.x+h.y)*h.z);
    }
    float groundPatch(vec2 p){
      vec2 cell=floor(p),a=fract(p);
      a=a*a*(3.-2.*a);
      return mix(mix(groundSeed(cell),groundSeed(cell+vec2(1.,0.)),a.x),
        mix(groundSeed(cell+vec2(0.,1.)),groundSeed(cell+1.),a.x),a.y);
    }
  `+shader.fragmentShader.replace(color,color+`
    vec2 metres=districtSurfacePosition.xz;
    vec2 groundPixel=max(fwidth(metres),vec2(.001));
    float groundSpan=max(groundPixel.x,groundPixel.y);
    float groundDistance=distance(cameraPosition,districtSurfacePosition);
    float groundDetail=(1.-smoothstep(.026,.16,groundSpan))*(1.-smoothstep(17.,55.,groundDistance));
    float groundPatches=1.-smoothstep(.22,1.7,groundSpan);
    float weathered=groundPatch(metres*.59);
    float broad=groundPatch(metres*.047+vec2(8.,32.))-.5;
    float patchContrast=1.-smoothstep(1.7,9.,groundSpan);
    float granules=0.;
    vec2 uv=mat2(.894,.448,-.448,.894)*metres/${paved?'1.84':'1.13'};
    vec2 du=dFdx(uv),dv=dFdy(uv);
    if(mzCityAtlasReady>.5&&groundDetail>.012){
      vec2 mirrored=1.-abs(2.*fract(uv*.5)-1.);
      vec2 tile=vec2(${paved?'.75':'.50'},.5)+vec2(.035+.93*mirrored)*vec2(.25,.5);
      granules=(textureGrad(mzCityAtlas,tile,du*vec2(.2325,.465),dv*vec2(.2325,.465)).r-.5)*groundDetail;
    }
    ${paved?`
      vec2 panel=${profile===profiles.pavers?'vec2(.60,.40)':'vec2(2.75,3.12)'};
      vec2 brick=(metres+.117)/panel;
      ${profile===profiles.pavers?'brick.x+=mod(floor(brick.y),2.)*.5;':''}
      vec2 seam=abs(fract(brick+.5)-.5)*panel;
      vec2 groove=1.-smoothstep(vec2(.007),vec2(.016)+groundPixel,seam);
      float joints=max(groove.x,groove.y)*(1.-smoothstep(.020,.13,groundSpan));
      float block=groundSeed(floor(brick))-.5;
      float patina=smoothstep(.59,.78,weathered+.24*block)*groundPatches;
      float age=groundSeed(floor(metres/82.));
      float repair=smoothstep(.83,.91,groundSeed(floor(brick/vec2(4.,2.))))*age*groundPatches;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.81,.80,.78),patina*(.65+.5*age)+.6*repair);
      float resolved=1.-smoothstep(.15,.8,max(groundPixel.x/panel.x,groundPixel.y/panel.y));
      diffuseColor.rgb*=1.+block*.112*resolved-joints*.24+granules*.71
        +(weathered-.53)*.22*groundPatches-groundMoisture*.16+broad*.095*patchContrast;
    `:`
      float green=${profile===profiles.turf?'1.':'smoothstep(.025,.095,diffuseColor.g-diffuseColor.r)'};
      float mixed=mix(.5,groundPatch(metres*.116+vec2(7.,19.)),1.-smoothstep(.84,4.2,groundSpan));
      diffuseColor.rgb*=1.+broad*mix(.14,.29,green)*patchContrast;
      float scraps=smoothstep(.42,.73,groundPatch(metres*vec2(6.2,11.7)))*groundDetail;
      vec3 groundSeason=mzSeason<.5?vec3(1.07,1.1,.9):mzSeason<1.5?vec3(1.):mzSeason<2.5?vec3(1.35,.97,.73):vec3(1.22,.83,.79);
      diffuseColor.rgb*=mix(vec3(1.),groundSeason,green);
      float wear=mix(.33,.19,green);
      float straw=smoothstep(.46,.77,mixed+.29*(weathered-.52))*green*groundPatches;
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.19,.96,.80),straw);
      diffuseColor.rgb*=.95+(mixed-.5)*wear+(weathered-.52)*.22*groundPatches
        +granules*.83+scraps*.135-groundMoisture*mix(.23,.13,green);
      diffuseColor.rgb*=mix(vec3(1.047,1.011,.922),vec3(.941,1.028,.857),green*mixed);
    `}
  `).replace(roughness,roughness+`
    roughnessFactor=clamp(roughnessFactor+granules*.18-groundMoisture*.24,.52,1.);
  `);
}
