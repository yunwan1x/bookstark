import {seasonUniform} from '../world/district-mods.js';
import {citySurfaceUniforms} from './city-surfaces.js';
import {waterState} from '../roads/road-water.js';

const profiles={earth:0,turf:1,concrete:2,pavers:3,arcade:4,pool:5,veranda:6};

export function taggedGround(key){
  if(key==='campus-paving:core-frontage:anlan-arrival:11643028')return 'veranda';
  if(key==='campus-paving:core-frontage:anlan-coping:11182735')return 'verandaEdge';
  if(key==='central-path:13876898')return 'pool';
  if(/^mingzhu-west-gate-(?:walk|landing):/.test(key))return 'arcade';
  if(/^(runyuan-soil|west-work-soil|lianhua-market-earth|mingzhu-(site-earth|earth-august|pit-floor)|eco-vegetation:penglai-field):/.test(key))return 'earth';
  if(/^(school-lawn|eco-park|eco-vegetation|central-woods|central-trim|surveyed-garden-grass|road-verge):/.test(key))return 'turf';
  if(/^(beihai-walk-edge|power-yard-paving|kurz-yard-concrete|dadi-courtyard-concrete|hitachi-shixin-concrete|midea-south-concrete|lianhua-market-concrete):/.test(key))return 'concrete';
  if(/^(beihai-walk-pavers|central-path|metro-forecourts-stone|oufeng-manxin-paving|oufeng-d-courtyard|campus-paving:huadi|sams-.*(?:paving|apron)):/.test(key))return 'pavers';
}

// Reuse the ground atlas and the normal ground mesh batch. Cut inset bands
// into the same plane, rather than overlapping decals or one mesh per tile.
function shopApron(put,at,end,left,span,bays){
  const strip=(a,b,d,e,edge=false)=>put([a(e),a(d),b(d),b(e)],edge);
  const line=x=>d=>at(x,d);
  const start=line(left);
  strip(start,end,0,.36,true);
  let from=start;
  for(let i=1;i<=bays;i++){
    const x=left+span*i/bays;
    const stop=i===bays?end:line(x-.058);
    strip(from,stop,.36,3.56);
    if(i<bays){
      from=line(x+.058);
      strip(stop,from,.36,3.56,true);
    }
  }
  strip(start,end,3.56,3.76,true);
}

function timesNorthPaving(path,groundPolygon){
  // Surveyed game anchors: times-street-tower-1 and Beihai's south
  // verge. Stone, seam pitch and bed setback are illustrative only.
  const a=path.find(([x,z])=>Math.abs(x-421.8)<.01&&Math.abs(z+22.6)<.01);
  const b=path.find(([x,z])=>Math.abs(x-543.5)<.01&&Math.abs(z+22.9)<.01);
  if(!a||!b)return;
  const slope=(b[1]-a[1])/(b[0]-a[0]);
  // This stretch is drawn at 13.4 m (Jc width), not the raw 7 m.
  const kerb=(x,inset)=>[x,a[1]+(x-a[0])*slope+(6.7+inset)*Math.hypot(1,slope)];
  const left=487.4,span=43,wall=x=>-.3+(x-left)*.6/span;
  const at=(x,d)=>[x,wall(x)-d];
  // Fold the east side around the existing planted triangle and tree.
  const end=d=>at(530.25-(530.25-527.58)*d/(wall(527.58)+4.2),d);
  const put=(ring,edge=false)=>groundPolygon([...ring,ring[0]],.078,.078,
    edge?0x949593:0xbebdb8,edge?'beihai-walk-edge':'beihai-walk-pavers',[],0,true);
  shopApron(put,at,end,left,span,7);
  put([at(left,3.76),end(3.76),[527.58,-4.2],[518.78,-14.2],kerb(518.78,.52),kerb(left,.52)]);
  put([kerb(left,.52),kerb(518.78,.52),kerb(518.78,.02),kerb(left,.02)],true);
}

export function beihaiWalk(features,groundPolygon){
  const path=features.find(row=>row[0]==='road'&&row[1]==='88779522')?.[5];
  if(!path)return;
  timesNorthPaving(path,groundPolygon);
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
  // Anlan display court: the darker water trim shares the same stone program.
  const edge=profile==='verandaEdge';
  if(edge||profile==='veranda')material.color.setHex(edge?0x777873:0xababaa);
  material.defines={...material.defines,MZ_GROUND_FINISH:profiles[edge?'veranda':profile]};
  material.userData.groundFinish=profile;
  return material;
}

