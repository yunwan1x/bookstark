import {citySurfaceUniforms} from '../rendering/city-surfaces.js';

const palettes={
  city:[.020,.063,.067,.076,.109,.089],
  park:[.028,.072,.053,.095,.124,.065],
  wetland:[.019,.062,.051,.075,.108,.061],
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const maxDepth=28;

function shoreBounds(rings){
  let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity;
  for(const ring of rings)for(const [x,z] of ring){
    left=Math.min(left,x);right=Math.max(right,x);
    near=Math.min(near,z);far=Math.max(far,z);
  }
  return [left-1,near-1,right+1,far+1];
}

function shoreField(T,rings,limit,[left,near,right,far]){
  const spanX=right-left,spanZ=far-near,step=Math.max(.49,Math.max(spanX,spanZ)/limit);
  const cols=Math.ceil(spanX/step),rows=Math.ceil(spanZ/step),dx=spanX/cols,dz=spanZ/rows;
  const field=new Float32Array(cols*rows).fill(maxDepth**2);
  for(const ring of rings)for(let i=1;i<ring.length;i++){
    const [ax,az]=ring[i-1],[bx,bz]=ring[i],sx=bx-ax,sz=bz-az,inv=1/(sx*sx+sz*sz||1);
    if(Math.max(ax,bx)+maxDepth<left||Math.min(ax,bx)-maxDepth>right||
      Math.max(az,bz)+maxDepth<near||Math.min(az,bz)-maxDepth>far)continue;
    const x0=clamp(Math.floor((Math.min(ax,bx)-maxDepth-left)/dx),0,cols-1);
    const x1=clamp(Math.ceil((Math.max(ax,bx)+maxDepth-left)/dx),0,cols-1);
    const z0=clamp(Math.floor((Math.min(az,bz)-maxDepth-near)/dz),0,rows-1);
    const z1=clamp(Math.ceil((Math.max(az,bz)+maxDepth-near)/dz),0,rows-1);
    for(let u=x0;u<=x1;u++)for(let v=z0;v<=z1;v++){
      const rx=left+(u+.5)*dx-ax,rz=near+(v+.5)*dz-az,f=clamp((rx*sx+rz*sz)*inv,0,1);
      const d=(rx-sx*f)**2+(rz-sz*f)**2,index=v*cols+u;
      if(d<field[index])field[index]=d;
    }
  }
  const canvas=document.createElement('canvas');
  canvas.width=cols;canvas.height=rows;
  const context=canvas.getContext('2d'),pixels=context.createImageData(cols,rows);
  for(let i=0;i<field.length;i++){
    const shade=Math.round(255*Math.sqrt(field[i])/maxDepth),p=i*4;
    pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=shade;pixels.data[p+3]=255;
  }
  context.putImageData(pixels,0,0);
  const texture=new T.CanvasTexture(canvas);texture.flipY=false;texture.generateMipmaps=false;
  texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  return {texture,window:[left,near,1/spanX,1/spanZ]};
}

const waterVertex=`
varying vec3 waterWorld;
void main(){
  waterWorld=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const waterFragment=`
uniform sampler2D shoreField,mirrorMap,mzCityAtlas;
uniform mat4 mirrorProjection;
uniform vec4 shoreWindow;
uniform vec3 bottom,shallows,sunDirection;
uniform float time,night,dusk,rain,mirrorWeight,shoreCrop,mzCityAtlasReady;
varying vec3 waterWorld;
vec2 rainRipple(vec2 uv,float time){
  vec2 cell=floor(uv);
  float id=fract(sin(dot(cell,vec2(127.1,311.7)))*43758.5453);
  vec2 centre=vec2(.2+.6*id,.23+.54*fract(id*13.73));
  vec2 delta=fract(uv)-centre;
  float age=fract(time*1.54+id),distance=length(delta);
  float ring=distance-age*.52;
  return delta*(sin(ring*57.)*exp(-105.*ring*ring)*(1.-age)*smoothstep(.0,.09,age)/max(.055,distance));
}
void main(){
  vec2 p=waterWorld.xz;
  vec3 view=normalize(cameraPosition-waterWorld);
  float distance=length(cameraPosition-waterWorld);
  vec2 bankUv=(p-shoreWindow.xy)*shoreWindow.zw;
  float bank=texture2D(shoreField,clamp(bankUv,0.,1.)).r*28.;
  vec2 bankMargin=min(bankUv,1.-bankUv);
  bank=mix(bank,28.,shoreCrop*(1.-smoothstep(0.,.022,min(bankMargin.x,bankMargin.y))));
  float shoal=exp(-bank*.21);
  float chop=1.-smoothstep(33.,430.,distance);
  float a=dot(p,vec2(.21,.32))-time*.86+sin(p.y*.018)*1.5;
  float b=dot(p,vec2(-.61,.26))+time*1.18;
  float c=dot(p,vec2(.44,-.93))-time*1.47;
  float d=dot(p,vec2(.29,1.76))+time*2.33;
  vec2 slope=vec2(.21,.32)*sin(a)*.115+vec2(-.61,.26)*sin(b)*.045+
    chop*(vec2(.44,-.93)*sin(c)*.035+vec2(.29,1.76)*sin(d)*.013);
  slope*=mix(1.,.54,shoal)*(1.-rain*.36);
  if(rain>.025&&chop>.07)slope+=rain*chop*(rainRipple(p*1.14,time)+rainRipple(p*.82+.48,time+.39))*.062;
  vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
  float incidence=max(.035,dot(normal,view));
  float fresnel=.022+.978*pow(1.-incidence,4.);
  vec3 ray=reflect(-view,normal);
  float skyHeight=clamp(ray.y,0.,1.);
  vec3 horizon=mix(vec3(.39,.57,.66),vec3(.63,.31,.15),dusk*.76);
  vec3 zenith=mix(vec3(.13,.32,.54),vec3(.16,.18,.31),dusk);
  vec3 sky=mix(horizon,zenith,sqrt(skyHeight));
  sky=mix(sky,vec3(.063,.091,.132),rain*.75);
  sky=mix(sky,mix(vec3(.032,.046,.075),vec3(.009,.020,.046),skyHeight),night*(1.-rain*.66));
  vec3 reflected=sky;
  if(mirrorWeight>.001){
    vec4 projected=mirrorProjection*vec4(waterWorld,1.);
    vec2 uv=projected.xy/max(projected.w,.0001)*.5+.5;
    uv+=vec2(slope.x,-slope.y)*mix(.19,.28,rain)*(.54+.46*chop);
    vec2 margin=min(uv,1.-uv);
    float coverage=smoothstep(.004,.062,min(margin.x,margin.y))*step(.001,projected.w);
    if(coverage>.002){
      vec2 blur=vec2(.007,.018)*rain+vec2(.0009,.0024)*chop;
      vec4 reflection=texture2D(mirrorMap,uv)*.67+
        (texture2D(mirrorMap,uv-blur)+texture2D(mirrorMap,uv+blur))*.165;
      reflected=mix(sky,reflection.rgb/max(.001,reflection.a),coverage*mirrorWeight*reflection.a);
    }
  }
  vec3 body=mix(bottom,shallows,shoal*.8);
  vec2 bed=mat2(.88,.47,-.47,.88)*p*.63+slope*.21;
  vec2 dx=dFdx(bed),dy=dFdy(bed);
  float siltDetail=shoal*smoothstep(.11,.63,incidence)*(1.-smoothstep(26.,104.,distance))*
    (1.-smoothstep(.028,.21,max(length(dx),length(dy))));
  if(mzCityAtlasReady>.5&&siltDetail>.015){
    vec2 pebbleUv=vec2(.5,.5)+(.034+.932*(1.-abs(2.*fract(bed*.5)-1.)))*vec2(.25,.5);
    float pebble=textureGrad(mzCityAtlas,pebbleUv,dx*vec2(.233,.466),dy*vec2(.233,.466)).r-.5;
    float sand=.5+.5*sin(p.x*.61+p.y*.38+sin(p.y*.25));
    body=mix(body,body*vec3(1.31,1.16,.70),siltDetail*.59*sand);
    body*=1.+pebble*siltDetail*.38;
  }
  body*=1.-night*.88;
  body+=vec3(.005,.011,.016)*rain;
  vec3 colour=mix(body,reflected,clamp(fresnel*1.03+.07,0.,.95));
  float line=shoal*exp(-abs(bank-2.3-.65*sin(a))*.85)*(1.-smoothstep(20.,126.,distance));
  colour+=line*vec3(.038,.050,.044)*(1.-night*.85);
  vec3 lightRay=normalize(mix(sunDirection,vec3(-.36,.24,.80),night*(1.-rain)));
  float glint=max(0.,dot(ray,lightRay));
  vec3 light=mix(vec3(1.,.91,.68),vec3(1.,.45,.15),dusk*.75);
  light=mix(light,vec3(.40,.56,.85),night);
  colour+=light*(pow(glint,mix(178.,88.,rain))*.47+pow(glint,31.)*.053)*(1.-rain*.89)*(1.-night*.64);
  gl_FragColor=vec4(colour,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function openWater(T,root,data,ringMesh,{level,name,palette='park',shoreDetail}){
  const time={value:0},night={value:0},rain={value:0},surfaces=[];
  const [r,g,b,R,G,B]=palettes[palette];
  const bodies=[[data.outer,data.islands??[]],...Object.values(data.ponds??{}).map(ring=>[ring,[]])];
  for(const [i,[outline,holes]] of bodies.entries()){
    const rings=[outline,...holes],bounds=shoreBounds(rings),detail=i===0&&shoreDetail;
    const field=shoreField(T,rings,detail?.resolution??(i?144:336),detail?.bounds??bounds);
    const geometry=ringMesh(T,outline,holes,()=>level);
    const uniforms={time,night,rain,dusk:{value:0},sunDirection:{value:new T.Vector3(-.61,.53,.48)},
      ...citySurfaceUniforms,shoreCrop:{value:detail?1:0},
      bottom:{value:new T.Vector3(r,g,b)},shallows:{value:new T.Vector3(R,G,B)},
      shoreField:{value:field.texture},shoreWindow:{value:new Float32Array(field.window)},
      mirrorMap:{value:null},mirrorProjection:{value:new T.Matrix4()},mirrorWeight:{value:0},
    };
    const water=new T.Mesh(geometry,new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:waterVertex,fragmentShader:waterFragment}));
    water.name=name;water.renderOrder=2;root.add(water);
    surfaces.push({water,outline,holes,bounds,level,uniforms});
  }
  const update=(t,dark,wet)=>{time.value=t;night.value=dark;rain.value=wet;};
  update.surfaces=surfaces;
  return update;
}
