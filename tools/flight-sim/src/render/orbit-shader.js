// All ray distances are in km in the east/up/south frame of the target.
// The small root is evaluated as c / (-b + sqrt(D)) for near-ground views.
// Textures are display-referred satellite composites, not lit mesh albedo.
export const orbitFragment=`
varying vec2 screen;
uniform sampler2D coast,lights,clouds,tileMap,relief;
uniform mat3 frame;
uniform vec3 sunlight;
uniform vec4 lens;
uniform vec3 origin;
uniform vec2 vertical;
uniform float opacity,band,latitude;
const float PI=3.14159265359;
const float R=6371.;
const vec3 up=vec3(0.,1.,0.);

float hash(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.x+p.y)*p.z);
}
float stars(vec3 dir,float freq){
  vec3 p=dir*freq;
  float a=hash(floor(p));
  vec3 q=fract(p)-.5;
  float d=dot(q,q);
  return smoothstep(.95,1.,a)*exp(-d*58.)*.9;
}
vec2 sphereUV(vec3 n){
  // atan(y,x) has a branch cut at the antimeridian. Use explicit LOD
  // below so a single pixel there cannot sample a whole mip chain.
  return vec2(.5+atan(n.y,n.x)/(2.*PI),.5+atan(n.z,length(n.xy))/PI);
}
vec2 surfaceUV(vec3 p){
  // For close-ups this avoids cancellation in subtracting two angles.
  // The second order terms correct convergence of the meridians.
  float t=tan(latitude)/R;
  vec2 en=vec2(p.x*(1.-p.z*t),-p.z+.5*(p.z*p.z-p.x*p.x)*t);
  if(length(p.xz)*abs(t)>.06){
    vec3 n=normalize(frame*(p+R*up));
    float lat=atan(n.z,length(n.xy));
    float lon=atan(dot(n,frame[0]),dot(n,frame[1])*cos(latitude)+dot(n,frame[2])*sin(latitude));
    float merc=asinh(tan(lat))-asinh(tan(latitude));
    en=vec2(lon,merc)*cos(latitude)*R;
  }
  return origin.xy+en*origin.z;
}
float grain(vec3 p){
  vec3 a=floor(p),b=smoothstep(vec3(0.),vec3(1.),fract(p));
  vec3 o=vec3(1.,0.,0.);
  return mix(mix(mix(hash(a),hash(a+o),b.x),mix(hash(a+o.yxy),hash(a+o.xxy),b.x),b.y),
    mix(mix(hash(a+o.yyx),hash(a+o.xyx),b.x),mix(hash(a+o.yxx),hash(a+1.),b.x),b.y),b.z);
}
float cloud(vec3 n,float level){
  float a=textureLod(clouds,sphereUV(n),level).r;
  float wisps=grain(n*540.)+.46*grain(n*1400.);
  return smoothstep(.022,1.,pow(a,.86)*(.91+.125*wisps));
}

void main(){
  vec3 F=vec3(sin(lens.y),0.,-cos(lens.y));
  vec3 X=vec3(-F.z,0.,F.x);
  float c=cos(lens.z),s=sin(lens.z);
  vec3 look=F*c-up*s;
  vec3 ray=normalize(look+lens.w*(screen.x*lens.x*X+screen.y*(F*s+up*c)));
  vec3 cam=up*vertical.y-look*vertical.x;
  vec3 eye=cam+up*R;
  vec3 dir=frame*ray;
  float b=dot(eye,ray),q=dot(cam,cam)+2.*R*cam.y;
  float disc=b*b-q;
  float h=q/(sqrt(max(.01,q+R*R))+R);
  float closest=length(cross(eye,ray))-R;
  float orbit=smoothstep(12.,140.,h);
  float rimWidth=max(1.,fwidth(closest));
  vec3 rimPoint=normalize(frame*(eye-ray*b));
  float rimSun=smoothstep(-.23,.32,dot(sunlight,rimPoint));
  float spaceLight=smoothstep(-.32,.34,dot(sunlight,frame[1]));
  float light=stars(dir,342.)*.82+stars(dir,163.)*.57;
  vec3 space=vec3(.006,.011,.024)+light*vec3(.88,.92,1.)*(1.-spaceLight*.52);
  float rayHeight=max(0.,closest);
  float strength=.79*exp(-rayHeight/19.)+.21*exp(-rayHeight/57.);
  vec3 air=mix(vec3(.018,.049,.12),vec3(.18,.51,1.),rimSun);
  vec3 glow=air*strength+vec3(.54,.52,.36)*exp(-rayHeight/7.)*rimSun;
  vec3 horizon=mix(vec3(.032,.063,.117),vec3(.65,.76,.84),spaceLight);
  vec3 color=mix(horizon,space+glow*step(b,0.),orbit);
  if(b<0.&&disc>0.){
    float t=q/(-b+sqrt(disc));
    vec3 p=cam+ray*t;
    vec3 n=normalize(frame*(p+R*up));
    float facing=max(0.,-dot(dir,n));
    float ndl=dot(n,sunlight);
    float day=smoothstep(-.118,.17,ndl);
    float brightness=sqrt(max(0.,ndl));
    float lod=clamp(log2(max(.001,t*band/max(.26,facing))),0.,5.);
    vec2 uv=sphereUV(n);
    vec3 base=textureLod(coast,uv,lod).rgb;
    // The source mosaic has a bright outermost pixel on the dateline.
    // Interpolate the flanking samples instead of projecting it down a pole.
    float meridian=fract(uv.x+.5)-.5;
    if(abs(meridian)<.001){
      base=mix(textureLod(coast,vec2(.999,uv.y),lod).rgb,
               textureLod(coast,vec2(.001,uv.y),lod).rgb,smoothstep(-.001,.001,meridian));
    }
    float water=smoothstep(.015,.052,base.b-base.r)*(1.-smoothstep(.09,.35,base.g));
    vec3 ocean=mix(vec3(.024,.076,.144),vec3(.033,.15,.216),min(1.,base.g*9.));
    vec3 land=base*vec3(1.11,1.09,1.03);
    vec3 surface=mix(land,ocean,water);
    float streets=0.;
    if(origin.z>0.){
      vec2 a=surfaceUV(p);
      float edge=max(abs(a.x-.5),abs(a.y-.5));
      float factor=(1.-smoothstep(.39,.498,edge))*(1.-smoothstep(1100.,2100.,vertical.x));
      if(factor>0.){
        vec4 local=texture2D(tileMap,a);
        float wet=smoothstep(.045,.14,local.b-local.r)*(1.-smoothstep(.28,.58,local.g));
        if(day<1.){
          vec2 dx=vec2(1.5/float(textureSize(tileMap,0).x),0.);
          float avg=.25*(texture2D(tileMap,a+dx).r+texture2D(tileMap,a-dx).r+
            texture2D(tileMap,a+dx.yx).r+texture2D(tileMap,a-dx.yx).r);
          streets=smoothstep(.001,.13,local.r-avg);
        }
        vec3 rgb=mix(local.rgb*vec3(1.04,1.11,1.06),ocean*.92+local.rgb*.12,wet*.82);
        vec3 slope=texture2D(relief,a).rgb;
        rgb*=mix(.7,1.3,slope.g);
        // Normalize only the deep ocean. The finer layer still draws
        // sheltered bays, estuaries and small islands near the coast.
        float blue=1.-smoothstep(.022,.087,max(base.r,base.g));
        float deepSea=water*max(blue,smoothstep(.10,.45,wet))*smoothstep(49.,265.,h);
        // The Sentinel mosaic has exposure changes within a single XYZ
        // tile. At regional scale take the low frequencies from the global
        // map, keeping the finer texture of the local image.
        float regional=smoothstep(110.,710.,h);
        vec3 low=textureLod(tileMap,a,3.).rgb;
        vec3 fine=(local.rgb-low)*.68;
        vec3 corrected=max(vec3(.0),surface+fine*(1.-.74*deepSea));
        rgb=mix(rgb,corrected,regional*.76);
        float amount=local.a*factor*(1.-deepSea*.92);
        surface=mix(surface,rgb,amount);
        water=mix(water,wet,amount);
      }
    }
    // High altitude clouds have a different intersection and cast an
    // offset shadow. Thin them on descent so the chart stays readable.
    float high=.23*smoothstep(60.,850.,h)+.73*smoothstep(950.,5100.,h);
    float ct=(q-(2.*R+6.5)*6.5)/(-b+sqrt(disc+(2.*R+6.5)*6.5));
    vec3 cn=normalize(frame*(eye+ray*ct));
    float shadow=cloud(normalize(n+sunlight*.00135/max(.18,ndl)),max(0.,lod-1.))*high;
    float cover=cloud(cn,max(0.,lod-1.))*high;
    float rough=pow(max(0.,dot(reflect(dir,n),sunlight)),48.);
    surface+=water*rough*vec3(.48,.45,.38)*smoothstep(.01,.31,ndl)*high;
    vec3 sunlit=surface*(.48+.65*brightness)*(1.-shadow*.44);
    vec3 white=mix(vec3(.91,.51,.32),vec3(.99,1.,1.),smoothstep(-.055,.23,ndl))*(.39+.67*brightness);
    float bulb=textureLod(lights,uv,max(0.,lod-.68)).r*(1.-smoothstep(.958,.996,abs(n.z)));
    // The night composite resolves metropolitan areas. Below its pixel
    // scale use it for density, with individually resolved lights on land.
    float wide=smoothstep(420.,2450.,h);
    float district=pow(max(0.,bulb-.085),.79);
    float blocks=smoothstep(.15,.47,dot(surface,vec3(.55,.34,.11)));
    float dry=(1.-water)*smoothstep(.165,.375,surface.r)*(1.-smoothstep(.032,.098,surface.g-surface.r));
    float closeLight=0.;
    if(day<1.&&wide<1.&&district>.001){
      // Unstructured sample locations rotate with the Earth. Gate smaller
      // sources out at their sub-pixel threshold instead of letting them crawl.
      vec3 pos=n*R;
      float urban=blocks*blocks;
      float fine=grain(pos*20.);
      float medium=grain(pos*3.62);
      float large=grain(pos*.642);
      float lamps=pow(fine,6.)*(1.-smoothstep(26.,94.,h))*2.5+
        pow(medium,7.)*.92*(1.-smoothstep(86.,368.,h))+
        pow(large,6.)*.72*smoothstep(34.,355.,h);
      float filament=streets*mix(.31,1.,fine)*.67;
      closeLight=(.008+.082*urban+filament*.85+lamps*(.25+.61*urban))*dry*district;
    }
    float nightLight=mix(closeLight,district,wide);
    vec3 night=surface*vec3(.15,.22,.305)+vec3(.006,.01,.029)+vec3(1.36,.85,.39)*min(.98,nightLight);
    vec3 earth=mix(night,sunlit,day);
    earth=mix(earth,mix(vec3(.063,.093,.143),white,smoothstep(-.105,.085,ndl)),cover*.95);
    float depth=pow(1.-facing,3.1);
    float path=1.-exp(-t*.024);
    earth+=day*vec3(.016,.048,.104)*path*(1.-.5*cover);
    vec3 scatter=mix(vec3(.032,.078,.168),vec3(.24,.57,.99),smoothstep(-.2,.18,ndl));
    earth=mix(earth,scatter,depth*.81);
    earth+=vec3(.52,.44,.30)*pow(1.-facing,12.)*smoothstep(-.15,.23,ndl);
    float twilight=(1.-smoothstep(.0,.16,abs(ndl)))*smoothstep(-.14,.03,ndl);
    earth+=twilight*vec3(.086,.024,.005)*(.38+depth);
    color=mix(color,earth,smoothstep(0.,rimWidth,-closest));
  }
  gl_FragColor=vec4(color,opacity);
}`
