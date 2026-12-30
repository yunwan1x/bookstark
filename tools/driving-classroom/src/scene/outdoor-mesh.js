import * as T from 'three'
import {cars as fleet} from '../model/vehicle.js'
import {outdoors} from './daylight.js'
import {shadowGLSL} from './shading.js'

const V=T.Vector3
const dirs=[[1,0,0],[0,1,0],[0,0,1]]
export const tint=(n,scale=1)=>Array.isArray(n)?n.map(x=>x*scale):
  [(n>>16)&255,(n>>8)&255,n&255].map(x=>x*scale/255)
export function random(seed=2){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}
const vertex=`
attribute vec3 rgb;
varying vec3 P,N,shade;
varying vec2 tex;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  N=mat3(modelMatrix)*normal;
  P=world.xyz;
  shade=rgb;
  tex=uv;
  gl_Position=projectionMatrix*viewMatrix*world;
}`
const distanceSky=`
uniform sampler2D ridge;
vec3 distantHills(vec3 direction,vec3 air){
  // The horizon behind a cutting extends below eye level from an
  // elevated camera. Match the last visible terrain samples to the sky.
  float y=direction.y+min(cameraPosition.y,20.)*.00565;
  if(y<-.071||y>.225)return air;
  float x=abs(fract(atan(direction.x,-direction.z)*.31830989+.19)*2.-1.);
  vec4 mountain=texture2D(ridge,vec2(.01+x*.98,clamp(.16+y*4.11,.016,.985)));
  vec3 wooded=mix(mountain.rgb,vec3(.565,.654,.73),.573);
  float w=smoothstep(-.068,-.012,y)*(1.-smoothstep(.181,.224,y));
  return mix(air,wooded,mountain.a*w*.544);
}`
const fragment=`
#ifdef COUNTRY
${distanceSky}
#endif
varying vec3 P,N,shade;
varying vec2 tex;
uniform vec4 car;
uniform vec2 bounds;
uniform vec3 roadLimits;
uniform sampler2D image,road,tile;
#ifdef EXPRESSWAY
uniform sampler2D wheelpaths;
#endif
#if defined(YARD) || defined(DECK)
uniform sampler2D patchMap;
#endif
uniform vec4 parked[12];
uniform int count;
${outdoors}
${shadowGLSL}
float fixedCar(vec2 p){
  float darkness=1.;
  for(int j=0;j<12;j++){
    if(j>=count)break;
    vec4 a=parked[j];
    vec2 u=p-a.xy;
    vec2 q=vec2(dot(u,a.zw),dot(u,vec2(-a.w,a.z)));
    float radius=dot(q,q);
    if(radius>10.)continue;
    vec2 tire=vec2(abs(q.x)-.771,abs(q.y+.05)-1.33);
    float wheel=smoothstep(.0,.18,length(max(abs(tire)-vec2(.071,.051),vec2(0.))));
    float shadow=contact(q,vec2(.7,1.92),.59);
    darkness*=mix(.31,1.,shadow)*(.1+.9*wheel);
  }
  return darkness;
}
float hash(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1611,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
void main(){
  vec3 n=normalize(N);
  if(!gl_FrontFacing)n=-n;
  vec3 view=normalize(cameraPosition-P);
  float s=litAt(P,n);
  float direct=s*max(0.,dot(n,sun));
  float hemi=.5+.5*n.y;
  vec3 ambient=mix(vec3(.384,.406,.45),vec3(.753,.825,.937),hemi);
  vec3 base=shade;
  float dist=length(cameraPosition-P);
  float ao=1.;
  #ifdef ROAD
    vec2 p=P.xz;
    vec3 coarse=texture2D(road,p/5.9).rgb;
    vec3 fine=texture2D(road,mat2(.55,.34,-.34,.55)*p).rgb;
    vec3 grit=texture2D(tile,fract(p*1.27)*.492+vec2(.004,.504)).rgb;
    vec3 mottled=texture2D(road,p*.074+vec2(.69,.31)).rgb;
    #ifdef CORNER
      vec2 v=p-roadLimits.xx;
      float insideEdge=length(min(v,vec2(0.)));
      float edge=min(insideEdge,min(p.x,p.y)-roadLimits.y);
      vec2 b=min(vec2(0.),p-roadLimits.zz);
      float tire=abs(abs(length(b)-roadLimits.z)-.77);
    #else
      float edge=min(abs(p.x-roadLimits.x),abs(p.x-roadLimits.y));
      float tire=abs(abs(p.x-roadLimits.z)-.735);
    #endif
    #ifdef DUAL
      tire=min(tire,abs(abs(p.x+roadLimits.z)-.735));
    #endif
    #ifdef EXPRESSWAY
      tire=abs(abs(mod(p.x+1.875,3.75)-1.875)-.771);
      float crossfall=clamp((-p.y-219.)/88.,0.,1.);
      edge=min(abs(p.x-8.58+crossfall*3.75),abs(p.x+6.28));
      vec2 laneUV=vec2((p.x+1.875)/3.75,p.y/13.7);
      vec3 paths=texture2D(wheelpaths,laneUV).rgb;
      float band=smoothstep(.17,.28,paths.g);
      base*=vec3(.765,.786,.797)+.777*paths+.08*band;
    #endif
    #ifdef YARD
      // Slab patches and previous tyre paths on the freight apron.
      vec3 patched=texture2D(patchMap,p/8.5).rgb;
      base*=mix(vec3(.74),patched*1.87+vec3(.57),.42+.38*mottled.g);
      tire=min(tire,abs(abs(p.x+1.93)-.79));
    #endif
    #ifdef HILL
      // The retaining walls terminate at the apron. Beyond the end
      // cap, use distance to the corner instead of an infinite line.
      edge=length(vec2(edge,min(0.,p.y+6.024)));
    #endif
    float wear=1.-smoothstep(.02,.44,edge);
    float track=1.-smoothstep(.037,.414,tire);
    base*=.72*coarse+.81*fine+.248*grit+.215*mottled-.135;
    base*=1.-.21*wear-.063*track;
    ao*=heroShadow(p)*fixedCar(p);
    ao*=.51+.49*smoothstep(.01,.28,edge);
    vec2 cells=fract(vec2((p.y+.4)/1.04,p.x/3.6));
    float line=1.-smoothstep(.0,.005+fwidth(cells.x),abs(cells.x-.5));
    base*=1.-.24*line*wear;
  #endif
  #ifdef DECK
    // Fine epoxy, dark wheel scuffs and pale rolls of repair coating.
    vec2 here=P.xz;
    vec3 resin=texture2D(image,here/6.73).rgb;
    vec3 concrete=texture2D(patchMap,mat2(.073,.089,-.089,.073)*here).rgb;
    float coarse=texture2D(road,here/1.48).r;
    float repaint=texture2D(image,here/18.).r;
    float edge=5.62-here.y;
    float paths=abs(abs(mod(here.x+1.421,2.842)-1.421)-.76);
    float track=1.-smoothstep(.013,.34,paths);
    float traffic=1.-smoothstep(2.72,4.72,abs(here.y+3.87));
    vec2 joint=abs(fract((here+vec2(1.421,1.261))/vec2(5.684,6.37))-.5);
    float seam=min(joint.x,joint.y);
    float line=1.-smoothstep(.00036,.00116+fwidth(seam),seam);
    base*=resin*(.86+.36*repaint+.31*coarse);
    base*=.746+.712*concrete;
    base*=1.-.078*traffic-.066*(1.-traffic)*track;
    base*=1.-.34*line*(1.-smoothstep(.003,.009,fwidth(seam)));
    base*=.83+.17*smoothstep(.03,.581,edge);
    float vignette=1.-smoothstep(.01,.24,length(max(abs(here-vec2(1.421,4.28))-.092,vec2(.0))));
    ao=heroShadow(here)*fixedCar(here)*(.47+.53*smoothstep(.0,.19,edge))*(1.-.62*vignette);
    float sheen=pow(1.-abs(view.y),4.);
    base+=vec3(.084,.103,.129)*sheen*(.82+.464*coarse);
  #endif
  #ifdef SECTIONFACE
    // A solid cut through the parapet and slab. No sky can show
    // between the contact patch and the edge of the measuring board.
    vec3 stone=texture2D(image,P.zy*.38).rgb;
    float fleck=texture2D(road,P.zy*1.68).g;
    float lower=1.-smoothstep(-.68,.021,P.y);
    float under=1.-smoothstep(-.21,-.16,P.y);
    base*=vec3(.56+.49*fleck)+.688*stone;
    base*=1.-.24*lower-.236*under;
    base*=1.-.654*(1.-smoothstep(.0,.013,abs(P.y+.18)));
  #endif
  #ifdef BACKDROP
    vec3 south=mix(vec3(.294,.342,.363),vec3(.504,.57,.613),smoothstep(-.27,3.69,P.y));
    gl_FragColor=vec4(south,1.);
    return;
  #endif
  #ifdef PARAPET
    float surface=texture2D(image,vec2(P.x+P.z,P.y)*vec2(.244,.27)).g;
    float wash=texture2D(road,vec2((P.x+P.z)*.77,P.y*.133)).r;
    float pool=1.-smoothstep(.01,.35,P.y);
    float drip=smoothstep(.345,.613,wash)*smoothstep(.31,.971,P.y);
    base*=.57+.75*surface+.098*wash;
    base*=1.-.31*drip-.175*pool;
    ao=.62+.38*smoothstep(.01,.14,P.y);
  #endif
  #ifdef CLIMB
    // Cut transverse grooves fade into the diffuse surface as soon
    // as a groove occupies less than a screen pixel.
    vec3 concrete=texture2D(image,P.xz*.272).rgb;
    float freq=P.z*14.3;
    float groove=1.-smoothstep(.032,.131+fwidth(freq)*.6,abs(fract(freq)-.5));
    float lowpass=1.-smoothstep(.123,.556,fwidth(freq));
    float zone=smoothstep(-.443,-.37,P.z);
    base=mix(base,concrete*(.71+.63*coarse+.45*fine)*(1.-.21*wear-.112*track),zone*.93);
    base*=1.-mix(.039,groove*.298,lowpass)*zone;
    direct*=1.-zone*.2*groove*lowpass;
  #endif
  #ifdef RAMPWALL
    float above=P.y-streetHeight(P.z);
    float weather=texture2D(road,vec2(P.z*.746,P.y*.085)).r;
    float panel=abs(fract(P.z/1.45)-.5);
    float seam=1.-smoothstep(.001,.004+fwidth(panel),panel);
    base*=texture2D(image,P.zy*.242).rgb;
    base*=.897+.27*weather-.316*seam;
    base*=1.-.164*(1.-smoothstep(.13,.18,above));
    float rains=texture2D(road,vec2(P.z*.416,P.y*.046)).g;
    base*=1.-smoothstep(.39,.68,rains)*.56*smoothstep(.48,1.5,above);
    ao=.51+.49*smoothstep(.039,.42,above);
  #endif
  #ifdef MARKING
    vec3 pat=texture2D(road,P.xz*.77).rgb;
    float k=texture2D(road,mat2(.26,1.76,-1.76,.26)*P.xz).r;
    float chip=smoothstep(.21,.29,pat.g+.35*(k-.27));
    base*=.57+.81*pat;
    base=mix(vec3(.287),base,.29+.71*chip);
    ao=heroShadow(P.xz)*fixedCar(P.xz);
  #endif
  #ifdef MAP
    vec4 detail=texture2D(image,tex);
    #ifdef WOODS
      // Tie the verge to the slope with world-space texture coordinates.
      // A rotated second sample avoids copying the same grove in rows.
      vec2 soil=mat2(.011,-.015,.015,.011)*P.xz;
      vec3 second=texture2D(image,soil*.73+vec2(.787,.236)).rgb;
      float grove=smoothstep(.275,.654,texture2D(image,soil*.487).g);
      detail.rgb=mix(texture2D(image,soil).rgb,second,.18+.641*grove);
    #endif
    #ifdef COVER
      float radial=length((tex-vec2(.25,.25))*4.);
      if(radial>.981)discard;
      base*=1.-.54*smoothstep(.92,.98,radial);
    #endif
    base*=detail.rgb;
    #ifdef LEAF
      float mask=detail.a;
      mask=min(mask,smoothstep(.013,.07,max(detail.g,detail.r)));
      if(mask<.36)discard;
      float lightness=clamp(dot(n,sun),-.85,1.);
      base=mix(base,vec3(dot(base,vec3(.213,.715,.072))),.244);
      ambient=vec3(.71,.77,.79);
      direct=(.4+.40*abs(lightness))*s+.255*max(.0,lightness);
      ao=.83+.17*smoothstep(.6,5.3,P.y);
    #endif
    #ifdef FACADE
      ambient=mix(vec3(.805,.857,.947),vec3(.923,.950,.973),smoothstep(.0,12.,P.y));
      direct*=.58;
    #endif
    #ifdef OFFICES
      vec3 r=reflect(-view,n);
      float f=pow(1.-abs(dot(view,n)),4.);
      float sky=smoothstep(.09,.62,r.y);
      vec3 sheen=mix(vec3(.329,.384,.387),vec3(.773,.88,.967),sky);
      float dust=texture2D(road,P.xy*.187+P.zy*.145).g;
      base=mix(base,sheen,clamp(.12+.155*f+.12*sky-.084*dust,0.,.56));
    #endif
    #ifdef CURB
      vec3 fleck=texture2D(road,P.xz*2.+P.y).rgb;
      base=mix(base,base*(fleck*2.05+.432),.19);
      ao=.55+.45*smoothstep(.015,.17,P.y);
    #endif
  #endif
  #ifdef IRON
    vec3 pat=texture2D(road,P.xz*2.32).rgb;
    base*=.78+.81*pat;
    ao=heroShadow(P.xz)*fixedCar(P.xz);
    vec3 r=reflect(-view,n);
    base+=max(.0,r.y)*vec3(.068,.086,.095);
  #endif
  #ifdef MESH
    vec2 cell=tex*vec2(23.,13.);
    vec2 grid=abs(fract(cell)-.5);
    vec2 thickness=max(fwidth(cell),vec2(.005));
    if(max(thickness.x,thickness.y)>.5)discard;
    if(min(grid.x,grid.y)>.025)discard;
  #endif
  #ifdef RAIL
    vec3 r=reflect(-view,n);
    vec3 wear=texture2D(road,(P.xz+P.yy)*2.72).rgb;
    base=base*(.786+.74*wear)+vec3(.04,.049,.065)*max(.0,r.y);
    ao=.72+.28*smoothstep(.7,1.52,P.y);
  #endif
  #ifdef TERRACE
    // Exterior slab with joints, damp margins and repaired concrete.
    // The edge falloff is local to each roof so it follows the parapet.
    vec2 center=abs(tex-.5);
    float border=.5-max(center.x,center.y);
    float edge=smoothstep(.009,.083,border);
    float stain=texture2D(image,P.xz/6.53).g;
    float rain=texture2D(road,P.xz*.215).r;
    float dust=texture2D(road,P.xz*1.402).g;
    vec2 cells=P.xz/(P.y>.5?vec2(1.49,1.53):vec2(.54,.392));
    vec2 uv=abs(fract(cells)-.5);
    vec2 width=max(fwidth(cells),vec2(.0004));
    vec2 lines=1.-smoothstep(vec2(.0),.012+width*.73,uv);
    float joint=max(lines.x,lines.y)*(1.-smoothstep(.119,.426,max(width.x,width.y)));
    base*=.117+.827*stain+.679*rain+.517*dust;
    base*=.93+hash(floor(cells+.5))*.128-.16*joint;
    base*=1.-(1.-edge)*(.144+.38*rain);
    ao*=.68+.32*smoothstep(.012,.054,border);
  #endif
  #ifdef ROOF
    vec2 grid=fract(P.xz/vec2(2.155,2.57));
    float seam=min(abs(grid.x-.5),abs(grid.y-.5));
    base*=.66+.31*texture2D(road,P.xz*.45).g+.12*smoothstep(.0,.013,seam);
  #endif
  #ifdef BASIC
    float dust=texture2D(road,(P.xy+P.zy)*.46).g;
    base*=.882+.37*dust;
    #ifdef HILL
      ao=.60+.4*smoothstep(.0,.37,P.y-streetHeight(P.z));
    #else
      ao=.60+.4*smoothstep(.0,.37,P.y);
    #endif
  #endif
  #ifdef HILL
    // Open air at the head of the drive, progressively less skylight
    // in the covered part and a diffuse pool under each ceiling fixture.
    float covered=1.-smoothstep(2.25,2.82,abs(P.x));
    float into=smoothstep(8.,18.,P.z)*covered;
    float lamp=1.-smoothstep(.0,.47,abs(fract((P.z-20.)/4.7)-.5));
    ambient*=mix(1.,.322+.227*lamp,into);
    direct*=1.-smoothstep(14.1,17.1,P.z)*covered;
  #endif
  vec3 col=base*(ambient+direct*vec3(.739,.634,.51))*ao;
  #ifdef ROAD
    float gloss=pow(max(0.,dot(reflect(-view,n),sun)),18.);
    col+=s*ao*vec3(.112,.109,.086)*gloss;
  #endif
  float aerial=1.-exp(-max(0.,dist-4.)*.007);
  col=mix(col,vec3(.736,.797,.859),aerial*.94);
  #ifdef COUNTRY
    // Let the far cutting and the lane surface disappear into haze
    // together. No vertical edge at the perspective camera's far plane.
    if(dist>92.)col=mix(col,distantHills(-view,vec3(.832,.874,.919)),smoothstep(92.,172.,dist));
  #endif
  col=col/(1.+.49*max(vec3(0.),col-.812));
  gl_FragColor=vec4(col,1.);
}`
export function outdoorsKit({maps,group,stage,uniforms}){
  const materials=new Map(),batches=new Map()
  const cars=[...stage.course.objects,...(stage.course.surroundings?.()||[])].filter(o=>o.car&&!o.moving)
  const surface={...uniforms,roadLimits:{value:new V(...(stage.course.outdoor.road||[2.4,-7.06,-1.66]))},car:{value:new T.Vector4(1000,1000,1,0)},
    bounds:{value:new T.Vector2(stage.course.car.width/2,stage.course.car.wb)},
    parked:{value:Array.from({length:12},(_,j)=>{
      const a=cars[j]
      return a?new T.Vector4(a.x,a.z,Math.cos(a.yaw),Math.sin(a.yaw)):new T.Vector4()
    })},count:{value:Math.min(12,cars.length)},
    road:{value:maps.asphalt},tile:{value:maps.paving},patchMap:{value:maps.patch},wheelpaths:{value:maps.lane},ridge:{value:maps.ridge}}
  function material(key,flags,image='asphalt'){
    const defs=Object.fromEntries(flags.split(' ').map(v=>[v,1]))
    if(stage.course.outdoor.grade&&!defs.ESTATE)defs.HILL=1
    if(stage.course.outdoor.expressway)defs.COUNTRY=1
    if(stage.traffic)defs.TRAFFIC=1
    const mat=new T.ShaderMaterial({name:key,vertexShader:vertex,fragmentShader:fragment,defines:defs,
      uniforms:{...surface,image:{value:maps[image]}},side:T.DoubleSide})
    materials.set(key,mat)
  }
  material('paving','MAP CURB','paving')
  material('cover','MAP COVER IRON','paving')
  material('iron','IRON')
  material('ironwork','RAIL')
  material('roof','ROOF')
  material('paint','MARKING')
  material('asphalt',stage.course.outdoor.expressway?'ROAD EXPRESSWAY':stage.course.outdoor.corner?'ROAD CORNER':stage.course.outdoor.yard?'ROAD YARD':stage.course.outdoor.longRoad?'ROAD DUAL':'ROAD')
  material('basic','BASIC')
  material('bough','BASIC')
  material('spray','MAP LEAF','spray')
  material('crown','MAP LEAF','spray')
  material('hedge','MAP LEAF','spray')
  material('bed','MAP','bed')
  for(const id of ['apt','estate','shop'])material(id,'MAP FACADE',id)
  function batch(key,z){
    // Divide a kilometre of highway into local sections for conservative
    // camera, mirror and shadow-map culling. Short sites keep one batch.
    if(stage.course.outdoor.expressway)key+=':'+Math.floor(z/88)
    if(!batches.has(key))batches.set(key,{position:[],normal:[],rgb:[],uv:[],index:[]})
    return batches.get(key)
  }
  function quad(key,a,b,c,d,color=0xffffff,uv=[0,0,1,1]){
    const g=batch(key,a[2]),base=g.position.length/3
    const rgb=tint(color)
    const n=new V().subVectors(new V(...b),new V(...a)).cross(new V(...c).sub(new V(...a))).normalize()
    for(const p of [a,b,c,d]){
      g.position.push(...p)
      g.normal.push(n.x,n.y,n.z)
      g.rgb.push(...rgb)
    }
    g.uv.push(uv[0],uv[1],uv[2],uv[1],uv[2],uv[3],uv[0],uv[3])
    g.index.push(base,base+1,base+2,base,base+2,base+3)
  }
  function floor(key,x,z,w,d,y,color,uv){
    quad(key,[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2],color,uv)
  }
  function box(key,x,y,z,w,h,d,color,uv){
    const pos=[x,y,z],size=[w/2,h/2,d/2]
    for(let i=0;i<3;i++)for(const dir of [1,-1]){
      const vertex=(u,v)=>pos.map((p,j)=>p+size[j]*(j===i?dir:j===(i+1)%3?u*dir:v))
      quad(key,vertex(-1,-1),vertex(1,-1),vertex(1,1),vertex(-1,1),color,uv)
    }
  }
  function rod(a,b,r,r2,color,n=7,key=null){
    const start=new V(...a),end=new V(...b),dir=end.clone().sub(start).normalize()
    const vx=new V(...dirs[Math.abs(dir.x)<.7?0:2]).cross(dir).normalize()
    const vy=dir.clone().cross(vx)
    const at=(p,d,i)=>{
      const t=i*Math.PI*2/n
      return p.clone().addScaledVector(vx,d*Math.cos(t)).addScaledVector(vy,d*Math.sin(t)).toArray()
    }
    for(let i=0;i<n;i++)quad(key||(a[1]>1.28&&b[1]>2.48&&r<.12?'bough':'basic'),at(start,r,i),at(start,r,i+1),at(end,r2,i+1),at(end,r2,i),color)
  }
  function finish(){
    for(const [id,g] of batches){
      const key=id.split(':',1)[0]
      const data=new T.BufferGeometry()
      for(const id of ['position','normal','rgb','uv'])data.setAttribute(id,new T.Float32BufferAttribute(g[id],id==='uv'?2:3))
      data.setIndex(g.index)
      const obj=new T.Mesh(data,materials.get(key))
      obj.name='Street_'+key
      if(key.startsWith('west'))(stage.sectionPanels??=[]).push(obj)
      if(key==='excavation'){stage.gradeCut=obj;obj.visible=false}
      if(key==='crown'){
        stage.crown=obj
        obj.visible=false
      }
      if(obj.material.defines.ESTATE)(stage.estate??=[]).push(obj)
      obj.userData.leaf=obj.material.defines.LEAF===1
      obj.userData.noShadow=['paint','asphalt','deck','bed','garden','terrace','cover','iron','crown','mesh','paddy','ridge','forest','rock'].includes(key)
      if(key.startsWith('slice')){
        obj.visible=false
        obj.userData.noShadow=true
        ;(stage.slices??=[]).push(obj)
      }
      ;(key.startsWith('shade')||key==='spray'||key==='bough'?stage.ceiling:group).add(obj)
    }
    const sky=new T.Mesh(new T.SphereGeometry(stage.course.outdoor.expressway?770:stage.course.outdoor.longRoad?242:113,24,16),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,defines:stage.course.outdoor.expressway?{DISTANT_RIDGE:1}:{},
      uniforms:{sky:{value:maps.sky},ridge:{value:maps.ridge}},
      vertexShader:'varying vec3 D;void main(){D=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}',
      fragmentShader:`uniform sampler2D sky;
        #ifdef DISTANT_RIDGE
        ${distanceSky}
        #endif
        varying vec3 D;void main(){
        vec3 p=normalize(D);
        vec2 coord=vec2(atan(p.x,-p.z)*.15915494+.5,asin(max(.019,p.y))*.31830989+.495);
        vec3 c=texture2D(sky,coord).rgb;
        vec3 atmosphere=mix(vec3(.832,.874,.919),c,smoothstep(.0,.48,p.y)*.89);
        #ifdef DISTANT_RIDGE
          atmosphere=distantHills(p,atmosphere);
        #endif
        gl_FragColor=vec4(atmosphere,1.);
      }`
    }))
    sky.frustumCulled=false;sky.renderOrder=-1;sky.userData.noShadow=true
    group.add(sky)
    return {update(f){
        if(f.model)surface.bounds.value.set(fleet[f.model].width/2,fleet[f.model].wb)
        surface.car.value.set(f.x,f.z,Math.cos(f.yaw),Math.sin(f.yaw))
        if(f.traffic){
          const offset=Math.min(cars.length,12-f.traffic.length)
          for(const [i,o] of f.traffic.entries())
            surface.parked.value[offset+i].set(o.x,o.z,Math.cos(o.yaw),Math.sin(o.yaw))
          surface.count.value=offset+f.traffic.length
        }
      },
      dispose(){for(const mat of materials.values())mat.dispose()}}
  }
  return {quad,box,floor,rod,finish,material}
}
