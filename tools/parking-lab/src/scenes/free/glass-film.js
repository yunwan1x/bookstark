// Share one glass-local droplet field between each mirror and its inset.
// A sparse, jittered cell holds one lens. No render target or blur pass.
export const beadsGLSL=`
  vec3 waterHash(vec2 cell){
    vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.xxy+p.yzz)*p.zyx);
  }
  vec3 bead(vec2 at, float wet){
    vec3 h=waterHash(floor(at));
    vec2 delta=fract(at)-.5-(h.xy-.5)*.534;
    float r=.028+.134*h.z*h.z;
    vec2 b=delta*vec2(1.08,.91)/r;
    b.x+=b.y*(h.y-.5)*.23;
    b.x*=1.+.17*clamp(b.y,-1.,1.);
    b.y*=.94+.20*h.x;
    float fade=clamp(.36*fwidth(at.x)/r,.09,.72);
    float retain=fract(h.z*53.+h.x*5.);
    float mask=smoothstep(.021,.22,wet-1.12*retain)*(1.-smoothstep(1.-fade,1.+fade,length(b)));
    return vec3(b,mask);
  }
  float beadLight(vec2 b){
    vec2 d=b-vec2(-.31,.47);
    float glint=1.-smoothstep(.01,.145,dot(d,d));
    float crescent=smoothstep(.21,.76,-b.y)*(1.-smoothstep(.69,.96,length(b)));
    return .89*glint+.43*crescent;
  }`
export const mirrorRainGLSL=beadsGLSL+`
  uniform float mirrorWet,mirrorSide;
  vec3 mirrorSample(sampler2D picture,vec2 p){
    vec3 base=texture2D(picture,p).rgb;
    if(mirrorWet<.024||mirrorSide==0.)return base;
    vec3 drop=bead(p*vec2(22.,13.)+vec2(mirrorSide*50.,.33),mirrorWet);
    if(drop.z>0.){
      vec2 sampleUV=clamp(p-drop.xy*vec2(.015,.025),vec2(.001),vec2(.999));
      vec3 bent=texture2D(picture,sampleUV).rgb;
      float shine=beadLight(drop.xy);
      float edge=smoothstep(.57,.95,length(drop.xy));
      vec3 lens=bent*(.97-.42*edge)+shine*(.079+.94*min(vec3(1.),bent+base));
      base=mix(base,lens,.86*drop.z);
    }
    return base;
  }`

// Drop coordinates follow the moving pane. Dew grows from seals inwards;
// the defroster clears two spreading fans from the dashboard vents.
export const laminateGLSL=beadsGLSL+`
  uniform vec4 cabinAir;
  void mist(inout vec3 rgb,inout float opacity,vec2 uv,float light,bool front){
    if(cabinAir.x<.014)return;
    vec2 loc=uv*2.-1.;
    vec2 q=uv*vec2(14.,7.);
    vec2 i=floor(q);
    vec2 t=smoothstep(vec2(0.),vec2(1.),fract(q));
    float cloud=mix(mix(waterHash(i).x,waterHash(i+vec2(1.,0.)).x,t.x),
      mix(waterHash(i+vec2(0.,1.)).x,waterHash(i+vec2(1.,1.)).x,t.x),t.y);
    float rim=max(abs(loc.x),abs(loc.y)*.89);
    float fan=front?length(vec2(abs(loc.x)-.39,uv.y*.92)):length(vec2(uv.x,.7*uv.y));
    float warm=cabinAir.y*(front?1.06:.65);
    float clear=smoothstep(warm-.38,warm+.18,fan);
    float edge=smoothstep(.74-cabinAir.x*.57,1.13, rim+.14*cloud);
    float density=cabinAir.x*(.065+.66*edge)*(.68+.49*cloud)*clear*(1.-opacity);
    vec3 haze=vec3(.60,.707,.77)*(.016+.79*light);
    rgb=(rgb*opacity*(1.-density)+haze*density)/max(.001,opacity+(1.-opacity)*density);
    opacity+=(1.-opacity)*density;
  }
  void sideRain(inout vec3 rgb,inout float opacity,vec2 uv,float exposure){
    if(cabinAir.z<.024)return;
    vec2 loc=uv*vec2(64.,28.);
    vec3 film=bead(loc,cabinAir.z);
    vec2 trail=loc+vec2(3.,cabinAir.w*8.);
    vec3 rolling=bead(trail*vec2(1.27,.72),cabinAir.z*.34);
    if(rolling.z>film.z)film=rolling;
    float shine=beadLight(film.xy);
    vec3 water=vec3(.67,.81,.91)*(.014+shine*(.10+exposure));
    float a=film.z*(.27+.4*shine);
    rgb=(rgb*opacity*(1.-a)+water*a)/max(.001,opacity+(1.-opacity)*a);
    opacity+=(1.-opacity)*a;
  }`
