import * as T from 'three'
import {rainExposure} from '../sim/rain.js'
import {flapFinish} from './flap-finish.js'

// Longer than either aircraft's span or length. The moving field never
// tiles within one airframe, yet its coordinates stay precise on long legs.
const wrapDistance=128,runsPerMeter=7

// The same integrated runoff as the outside of the cabin windows. This
// adapter is read-only: a mirror pass, pause or camera cut cannot advance it.
// +x is starboard, +z aft. Use the actual root for the world-space vectors.
function syncWater(uniforms){
  const {wetLoad,wetTravel,wetRain,wetFlow,wetMount}=uniforms
  const right=new T.Vector3()
  return (a,root)=>{
    const film=a.system?.cabin?.windowWater,rain=rainExposure(a)
    const left=film?.left??.83*rain,rightLoad=film?.right??.83*rain
    if(!Math.max(left,rightLoad)){
      wetLoad.value.set(0,0,0,0)
      wetTravel.value.set(0,0,0,0)
      wetFlow.value.set(0,0,0)
      wetRain.value.set(0,0,0)
      return
    }
    const up=a.gustSample?.up??0
    // Representative 2 mm raindrop, about 7 m/s in still air. Drop impact
    // controls where the new supply lands, not how fast attached water runs.
    wetRain.value.set(a.crosswind-a.vx,up-a.vh-7,a.vs+a.wind).normalize()
    const {quaternion,position}=root
    right.set(1,0,0).applyQuaternion(quaternion)
    wetMount.value.set(right.x,right.y,right.z,right.dot(position))
    // Recover the cabin drag magnitude from its simulated runoff. The
    // left/right feed difference integrates the lateral part of that flow.
    const vz=film?.vz??0,vy=film?.vy??0
    const sp=Math.sin(a.pitch)
    const shear=Math.min(1,Math.abs(vz-.018*sp)/.216)
    const forward=(a.vs+a.wind)*Math.cos(a.yaw)+(a.vx-a.crosswind)*Math.sin(a.yaw)
    const along=Math.abs(forward*Math.cos(a.pitch)+(a.vh-up)*sp)
    const slip=-a.air.airspeed*Math.sin(a.air.beta)
    const cross=.18*.4*rain*(.83-.34*shear)*Math.tanh(slip/(8+.11*along))
    wetFlow.value.set(cross,vy,vz).applyQuaternion(quaternion)
    wetLoad.value.set(left,rightLoad,rain,shear)
    const l=film?.feedL??0,r=film?.feedR??0
    // Wrap at an integer number of periods, even in long replays. Feed
    // phase stops when the aircraft leaves the shower, runoff continues.
    wetTravel.value.set(.18*(l-r)%wrapDistance,(film?.y??0)%wrapDistance,
      (film?.z??0)%wrapDistance,((l+r)/64)%1)
  }
}

const varying='varying vec4 wetLocal;\n'
const drops=`
  uniform vec4 wetLoad,wetTravel;
  uniform vec3 wetRain,wetFlow;

  vec3 wetSeed(vec2 cell){
    vec3 p=fract(cell.xyx*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+31.32);
    return fract((p.xxy+p.yzz)*p.zyx);
  }

  // Vary wetting across the coating well below the scale of a panel.
  float wetPatch(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(wetSeed(i).x,wetSeed(i+vec2(1.,0.)).x,f.x),
               mix(wetSeed(i+vec2(0.,1.)).x,wetSeed(i+1.).x,f.x),f.y);
  }

  // Approximate the rounded nose and narrowing upstream tail of a
  // rivulet. Return its two surface slopes and subpixel coverage.
  vec3 wetRun(vec2 p,vec2 dir,float stretch,float blur,float film){
    vec3 seed=wetSeed(mod(floor(p),${wrapDistance*runsPerMeter}.));
    vec2 d=fract(p)-.5-.36*(seed.xy-.5);
    vec2 side=vec2(-dir.y,dir.x);
    float along=dot(d,dir);
    float run=stretch*(.082+.19*seed.z);
    float tail=(1.-smoothstep(-run-.001,.005,along))*smoothstep(0.,.044,run);
    // On a level parked wing there is almost no lateral drift. Renew
    // larger beads from the accumulated supply instead of sliding them.
    float age=fract(wetTravel.w*floor(4.+11.*seed.x)+seed.y);
    float growth=smoothstep(0.,.58,age)*(1.-smoothstep(.78,1.,age));
    float width=(.019+.035*seed.z)*(1.-.74*tail)*mix(.38+.69*growth,1.,stretch);
    float across=dot(d,side)+tail*(seed.y-.5)*.046;
    vec2 offset=vec2(across,along-clamp(along,-run,0.));
    float cover=(1.-smoothstep(width*.36,width+blur*.67,length(offset)))*
      min(1.,1.76*width/blur);
    float activeRun=smoothstep(0.,.24,film-.64*fract(5.73*seed.y+3.17*seed.z));
    return vec3((side*offset.x+dir*offset.y)/width,1.)*cover*activeRun;
  }

  // A separate population of small drops sticks to the lacquer while
  // running water passes. Integer cycles keep the feed wrap continuous.
  vec3 wetBead(vec2 p,float blur){
    vec3 seed=wetSeed(floor(p));
    vec2 d=fract(p)-.5-.65*(seed.xy-.5);
    float age=fract(wetTravel.w*floor(6.+14.*seed.y)+seed.x);
    float grow=smoothstep(0.,.22,age)*(1.-smoothstep(.81,1.,age));
    float width=(.03+.064*seed.z)*(.42+.58*grow);
    float cover=(1.-smoothstep(width*.3,width+blur*.62,length(d)))*
      min(1.,1.63*width/blur)*grow;
    return vec3(d/width,1.)*cover;
  }
`

