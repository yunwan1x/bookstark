import * as T from 'three'
import {cars} from '../model/vehicle.js'
import {plateSurfaces,mountOffset} from './plates.js'
import {outdoors} from './daylight.js'
import {tailLight} from './taillight.js'
// The shader family is specialised by surface at link time. Colour
// maps and the Cycles radiance capture are already display-referred.
export const shadowGLSL=`float contact(vec2 p,vec2 box,float scale){
  vec2 q=abs(p)-box;
  float d=length(max(q,0.))+min(max(q.x,q.y),0.);
  return smoothstep(-.12,scale,d);
}
float heroShadow(vec2 at){
  vec2 delta=at-car.xy;
  vec2 q=vec2(dot(delta,car.zw),dot(delta,vec2(-car.w,car.z)));
  vec2 center=vec2(0.,-bounds.y*.49);
  float blob=contact(q-center,vec2(bounds.x-.21,bounds.y*.71),1.012);
  float core=contact(q-center,vec2(bounds.x-.154,bounds.y*.742),.424);
  vec2 tyre=vec2(abs(q.x)-.773,min(abs(q.y),abs(q.y+bounds.y)));
  vec2 mould=max(abs(tyre)-vec2(.081,.041),0.);
  float wheel=smoothstep(.004,.135,length(mould));
  return (.484+.516*blob)*(.49+.51*core)*(.086+.914*wheel);
}`
const vertex=`
varying vec3 W,N,modelPoint,across,along;
varying vec2 coord;
void main(){
  vec4 wp=modelMatrix*vec4(position,1.);
  across=modelMatrix[0].xyz;
  along=modelMatrix[2].xyz;
  W=wp.xyz;modelPoint=position;
  N=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
  coord=uv;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`
