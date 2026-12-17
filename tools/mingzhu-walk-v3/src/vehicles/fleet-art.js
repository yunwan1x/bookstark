import {roadProfile} from './road-fleet.js';
import {campaigns,paintAtlas,atlasCols,atlasRows} from './fleet-studio.js';
export {campaigns,atlasCols,atlasRows};
export {roadProfile,dutyFor,districtRole,propulsion,fitGear,personalCars,forms,roofs,titles,trailers} from './road-fleet.js';
import {city} from '../core/city-kit.js';
import {textureImage} from '../rendering/texture-image.js';
// Identity belongs to a plate (or bus service), never to a recycled draw slot.
let salt=(Math.random()*4294967296)>>>0;
try{
  const key='mz-fleet-print-v1',stored=localStorage.getItem(key);
  if(stored===null)localStorage.setItem(key,String(salt));else salt=Number(stored)>>>0;
}catch{}
export {salt as fleetSeed};
function identity(id){
  let h=2166136261^salt;
  for(const ch of String(id))h=Math.imul(h^ch.charCodeAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
}
// Reserve campaigns only for the persistent roster, in simulation order.
// Parking/LOD reuse must not change the allocation or consume another slot.
const assigned=new Map(),usage=campaigns.map(()=>0);
const pick=h=>Math.floor(h/65536)%campaigns.length;
export const campaign=id=>assigned.get(id)??pick(identity(id));
export function reserveCampaign(profile){
  const {plate,style,form}=profile;
  if(style[0]!==0||assigned.has(plate))return;
  const first=pick(identity(plate));
  const preferred=form==='chill'?[8,12,34,35,36,37,38]:
    profile.trailer?[24,25,26,27,28,29,30,31]:form==='parcel'?[5,24,25,26,27,28,29,30,31]:null;
  let tile=first,best=Infinity;
  for(let j=0;j<campaigns.length;j++){
    const candidate=(first+j*13)%campaigns.length;
    const score=usage[candidate]*4+(preferred&&!preferred.includes(candidate)?8:candidate>=8&&candidate<24?0:1);
    if(score<best){best=score;tile=candidate}
  }
  assigned.set(plate,tile);usage[tile]++;
}
const palette=[
  [[.99,.21,.02],[.98,.63,.05]],[[.01,.23,.17],[.13,.58,.26]],
  [[.26,.071,.02],[.73,.41,.17]],[[.24,.022,.70],[.51,.84,.012]],
  [[.68,.01,.018],[1,.51,.11]],[[.008,.079,.72],[.06,.62,.95]],
  [[.70,.035,.20],[.94,.39,.49]],[[.007,.23,.53],[.005,.66,.72]],
];
for(const [,,,second,spot] of campaigns.slice(palette.length)){
  palette.push([second,spot].map(hex=>hex.match(/../g).map(v=>(parseInt(v,16)/255)**2.2)));
}
export function livery(id){
  const h=identity(id),tile=campaign(id),ink=[...palette[tile],[.026,.054,.082],[.87,.82,.65]][h>>>3&3];
  const layout=city.wrap(h),anchor=((h>>>10)%3-1)*.88;
  const scale=(h&4096?.96:.83)*(h&8192?-1:1);
  return {params:[tile,layout,anchor,scale],ink};
}
// The substrate follows the body's longitudinal station, including the
// moving door leaves in their *closed* coordinate system. Typography is
// projected separately on each side so the opposite side stays readable.
export const printShader=`
uniform vec3 mzPattern;
#ifdef MZ_COATING
  uniform sampler2D mzLettering;
#endif
float racingEdge(float a){
  float aa=clamp(.7*fwidth(a),.002,.08);
  return smoothstep(-aa,aa,a);
}
vec3 bodyGraphics(vec3 p,float q,float y,vec3 paint){
  float style=mzPattern.x,h=mzPattern.y;
  vec3 white=vec3(.89,.95,.97),black=vec3(.009,.014,.027);
  vec3 a=h<.5?vec3(.01,.64,.68):h<1.5?vec3(.92,.11,.028):h<2.5?vec3(.065,.24,.89):
    h<3.5?vec3(.36,.055,.69):h<4.5?vec3(.94,.49,.026):vec3(.29,.73,.04);
  vec3 b=h<.5?vec3(.24,.021,.5):h<1.5?vec3(.47,.017,.057):h<2.5?vec3(.012,.039,.153):
    h<3.5?vec3(.07,.63,.8):h<4.5?vec3(.77,.098,.01):vec3(.006,.16,.115);
  float curve=y-.62*q*q+.11*q;
  vec3 primary=mzPattern.z>.5?paint:mix(paint,a,.68);
  if(style<1.5){
    // Hefei green/silver with a rising tail flourish and a fine waist chequer.
    vec3 green=mix(vec3(.018,.26,.135),vec3(.205,.74,.222),.17*h);
    float lift=.11+.53*q*q-.19*q;
    vec3 c=mix(.77*white,green,racingEdge(y-lift));
    c=mix(c,white,racingEdge(.056-abs(y-lift-.116))*racingEdge(-q-.13));
    vec2 cell=vec2(p.z,p.y)*11.;
    float grid=mod(floor(cell.x)+floor(cell.y),2.);
    float fade=1.-smoothstep(.19,.84,fwidth(cell.x)+fwidth(cell.y));
    return mix(c,white,step(.5,grid)*fade*.68*racingEdge(.089-abs(p.y-.75))*racingEdge(.56-abs(q)));
  }
  if(style>6.5){
    vec3 band=style<7.5?vec3(.008,.255,.46):vec3(1.,.39,.014);
    float chevrons=sin(22.*(p.z+.7*p.y));
    vec3 hi=mix(band,style<7.5?white:black,racingEdge(chevrons)*racingEdge(-q-.27));
    return mix(white,hi,racingEdge(.155-abs(y-.44)));
  }
  if(style<2.5){
    vec3 c=mix(a,b,smoothstep(-.84,.78,q+(y-.6)*.46));
    return mix(c,white,.89*racingEdge(.018-abs(curve-.16)));
  }
  if(style<3.5){
    float v=q+.38*y+.26;
    vec3 c=mix(black,primary,racingEdge(v));
    c=mix(c,b,racingEdge(.085-abs(v+.163)));
    return mix(c,white,racingEdge(.018-abs(v-.064)));
  }
  if(style<4.5){
    vec3 c=mix(black,primary,racingEdge(curve-.18));
    return mix(c,white,racingEdge(.025-abs(curve-.26)));
  }
  if(style<5.5){
    float x=abs(p.x);
    vec3 stripe=mix(black,white,racingEdge(.027-abs(x-.317)));
    float mask=max(racingEdge(.145-abs(x-.20)),racingEdge(.07-abs(y-.21))*racingEdge(x-.55));
    return mix(primary,stripe,mask);
  }
  float d=q+.37*y;
  vec3 c=mix(b,a,racingEdge(d-.08));
  c=mix(c,black,racingEdge(.27-abs(d+.18)));
  c=mix(c,primary,racingEdge(y-.59+q*.51));
  return mix(c,white,racingEdge(.024-abs(d-.29))*racingEdge(.72-y-.52*q));
}
vec3 streetWrap(sampler2D atlas, vec3 p, vec4 params, vec3 ink, vec4 shape,vec3 paint){
  float q=p.z/shape.x;
  float y=(p.y-shape.y)/shape.z;
  if(mzPattern.x>.5)return bodyGraphics(p,q,y,paint);
  bool semi=shape.w>2.5,cargo=shape.w>1.5,coach=shape.w>.5&&!cargo;
  float u=-sign(p.x)*q;
  float k=params.w<0.?-q:q;
  float mode=params.y;
  // Six continuous sweeps. Freeze the pattern at the ends so the two
  // sides join at the nose and tail, including the radiused returns.
  float sweep=.16+.17*sin(k*3.85+.25);
  if(mode<.5)sweep=.23+.13*sin(k*6.+.82);
  else if(mode<1.5)sweep=.06+.47*pow(abs(k+.12),2.);
  else if(mode<2.5)sweep=.05+.43*abs(k-.27);
  else if(mode<3.5)sweep=.32-.22*k+.085*sin(5.*k);
  else if(mode<4.5)sweep=.1+.5*smoothstep(-.5,.92,k);
  float band=y-sweep;
  float aa=clamp(fwidth(band),.004,.12);
  float brand=params.x;
  vec2 grid=vec2(${atlasCols}.,${atlasRows}.);
  vec2 tile=vec2(mod(brand,grid.x),grid.y-1.-floor(brand/grid.x));
  vec2 cell=1./grid;
  vec3 base=textureLod(atlas,(tile+vec2(.058,.874))*cell,2.).rgb;
  vec3 accent=textureLod(atlas,(tile+vec2(.91,.072))*cell,3.).rgb;
  vec3 deep=mix(base*.54,ink,.64);
  if(cargo)deep=mix(deep,base,.42);
  vec3 bright=mix(vec3(1.,.96,.81),ink,.28);
  vec3 bg=mix(deep,base,smoothstep(-aa,aa,band));
  bg=mix(bg,bright,.86*(1.-smoothstep(.015,.015+aa,abs(band-.061))));
  bg=mix(bg,mix(ink,base,.28),.82*(1.-smoothstep(-aa,aa,band+.12)));
  if(cargo&&!semi&&p.z>1.27){
    // The truck cab picks up the contrast colour in two swept blades
    // from the lower front valance to the trailing edge of the door.
    float slash=p.y+.43*p.z-2.13+.036*mode;
    vec3 rim=mix(base,accent,.72);
    bg=mix(bg,rim,racingEdge(.145-abs(slash)));
    bg=mix(bg,bright,racingEdge(.022-abs(slash-.19)));
    bg=mix(bg,mix(ink,base,.28),racingEdge(.036-abs(slash+.267)));
  }
  if(coach){
    // Larger interlocking colour fields carry the campaign over both wheel arches.
    float f=y-.22-.19*cos(q*4.86)-.15*sin(k*7.5);
    vec3 low=mix(accent,ink,.31);
    bg=mix(bg,mix(low,base,.32),.86*(1.-racingEdge(f)));
    bg=mix(bg,bright,.71*(1.-racingEdge(abs(f+.066)-.015)));
    bg=mix(bg,low,.38*smoothstep(.42,1.13,abs(q))*racingEdge(.135-abs(f-.28)));
    #ifdef MZ_COATING
      float side=p.x>0.?1.:-1.;
      // Letter strokes only. No backing rectangle. Keep the tagline above
      // the axle and out of the front door cutout.
      vec2 st=vec2((p.z+shape.x*.565)/(shape.x*.555)*-side,(y-.772)/.345)+.5;
      if(abs(st.x-.5)<.5&&abs(st.y-.5)<.5){
        vec2 uv=(tile+clamp(st,vec2(.01,.04),vec2(.99,.96)))*cell;
        float letters=texture2D(mzLettering,uv).a;
        vec3 type=dot(base,vec3(.24,.65,.11))>.46?vec3(.114,.036,.093):vec3(1.,.956,.854);
        bg=mix(bg,type,letters);
      }
    #endif
  }
  bg*=.89+.11*smoothstep(-.2,.7,y);
  float w=coach?.56:.97;
  vec2 uv=vec2(.5+(u-params.z*.041)/(w*abs(params.w)),y);
  float show=1.-smoothstep(.8,1.18,y);
  if(semi){
    // Keep brand lettering at its natural aspect on long trailers.
    float pos=-sign(p.x)*(p.z-.43)/6.32;
    float flare=smoothstep(.403,.99,abs(pos));
    uv.x=clamp(.5+pos,.023,.977);
    uv.y=y+flare*(1.-y)*(.027+.119*sin(pos*3.3));
    if(q<-.995){uv.x=.5-p.x/2.55;uv.y=(y-.5)*1.51+.5;}
    else if(q>.995||p.y>3.956||p.y<1.325)return bg;
  }else if(cargo){
    // Cargo van: the whole box, including its ribs and rear doors.
    uv.x=.5-sign(p.x)*(p.z+1.03)/4.29;
    show=1.-smoothstep(1.16,1.38,p.z);
    if(p.z < -3.21){uv.x=.5-p.x/2.13;uv.y=(y-.5)*1.47+.5;}
    else if(p.z>1.159||p.y>3.045)return bg;
  }else if(coach&&q<-.996){
    uv.x=.5-p.x/1.96;
  }
  // Limit the final mip footprint at grazing angles. A gutter alone
  // cannot prevent reads from adjacent brands on the smallest mips.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  float footprint=clamp(max(length(dx),length(dy)),.016,.076);
  vec2 t=(tile+clamp(uv,vec2(footprint),vec2(1.-footprint)))*cell;
  vec3 art=textureGrad(atlas,t,clamp(dx,-.055,.055)*cell,clamp(dy,-.055,.055)*cell).rgb;
  float edge=min(uv.x,1.-uv.x);
  if(semi&&q>=-.995){
    // Continue the edge colours into swept stripes at either end of the box.
    float edgeY=y-.06-.34*pow(abs(q),2.4);
    float trim=smoothstep(.48,.79,abs(q));
    art=mix(art,bright,.82*trim*racingEdge(.017-abs(edgeY)));
    art=mix(art,deep,.63*trim*racingEdge(.054-abs(edgeY+.09)));
    return art;
  }
  if(cargo&&p.z>=-3.21) return mix(bg,art,show);
  float feather=smoothstep(-.012,.042,edge)*smoothstep(-.07,.08,uv.y)*(1.-smoothstep(.94,1.05,uv.y));
  if(!cargo){
    // Fade into the surrounding paint along a shallow diagonal.
    feather*=1.-smoothstep(.43,.535,abs(uv.x-.5)+(uv.y-.5)*.076);
  }
  return mix(bg,art,show*feather);
}
`;

const lettering={value:null};
export const printMap={value:null},printReady={value:0};

export function loadPrints(T){
  if(printMap.value)return;
  const letters=document.createElement('canvas');
  letters.width=atlasCols*320;letters.height=atlasRows*32;
  const canvas=document.createElement('canvas'),image=textureImage();
  const w=matchMedia('(pointer:coarse)').matches?256:336;
  canvas.width=atlasCols*w;canvas.height=atlasRows*w/2;
  paintAtlas(canvas,letters);
  lettering.value=new T.CanvasTexture(letters);lettering.value.anisotropy=4;
  const tex=printMap.value=new T.CanvasTexture(canvas);
  tex.name='车身彩绘 · 共用图集';tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  image.onload=()=>{
    paintAtlas(canvas,letters,image);
    tex.needsUpdate=true;printReady.value=1;
  };
  image.src=new URL('./assets/fleet-brands.webp',import.meta.url).href;
}
const dims={
  bus:[5.979,.44,1.034,1],shuttle:[4.34,.56,.805,1],truck:[3.22,.94,2.106,2],
  sedan:[2.235,.265,.665,0],hatch:[2.13,.26,.63,0],suv:[2.275,.32,.79,0],sport:[2.264,.21,.59,0],
};
const wheelWells={sedan:[1.35,-1.32,.34],suv:[1.38,-1.36,.38],sport:[1.36,-1.30,.34]};
export function markPaint(material,plate,model,spec=roadProfile(plate,model)){
  // Preserve uniform objects when an existing draw slot changes occupants.
  const {params,ink}=livery(plate);
  (material.printParams??={}).value=params;(material.printInk??={}).value=ink;
  (material.fleetPrint??={}).value=spec.wrapped?(material.userData?.restSpace??[1,0,0]):[0,0,0];
  (material.wheelWells??={}).value=wheelWells[model]??wheelWells.sedan;
  (material.paintPattern??={}).value=spec.style;
  (material.wrapShape??={}).value=dims[model]??dims.sedan;
}
const bindings=new WeakMap();
function bindCoat(part,mode,source,uniforms){
  // Mode 1: explicitly marked coachwork. Mode 2: painted shell only.
  // Mode 3: old merged proxies with the original paint in vertex colors.
  const original=part.material,mat=part.material=original.clone();
  mat.defines={...original.defines,MZ_COATING:mode};
  if(uniforms.mzRoofColor)mat.defines.MZ_ROOF=1;
  mat.onBeforeCompile=(shader,renderer)=>{
    original.onBeforeCompile(shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    shader.uniforms.mzOriginal={value:source};
    const begin='#include <begin_vertex>',color='#include <color_fragment>';
    shader.vertexShader=`
      varying vec4 mzCoat;
      uniform vec3 mzOriginal;
      #if MZ_COATING == 1
        attribute vec4 coat;
      #endif
    `+shader.vertexShader.replace(begin,begin+`
      #if MZ_COATING == 1
        mzCoat=coat;
      #elif MZ_COATING == 2
        mzCoat=vec4(position,1.);
      #else
        mzCoat=vec4(position,1.-step(.002,distance(mzOriginal,color.rgb)));
      #endif
    `);
    shader.fragmentShader=`
      varying vec4 mzCoat;
      uniform sampler2D mzPrintMap;
      uniform vec3 mzPrintInk;
      uniform vec4 mzPrintParams,mzWrapShape;
      uniform float mzPrintReady;
      #ifdef MZ_ROOF
        uniform vec3 mzRoofColor;
      #endif
    `+printShader+shader.fragmentShader.replace(color,color+`
      #ifdef MZ_ROOF
        if(mzCoat.w>.01)diffuseColor.rgb=mzRoofColor;
      #endif
      if((mzPattern.x>.5||mzPrintReady>.5||mzPrintParams.x>=8.)&&mzCoat.w>.01){
        diffuseColor.rgb=streetWrap(mzPrintMap,mzCoat.xyz,mzPrintParams,mzPrintInk,mzWrapShape,diffuseColor.rgb)*mzCoat.w;
      }
    `);
  };
}
export function fleetPrint(T,root,model,id,opts={}){
  const spec=opts.profile??roadProfile(id,model,opts),data=root.userData;
  data.profile=spec;data.campaign=campaign(id);data.wrapped=spec.wrapped;
  data.wrapName=spec.wrapped?(spec.style[0]?spec.scheme:campaigns[data.campaign][0]):null;
  if(!spec.wrapped)return;
  loadPrints(T);
  const {params,ink}=livery(id);
  let set=bindings.get(root);
  if(!set){
    const tint=data.paintCode==null?null:new T.Color(data.paintCode);
    set={mzLettering:lettering,mzPattern:{value:spec.style},mzPrintMap:printMap,mzPrintReady:printReady,mzPrintParams:{value:params},
      mzPrintInk:{value:ink},mzWrapShape:{value:dims[spec.model]}};
    if(opts.paint)set.mzRoofColor={value:opts.paint};
    bindings.set(root,set);
    root.traverse(obj=>{
      if(!obj.isMesh||!obj.geometry.attributes.color||!obj.material.vertexColors)return;
      if(obj.geometry.attributes.coat)bindCoat(obj,1,tint,obj.userData.trailerPaint?
        {...set,mzWrapShape:{value:[spec.trailer/2,1.32,2.64,3]}}:set);
      else if(tint&&obj.material.color.equals(tint))bindCoat(obj,2,tint,set);
      else if(tint&&(obj.name==='远景车体'||(model==='utility'&&obj===root.children[0])))bindCoat(obj,3,tint,set);
    });
  }
  set.mzPattern.value=spec.style;set.mzPrintParams.value=params;set.mzPrintInk.value=ink;
}
