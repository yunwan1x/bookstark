import {roadLanes} from '../roads/street-navigation.js';
import {lightSurfaces,reflectTrafficSigns} from './street-lighting.js';
import {applyCityFinish,citySurfaceType,insetEdges} from './city-surfaces.js';
import {waterState} from '../roads/road-water.js';
import {applyGroundFinish} from './ground-finishes.js';
import {applyVehicleSurface} from '../vehicles/vehicle-surfaces.js';
import {applyBridgeFinish} from '../roads/bridge-details.js';

// Apply at material compilation so streamed models, interior scenes and the outside map use the same metre scale.
export function worldFinish(shader,material){
  if(!(material.isMeshStandardMaterial||material.isMeshLambertMaterial||material.isMeshPhongMaterial||material.isMeshBasicMaterial))return;
  const vertex='#include <project_vertex>',color='#include <color_fragment>';
  if(!shader.vertexShader.includes(vertex)||!shader.fragmentShader.includes(color))return;
  shader.vertexShader='varying vec3 districtSurfacePosition;\n'+shader.vertexShader.replace(vertex,vertex+`
    vec4 districtPoint=vec4(transformed,1.);
    #ifdef USE_BATCHING
      districtPoint=batchingMatrix*districtPoint;
    #endif
    #ifdef USE_INSTANCING
      districtPoint=instanceMatrix*districtPoint;
    #endif
    districtSurfacePosition=(modelMatrix*districtPoint).xyz;`);
  shader.fragmentShader='varying vec3 districtSurfacePosition;\n'+shader.fragmentShader.replace(color,color+`
    #if !defined(MZ_INTERIOR_FINISH) && !defined(MZ_BUILDING_FACADE) && !defined(MZ_GROUND_FINISH) && defined(OPAQUE) && !defined(USE_ALPHAMAP) && !defined(USE_ALPHATEST)
      {
        vec3 surface=districtSurfacePosition;
        float span=max(length(dFdx(surface)),length(dFdy(surface)));
        float nearby=1.-smoothstep(.025,.19,span);
        if(nearby>.015){
          vec3 plane=abs(normalize(cross(dFdx(surface),dFdy(surface))+vec3(1.e-10)));
          vec2 uv=plane.y>.71?surface.xz:vec2(plane.x>plane.z?surface.z:surface.x,surface.y);
          float grain=fract(52.9829189*fract(dot(floor(uv*22.),vec2(.06711056,.00583715))))-.5;
          float streak=sin(uv.x*.94+sin(uv.y*.31))*sin(uv.x*.221+uv.y*.17);
          float small=1.-smoothstep(.011,.048,span);
          diffuseColor.rgb*=1.+nearby*(grain*.082*small+streak*mix(.043,.024,plane.y));
        }
      }
    #endif`);
  // A thin layer of near-ground haze also affects a vertical line of
  // sight. Preserve the aircraft and blend into the long-range fog as
  // it takes over. This costs no history buffer in flight or overview.
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
    #include <fog_fragment>
    #ifdef USE_FOG
      if(cameraPosition.y>265.){
        float groundPath=clamp(cameraPosition.y-districtSurfacePosition.y,0.,790.);
        float veil=groundPath*.000154*smoothstep(265.,378.,cameraPosition.y)
            *(1.-smoothstep(1500.,4650.,cameraPosition.y));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,veil*(1.-fogFactor));
      }
    #endif`);
  if(material.defines?.MZ_GROUND_FINISH!==undefined)applyGroundFinish(shader,material);
  else applyCityFinish(shader,material);
  applyVehicleSurface(shader,material);
  applyBridgeFinish(shader,material);
  if(material.defines?.MZ_BEVELED)insetEdges(shader);
  if(material.defines?.MZ_TRAFFIC_SIGN)reflectTrafficSigns(shader);
  if(!material.isMeshBasicMaterial)lightSurfaces(shader,material);
  const surface=citySurfaceType(material);
  if(['asphalt','roadPaint','pavers','stone','granite','concrete'].includes(surface)||material.defines?.MZ_GROUND_FINISH!==undefined)
    streetFinish(shader,surface==='asphalt',surface==='roadPaint');
}

