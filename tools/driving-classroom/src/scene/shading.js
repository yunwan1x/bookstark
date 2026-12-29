import * as T from 'three'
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
uniform float energy,exposure;
uniform vec2 bounds;
uniform sampler2D probe,floorBake,textureA;
varying vec3 W,N,modelPoint,across,along;
varying vec2 coord;
vec3 panorama(vec3 r,float blur){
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
  vec3 n=normalize(N);
  if(!gl_FrontFacing)n=-n;
  float cavity=1.,recess=0.;
  #ifdef SEDAN_PANEL
    n=panelNormal(n,cavity,recess);
  #else
    if(KIND==2.)n=finishNormal(n);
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
  float h=clamp(W.y/1.2,.0,1.);
  float under=clamp(W.y/.303,0.,1.);
  float d2=lightFootprint(W.xz);
  float illumination=.69+.37/(1.+.196*d2);
  float hemi=.66+.34*n.y;
  vec3 col=tint*(.255+.69*hemi*hemi)*illumination*(.63+.37*under);
  // The radiance capture has a fixed world position. A local box
  // correction steers glossy rays toward neighbouring walls and lamps.
  float band=clamp(length(fwidth(n))*.48,0.,1.);

  if(kind==1.){
    vec2 floorUV=vec2(.5+W.x/54.,.5-(W.z+2.7)/18.);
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
    col=sum/alpha;
  }else if(kind==3.){
    col=mix(panorama(r,2.09+band),tint,.17)*.532;
    col+=vec3(.72,.78,.84)*reflectedStrip(r,.81,band);
    alpha=clamp(alpha+.64*f,.065,.88);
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
    float edge=1.-.22*exp(-max(0.,W.y)*5.);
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
      col*=.696+.304*smoothstep(.005,.113,W.y);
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
      float shade=.922-.332*smoothstep(.337,.635,W.y);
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
  #ifdef HATCHBACK
    col*=1.-.84*coverJoint(modelPoint);
  #endif
  if(W.y>2.15&&kind!=5.)col*=mix(.571,1.,1.-smoothstep(2.15,3.11,W.y));
  col+=glow*min(1.6,sqrt(energy));
  col=col*exposure;
  gl_FragColor=vec4(min(vec3(1.),col),alpha);
}`
function classify(name){
  if(name==='GarageSection')return 13
  if(name==='Floor')return 1
  if(name.startsWith('Enamel'))return 2
  if(name==='Glazing')return 15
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
export function lighting(stage,maps,car){
  const used=new Map(),faded=new Map(),panels=new Map(),hoods=new Map(),surrounds=new Set()
  for(const mount of Object.values(stage.mounts))mount.traverse(o=>{
    if(o.isMesh&&['Black','Grille','MirrorRim'].includes(o.material.name))surrounds.add(o)
  })
  const shared={car:{value:new T.Vector4()},bounds:{value:new T.Vector2(car.width/2,car.wb)},
    probe:{value:maps.probe},floorBake:{value:maps.ground},exposure:{value:1}}
  stage.root.traverse(o=>{
    if(!o.isMesh||o.material.name.startsWith('Mirror_'))return
    const sedan=maps.door&&/^(Body|Sedan)_Enamel$/.test(o.name)
    const rear=maps.hatch&&/^Golf_(Enamel|Grille|Tail|Chrome)$/.test(o.name)
    if(rear||sedan||surrounds.has(o)){
      const variants=rear||sedan?panels:hoods
      if(!variants.has(o.material))variants.set(o.material,o.material.clone())
      o.material=variants.get(o.material)
    }
    const m=o.material
    if(m.name==='Joint'){o.visible=false;return}
    if(!used.has(m)){
      const kind=surrounds.has(o)?14:classify(m.name),alpha=m.name==='Glazing'?.177:m.opacity
      const material=new T.ShaderMaterial({name:m.name,vertexShader:vertex,fragmentShader:fragment,
        // The compiler can discard all extra mirror / noise / coat lookups
        // for unrelated surfaces. Instances share the resulting program.
        defines:{KIND:kind.toFixed(1),...(stage.course?.id==='posts'&&kind===1?{DOUBLE_POSTS:1}:{}),...(rear?{HATCHBACK:1}:sedan?{SEDAN_PANEL:1}:{})},
        uniforms:{...shared,tint:{value:m.color.clone().convertLinearToSRGB()},
          glow:{value:m.emissive.clone().convertLinearToSRGB()},
          energy:{value:m.emissiveIntensity},surface:{value:new T.Vector4(m.roughness,m.metalness,kind,alpha)},
          textureA:{value:rear?maps.hatch:sedan?maps.door:maps[m.name]||(kind===10||kind===11||kind===12||kind===13?maps.Concrete:maps.Floor)}},
        transparent:m.transparent,side:m.side,depthWrite:!m.transparent})
      used.set(m,material)
    }
    o.material=used.get(m)
  })
  stage.hero.getObjectByName('Body').traverse(o=>{
    if(!o.isMesh)return
    const mat=o.material.clone()
    Object.assign(mat.uniforms,shared)
    mat.uniforms.surface.value.w=.168;mat.transparent=true;mat.depthWrite=false
    faded.set(o,[o.material,mat])
  })
  return {
    update(f,cutaway=false,inside=false){
      shared.car.value.set(f.x,f.z,Math.cos(f.yaw),Math.sin(f.yaw))
      shared.exposure.value=inside==='macro'?1.36:inside?1.128:1
      for(const [o,mats] of faded)o.material=mats[Number(cutaway)]
      for(const [m,k] of used)if(m.name==='Reverse'||m.name==='Brake')k.uniforms.energy.value=m.emissiveIntensity
    },
    dispose(){for(const m of used.values())m.dispose();for(const pair of faded.values())pair[1].dispose()}
  }
}
