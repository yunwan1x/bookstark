import {textureImage} from './texture-image.js';
// Atlas tile, repeat width and height in metres, strength, and viewing distance.
const finishes={
  asphalt:[0,1.35,1.35,.74,37],
  pavers:[1,1.28,1.20,.66,32],
  granite:[2,2.24,2.24,.63,32],
  concrete:[3,1.68,1.68,.49,41],
  sign:[4,.42,.42,.29,10],
  brick:[5,1.12,.52,.65,34],
  trim:[6,.25,.25,.53,13,true],
  fabric:[7,.36,.36,.55,11,true,true],
  upholstery:[7,.45,.45,.47,12,true],
  paint:[6,.29,.29,.13,15,true],
  roadPaint:[0,.36,.40,.80,34],
  galvanized:[6,.38,.29,.59,20],
};
const finishNames=Object.keys(finishes);
export function citySurfaceType(material){
  return material.userData.pbrTile??finishNames[material.defines?.MZ_CITY_FINISH];
}
const aliases={stone:'granite',plaster:'concrete',stucco:'concrete',render:'concrete'};
const atlas={value:null},loaded={value:0};
export const citySurfaceUniforms={mzCityAtlas:atlas,mzCityAtlasReady:loaded};

export function loadCitySurfaces(T){
  if(atlas.value)return;
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=192;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#808080';ctx.fillRect(0,0,384,192);
  const texture=new T.CanvasTexture(canvas);texture.anisotropy=4;
  texture.name='沥青、铺装、外墙、反光膜、车材与衣料';atlas.value=texture;
  const image=textureImage();
  image.onload=()=>{ctx.drawImage(image,0,0,384,192);loaded.value=1;texture.needsUpdate=true;};
  image.src=new URL('./assets/city-surface-atlas.webp',import.meta.url).href;
}

export function cityFinish(material,name){
  material.defines={...material.defines,MZ_CITY_FINISH:finishNames.indexOf(name)};
  return material;
}

export function applyCityFinish(shader,material){
  const base=material.userData.pbrTile;
  const key=finishNames[material.defines?.MZ_CITY_FINISH];
  const rule=finishes[aliases[base]??base]??finishes[key];
  if(!rule)return;
  const [index,width,height,strength,range,local,fabric]=rule;
  Object.assign(shader.uniforms,citySurfaceUniforms);
  const coord=local?'cityObjectPosition':'districtSurfacePosition';
  if(local){
    const begin='#include <begin_vertex>';
    shader.vertexShader=`varying vec3 cityObjectPosition;
      ${fabric?'attribute float clothMask,clothWeave; varying vec2 cityCloth;':''}
    `+shader.vertexShader.replace(begin,begin+`
      cityObjectPosition=position;
      ${fabric?'cityCloth=vec2(clothMask,clothWeave);':''}`);
  }
  const left=(index%4/4).toFixed(3),bottom=(index<4?.5:0).toFixed(3);
  const color='#include <color_fragment>',roughness='#include <roughnessmap_fragment>';
  shader.fragmentShader=`uniform sampler2D mzCityAtlas;
    uniform float mzCityAtlasReady;
    ${local?'varying vec3 cityObjectPosition;':''}
    ${fabric?'varying vec2 cityCloth;':''}
  `+shader.fragmentShader.replace(color,color+`
    float cityGrain=0.;
    float cityDistance=distance(cameraPosition,districtSurfacePosition);
    if(mzCityAtlasReady>.5 && cityDistance<${range.toFixed(1)}){
      vec3 point=${coord};
      vec3 axis=abs(cross(dFdx(point),dFdy(point)));
      vec2 projected=axis.y>max(axis.x,axis.z)?point.xz:vec2(axis.x>axis.z?point.z:point.x,point.y);
      vec2 tile=projected/vec2(${width.toFixed(3)},${height.toFixed(3)});
      vec2 du=dFdx(tile),dv=dFdy(tile);
      float detail=(1.-smoothstep(.018,.17,max(length(du),length(dv))))*
        (1.-smoothstep(${(range*.43).toFixed(1)},${range.toFixed(1)},cityDistance));
      vec2 mirror=1.-abs(2.*fract(tile*.5)-1.);
      vec2 inside=vec2(.009)+mirror*.982;
      vec2 atlasUV=vec2(${left},${bottom})+inside*vec2(.25,.5);
      float texel=textureGrad(mzCityAtlas,atlasUV,du*vec2(.245,.491),dv*vec2(.245,.491)).r;
      ${fabric?`
      // The atlas carries fabric grain. Direction and spacing distinguish the weave at close range.
      float fabricType=cityCloth.y/max(.01,cityCloth.x);
      float rib=1.-smoothstep(.25,.79,abs(fabricType-2.));
      float denim=1.-smoothstep(.25,.79,abs(fabricType-3.));
      float shell=smoothstep(3.18,3.85,fabricType);
      vec2 pattern=projected*mix(vec2(125.,164.),vec2(69.,188.),rib);
      pattern.x+=pattern.y*.60*denim;
      vec2 thread=cos(6.2831853*pattern);
      vec2 threadDetail=1.-smoothstep(vec2(.19),vec2(.72),fwidth(pattern));
      float weave=thread.x*threadDetail.x*mix(.071,.18,rib)+
        thread.y*threadDetail.y*mix(.049,.016,rib+denim);
      float square=cos(projected.x*348.)*cos(projected.y*348.);
      weave=mix(weave,square*.10*min(threadDetail.x,threadDetail.y),shell);
      texel=mix(texel,.5,shell*.38)+weave;
      `:''}
      cityGrain=(texel-.5)*detail${fabric?'*smoothstep(.2,.80,cityCloth.x)':''};
      diffuseColor.rgb*=1.+cityGrain*${strength.toFixed(3)};
    }`).replace(roughness,roughness+`
    roughnessFactor=clamp(roughnessFactor+cityGrain*${(strength*.39).toFixed(3)},.05,1.);`);
}