// R = polished tyre tracks, G = contact / occlusion, B = grit near curbs.
// The same metre-aligned map follows the active street, including outer tiles.
// It is refreshed on a 24 m grid, with a 12 m border outside the visible falloff.
const imprint={value:null},origin={value:new Float32Array(3)},shadeWeight={value:0};
let gridX,gridZ,lastMode,canopy;
function crownStamp(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const g=c.getContext('2d');let seed=91;
  const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
  for(let i=0;i<165;i++){
    const a=rand()*6.28,r=Math.sqrt(rand())*26;
    g.fillStyle='rgba(0,108,0,.33)';g.beginPath();
    g.ellipse(32+Math.sin(a)*r,32+Math.cos(a)*r,1+rand()*5,1+rand()*4,a,0,6.29);g.fill();
  }
  return c;
}
export function updateStreetMap(T,x,z,elevation,overview,layout,fill,trees,sun,power,fallback){
  if(overview||!layout){shadeWeight.value=0;return;}
  const cx=24*Math.round(x/24),cz=24*Math.round(z/24),mode=sun.x+sun.z*1000+(fallback?1e6:0);
  shadeWeight.value=fallback?.30+power*.67:.65;
  origin.value[2]=elevation;
  if(cx===gridX&&cz===gridZ&&mode===lastMode)return;
  if(!imprint.value){
    const map=document.createElement('canvas');map.width=map.height=384;
    imprint.value=new T.CanvasTexture(map);imprint.value.flipY=false;imprint.value.name='轮迹 · 树影 · 路肩';
    canopy=crownStamp();
  }
  const g=imprint.value.image.getContext('2d');
  g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';
  g.fillStyle='black';g.fillRect(0,0,384,384);
  g.setTransform(3,0,0,3,192-3*cx,192-3*cz);
  g.lineJoin=g.lineCap='round';g.globalCompositeOperation='lighter';
  const roads=new Set(),walls=new Map();
  // Existing 48 m bins cover both the drawn roads and the main survey.
  for(let a=cx-96;a<=cx+96;a+=48)for(let b=cz-96;b<=cz+96;b+=48){
    for(const s of layout.around(a,b)){
      if(s.building)walls.set(s.building,9);else if(s.road)roads.add(s);
    }
  }
  for(const s of roads){
    const {width:w,tags}=s.road;
    if(!(w>=3.5)||tags.tunnel==='yes'||tags.bridge==='yes'||layout.distance(s,cx,cz)>96+w)continue;
    const lanes=roadLanes(tags,w);
    const width=w/lanes;
    const mark=offset=>{
      const u=s.x+offset*s.dz,v=s.z-offset*s.dx;
      g.moveTo(u,v);g.lineTo(u+s.dx*s.len,v+s.dz*s.len);
    };
    g.beginPath();
    for(let i=0;i<lanes;i++){
      const p=width*(i+.5)-w*.5;
      mark(p-.78);mark(p+.78);
    }
    g.strokeStyle='#340000';g.lineWidth=.91;g.stroke();
    g.strokeStyle='#730000';g.lineWidth=.39;g.stroke();
    g.beginPath();mark(-w*.5+.18);mark(w*.5-.18);
    g.strokeStyle='#000065';g.lineWidth=1.04;g.stroke();
    g.strokeStyle='#000075';g.lineWidth=.44;g.stroke();
  }
  fill.nearbyWalls(cx,cz,86,(ring,h)=>walls.set(ring,h));
  const dx=-sun.x/sun.y,dz=-sun.z/sun.y;
  for(const [ring,h] of walls){
    if(ring.length<3)continue;
    g.beginPath();for(const [a,b] of ring)g.lineTo(a,b);g.closePath();
    g.lineWidth=3.6;g.strokeStyle='#002400';g.stroke();
    g.lineWidth=1.34;g.strokeStyle='#003a00';g.stroke();
    if(!fallback)continue;
    // Extrude the silhouette, including concave rings, in one union.
    const d=Math.min(h,20),u=dx*d,v=dz*d;
    g.beginPath();
    for(let i=1;i<ring.length;i++){
      const [a,b]=ring[i-1],[j,k]=ring[i];
      if((j-a)*v-(k-b)*u<0){g.moveTo(j,k);g.lineTo(a,b);g.lineTo(a+u,b+v);g.lineTo(j+u,k+v);}
      else{g.moveTo(a,b);g.lineTo(j,k);g.lineTo(j+u,k+v);g.lineTo(a+u,b+v);}
      g.closePath();
    }
    g.fillStyle='#00a200';g.fill();
  }
  if(fallback)trees.nearbyCrowns(cx,cz,86,p=>{
    const h=p.h*.69,r=Math.min(5,p.h*p.width*.31);
    g.drawImage(canopy,p.x+dx*h-r,p.z+dz*h-r,2*r,2*r);
  });
  origin.value[0]=cx;origin.value[1]=cz;
  gridX=cx;gridZ=cz;lastMode=mode;imprint.value.needsUpdate=true;
}