const fragment=`
uniform vec3 tint,glow;
uniform vec4 surface,car;
uniform float energy,exposure,flasher;
uniform vec2 bounds;
uniform sampler2D probe,floorBake,textureA;
varying vec3 W,N,modelPoint,across,along;
varying vec2 coord;
#ifdef DAYLIGHT
  ${outdoors}
  uniform samplerCube daySky;
#endif
vec3 panorama(vec3 r,float blur){
  #ifdef DAYLIGHT
    return textureLod(daySky,r,max(0.,blur-.8)).rgb;
  #endif
  float a=atan(r.x,-r.z)*.15915494+.5;
  float b=asin(clamp(r.y,-1.,1.))*.31830989+.5;
  return textureLod(probe,vec2(a,b),blur).rgb;
}
// Same centres and dimensions as the luminaires and Cycles area lights.
// In particular the front and rear aisles are different widths.
vec2 fixtureOffset(vec2 pt){
  float j=clamp(floor((pt.x+4.14)/5.28),-4.,5.);
  float row=pt.y< -5.7375?-8.586:pt.y< -.3545?-2.889:2.18;
  return pt-vec2(j*5.28-1.5,row);
}
float lightFootprint(vec2 pt){
  vec2 d=fixtureOffset(pt);
  return dot(d,d);
}
// Intersect reflected rays with actual rectangular ceiling strips. The
// convolved width increases with reach and local curvature. Keep integrated
// flux bounded as the highlight is broadened at shallow angles.
float reflectedStrip(vec3 r,float spread,float curvature){
  #ifdef DAYLIGHT
    float light=max(0.,dot(r,sun));
    // The clear finish is much sharper than a stamped reflector. Convolve
    // the solar spot with projected curvature rather than sampling an
    // unresolved glint at full intensity in a chrome facet.
    float area=1.+min(12.,144.*curvature*curvature);
    return .18*pow(light,48.)+.78*pow(light,720./area)/area;
  #endif
  float vertical=max(r.y,.023);
  vec2 ray=(2.882-W.y)*r.xz/vertical;
  vec2 plane=W.xz+ray;
  vec2 q=abs(fixtureOffset(plane));
  // A steep curvature can squeeze an entire fixture into a fraction of
  // one pixel. Integrate across the projected pixel before sampling a lamp,
  // otherwise the hard shoulder line turns into a trail of flashing dots.
  vec2 pixel=max(vec2(.0001),fwidth(plane));
  float dist=length(ray);
  float radius=spread*(.046+.019*min(dist,7.))+.236*curvature;
  vec2 size=vec2(.625,.073)+radius;
  vec2 width=max(pixel,vec2(radius*2.13));
  vec2 cover=clamp((size+.5*width-q)/width,vec2(0.),min(2.*size/width,vec2(1.)));
  float core=cover.x*cover.y;
  vec2 edge=max(vec2(0.),q-size);
  float veil=.25/(1.+dot(edge,edge)*6.7+dot(pixel,pixel)*.217);
  float visible=smoothstep(.05,.342,vertical)*(1.-smoothstep(5.8,11.4,dist));
  return visible*(veil+core*min(1.,.121/(radius+.046)));
}

// Integrate a narrow seam over the projected pixel. The corresponding
// sub-millimetre-high mesh flickers at oblique angles in a reflected view.
float lineCover(float d,float r,float filterSize){
  float w=max(.0001,filterSize);
  return max(0.,min(d+.5*w,r)-max(d-.5*w,-r))/w;
}
${tailLight}
float slabJoints(){
  float dx=mod(W.x+1.32,5.28)-2.64;
  vec2 fw=fwidth(W.xz);
  float dz=min(abs(W.z+6.02),min(abs(W.z+.59),abs(W.z-4.65)));
  float value=max(lineCover(dx,.006,fw.x),lineCover(dz,.009,fw.y));
  return 1.-.26*value;
}
${shadowGLSL}
// Smooth the shallow, broad panels without blurring the return lips,
// handles, wheel arch or door gaps. The normal model uses the vehicle's
// own longitudinal axis. Both a parked car and the demonstrator use it.
vec3 finishNormal(vec3 n) {
  vec3 p=modelPoint;
  float side=sign(p.x);
  float projection=dot(n,normalize(across))*side;
  float inPanel=smoothstep(.79,.906,projection)*smoothstep(.731,.799,abs(p.x))*
    smoothstep(.244,.362,p.y)*(1.-smoothstep(.809,.942,p.y));
  if(inPanel<.001)return n;
  float arch=length(vec2(min(abs(p.z+2.7),abs(p.z)),p.y-.325));
  float crown=smoothstep(.32,.61,p.y),shoulder=smoothstep(.56,.848,p.y);
  float rise=mix(-.138,-.062,crown)+.297*shoulder;
  rise+=.022*clamp(-p.z-1.13,-1.,1.);
  rise+=.069*exp(-pow(abs(p.y-.791)*22.,2.));
  // Blend into a continuous taper where the bumper meets each wheel arch.
  float taper=-.011+.019*(p.z+1.25)
    -.225*smoothstep(2.46,3.24,-p.z)+.184*smoothstep(.00,.986,p.z);
  vec3 broad=normalize(across*side+vec3(0.,rise,0.)+along*taper);
  float weight=inPanel*(.72+.28*smoothstep(.322,.458,arch));
  weight*=.997-.257*smoothstep(.258,.571,length(broad-n));
  weight*=smoothstep(-3.427,-2.891,p.z)*(1.-smoothstep(.512,.929,p.z));
  // Blending the curvature over the broad face removes interruptions in
  // highlights. The lens surrounds keep their own high-curvature normals.
  return normalize(mix(n,broad,weight));
}
#ifdef SEDAN_UPPER
uniform sampler2D upperFinish;
// Coordinates and tangent derivatives come from the model-space skin.
// Keep the original normal on the underside and on steep return lips.
vec3 upperNormal(vec3 n){
  vec2 at=(modelPoint.zx+vec2(3.608,.912))/vec2(4.608,1.824);
  // Sample matching high and residual pages. Request the base level
  // explicitly so mip generation cannot round away a fractional code.
  at.y*=.5;
  vec3 field=textureLod(upperFinish,at,0.).rgb;
  vec3 finer=textureLod(upperFinish,at+vec2(0.,.5),0.).rgb;
  field+=(finer-128./255.)/224.;
  vec2 xy=field.rg*2.-1.;
  vec3 fy=normalize(cross(along,across));
  vec3 surfaceN=normalize(normalize(across)*xy.x+normalize(along)*xy.y+
      fy*sqrt(max(.001,1.-dot(xy,xy))));
  float offset=abs(modelPoint.y-(.58+.96*field.b));
  float fit=1.-smoothstep(.006,.026,offset);
  fit*=smoothstep(.653,.914,dot(surfaceN,n))*smoothstep(.216,.601,dot(fy,n));
  return normalize(mix(n,surfaceN,.989*fit));
}
#endif
#ifdef SEDAN_PANEL
// The same field can be read from the full body, the parked shell and the
// mirrors. The height map belongs to body-local coordinates, not a camera.
vec3 panelNormal(vec3 n, out float cavity, out float recess){
  vec3 p=modelPoint;
  vec2 at=(p.zy-vec2(-3.6,.09))/vec2(4.608,1.152);
  vec4 info=texture2D(textureA,vec2(at.x,.5*(at.y+step(0.,p.x))));
  vec2 slope=info.rg*2.-1.;
  vec3 ax=normalize(across)*sign(p.x);
  vec3 fitted=normalize(slope.x*normalize(along)+vec3(0.,slope.y,0.)+sqrt(max(.001,1.-dot(slope,slope)))*ax);
  float depth=info.b*.32+.62;
  float body=smoothstep(.715,.784,abs(p.x))*(1.-smoothstep(.881,.99,p.y))*
    smoothstep(.178,.307,p.y)*(1.-smoothstep(.025,.055,abs(depth-abs(p.x))));
  // Reduce contrast at discontinuities in the imported trim. A door
  // handle must still have its own return normal at a grazing angle.
  cavity=mix(1.,info.a,body);
  recess=body*smoothstep(.003,.017,abs(depth-abs(p.x)));
  float weight=body*smoothstep(.637,.901,dot(ax,n));
  weight*=.976-.466*smoothstep(.007,.024,abs(depth-abs(p.x)));
  return normalize(mix(n,fitted,weight));
}
#endif
#ifdef BOOT_TRIM
// X sections of the chrome reveal show a 38 mm sag at 381 mm from
// centre. Its small upper roll bends towards the leading edge of the lid.
vec3 trimNormal(vec3 n){
  vec3 p=modelPoint;
  vec3 axis=normalize(along);
  float depth=dot(n,axis);
  if(abs(p.x)>.403||p.y<.913||p.y>.983||p.z<.874||depth<.18)return n;
  vec3 fy=normalize(cross(along,across));
  float level=p.y-.057*p.x*p.x;
  float rise=.078+.282*smoothstep(.931,.958,level)
    -.264*(1.-smoothstep(.917,.926,level));
  vec3 fitted=normalize(axis+normalize(across)*(.508*p.x)+fy*rise);
  float fit=smoothstep(.27,.812,depth)*(1.-smoothstep(.377,.402,abs(p.x)));
  return normalize(mix(n,fitted,.998*fit));
}
#endif
#ifdef SEDAN_BOOT
uniform sampler2D bootFinish;
vec3 bootNormal(vec3 n){
  vec3 p=modelPoint;
  vec3 axis=normalize(along),side=normalize(across);
  float face=dot(n,axis);
  if(p.z<.42||p.y<.18||p.y>1.198||face<.02)return n;
  // Both halves share a stamping. Decode the substep before reflecting
  // so a small change of eye position never jumps a normal code.
  vec2 uv=vec2(abs(p.x)/.9,(p.y-.18)/2.04);
  vec3 page=textureLod(bootFinish,uv,0.).rgb;
  page+=(textureLod(bootFinish,uv+vec2(0.,.5),0.).rgb-128./255.)/224.;
  vec2 m=page.xy*2.-1.;
  vec3 vertical=normalize(cross(along,across));
  vec3 fitted=normalize(m.x*sign(p.x)*side+m.y*vertical+axis*sqrt(max(.0001,1.-dot(m,m))));
  float proximity=1.-smoothstep(.008,.027,abs(p.z-(.4+.64*page.b)));
  float weight=proximity*smoothstep(.034,.32,face)*smoothstep(.14,.73,dot(n,fitted));
  return normalize(mix(n,fitted,.998*weight));
}
#endif
#ifdef HATCHBACK
// Local normal and depth field derived from real triangles at ~1.8 mm.
// Smooth the large reflecting surfaces while retaining the lenses and
// recesses. Retain authored face normals on the return side of a fold.
// The inset 52 mm service cover has a separate thin return. A few
// triangles of that return sit entirely under the painted bumper after
// simplification. Integrate the actual outline over the pixel footprint.
float coverJoint(vec3 p){
  float u=clamp((p.x-.465)/.052,0.,1.);
  float lower=.401+.0035*u;
  float gapHeight=(.4555-lower)*.5;
  vec2 d=abs(vec2(p.x-.491,p.y-lower-gapHeight))-vec2(.0255,gapHeight)+.005;
  float sd=length(max(d,0.))+min(max(d.x,d.y),0.)-.005;
  float cover=lineCover(sd,.00078,fwidth(sd));
  return cover*smoothstep(.701,.727,p.z);
}
vec3 rearCoat(vec3 n){
  vec3 p=modelPoint;
  float depth=dot(n,normalize(along));
  if(p.z<.29||p.y<.27||p.y>1.128||depth<.07)return n;
  vec3 texel=texture2D(textureA,vec2(abs(p.x),p.y-.182)/.944).rgb;
  vec2 xy=texel.rg*2.-1.;
  vec3 smoothN=normalize(normalize(across)*xy.x*sign(p.x)+vec3(0.,xy.y,0.)
                       +normalize(along)*sqrt(max(.0001,1.-dot(xy,xy))));
  float proximity=1.-smoothstep(.014,.047,abs(texel.b*.58+.28-p.z));
  float weight=proximity*smoothstep(.07,.34,depth)*smoothstep(-.11,.52,dot(n,smoothN));
  return normalize(mix(n,smoothN,weight*.998));
}
#endif
void main(){
  #ifdef CENTRE_BRAKE
    // The two outboard sources are now on the combination-lamp meshes.
    // Keep just the dedicated high-mounted stop inside the rear glass.
    if(abs(modelPoint.x)>.18)discard;
  #endif
  vec3 n=normalize(N);
  if(!gl_FrontFacing)n=-n;
  float cavity=1.,recess=0.;
  #ifdef B17_TAIL
    n=lensNormal(n);
  #endif
  #ifdef SEDAN_PANEL
    n=panelNormal(n,cavity,recess);
  #else
    if(KIND==2.)n=finishNormal(n);
  #endif
  #ifdef SEDAN_UPPER
    n=upperNormal(n);
  #endif
  #ifdef BOOT_TRIM
    n=trimNormal(n);
  #endif
  #ifdef SEDAN_BOOT
    n=bootNormal(n);
  #endif
  #ifdef HATCHBACK
    n=rearCoat(n);
  #endif
  vec3 v=isOrthographic?vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):normalize(cameraPosition-W);
  vec3 r=reflect(-v,n);
  float incidence=clamp(dot(n,v),0.,1.);
  float f=pow(1.-incidence,4.);
  float rough=surface.x,metal=surface.y,kind=KIND;
  float alpha=surface.w;
  float baseHeight=W.y;
  #ifdef HILL
    baseHeight-=streetHeight(W.z);
  #endif
  float h=clamp(baseHeight/1.2,.0,1.);
  float under=clamp(baseHeight/.303,0.,1.);
  float d2=lightFootprint(W.xz);
  float illumination=.69+.37/(1.+.196*d2);
  #ifdef DAYLIGHT
    float incidentSun=litAt(W,n);
    float surfaceLight=incidentSun*max(0.,dot(sun,n));
    illumination=.85+.73*surfaceLight+.22*max(n.y,0.);
    d2=0.;
  #endif
  float hemi=.66+.34*n.y;
  vec3 col=tint*(.255+.69*hemi*hemi)*illumination*(.63+.37*under);
  // The radiance capture has a fixed world position. A local box
  // correction steers glossy rays toward neighbouring walls and lamps.
  float band=clamp(length(fwidth(n))*.48,0.,1.);

  if(kind==1.){
    vec2 floorUV=vec2(.5+W.x/54.,.5-(W.z+2.7)/18.);
    #ifdef NARROW_SPACE
      // Reproject only the parked-car footprint in the radiance bake.
      // Painted geometry remains fixed at the original stall pitch.
      float bay=smoothstep(.04,.51,W.z)*(1.-smoothstep(4.64,5.34,W.z));
      floorUV.x+=bay*(.21*(1.-smoothstep(.88,1.73,abs(W.x-2.36)))
              -.29*(1.-smoothstep(.88,1.71,abs(W.x+2.39))))/54.;
    #endif
    #ifdef DOUBLE_POSTS
      // The opposite stall is empty in this take. Sample the matching
      // bay eight pitches away, including the floor under its wheel stop.
      float empty=(1.-smoothstep(1.12,1.64,abs(W.x-.46)))*(1.-smoothstep(-5.8,-5.13,W.z));
      vec2 emptyUV=floorUV+vec2(21.12/54.,0.);
    #endif
    col=texture2D(floorBake,clamp(floorUV,.001,.999)).rgb;
    #ifdef DOUBLE_POSTS
      col=mix(col,texture2D(floorBake,clamp(emptyUV,.001,.999)).rgb,empty);
    #endif
    vec3 grit=texture2D(textureA,coord).rgb;
    vec3 other=texture2D(textureA,mat2(.41,.68,-.68,.41)*W.xz*.738+vec2(.321,.584)).rgb;
    float worn=texture2D(textureA,mat2(.27,.38,-.38,.27)*coord+vec2(.371,.411)).g;
    col*=.632+.35*grit+.245*other+.142*worn;
    if(r.y>.004){
      vec2 p=W.xz+(2.92-W.y)*r.xz/r.y;
      float k=lightFootprint(p);
      float spread=.64+min(1.22,length(W-cameraPosition)*.103);
      float strip=1./(1.+k*1.5/spread);
      float reach=max(0.,length(p-W.xz)-7.);
      col+=vec3(.219,.236,.24)*strip*(.714+grit.r)/(1.+.064*reach*reach);
    }
    col=mix(col,panorama(r,3.18),.04+.166*f);
    #ifdef DOUBLE_POSTS
      vec2 pier=vec2(abs(W.x)-1.45,W.z-.27);
      col*=.27+.45*contact(pier,vec2(.245,.31),.18)+.28*contact(pier,vec2(.235,.30),.82);
    #endif
    col*=slabJoints()*heroShadow(W.xz)*(.674+.403/(1.+.367*d2));
    col+=vec3(.061,.073,.086)*smoothstep(7.,21.,length(W-cameraPosition))*smoothstep(.1,.68,r.y+.43);
  }else if(kind==2.){
    // A low-roughness clear coat over metallic base.
    vec3 bound=vec3(r.x<0.?-27.:27.,r.y<0.?.05:3.26,r.z<0.?-11.2:5.62);
    vec3 dbox=(bound-W)/(max(abs(r),vec3(.001))*sign(r+vec3(.000001)));
    vec3 hit=W+r*max(0.,min(dbox.x,min(dbox.y,dbox.z)));
    vec3 local=normalize(hit-vec3(1.25,1.21,-2.549));
    float blur=1.98+1.96*rough+2.87*band;
    vec3 coat=mix(panorama(r,blur),panorama(local,blur+.39),.44);
    #ifdef DAYLIGHT
      coat=panorama(r,blur+.09);
    #endif
    float sky=smoothstep(-.2,.79,n.y);
    float flake=.367+.257*sky;
    vec3 base=tint*(flake+.132*illumination)*(.61+.39*h);
    float roughF=.113+.531*f;
    col=mix(base,coat*mix(tint,vec3(1.),.411),roughF);
    col+=.17*coat*coat*coat;
    // The rockers receive less light than the upper shoulder.
    col*=.531+.301*h+.101*sky;
    col+=vec3(.028,.038,.05)*pow(max(.0,1.-abs(n.y-.21)),9.)*smoothstep(.43,1.,h);
    float lamp=reflectedStrip(r,1.04,band);
    #ifdef DAYLIGHT
      // The probe is display-referred and clips the high sky to near
      // white. Restore the relative radiance of the sky lobe before
      // applying the shoulder. Trees and asphalt retain their own levels.
      float reflectedSky=smoothstep(.026,.43,r.y);
      float high=smoothstep(.161,1.06,dot(coat,vec3(.213,.715,.072)));
      float face=smoothstep(.27,.93,n.y)*(.6+.4*incidentSun);
      float gloss=reflectedSky*(.38+.62*high)*(.081+.136*face+.171*f);
      col+=coat*gloss*mix(vec3(.897,.936,1.),vec3(1.),surfaceLight);
      lamp*=incidentSun;
    #endif
    col+=vec3(.742,.763,.793)*(.28+.684*illumination)*lamp*(1.-.28*band);
    col*=(.585+.415*under)*(.448+.552*cavity)*(1.-.203*recess);
  }else if(kind==15.){
    // Thin glass in display space. Separate transmission and reflection
    // from the lamp covers. Keep the driver's sight lines unobstructed.
    float outside=exposure>1.02?0.:1.;
    float edge=pow(1.-incidence,5.);
    float specular=.057+.83*edge;
    float lamp=reflectedStrip(r,.64,band)*outside;
    vec3 reflected=panorama(r,1.72+band*2.21);
    float stain=mix(.085,.374,outside);
    alpha=clamp(stain+specular+.64*lamp,.1,.957);
    vec3 sum=vec3(.029,.083,.11)*stain+reflected*(specular+.094*outside);
    sum+=vec3(.82,.88,.934)*lamp;
    #ifdef DAYLIGHT
      float bright=smoothstep(.29,.92,dot(reflected,vec3(.213,.715,.072)));
      float ambient=outside*(.195+.805*bright)*smoothstep(.05,.51,r.y)*(.132+.073*edge);
      alpha=min(.973,alpha+.78*ambient);
      sum+=reflected*ambient;
    #endif
    #ifdef REAR_WINDOW
      float source=centreTransmission(v)*outside;
      sum+=source*vec3(.454,.044,.012);
      alpha=min(.98,alpha+source*.126);
    #endif
    col=sum/alpha;
  }else if(kind==3.){
    col=mix(panorama(r,2.09+band),tint,.17)*.532;
    col+=vec3(.72,.78,.84)*reflectedStrip(r,.81,band);
    alpha=clamp(alpha+.64*f,.065,.88);
  }else if(kind==16.){
    // Average paint coverage before lighting. At steep angles a stroke
    // can be narrower than one pixel, including in a side mirror.
    float ink=texture2D(textureA,coord).r;
    float emboss=texture2D(textureA,coord+vec2(0.,.0072)).r-
                 texture2D(textureA,coord-vec2(0.,.0072)).r;
    float light=.555*illumination+.168+.048*smoothstep(.15,.73,baseHeight);
    vec3 enamel=mix(vec3(.051,.216,.514),tint,ink);
    vec2 mounts=abs(modelPoint.xy)-vec2(${mountOffset},.053);
    float dist=length(mounts);
    float fw=max(.00001,fwidth(dist));
    float seal=1.-smoothstep(.003,.0105,dist);
    float washer=lineCover(dist-.0062,.00135,fw);
    // The metal screws themselves are present in both meshes.
    vec3 rim=vec3(.44,.49,.528)+.268*mounts.y/max(.006,dist)*sign(modelPoint.y);
    col=enamel*light*(1.-.39*seal)-.122*emboss;
    col=mix(col,rim*light,washer);
    col+=panorama(r,3.2+2.*band)*(.048+.094*f);
  }else if(kind==13.){
    // Formwork seams and a narrow shadow reveal, both in world metres.
    vec2 at=W.xz;
    float edge=max(abs(at.x)-27.607,max(at.y-5.776,-11.391-at.y));
    vec2 cell=vec2(2.64,1.32);
    vec2 grid=abs(mod(at+.5*cell,cell)-.5*cell);
    vec2 q=max(fwidth(at),vec2(.001));
    vec2 cut=1.-smoothstep(vec2(0.),q+.014,grid);
    float line=max(cut.x,cut.y)*.39;
    float pat=texture2D(textureA,at*.277).g;
    float mottling=texture2D(textureA,at*.072+vec2(.16,.73)).g;
    col=tint*(.36+.37*pat+.29*mottling)*(.89-.24*smoothstep(.0,5.,edge));
    col*=1.-line;
    col*=.54+.46*smoothstep(.0,.16,edge);
    col*=1.-.57*(1.-smoothstep(.0,.045+length(q),abs(edge-.17)));
  }else if(kind==4.){
    vec3 pat=texture2D(textureA,coord).rgb;
    float edge=1.-.22*exp(-max(0.,baseHeight)*5.);
    col=(.273+.715*pat)*tint*illumination*(.825+.175*n.y)*edge;
  }else if(kind==5.){
    vec3 pat=texture2D(textureA,W.xz*.59).rgb;
    col=(.796+.31*pat.r)*tint*illumination*heroShadow(W.xz);
  }else{
    vec3 env=panorama(r,1.9+rough*3.75+band);
    float bottom=.52+.5*under;
    float spec=pow(max(dot(r,normalize(vec3(.14,.9,.29))),0.),6.+14.*(1.-rough));
    col=mix(col,tint*(.33+env*.84),metal);
    col+=(.028+.3*metal+.24*f)*(1.-rough)*env;
    col+=spec*(1.-rough)*.248;
    if(kind==6.){
      float upLight=.5+.5*n.y;
      float softbox=pow(max(0.,dot(r,normalize(vec3(-.45,.86,.25)))),6.);
      float rim=1.-smoothstep(.0,.51,incidence);
      col*=.673+.232*h;
      col+=vec3(.055,.059,.064)*upLight*softbox;
      col+=vec3(.046,.05,.054)*rim*upLight;
    }
    if(kind==11.||kind==12.){
      // Two broad sources visible from the cabin. Sky through the
      // windscreen and grazing light entering the two side windows.
      vec3 fw=normalize(along),ax=normalize(across);
      vec3 sun=normalize(-.794*fw+vec3(0.,.792,0.));
      vec3 door=normalize(ax*(modelPoint.x>0.?-1.:1.)+vec3(0.,.419,0.));
      float pillar=kind==12.?1.:0.;
      float face=.5+.5*n.y;
      float shade=.52+.48*smoothstep(.506,1.16,modelPoint.y);
      float access=smoothstep(.38,.815,abs(modelPoint.x));
      float sweep=smoothstep(-.86,.89,dot(n,sun));
      float weight=.14+.235*face+.378*sweep+.12*access;
      float glint=pow(max(0.,dot(r,sun)),3.2)+.56*pow(max(0.,dot(r,door)),6.);
      vec2 uv=vec2(modelPoint.x+.79*modelPoint.z,modelPoint.y-.59*modelPoint.z);
      float stipple=texture2D(textureA,uv*2.6).g-.51;
      float daylight=(.47+.56*face+.32*access)*(.94+.14*illumination);
      vec3 diffuse=tint*weight*(.72+.32*illumination);
      vec3 sheen=vec3(.872,.954,1.)*(glint*.152+.096*f+.097*face*face)*daylight;
      col=shade*mix(diffuse+sheen, tint*(.311+.34*face+.257*sweep)+.37*sheen,pillar);
      col*=.98+.4*stipple;
      col*=1.-.29*(1.-smoothstep(.757,.966,modelPoint.y))*(1.-smoothstep(.02,.23,abs(abs(modelPoint.x)-.609)));
    }
    if(kind==10.){
      vec2 st=vec2(modelPoint.x+.47*modelPoint.z,modelPoint.y-.71*modelPoint.z)*1.99;
      float grain=texture2D(textureA,st).r-.55;
      float edgeLight=pow(max(0.,dot(r,normalize(vec3(-.343,.88,.288)))),16.);
      col=col*(.86+.28*grain)+(.154*edgeLight+.087*f)*(.76+.37*grain)*(.64+.36*n.y);
    }
    if(kind==7.){
      float top=.44+.56*max(0.,n.y);
      col=tint*(.34+.59*hemi)*(.88+.19*illumination);
      col+=vec3(.056*spec)+(.022+.034*f)*env;
      float shoulder=length(modelPoint.yz);
      float rim=1.-smoothstep(.178,.213,shoulder);
      float grain=texture2D(textureA,(modelPoint.yz+modelPoint.x*vec2(.745,-1.63))*5.2).g;
      float grooves=smoothstep(.301,.319,shoulder);
      col=col*(.76+.27*grain)+(.024*top+.063*spec+.045*f)*grooves;
      col*=1.08+.18*top-.115*rim;
      col+=.027*grain+.014*top;
      col*=.696+.304*smoothstep(.005,.113,baseHeight);
    }
    if(kind==8.){
      // Shadow each recess by its true depth behind the wheel face. Keep
      // the alloy, disc, barrel and fixed caliper separate in grazing light.
      float depth=modelPoint.x;
      float rad=length(modelPoint.yz);
      float face=smoothstep(.059,.084,depth);
      float shield=smoothstep(.012,.075,depth);
      float up=.5+.5*n.y;
      float angle=abs(dot(n,normalize(across)));
      float shade=.922-.332*smoothstep(.337,.635,baseHeight);
      float lip=smoothstep(.184,.205,rad);
      float sky=smoothstep(-.48,.76,r.y);
      float sheen=.46+.35*up+.31*sky;
      if(rough<.311){
        vec3 brushed=mix(tint*sheen,env*(.56+.53*up),.282);
        float edge=.72+.28*angle;
        col=brushed*edge+vec3(.23*spec+.086*f);
        float well=1.-.111*smoothstep(.155,.197,rad);
        col*=well*(.096+.661*face+.149*shield);
        col*=shade;
        col+=.054*lip*face;
      }else{
        float metalShade=rough<.45?.32:.151;
        col=(tint*(.58+.48*up)+env*.211+.164*spec)*metalShade*shade;
        col+=vec3(.041*shield);
      }
    }
    if(kind==14.){
      // The cap shades the recessed polypropylene. The rolled lip picks
      // up ceiling light at grazing angles.
      float sky=clamp(.5+.5*n.y,0.,1.);
      float roll=smoothstep(.14,.94,r.y);
      vec3 light=panorama(r,2.6);
      float recess=smoothstep(-.041,.013,modelPoint.z);
      float edge=pow(1.-incidence,3.);
      col=vec3(.013,.018,.022)*(.32+sky)*(.62+.53*recess);
      col+=vec3(.144,.168,.183)*light*(.095+.25*roll+.66*edge)*(.36+.64*recess);
      col+=vec3(.017,.023,.025)*pow(roll,5.)*sky;
    }
    if(kind==9.)col=tint*(.26+.21*hemi);
    col*=bottom;
    if(kind==6.||kind==10.||kind==11.||kind==12.)col*=exposure>1.02?1.:.648;
    if(kind==8.||kind==7.)col*=.802;
  }
  #ifdef B17_TAIL
    if(modelPoint.y>.8)col=rearHousing(n,v,r,f,illumination,band);
  #endif
  #ifdef HATCHBACK
    col*=1.-.84*coverJoint(modelPoint);
  #endif
  #ifdef DAYLIGHT
    if(kind==2.){
      col=col*(vec3(1.12,1.165,1.23)+vec3(.51,.44,.33)*surfaceLight);
      col+=panorama(r,1.82+band)*(.072+.127*f)*smoothstep(.24,1.1,baseHeight);
    }else if(kind==15.){
      col*=1.24;
      alpha=clamp(alpha*1.13,.06,.96);
    }else{
      if(kind==0.&&metal>.6){
        // The sky is already included in a polished metal's reflection.
        // Smooth over the cones covered by the subpixel projector rings.
        float spread=smoothstep(.012,.63,band);
        vec3 env=panorama(r,1.21+rough*3.4+3.18*spread);
        vec3 metalLight=env*(.887+.11*f)*(.44+.56*tint);
        col=mix(col,metalLight,.82-.17*spread);
        col+=vec3(.295,.279,.245)*reflectedStrip(r,.55,band)*surfaceLight;
      }else col*=vec3(1.03,1.08,1.13)+vec3(.49,.44,.38)*surfaceLight;
    }
    vec3 excess=max(vec3(0.),col-.736);
    col-=excess*excess/(.276+excess);
    float depthFog=smoothstep(6.,84.,length(W-cameraPosition));
    col=mix(col,vec3(.8,.86,.91),depthFog*.43);
  #else
  if(W.y>2.15&&kind!=5.)col*=mix(.571,1.,1.-smoothstep(2.15,3.11,W.y));
  #endif
  #ifdef CENTRE_BRAKE
    // The inactive red cover is passive. Keep the individual reflector
    // cells only at distances where they still occupy a full pixel.
    float grain=1.-smoothstep(.004,.014,fwidth(modelPoint.x));
    float cell=.83+.17*grain*cos(442.*modelPoint.x);
    vec3 lens=vec3(.205,.019,.023)*(.56+.42*illumination)+.024*col;
    col=mix(lens,vec3(1.,.058+.112*cell,.032),rearSwitch.y);
  #else
    col+=glow*min(1.6,sqrt(energy));
  #endif
  #ifdef TURN_LENS
    // Illuminate only the lamp bank on the indicated side. The mask
    // follows the existing lamp mesh as the body moves and turns.
    if(modelPoint.x*flasher>0.){
      #ifdef FRONT_TURN
        float hot=1.;
      #else
        vec2 q=(vec2(abs(modelPoint.x)-.748,modelPoint.y-.740))/vec2(.057,.044);
        float hot=1.-smoothstep(.24,1.32,length(q));
        alpha=max(alpha,hot*.86);
      #endif
      col+=hot*vec3(1.04,.572,.071);
    }
  #endif
  col=col*exposure;
  gl_FragColor=vec4(min(vec3(1.),col),alpha);
}`
function classify(name){
  if(name==='GarageSection')return 13
  if(name==='Floor')return 1
  if(name.startsWith('Enamel'))return 2
  if(name==='Glazing')return 15
  if(name==='Registration')return 16
  if(name==='Lens')return 3
  if(name==='Concrete'||name==='Wall')return 4
  if(name==='PaintLine')return 5
  if(['Leather','LeatherMark','AirbagCover'].includes(name))return 10
  if(['Cowl','SailTrim','Plastics','DashPad'].includes(name))return 11
  if(name==='Headliner')return 12
  if(['Cloth','Black','Dial','Control','Flocking','WeatherSeal','Louvres'].includes(name))return 6
  if(['Rubber','RaisedRubber','TreadCut'].includes(name))return 7
  if(['Alloy','CastIron','RimBarrel'].includes(name))return 8
  if(['Liner','VentWell'].includes(name))return 9
  return 0
}
export function lighting(stage,maps,car,day){
  const lettering=plateSurfaces()
  const used=new Map(),faded=new Map(),panels=new Map(),brightwork=new Map(),hoods=new Map(),surrounds=new Set()
  for(const mount of Object.values(stage.mounts))mount.traverse(o=>{
    if(o.isMesh&&['Black','Grille','MirrorRim'].includes(o.material.name))surrounds.add(o)
  })
  const shared={...day?.uniforms,flasher:{value:0},rearSwitch:{value:new T.Vector2()},car:{value:new T.Vector4()},bounds:{value:new T.Vector2(car.width/2,car.wb)},
    probe:{value:maps.probe},floorBake:{value:maps.ground},exposure:{value:1}}
  const parkedTail=new Map()
  stage.root.traverse(o=>{
    if(!o.isMesh||o.userData.exterior||o.material.name.startsWith('Mirror_'))return
    if(o.userData.registration)lettering.attach(o)
    const tail=o.name==='Body_Tail',stationary=o.name==='Sedan_Tail'
    // Other vehicle families also use a material named Tail. Never
    // let a neighbouring car inherit the driver's electrical switches.
    if(stationary){
      if(!parkedTail.has(o.material))parkedTail.set(o.material,o.material.clone())
      o.material=parkedTail.get(o.material)
    }
    const indicator=stage.course.signals&&({Body_Indicator:{TURN_LENS:1,FRONT_TURN:1},Body_Lens:{TURN_LENS:1}})[o.name]
    const backlight=o.name==='Body_Glazing'
    if(tail||indicator||backlight)o.material=o.material.clone()
    const sedan=maps.door&&/^(Body|Sedan)_Enamel$/.test(o.name)
    const trim=/^(Body|Sedan)_Chrome$/.test(o.name)
    const boot=maps.boot&&/^(Body|Sedan)_Enamel$/.test(o.name)
    const upper=maps.upper&&/^(Body|Sedan)_(Enamel|Glazing)$/.test(o.name)
    const rear=maps.hatch&&/^Golf_(Enamel|Grille|Tail|Chrome)$/.test(o.name)
    if(trim||rear||sedan||upper||boot||surrounds.has(o)){
      const variants=trim?brightwork:rear||sedan||upper||boot?panels:hoods
      if(!variants.has(o.material))variants.set(o.material,o.material.clone())
      o.material=variants.get(o.material)
    }
    const m=o.material
    if(m.name==='Joint'||m.name==='Reverse'){o.visible=false;return}
    if(!used.has(m)){
      const kind=surrounds.has(o)?14:classify(m.name),alpha=m.name==='Glazing'?.177:m.opacity
      const material=new T.ShaderMaterial({name:m.name,vertexShader:vertex,fragmentShader:fragment,
        // The compiler can discard all extra mirror / noise / coat lookups
        // for unrelated surfaces. Instances share the resulting program.
        defines:{...indicator,...(backlight?{REAR_WINDOW:1}:{}),...(tail?{B17_TAIL:1,ACTIVE_REAR:1}:stationary?{B17_TAIL:1}:{}),...(m.name==='Brake'?{CENTRE_BRAKE:1}:{}),...(trim?{BOOT_TRIM:1}:{}),...(boot?{SEDAN_BOOT:1}:{}),...(upper?{SEDAN_UPPER:1}:{}),KIND:kind.toFixed(1),...(day?{DAYLIGHT:1}:{}),...(stage.traffic?{TRAFFIC:1}:{}),...(stage.course.outdoor?.grade?{HILL:1}:{}),...(stage.course?.id==='exit'&&kind===1?{NARROW_SPACE:1}:{}),...(stage.course?.id==='posts'&&kind===1?{DOUBLE_POSTS:1}:{}),...(rear?{HATCHBACK:1}:sedan?{SEDAN_PANEL:1}:{})},
        uniforms:{...shared,...(boot?{bootFinish:{value:maps.boot}}:{}),...(upper?{upperFinish:{value:maps.upper}}:{}),tint:{value:m.color.clone().convertLinearToSRGB()},
          glow:{value:m.emissive.clone().convertLinearToSRGB()},
          energy:{value:m.emissiveIntensity},surface:{value:new T.Vector4(m.roughness,m.metalness,kind,alpha)},
          textureA:{value:kind===16?m.map:rear?maps.hatch:sedan?maps.door:maps[m.name]||(kind===10||kind===11||kind===12||kind===13?maps.Concrete:maps.Floor)}},
        transparent:m.transparent,side:m.side,depthWrite:!m.transparent})
      used.set(m,material)
    }
    o.material=used.get(m)
  })
  function cutawayMaterial(o){
    if(!o.isMesh)return
    // A body cutaway changes only opacity. Keep shared shadow buffers,
    // reflection targets and image samplers bound to their original textures.
    const m=o.material
    const mat=new T.ShaderMaterial({name:m.name,vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,
      defines:{...m.defines},side:m.side,
      uniforms:{...m.uniforms,surface:{value:m.uniforms.surface.value.clone()}}})
    mat.uniforms.surface.value.w=.168;mat.transparent=true;mat.depthWrite=false
    faded.set(o,[o.material,mat])
  }
  stage.hero.getObjectByName('Body').traverse(cutawayMaterial)
  for(const child of stage.hero.children)if(child.userData.registration)cutawayMaterial(child)
  return {
    update(f,cutaway=false,inside=false){
      if(f.model)shared.bounds.value.set(cars[f.model].width/2,cars[f.model].wb)
      shared.flasher.value=f.flash||0
      shared.rearSwitch.value.set(f.gear==='R'?1:0,T.MathUtils.smoothstep(f.brake,.025,.146))
      shared.car.value.set(f.x,f.z,Math.cos(f.yaw),Math.sin(f.yaw))
      shared.exposure.value=inside==='macro'?1.36:inside?1.128:1
      for(const [o,mats] of faded)o.material=mats[Number(cutaway)]
      for(const [m,k] of used)if(m.name==='Brake')k.uniforms.energy.value=m.emissiveIntensity
    },
    dispose(){lettering.dispose();for(const m of used.values())m.dispose();for(const pair of faded.values())pair[1].dispose()}
  }
}
