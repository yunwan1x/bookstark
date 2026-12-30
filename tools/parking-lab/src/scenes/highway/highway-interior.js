// The four data tiles describe the relief of moulded grain, pillar felt,
// brushed trim and perforated grille. They are intentionally sampled without
// sRGB decoding. Polished surfaces reflect the actual window openings.
export const highwayInterior=`
uniform vec3 size,sunDirLocal;
uniform float outdoorEnv,keyLevel,ambientLevel;
#ifdef STREET_SUN
  varying vec3 streetPoint;
#endif
uniform vec3 cabinLight;
uniform vec4 sideBodies[2];
uniform vec4 postProfile[9];
uniform float reveal;
uniform sampler2D leatherMap;
uniform sampler2D finishMap;
uniform bool hasInlays,twoTone;
centroid varying vec3 albedo,vNorm;
varying vec3 local,eye;
varying float kind,along;
float band(float x,float a,float b,float penumbra) {
  return smoothstep(a-penumbra,a+penumbra,x)*(1.-smoothstep(b-penumbra,b+penumbra,x));
}
vec4 profile(float f){
  float a=8.*clamp(f,0.,1.);
  int i=min(int(a),7);
  return mix(postProfile[i],postProfile[i+1],a-float(i));
}
float glassZ(vec4 section,float x){
  float u=min(1.12,abs(x)/section.x);
  return section.y-section.z*(1.-u*u)*(1.+.467*u*u);
}
float widthAt(float y){return size.x*(.45-.08*(y/size.y-.61)/.35);}
float opening(vec3 p,vec3 d,float blur){
  // Intersect the raked front glass and both tapered side glasses, in metres.
  float W=size.x,H=size.y,L=size.z;
  // Start at the inclined chord, then correct for the actual swept glass
  // at the intersection. The same bow and pillar data drives the mesh.
  float base=.61*H,rise=.336*H;
  float low=glassZ(postProfile[0],p.x);
  float slope=(glassZ(postProfile[8],p.x)-low)/rise;
  float rate=max(.001,slope*d.y-d.z);
  float t=(p.z-low-slope*(p.y-base))/rate;
  vec3 q=p+d*t;
  vec4 rail=profile((q.y-base)/rise);
  t+=(q.z-glassZ(rail,q.x))/rate;
  q=p+d*t;
  float r=clamp((q.y-base)/rise,0.,1.);
  rail=profile(r);
  float lip=rail.x-reveal-.058*pow(max(0.,1.-r/.155),2.18)
      -.038*pow(max(0.,1.-(1.-r)/.107),2.2);
  float a=band(q.y,base,H*.946,blur)*band(q.x,-lip,lip,blur)*step(0.,t);
  float s=d.x<0.?-1.:1.;
  float u=(widthAt(p.y)-s*p.x)/max(.001,abs(d.x)+(.08/.35)*W/H*d.y);
  q=p+d*u;
  float v=clamp((q.y-base)/rise,0.,1.);
  vec4 edge=profile(v);
  float sail=edge.y+edge.w+.167*pow(max(0.,1.-v/.29),1.71);
  float side=band(q.z,sail,.046*L-.055,blur)
      +band(q.z,.046*L+.047,.235*L-.022,blur);
  side*=band(q.y,H*.62,H*.946,blur)*step(0.,u);
  // The closest surface must be the one crossed. A ray may graze a pillar.
  float roof=0.;
  if(twoTone&&d.y>.003){
    float f=(H*.946+.049-p.y)/d.y;
    vec3 t=p+d*f;
    roof=.48*band(t.x,-.495,.495,blur)*step(0.,f)*
      (band(t.z,.044*L+.06,.119*L-.06,blur)+band(t.z,.127*L+.06,.204*L-.06,blur));
  }
  return clamp(max(max(a,side),roof),0.,1.);
}
// The nearest high-sided vehicle on each side can intercept a ray to
// the sun or a bright part of the sky. Work in metres in the cabin frame.
// Each entry stores the visible side plane, centre Z, top and half length.
float blocked(vec3 p,vec3 d,float softness){
  vec4 b=d.x<0.?sideBodies[0]:sideBodies[1];
  if(b.w<=0.||abs(d.x)<.025)return 0.;
  float t=(b.x-p.x)/d.x;
  if(t<=0.)return 0.;
  vec3 q=p+t*d;
  return band(q.z,b.y-b.w,b.y+b.w,softness)*band(q.y,.47,b.z,softness);
}
float sideShade(vec3 p,vec4 b){
  if(b.w<=0.)return 0.;
  float reach=abs(p.x-b.x);
  float edge=abs(b.y-p.z)-b.w;
  return (1.-smoothstep(-1.,3.,edge))*(1.-smoothstep(.91,5.29,reach))
    *smoothstep(.08,2.63,b.z-p.y);
}
float sampleRelief(vec2 st,vec2 cell,vec2 dx,vec2 dy){
  return textureGrad(leatherMap,cell*.5+.006+.488*fract(st),dx*.488,dy*.488).r;
}
void main(){
  vec3 V=normalize(eye),dx=dFdx(local),dy=dFdy(local);
  vec3 N=normalize(length(vNorm)>.01?vNorm:cross(dx,dy));
  if(dot(N,V)<0.)N=-N;
  vec3 pos=local/size;
  float k=floor(kind+.5);
  bool chrome=k==2.,felt=k==3.,holes=k==4.,thread=k==6.||k==7.||k==11.;
  float strandCoord=k==6.?along:k==11.?local.y+.54*local.z:local.z;
  vec2 cell=chrome?vec2(0.,0.):felt?vec2(1.):holes?vec2(1.,0.):vec2(0.,1.);
  vec3 axis=abs(N);
  vec3 U=axis.x>max(axis.y,axis.z)?vec3(0.,0.,1.):vec3(1.,0.,0.);
  vec3 W=axis.y>max(axis.x,axis.z)?vec3(0.,0.,1.):vec3(0.,1.,0.);
  float period=holes?.114:felt?.20:chrome?.223:twoTone&&k==0.?.147:.263;
  vec2 st=vec2(dot(local,U),dot(local,W))/period;
  vec2 ds=vec2(dot(dx,U),dot(dx,W))/period;
  vec2 dt=vec2(dot(dy,U),dot(dy,W))/period;
  float surface=sampleRelief(st,cell,ds,dt);
  float grain=clamp(surface-(holes?.256:chrome?.422:felt?.265:.233),-.19,.22);
  float pixel=max(length(dx),length(dy));
  // Adapt the bump footprint to the visible grain instead of sharpening
  // individual texels on receding panels.
  float e=clamp(.61*pixel/period,.002,.008);
  vec2 gradient=vec2(sampleRelief(st+vec2(e,0.),cell,ds,dt),
                     sampleRelief(st+vec2(0.,e),cell,ds,dt))-surface;
  vec3 relief=gradient.x*U+gradient.y*W;
  float bump=chrome?.24:felt?.79:holes?.315:k==1.?.35:k==14.?.29:.66;
  if(twoTone&&!holes){
    bump*=k>=15.?0.:k==0.?.44:.62;
    grain*=k>=15.?0.:k==0.?.42:.65;
  }
  vec3 n=normalize(N-bump*(relief-N*dot(N,relief)));
  vec3 L=normalize(sunDirLocal),R=reflect(-V,n),H=normalize(L+V);
  float sun=opening(local,L,.015)*(1.-blocked(local,L,.141))*outdoorEnv*keyLevel;
  #ifdef STREET_SUN
    if(sun>.001)sun*=streetSunAt(streetPoint,1.38);
  #endif
  float passing=clamp(sideShade(local,sideBodies[0])+sideShade(local,sideBodies[1]),0.,1.);
  float exposure=max(0.,dot(n,L))*sun;
  float glazing=opening(local,R,chrome?.086:.205);
  float sky=clamp(.32+.64*smoothstep(.22,.664,pos.y)+.08*abs(pos.x),0.,1.);
  float cabin=sky*(.88+.28*n.y-.09*n.z)*(1.-.32*passing)*ambientLevel;
  // Soft contact where the instrument panel meets the side and around
  // the projecting binnacle and centre display.
  float desk=band(pos.z,-.195,-.119,.012)*band(pos.y,.55,.63,.02);
  cabin*=1.-desk*.33*smoothstep(.36,.442,abs(pos.x));
  cabin*=1.-desk*.47*band(local.x,-.202,.174,.045)*smoothstep(.187,.304,local.z+size.z*.192);
  cabin*=1.-.22*band(pos.x,.146,.32,.095)*band(pos.z,-.004,.045,.043)*band(pos.y,.28,.38,.044);
  vec3 air=mix(vec3(.96,.94,.92),vec3(.82,.93,1.12),smoothstep(-.6,.7,n.y));
  vec3 key=vec3(1.08,.953,.787);
  float fres=pow(1.-clamp(dot(n,V),0.,1.),4.);
  float nh=max(0.,dot(H,n));
  vec3 c=albedo*(air*(.97*cabin+.19*cabinLight.y)+key*1.43*exposure);
  c*=max(.22,1.+grain*(chrome?1.5:holes?3.2:felt?1.81:k==14.?.85:2.55));
  vec3 window=mix(vec3(.31,.39,.34),vec3(.82,.95,1.17),smoothstep(-.15,.39,R.y));
  window=mix(vec3(.44,.51,.55),window,outdoorEnv)*ambientLevel;
  window=mix(window,vec3(.33,.345,.35)*cabinLight.y,blocked(local,R,.38));
  if(k==15.){
    // Crisp internal reflections in the faceted selector. Two interfaces
    // put the far side of the crystal behind a thinner specular edge.
    vec3 facet=normalize(cross(dx,dy));
    if(dot(facet,V)<0.)facet=-facet;
    vec3 outRay=reflect(-V,facet);
    float inner=opening(local,reflect(refract(-V,facet,.67),vec3(0.,1.,0.)),.034);
    float stripe=exp(-251.*pow(abs(outRay.y-.66),2.));
    float shine=pow(max(0.,1.-abs(dot(facet,V))),3.);
    vec3 ray=refract(-V,facet,.658);
    vec3 bent=reflect(ray,normalize(vec3(.31,-.89,-.34)));
    float rim=1.-smoothstep(.011,.063,abs(bent.x+.32*bent.z));
    float line=1.-smoothstep(.012,.052,abs(outRay.y+.19*outRay.x-.379));
    float bevel=abs(facet.x);
    float edge=smoothstep(.019,.226,albedo.r);
    float front=1.-smoothstep(.01,.24,abs(facet.x));
    float reflection=opening(local,outRay,.024)*(.004+.014*(1.-front)+.25*shine);
    float glint=1.-smoothstep(.006,.071,abs(abs(outRay.x)-.684));
    float cut=smoothstep(.022,.074,albedo.r);
    c=.095*albedo+.0008+window*(reflection+edge*(.36+.48*stripe))
      +(.004*inner+.092*stripe*(1.-front))*ambientLevel+sun*key*pow(nh,160.);
    // Refracted sightline to the black letter insert and nickel base.
    // The inner edge and vertical tooling marks move with the observer.
    vec3 a=local-vec3(0.,size.y*.351,-.261);
    float t=clamp((.024-a.y)/min(ray.y,-.00001),0.,.062);
    vec3 base=a+ray*t;
    float outer=max(abs(base.x),abs(base.z)*1.04);
    float silver=band(outer,.020,.030,.002);
    float rib=1.-smoothstep(.08,.31,abs(fract(base.x*294.2+.16*base.z)-.5));
    float etch=1.-smoothstep(.0004,.0019,abs(outer-.029));
    float pane=smoothstep(.014,.024,abs(a.x))+
      (1.-smoothstep(-.021,-.015,a.z))*.59;
    float lip=band(a.y+.79*a.z,.067,.072,.0011);
    float tilt=outRay.y+outRay.x*.46;
    float strip=1.-smoothstep(.025,.087,abs(tilt-.83));
    c+=vec3(.81,.98,.92)*ambientLevel*pane*(
      .0007+.003*inner+.032*strip+.053*lip+
      silver*(.004+.027*rib)+.151*etch+.047*stripe);
    c+=vec3(.846,.929,1.)*ambientLevel*(
        .234*edge+.016*rim+.017*inner*bevel+.376*shine+.074*cut*bevel+
        (.007+.78*edge+.51*shine)*line+.086*bevel*stripe+.263*glint*cut);
  }else if(k==16.){
    // The piano-black switch bank picks up the pillars and the edge of
    // the opposite side window in reflection, with no leather embossing.
    float glint=1.-smoothstep(.01,.058,abs(R.x+.17*R.y-.683));
    float stripe=1.-smoothstep(.048,.16,abs(R.z-.3*R.y-.44));
    vec3 source=reflect(-V,N);
    float mark=smoothstep(.14,.451,source.x+.36*source.z);
    float flash=1.-smoothstep(.011,.09,abs(source.x+source.z*.17-.394));
    c=albedo*(.44+.49*cabin)+window*(.003+.029*glazing+.38*fres+.087*glint+.035*stripe+.026*mark+.083*flash);
    c+=sun*key*pow(nh,144.);
  }else if(chrome){
    // A broad satin lobe above a darker reflected cabin.
    c=c*.55+(albedo+.08)*(.16+.41*glazing)*window;
    c+=window*glazing*(.065+.229*fres)+key*sun*pow(nh,68.)*.82;
    if(twoTone){
      float reveal=smoothstep(.228,.41,R.y)*(1.-smoothstep(.618,.693,R.y));
      float line=1.-smoothstep(.006,.054,abs(R.y+.17*R.x-.441));
      c=c*(.715+.316*glazing)+window*(.218*reveal+.197*line+.10*fres);
      if(local.z<-.486&&albedo.r<.018&&pos.y>.492){
        // The dark inlay reflects the forward corner of the side window
        // and the cream seat at steeper rays. Keep its black base visible.
        vec3 high=reflect(-V,normalize(N-.004*relief));
        float lateral=smoothstep(.18,.79,abs(high.x));
        float rim=1.-smoothstep(.012,.053,abs(high.y+.16*high.x+.23));
        float timber=smoothstep(.12,.34,.043-high.y+.14*high.x);
        c=c*.46+vec3(.014,.017,.021)*cabin+
          window*(.036*lateral+rim*.114*lateral+.043*fres)+
          vec3(.038,.018,.013)*timber*ambientLevel;
      }
    }
    c*=1.+1.49*grain;
  }else if(felt){
    c+=vec3(.042,.052,.061)*sqrt(fres)*sky;
  }else if(holes){
    c+=window*glazing*max(0.,surface-.08)*(.043+.065*fres);
  }else if(k==5.){
    c=.46*albedo+vec3(.001,.012,.011);
  }else if(thread){
    float t=strandCoord*147.;
    float gap=smoothstep(.22,.38,abs(fract(t)-.50));
    float strand=mix(1.-gap,.52,smoothstep(.0018,.0045,pixel));
    if(twoTone&&k==11.)c*=.91+.28*strand;
    else c=mix(c*.52,vec3(.19,.168,.145)*(.86*cabin+.46*exposure),strand);
  }else{
    float pores=1.;
    if(k==8.||k==12.||k==13.||k==14.){
      vec2 uv=st*(k==14.?79.:52.);
      uv.x+=.5*mod(floor(uv.y),2.);
      float dotMask=smoothstep(.118,.215,length(fract(uv)-.5));
      pores=k==14.?mix(.46+.54*dotMask,.946,smoothstep(.00072,.0021,pixel)):
        mix(.16+.84*dotMask,.91,smoothstep(.0013,.0038,pixel));
    }
    float sheen=k==1.?.36:1.;
    c+=sheen*(.91+grain*1.78)*(window*(.003+.009*glazing+.041*fres)*sky
      +sun*key*(.16*pow(nh,36.)+.027*pow(nh,8.)));
    c*=pores;
    if(k==14.){
      // Two seams bow towards the shoulders, straightening at the hips.
      float t=smoothstep(.35,.73,pos.y);
      float cut=abs(abs(abs(local.x)-.23*size.x)-.080+.026*t*t);
      float line=1.-smoothstep(.00018,.00138+pixel*.32,cut);
      c*=1.+(.038*exp(-cut*76.)-.235*line)*(1.-smoothstep(.003,.011,pixel));
    }
    if(k==12.||k==13.){
      // A fan of shallow flutes opens towards the shoulders. Fade the
      // stitch relief before it aliases in the centre mirror.
      float lateral=k==13.?abs(local.x):local.x;
      float s=(lateral-.23*size.x)*27./(.85+.29*smoothstep(.35,.66,pos.y));
      float d=abs(fract(s)-.5);
      float visible=1.-smoothstep(.002,.009,pixel);
      c*=1.+(.1-.20*d-.38*(1.-smoothstep(.009,.077,d))+.08*sin(s*6.283))*visible;
    }
  }
  if(hasInlays){
    // The atlas uses physically sized UVs. The grain runs along each
    // door, then turns at the A post to run across the front fascia.
    vec2 uv=st;
    vec2 tile=vec2(1.);
    if(k==9.){
      uv=vec2(abs(N.x)>.5?local.z:local.x,local.y)/.618;
      tile=vec2(0.,1.);
    }else if(k==10.){
      float z=local.z<.046*size.z?-.192*size.z+.418:.046*size.z+.288;
      uv=vec2(local.z-z,local.y+.36-(local.z<.046*size.z?.62:.65)*size.y)/.153+.5;
      tile=vec2(0.);
    }else if(k==8.||k==12.||k==13.){
      uv=st*1.845;
      tile=vec2(1.,0.);
    }else if(thread){
      uv=vec2(strandCoord/.23,.529);
    }
    vec3 detail=textureGrad(finishMap,.5*tile+.004+.492*fract(uv),dFdx(uv)*.492,dFdy(uv)*.492).rgb;
    if(k==9.){
      c=(.35*c+vec3(.026,.019,.016)*(.75+exposure))*clamp(detail/.191,.36,1.84);
      c+=window*(.004+.017*fres)*glazing;
    }else if(k==10.){
      c=(c+.012*window)*clamp((detail-.133)*5.5,.09,1.43);
    }else if(k==8.||k==12.||k==13.){
      c*=clamp((detail-.082)*5.45,.18,1.43);
    }else if(thread){
      c*=clamp(.82+detail*.52,.8,1.3);
    }
  }
  // Neutral elevation of deep shadows from diffuse light in the cabin.
  c+=vec3(.0054,.0062,.0073)*(.34+.66*cabin);
  if(outdoorEnv<.5){
    vec3 localKey=normalize(vec3(.22,.95,-.12));
    float pool=opening(local,localKey,.38);
    float strip=exp(-20.*pow(abs(R.y-.72),2.))*glazing;
    c+=vec3(.82,.96,1.)*(pool*max(0.,dot(n,localKey))*(.011+albedo*.53)+strip*(chrome?.138:.012));
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