function streetFinish(shader,asphalt,paint){
  Object.assign(shader.uniforms,{streetMask:imprint,streetOrigin:origin,streetShade:shadeWeight,streetRain:waterState.open});
  const color='#include <color_fragment>',rough='#include <roughnessmap_fragment>';
  shader.fragmentShader=`
    uniform sampler2D streetMask;
    uniform float streetShade,streetRain;
    uniform vec3 streetOrigin;
    float streetGrain(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
      q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);
    }
  `+shader.fragmentShader.replace(color,color+`
    vec2 streetXZ=districtSurfacePosition.xz;
    vec2 stUV=(streetXZ-streetOrigin.xy)/128.+.5;
    float roadFootprint=max(length(dFdx(streetXZ)),length(dFdy(streetXZ)));
    vec3 streetPlane=cross(dFdx(districtSurfacePosition),dFdy(districtSurfacePosition));
    float localWeight=smoothstep(.64,.91,abs(streetPlane.y)/max(1e-12,length(streetPlane)))*
      (1.-smoothstep(31.,46.,distance(cameraPosition,districtSurfacePosition)))*
      (1.-smoothstep(1.15,3.4,abs(streetOrigin.z-districtSurfacePosition.y)))*
      (1.-smoothstep(.41,.5,max(abs(stUV.x-.5),abs(stUV.y-.5))));
    float polish=0.;
    if(localWeight>.001&&streetShade>.0){
      vec3 impression=texture2D(streetMask,stUV).rgb*localWeight;
      diffuseColor.rgb*=vec3(1.)-impression.g*streetShade*vec3(.69,.607,.49);
      ${asphalt?`
        float fine=1.-smoothstep(.025,.16,roadFootprint);
        float sand=streetGrain(floor(streetXZ*9.));
        float mood=sin(dot(streetXZ,vec2(.617,.935))+sin(dot(streetXZ,vec2(.97,.59))));
        polish=impression.r*(.86+.14*mood+fine*(sand-.5)*.28);
        vec2 p=streetXZ*vec2(.17,.135);
        vec2 cell=floor(p),offset=fract(p)-.5;
        float seed=streetGrain(cell);
        vec2 repairEdge=abs(offset+vec2(seed-.5,.5-seed)*.27)-vec2(.18,.107);
        float edge=max(repairEdge.x,repairEdge.y)+.003*mood+.011*(sand-.5)*fine;
        float repair=(1.-smoothstep(-.008,.009+roadFootprint*.18,edge))*step(.83,seed);
        float seal=(1.-smoothstep(.003,.013+roadFootprint*.18,abs(edge)))*step(.83,seed);
        diffuseColor.rgb*=1.-.05*localWeight-polish*.217+impression.b*vec3(.50,.34,.19)*(.74+.35*fine*sand)
          +localWeight*(.057*mood-repair*.113-seal*.175);
        diffuseColor.rgb*=1.-.24*streetRain*polish;
      `:paint?`
        float scuff=streetGrain(floor(streetXZ*11.));
        diffuseColor.rgb*=1.-impression.r*.19-localWeight*.36*smoothstep(.68,.9,scuff)*(1.-smoothstep(.02,.145,roadFootprint));
      `:''}
    }`).replace(rough,rough+`
     roughnessFactor=max(.18,roughnessFactor-polish*(.145+.20*streetRain));`);
}