// Both facade builders use this view ray. The front frame stays in place,
// the inner jamb and blind lie on successively deeper planes.
export const paneRelief=`
 vec3 paneInterior(vec3 glass,vec2 pane,vec3 viewDir,vec3 face,vec2 pixel,float habit){
   vec2 eye=vec2(dot(viewDir,vec3(face.z,0.,-face.x)),viewDir.y);
   vec2 ray=eye/max(.24,abs(dot(viewDir,face)));
   vec2 reveal=pane-ray*vec2(.057,.104);
   vec2 edge=min(reveal,1.-reveal);
   vec2 inside=smoothstep(-pixel,pixel,edge);
   float jamb=1.-inside.x*inside.y;
   vec2 back=pane-ray*vec2(.21,.34);
   float fold=sin(back.x*41.+habit*13.)*(1.-smoothstep(.017,.075,pixel.x));
   float blind=1.-smoothstep(.13+habit*.47-pixel.x,.15+habit*.47+pixel.x,back.x);
   vec3 curtain=vec3(.42,.389,.325)*(.77+fold*.146);
   vec3 inner=mix(glass*(.72+.28*smoothstep(.04,.67,back.y)),curtain,blind*step(.46,habit)*.75);
   vec3 lining=mix(vec3(.034,.041,.049),vec3(.205,.216,.226),smoothstep(.0,.53,1.-reveal.y));
   float rim=1.-smoothstep(.018,.05+pixel.x,min(min(pane.x,pane.y),min(1.-pane.x,1.-pane.y)));
   return mix(inner,lining,jamb)*(1.-rim*.36);
 }`;

// A narrow highlight and a darker return face on shared, instanced cabinets.
// Calculate distances in metres so a thin door gets the same bevel as a desk.
export function insetEdges(shader){
 shader.vertexShader='varying vec2 bevelST;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   bevelST=vec2(1.);
   #ifdef USE_INSTANCING
    vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec3 borders=(.5-abs(position))*dims;
    if(min(dims.x,dims.z)>.014&&dims.y>.023&&max(dims.x,dims.z)<2.8&&dims.y<2.65)
      bevelST=abs(normal.y)>.9?borders.xz:abs(normal.x)>.9?borders.zy:borders.xy;
   #endif`);
 shader.fragmentShader='varying vec2 bevelST;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float bdist=min(bevelST.x,bevelST.y),bw=max(fwidth(bdist)*.67,.001);
   float bevel=(1.-smoothstep(.002,.005+bw,bdist))*(1.-smoothstep(.005,.018,bw));
   float shadeLip=(1.-smoothstep(.002,.008+bw,abs(bdist-.008)))*(1.-smoothstep(.004,.016,bw));
   diffuseColor.rgb*=1.-.16*shadeLip;
   diffuseColor.rgb+=vec3(.12,.104,.089)*bevel;`);
}