function wetSurface(role){
  const pod=role==='nacelle'||role==='intake',round=pod||role==='body'
  const metal=role==='intake'||role==='leading'
  // Bind the water to the original, undeformed patch. The local gradient
  // below transports the flow onto the actual flexed wing or swung flap.
  // The fin and horizontal tail share the leading-edge material. Only
  // the vertical fin lies inside the tailplane's 0.45 m root station.
  const tail=`
    wetUV=wetLocal.yz+vec2(2.35,4.81)*sign(wetLocal.x);
    drift=wetTravel.yz;`
  const chart=round?`
    vec2 wetUV=vec2(atan(wetLocal.x,wetLocal.y+.00001)*${pod?'1.66':'3.3'},wetLocal.z);
    vec2 drift=vec2(-sign(wetLocal.x)*wetTravel.y,wetTravel.z);
    ${pod?'wetUV+=vec2(1.793,5.217)*wetLocal.w;':''}`
    :role==='fin'?'vec2 wetUV,drift;'+tail
    :`
    vec2 wetUV=vec2(wetLocal.x,wetLocal.z+.31*wetLocal.y),drift=wetTravel.xz;
    ${role==='leading'?'if(abs(wetLocal.x)<.35){'+tail+'}':''}
    ${role==='pylon'?`
    if(abs(wetLocal.x)<.5){
      wetUV=wetLocal.yz+vec2(2.79,3.57)*wetLocal.w;
      drift=vec2(sign(wetLocal.x)*wetTravel.y,wetTravel.z);
    }`:''}`
  return `
  float wetCoat=0.;
  if(max(wetLoad.x,wetLoad.y)>.0001){
    ${chart}
    vec2 dx=dFdx(wetUV),dy=dFdy(wetUV);
    float pixel=max(.00002,max(length(dx),length(dy)));
    vec3 n=nonPerturbedNormal;
    vec3 wn=inverseTransformDirection(n,viewMatrix);
    float load=mix(wetLoad.x,wetLoad.y,smoothstep(-.5,.5,wetLocal.w));
    float impact=max(0.,-dot(wn,wetRain))*wetLoad.z;
    float upper=max(0.,wn.y);
    float exposed=.055+.315*smoothstep(-.74,-.13,wn.y)+.56*upper+
      (.19+.49*wetLoad.w)*impact;
    ${role==='intake'?`
    #ifdef USE_MAP
      exposed*=smoothstep(.445,.66,vMapUv.y);
    #endif`:''}
    ${role==='flap'?'exposed*=1.-.91*smoothstep(1.3,1.8,panelStation.x);':''}
    float pool=.5;
    if(pixel<.24)pool=mix(wetPatch(wetUV*vec2(3.82,2.16)),.5,smoothstep(.075,.24,pixel));
    float sheet=clamp(load*exposed*(.73+.92*pool),0.,1.);
    vec3 ax=cross(-dFdy(vViewPosition),n),ay=cross(n,-dFdx(vViewPosition));
    float determinantUV=dot(ax,-dFdx(vViewPosition));
    float mark=0.;
    if(pixel<.043&&sheet>.001){
      float inv=sign(determinantUV)/max(.00000000001,abs(determinantUV));
      vec3 gradU=(ax*dx.x+ay*dy.x)*inv,gradV=(ax*dx.y+ay*dy.y)*inv;
      vec3 stream=mat3(viewMatrix)*wetFlow;
      vec2 flow=vec2(dot(gradU,stream),dot(gradV,stream));
      float speed=length(flow);
      vec2 dir=speed>.00001?flow/speed:vec2(0.,1.);
      vec3 relief=wetRun((wetUV-drift)*${runsPerMeter}.,dir,smoothstep(.003,.17,speed),pixel*${runsPerMeter}.,sheet)*
        (1.-smoothstep(.009,.043,pixel));
      ${round?'relief*=smoothstep(0.,.135,abs(wetLocal.x));':''}
      if(pixel<.011)relief+=wetBead(wetUV*32.,pixel*32.)*
        (1.-smoothstep(.002,.011,pixel))*(1.-.69*wetLoad.w);
      relief*=min(1.,sheet*1.82);
      vec3 slope=gradU*relief.x+gradV*relief.y;
      slope*=inversesqrt(max(1.,dot(slope,slope)));
      normal=normalize(normal+slope*.264);
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(clearcoatNormal+slope*.52);
      #endif
      mark=min(1.,relief.z);
    }
    // Alter native microfacet lighting and the aircraft's own sky lobe.
    // Bare metal keeps its brushed finish, painted areas darken slightly.
    wetCoat=min(1.,sheet*.8+mark*.76);
    diffuseColor.rgb*=1.-sheet*${metal?'.032':'.13'}-mark*${metal?'.12':'.29'};
    roughnessFactor=mix(roughnessFactor,max(.102,roughnessFactor*${metal?'.81':'.56'}),wetCoat);
  }
  `
}

function wrap(material,role,uniforms){
  if(!material?.isMeshStandardMaterial)return
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  const mounted=role==='nacelle'||role==='intake'||role==='pylon'
  material.customProgramCacheKey=()=>key+'-wet-'+role
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=varying+(mounted?'uniform vec4 wetMount;\n':'')+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        wetLocal.xyz=${shader.uniforms.panelStation?'position+panelStation':'position'};
        wetLocal.x*=sign(determinant(mat3(modelMatrix)));
        wetLocal.w=wetLocal.x;
        ${mounted?`
        // Four pods use identical geometry. The mount station, unaffected
        // by flex or reverse travel, offsets their independent water maps.
        ${role==='pylon'?`
        // The pylon is in engine coordinates, the slat and flap fairings
        // in wing coordinates. Unroll only the pylon's narrow profile.
        if(abs(position.x)<.5)`:''}{
          float station=dot(modelMatrix[3].xyz,wetMount.xyz)-wetMount.w;
          wetLocal.w=sign(station)*(1.+step(17.,abs(station)));
          ${role==='pylon'?'wetLocal.y=(uv.x-.5)*3.4;':''}
        }`:''}`)
    shader.fragmentShader=varying+drops+shader.fragmentShader
      .replace('#include <clearcoat_normal_fragment_maps>',`
        #include <clearcoat_normal_fragment_maps>
        ${wetSurface(role)}`)
      .replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          // A water/air boundary has lower normal-incidence reflectance
          // than the original clear lacquer. Preserve the dry lobe outside it.
          material.clearcoatF0=mix(material.clearcoatF0,vec3(.0204),wetCoat);
          material.clearcoatRoughness*=1.-.31*wetCoat;
          material.clearcoat=mix(material.clearcoat,.91,wetCoat);
        #endif`)
  }
}

// Install after the exterior paint hooks, before the first draw. The
// current low-level shower exists only in the outdoor night scenario.
export function airframeWet(m,lighting){
  if(!lighting?.dusk||lighting.hangar||!lighting.skyControl?.ceilingMap?.value)return
  const uniforms={wetLoad:{value:new T.Vector4(0,0,0,0)},wetTravel:{value:new T.Vector4()},
    wetRain:{value:new T.Vector3()},wetFlow:{value:new T.Vector3()},wetMount:{value:new T.Vector4()}}
  if(m.wing&&m.spoiler)wrap(flapFinish(m),'flap',uniforms)
  for(const role of ['body','wing','nacelle','intake','leading','pylon','fin','spoiler'])
    wrap(m[role],role,uniforms)
  return syncWater(uniforms)
}
