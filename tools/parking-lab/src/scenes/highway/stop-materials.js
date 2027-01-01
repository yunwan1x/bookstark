import * as T from 'three'
import {chargers} from './service-plan.js'
import {surfaceMap,relief} from './highway-texture.js'
import {roofFinish} from '../../rendering/roof-finish.js'

// Project in the stationary road frame. A 40 cm window sill, a whole
// canopy and an angled brace then get the same scale. World positions
// shift with the car, while these coordinates stay fixed to the geometry.
const varying='varying vec3 courtPoint, courtNormal;\n'
const projection=`
  vec3 wall=abs(courtNormal)*inversesqrt(max(.00001,dot(courtNormal,courtNormal)));
  vec3 metre=courtPoint;
  bool deck=wall.y>.657;
  vec2 st=deck?metre.xz:vec2(wall.x>wall.z?metre.z:metre.x,metre.y);
  float near=1.-smoothstep(17.,105.,length(vViewPosition));
  float foot=1.-smoothstep(.02,.73,metre.y);
`
const effects={
  // RGB is normal X, tone, normal Y. The tone includes variations from
  // the roughness scan. A darker cut also scatters the highlight more.
  timber:`
    vec2 detailUv=st*vec2(.614,1.305);
    vec3 grain=texture2D(sampleTone,detailUv).rgb;
    float colour=clamp((grain.g-.548)*1.61,-.48,.33);
    float longGrain=texture2D(sampleTone,detailUv*vec2(.392,1.047)).g-.548;
    diffuseColor.rgb*=vec3(1.,.979,.943)*(1.+colour+longGrain*.59);
    vec2 tangentSlope=grain.rb;
    float rough=clamp(.582-.36*colour,.37,.81);
    float reliefAmount=.44;
  `,
  alloy:`
    // Fine rolled lines and a duller, streaked lower edge interrupt the
    // long specular highlight on the fascia. Galvanized supports have a
    // wider grain. Reuse both maps already on the continuous guardrail.
    vec2 detailUv=st*vec2(.338,1.34);
    vec4 micro=texture2D(sampleSurface,detailUv);
    float zinc=texture2D(sampleTone,detailUv).g-.433;
    float brushed=texture2D(sampleTone,st*vec2(.133,3.1)).g-.433;
    float runoff=texture2D(sampleTone,st*vec2(1.02,.104)).r-.322;
    float dull=clamp(.161*foot+.42*runoff,-.069,.227);
    diffuseColor.rgb*=vec3(.986,.999,1.)*(1.+.372*zinc+.269*brushed-.4*dull-.071*foot);
    float rough=clamp(.448+.273*(micro.b-.57)+dull+brushed*.119,.29,.719);
    vec2 tangentSlope=micro.rg;
    float reliefAmount=.18;
  `,
  masonry:`
    vec2 detailUv=st*.365;
    vec3 cement=texture2D(sampleTone,detailUv).rgb;
    vec4 micro=texture2D(sampleSurface,detailUv);
    float mark=texture2D(sampleTone,st*vec2(.516,.094)).g;
    float spray=smoothstep(.21,.39,mark);
    float seam=1.-smoothstep(.005,.031+fwidth(st.x),abs(fract(st.x*.5+.24)-.5));
    float weather=clamp(.118+mark*.699,.21,.53);
    float base=clamp((cement.g-.371)*1.513,-.398,.226);
    float dirt=foot*(.062+weather*.291+.064*spray);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.877,.741,.59),dirt);
    diffuseColor.rgb*=(1.+base-.12*seam*near-.78*dirt)*micro.a;
    vec2 tangentSlope=micro.rg;
    float rough=clamp(micro.b+.057,.691,.981);
    float reliefAmount=.846;
  `,
  paving:`
    vec2 detailUv=st*.317;
    vec4 micro=texture2D(sampleSurface,detailUv);
    float speck=clamp((texture2D(sampleTone,st*.627).r-.438)*1.221,-.18,.208);
    vec2 grid=st*vec2(1.665,2.498);
    grid.x+=.5*mod(floor(grid.y),2.);
    vec2 border=abs(fract(grid)-.5);
    vec2 width=clamp(fwidth(st)*vec2(1.665,2.498),.001,.48);
    vec2 nearLine=clamp(.5+(border-.491)/width,0.,1.);
    float joint=max(nearLine.x,nearLine.y);
    float lot=fract(sin(dot(floor(grid),vec2(19.723,47.844)))*731.7);
    float dust=1.-smoothstep(.0,.36,abs(st.x-46.27));
    diffuseColor.rgb*=vec3(1.,.984,.971)*(.956+lot*.085+speck-.091*dust-.32*near*joint);
    float rough=clamp(.71+.091*joint+.062*lot,.61,.862);
    vec2 tangentSlope=micro.rg;
    float reliefAmount=.61;
  `,
  enamel:`
    vec2 detailUv=st*vec2(1.28,.78);
    vec4 micro=texture2D(sampleSurface,detailUv);
    float powder=texture2D(sampleTone,detailUv).r-.41;
    float run=texture2D(sampleTone,st*vec2(1.4,.163)).g;
    float splash=(1.-smoothstep(.27,.63+.54*run,metre.y));
    float shelter=1.-smoothstep(3.1,6.9,metre.y);
    diffuseColor.rgb*=clamp(.94+.26*powder-.19*shelter-.21*splash-.084*run,.36,1.03);
    float rough=clamp(.34+.16*run+.22*splash+.11*powder,.32,.73);
    vec2 tangentSlope=micro.rg;
    float reliefAmount=.13;
  `,
  apron:`
    // Poured concrete on the pump apron has broad expansion joints.
    // Wheels follow the island axes, with a small spread nearer the entry.
    vec2 detailUv=st*.332;
    vec4 micro=texture2D(sampleSurface,detailUv);
    float spot=texture2D(sampleTone,st*vec2(.271,.178)).g-.382;
    float aggregate=clamp((texture2D(sampleTone,st*.658).r-.414)*1.08,-.2,.149);
    vec2 edge=abs(st-vec2(56.95,92.));
    float cover=(1.-smoothstep(10.45,15.13,edge.x))*(1.-smoothstep(10.51,15.57,edge.y));
    float lane=(st.x-49.+.11*sin(st.y*.512)+.124*spot)/5.265;
    float offset=abs(fract(lane)-.5)*5.265;
    float tracks=1.-smoothstep(.022,.346+.176*(1.-cover),abs(offset-.786));
    float dust=1.-smoothstep(.215,.891,abs(offset-.782));
    float spill=(1.-smoothstep(1.25,2.753,abs(offset-1.377)))*smoothstep(.087,.196,-spot);
    float variation=fract(sin(dot(floor(vec2((st.x-49.)/5.265,st.y*.25)),vec2(17.1,53.81)))*463.52);
    float kerb=(1.-smoothstep(10.29,10.96,abs(st.y-92.)))*smoothstep(1.49,2.11,offset);
    vec2 slab=st/vec2(5.265,3.95)-vec2(49./5.265,92./3.95);
    vec2 joint=abs(fract(slab+.5)-.5);
    vec2 cut=1.-smoothstep(vec2(.0022),fwidth(slab)+.004,joint);
    float stain=texture2D(sampleTone,st*vec2(.14,.23)+vec2(offset*.15,.32)).g;
    float halt=1.-smoothstep(.35,2.82,abs(abs(st.y-90.55)-4.94));
    float oil=halt*smoothstep(.31,.69,stain-spot)*(.5+.5*spill);
    float dirt=.215*tracks+.096*dust+.155*spill+.289*kerb+.23*oil+.19*max(cut.x,cut.y);
    diffuseColor.rgb*=vec3(1.,.979,.947)*max(.088,.91+variation*.097+aggregate+spot*.581-.343*cover-dirt)*micro.a;
    vec2 tangentSlope=micro.rg;
    float rough=clamp(micro.b+.046-.17*dirt-.27*oil,.41,.95);
    float reliefAmount=.692;
  `,
  // The footpath is a series of concrete pours. Keep its yellow edge
  // and wayfinding stripes distinct on the same draw as the aggregate.
  refuge:`
    vec2 detailUv=st*vec2(.51,.37);
    vec4 micro=texture2D(sampleSurface,detailUv);
    float cement=clamp(1.7*(texture2D(sampleTone,detailUv).g-.395),-.196,.193);
    float rim=abs(st.x-15.48);
    float slab=step(rim,1.12)*step(-200.,st.y)*step(st.y,24.);
    vec2 q=abs(fract((st-vec2(15.48,0.))/vec2(1.12,2.)+.5)-.5)*vec2(1.12,2.);
    vec2 aa=clamp(fwidth(st),vec2(.004),vec2(.29));
    vec2 jointSize=vec2(.006,.008+.005*step(abs(mod(st.y+4.,8.)-4.),1.));
    vec2 line=clamp(.5+(jointSize-q)/aa,0.,1.)*min(vec2(1.),2.*jointSize/aa);
    float joint=max(line.x,line.y);
    float edge=smoothstep(.64,1.141,rim+cement*.18);
    float stain=clamp(.5+cement*2.,0.,1.)*edge;
    float wear=slab*(.34*edge+.17*stain+.54*joint);
    diffuseColor.rgb*=mix(.87+cement*.53,(.803+.97*cement-wear*.78)*micro.a,slab);
    float rough=clamp(micro.b+.087*wear,.626,.98);
    vec2 tangentSlope=micro.rg;
    float reliefAmount=.717;
  `,
  marking:`
    vec2 detailUv=st*.497;
    vec4 micro=texture2D(sampleSurface,detailUv);
    vec3 grit=texture2D(sampleTone,detailUv).rgb;
    float chip=1.-smoothstep(.016,.038,grit.g+.014*micro.a);
    float dust=clamp((grit.r-.066)*2.52,-.096,.177);
    float tread=sin(st.x*2.38)+.38*sin(st.y*1.53);
    float dull=.098*smoothstep(.15,1.25,tread);
    float fade=.928+dust-dull-.346*chip*near;
    #ifdef CHARGE_BAYS
      float along=st.y+(st.y<0.?35.:-36.);
      float pad=step(39.65,st.x)*step(st.x,46.)*step(abs(along),8.22);
      float offset=abs(fract(along/3.28+.5)-.5)*3.28;
      float spread=1.-smoothstep(39.58,43.78,st.x);
      float path=abs(offset-.801+.37*dust+.078*spread*tread);
      float tracks=1.-smoothstep(.048,.284+.163*spread,path);
      float sill=smoothstep(44.766,46.009,st.x);
      float use=clamp(.896+.17*tread+.026*floor(along/3.28+.5),.45,1.);
      fade-=pad*(.057+.179*tracks*use+.152*sill+.063*(1.-smoothstep(.11,.69,path)));
    #endif
    diffuseColor.rgb*=max(.245,fade);
    float rough=.63+.128*fade;
    vec2 tangentSlope=micro.rg;
    float reliefAmount=.43;
  `
}
function finish(kind,source,axis,wood){
  const metal=kind==='alloy'||kind==='enamel',ground=kind==='paving'||kind==='marking'||kind==='apron'||kind==='refuge'
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:metal?.269:0,side:T.DoubleSide,
    polygonOffset:ground,polygonOffsetFactor:ground?-1:0,polygonOffsetUnits:ground?-2:0})
  mat.customProgramCacheKey=()=>'forecourt-'+kind
  if(metal)roofFinish(mat,()=>({
    maps:{sampleTone:{value:source.map},sampleSurface:{value:source.roughnessMap}},
    declare:'uniform sampler2D sampleTone,sampleSurface;\n',
    // Fixed level courts bake X across the bays and -Z along them.
    tone:`
      vec3 metre=vec3(point.xy,-point.z);
      vec2 st=metre.xz;
      float foot=1.-smoothstep(.02,.73,metre.y);
      ${effects[kind]}`
  }))
  mat.onBeforeCompile=shader=>{
    shader.uniforms.courtAxis={value:axis}
    shader.uniforms.sampleTone={value:wood||source.map}
    if(!wood)shader.uniforms.sampleSurface={value:source.roughnessMap}
    shader.vertexShader=varying+'uniform vec4 courtAxis;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 lateral=courtAxis.xy,along=vec2(lateral.y,-lateral.x);
      vec2 p=vec2(dot(position.xz,lateral),dot(position.xz,along));
      courtPoint=vec3(p.x,position.y-dot(p,courtAxis.zw),p.y);
      courtNormal=vec3(dot(normal.xz,lateral),normal.y,dot(normal.xz,along));
      ${ground?'if(abs(normal.y)>.657)courtPoint.xz=uv;':''}
    `)
    shader.fragmentShader=varying+'uniform sampler2D sampleTone,sampleSurface;\n'+shader.fragmentShader
      .replace('void main() {',relief+'void main() {')
      .replace('#include <map_fragment>',projection+effects[kind])
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=rough;')
      .replace('#include <normal_fragment_maps>','normal=reliefNormal(normal,detailUv,tangentSlope,reliefAmount);')
  }
  return mat
}

// Freestanding shelters have broad penumbras and smaller contact shadows
// at the feet. Use a single indexed ground pass for the level courts so
// that the result survives mirror views and a disabled sun shadow map.
export function canopyFootprints({site,materials,b,point}){
  if(!site.levelCourt||site.refuge)return
  const mat=materials.canopyShade=new T.MeshBasicMaterial({
    color:0x101119,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true
  })
  mat.onBeforeCompile=s=>{
    const v='varying vec2 footprint;\n'
    s.vertexShader=v+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      footprint=uv;
    `)
    s.fragmentShader=v+s.fragmentShader.replace('#include <color_fragment>',`
      vec2 edge=abs(footprint);
      vec2 mask=1.-smoothstep(vec2(.75,.72),vec2(.996),edge);
      diffuseColor.a=(.55-.09*edge.y)*mask.x*mask.y;
    `)
  }
  const shadow=(x,d,w,l)=>{
    const p=(u,v)=>point(x+u*w*.571,.039,d+v*l*.58)
    b.quad('canopyShade',p(-1,-1),p(1,-1),p(1,1),p(-1,1),0xffffff,[-1,-1,1,-1,1,1,-1,1])
  }
  if(site.toll)shadow(44.75,0,71.85,23.24)
  else{
    if(!site.fuelOnly)for(const d of chargers)shadow(43.2,d,6.416,17.24)
    shadow(57,92,24.24,27.676)
  }
}
export function courtMaterials({origin:p,site,materials:m},shared,textures){
  const axis=new T.Vector4(Math.cos(p.yaw),Math.sin(p.yaw),p.crossSlope,Math.tan(p.gradeAngle))
  const wood=site.kind==='service'?surfaceMap(textures.teak):null
  m.paint.dispose()
  m.paint=site.refuge?finish('refuge',shared.stone,axis):finish('marking',shared.road,axis)
  if(!site.refuge){
    m.alloy=finish('alloy',shared.steel,axis)
    m.masonry=finish('masonry',shared.stone,axis)
  }
  const surface=(roughness,metalness=0)=>new T.MeshStandardMaterial({
    side:T.DoubleSide,vertexColors:true,roughness,metalness
  })
  if(site.levelCourt&&site.toll){
    m.reflective=surface(.26,.18)
    m.reflective.onBeforeCompile=s=>{
      s.uniforms.chevrons={value:m.letters.map}
      const v='varying vec2 sticker;\n'
      s.vertexShader=v+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n sticker=uv;')
      s.fragmentShader=v+'uniform sampler2D chevrons;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(vColor.g>.91)diffuseColor.rgb*=texture2D(chevrons,sticker).rgb;
      `).replace('#include <emissivemap_fragment>',`
        // Glass beads return light towards the approaching head lamps.
        float face=abs(dot(normal,normalize(vViewPosition)));
        totalEmissiveRadiance+=diffuseColor.rgb*.23*face*face;
      `)
    }
  }
  if(wood&&site.levelCourt){
    m.enamel=finish('enamel',shared.steel,axis)
    m.enamel.metalness=.19
    m.insulator=surface(.54)
    m.hose=surface(.89)
  }
  if(wood){
    m.paint.defines.CHARGE_BAYS=1
    m.timber=finish('timber',null,axis,wood)
    m.paving=finish('paving',shared.stone,axis)
    m.apron=finish('apron',shared.stone,axis)
  }
  return ()=>wood?.dispose()
}