export function applyGroundFinish(shader,material){
  const profile=material.defines?.MZ_GROUND_FINISH;
  if(profile===undefined)return;
  const paved=profile>=profiles.concrete;
  // Invert westPoint for both existing meshes. Fit broad slabs between the
  // original 3.1 m cross-bands; the module size is illustrative, not surveyed.
  // Continue each fourth course to the walk edges. The first two end
  // inside the wider forecourt, two panels either side of the centre.
  const arcade=profile===profiles.arcade,veranda=profile===profiles.veranda;
  // Eight by thirty courses fit the existing outer coping, not a surveyed module.
  const granite=arcade||veranda;
  const pool=profile===profiles.pool,pavers=pool||profile===profiles.pavers;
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
    vec2 metres=districtSurfacePosition.xz;${arcade?`
    metres=mat2(43.,55.,-55.,43.)*(metres+vec2(132.45,78.6))/length(vec2(43.,55.));`:''}
    vec2 groundPixel=max(fwidth(metres),vec2(.001));
    float groundSpan=max(groundPixel.x,groundPixel.y);
    float groundDistance=distance(cameraPosition,districtSurfacePosition);
    float groundDetail=(1.-smoothstep(.026,.16,groundSpan))*(1.-smoothstep(17.,55.,groundDistance));
    float groundPatches=1.-smoothstep(.22,1.7,groundSpan);
    float weathered=groundPatch(metres*.59);
    float broad=groundPatch(metres*.047+vec2(8.,32.))-.5;
    float patchContrast=1.-smoothstep(1.7,9.,groundSpan);
    float granules=0.;
    vec2 uv=${granite?'metres/2.24':`mat2(.894,.448,-.448,.894)*metres/${paved?'1.84':'1.13'}`};
    vec2 du=dFdx(uv),dv=dFdy(uv);
    if(mzCityAtlasReady>.5&&groundDetail>.012){
      vec2 mirrored=1.-abs(2.*fract(uv*.5)-1.);
      vec2 tile=vec2(${paved&&!granite?'.75':'.50'},.5)+vec2(.035+.93*mirrored)*vec2(.25,.5);
      granules=(textureGrad(mzCityAtlas,tile,du*vec2(.2325,.465),dv*vec2(.2325,.465)).r-.5)*groundDetail;
    }
    ${paved?`
      vec2 panel=${veranda?'vec2(1.275,.74)':arcade?'vec2(1.55,.775)':pavers?'vec2(.60,.40)':'vec2(2.75,3.12)'};
      vec2 brick=(metres+${veranda?'vec2(-860.35,-70.25)':arcade?'vec2(2.5+.03*max(0.,metres.y-16.),-11.)':'.117'})/panel;
      ${pavers?'brick.x+=mod(floor(brick.y),2.)*.5;':''}${pool?`
      // Y0 fountain centre and canal axis. Course sizes, inlays and colour
      // are an interpretation of the pale rose apron, not surveyed stone.
      vec2 offsetPool=metres-vec2(45.71578947,69.21052632);
      vec2 canalAxis=vec2(.764775345,.644297037);
      float alongPool=dot(offsetPool,canalAxis);
      float sidePool=dot(offsetPool,vec2(-canalAxis.y,canalAxis.x));
      // NE long walk: a warm inner course at the existing lawn edge.
      // Leave the outer promenade pale and feather into both junctions.
      float innerLane=.75-abs(sidePool+30.77647+.02931*alongPool);
      float laneEnd=21.725-abs(alongPool+50.375);
      float blush=smoothstep(0.,.04+groundSpan,innerLane)*smoothstep(0.,1.1+groundSpan,laneEnd);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.09,.82,.91),blush*groundPatches);
      float radiusPool=length(offsetPool);
      float edgePool=min(radiusPool-14.86,18.90-radiusPool);
      if(alongPool<0.)edgePool=min(edgePool,abs(sidePool)-2.95);
      if(edgePool>.0001){
        // Keep the angle discontinuity in the open canal, not on the walk.
        float arc=atan(sidePool,alongPool)*28.64788976;
        float row=(radiusPool-14.86)/.505;
        float feather=smoothstep(.0001,.035+groundSpan,edgePool)*groundPatches;
        float border=1.-smoothstep(.42,.58+groundSpan,min(row,8.-row));
        float spoke=1.-smoothstep(.10,.18+groundSpan,abs(fract(arc/15.+.5)-.5)*15.);
        vec3 rose=mix(vec3(1.09,.91,.98),vec3(.76,.64,.70),max(border,spoke));
        diffuseColor.rgb*=mix(vec3(1.),rose,feather);
        panel=vec2(.59,.505);
        brick=vec2(arc+mod(floor(row),2.)*.5,row);
      }`:''}
      vec2 seam=abs(fract(brick+.5)-.5)*panel;
      vec2 groove=1.-smoothstep(vec2(.007),vec2(.016)+groundPixel,seam);${arcade?`
      if(metres.y>10.&&metres.y<62.){
        float band=abs(fract(brick.y*.25+.5)-.5)*3.1;
        float apron=metres.y<15.6?1.-smoothstep(3.05,3.1+groundPixel.x,abs(metres.x+2.5)):1.;
        groove.y=max(groove.y,.8*apron*(1.-smoothstep(.024,.048+groundPixel.y,band)));
      }`:''}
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
