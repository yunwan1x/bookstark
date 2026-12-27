// Solar film, empty seats and the opposite window are evaluated along
// the actual view ray. This gives side glass varying parallax in a mirror
// without drawing or sorting a separate transparent car for each row.
export const parkedGlass=`
varying vec3 eyeLocal;
uniform float tallRoof,occupied;
#ifdef PASSING_CABIN
uniform float jacketTint;
#endif
float upholsteryHit(vec3 p,vec3 d,vec3 center,vec3 halfSize){
  vec3 u=(p-center)/halfSize,v=d/halfSize;
  float t=max(0.,-dot(u,v)/max(dot(v,v),.0001));
  vec3 w=u+v*t;
  return 1.-smoothstep(.85,1.043,length(w*abs(w)));
}
// Occupants have a rounded silhouette. Use the closest approach to
// an ellipsoid, leaving the flatter superellipsoids for seat upholstery.
float headHit(vec3 p,vec3 d,vec3 center,vec3 radii){
  vec3 u=(p-center)/radii,v=d/radii;
  vec3 delta=u+v*max(0.,-dot(u,v)/max(dot(v,v),.0001));
  return 1.-smoothstep(.827,1.09,dot(delta,delta));
}
vec3 throughGlass(vec3 entrance,vec3 dimensions,vec3 sky,float shade){
  vec3 ray=normalize(-eyeLocal)/dimensions;
  float side=sign(ray.x);
  float ty=(.491-side*entrance.x-.23*(entrance.y-.605))/max(.001,abs(ray.x)+.23*ray.y);
  float tf=(entrance.z+.197-.414*(entrance.y-.61))/max(.001,.414*ray.y-ray.z);
  float angle=mix(.426,.117,tallRoof);
  float tb=(mix(.399,.462,tallRoof)-entrance.z-angle*(entrance.y-.62))/max(.001,ray.z+angle*ray.y);
  ty=ty<.16?9.:ty;tf=tf<.16?9.:tf;tb=tb<.16?9.:tb;
  float travel=min(ty,min(tf,tb));
  vec3 far=entrance+travel*ray;
  float sill=ty<travel+.0001?.615+.096*far.z:tf<tb?.62:.681;
  float aperture=smoothstep(sill,sill+.012,far.y)*(1.-smoothstep(.908,.93,far.y));
  float post=ty<travel+.0001?
    smoothstep(.007,.019,abs(far.z-.052))*smoothstep(.004,.017,abs(far.z-.209)):
    1.-smoothstep(.313,.341,abs(far.x));
  // Two rows at fixed positions in vehicle coordinates, seen from either
  // end or across the cabin. The dark gap between the seats is intentional.
  float seat=0.,head=0.,guides=0.;
  for(int i=0;i<2;i++){
    float x=i==0?-.226:.226;
    seat=max(seat,upholsteryHit(entrance,ray,vec3(x,.509,.036),vec3(.133,.204,.032)));
    head=max(head,upholsteryHit(entrance,ray,vec3(x,.756,.051),vec3(.072,.072,.017)));
    head=max(head,upholsteryHit(entrance,ray,vec3(x,.703,.266),vec3(.065,.064,.020)));
    seat=max(seat,upholsteryHit(entrance,ray,vec3(x,.485,.263),vec3(.176,.188,.035)));
    guides=max(guides,upholsteryHit(entrance,ray,vec3(x+.033,.702,.048),vec3(.004,.032,.003)));
    guides=max(guides,upholsteryHit(entrance,ray,vec3(x-.033,.702,.048),vec3(.004,.032,.003)));
  }
  float inside=max(seat,head);
  vec3 lining=mix(vec3(.006,.009,.011),vec3(.049,.057,.059),smoothstep(.81,.96,far.y));
  vec3 textile=vec3(.022,.026,.029)*(1.-.72*inside)+vec3(.034,.036,.032)*4.*inside*(1.-inside);
  #ifdef SEAL_LAMPS
  // The burgundy headrests are seen through a dark solar film.
  textile+=vec3(.025,.006,.004)*(.24+.76*max(head,seat));
  #endif
  float film=mix(.385,.127,smoothstep(.021,.115,entrance.z));
  vec3 visible=mix(lining,vec3(.77,.93,.96)*min(vec3(1.21),sky)*film+.014,aperture*post);
  visible=mix(visible,textile,inside);
  visible=mix(visible,vec3(.061,.066,.069),guides*.78);
  #ifdef SEAL_LAMPS
  // Project the wheel rim, mirror and mount at their own depths. They
  // move behind the glass as the observer passes the nose of the car.
  if(entrance.z<-.06&&ray.z>.005){
    vec2 wheel=entrance.xy+ray.xy*((-.096-entrance.z)/ray.z)-vec2(-.208,.606);
    float radius=length(wheel*dimensions.xy);
    float hoop=(1.-smoothstep(.011,.023,abs(radius-.177)))*smoothstep(.027,.084,-.056-entrance.z);
    visible=mix(visible,vec3(.13,.042,.036),hoop);
    vec2 mirror=abs(entrance.xy+ray.xy*((-.059-entrance.z)/ray.z)-vec2(.0,.899));
    float oval=length(max(vec2(0.),mirror-vec2(.051,.014)));
    float mount=(1.-smoothstep(.014,.021,oval))*smoothstep(.008,.022,-.059-entrance.z);
    visible=mix(visible,vec3(.006,.009,.012),mount);
  }
  #endif
  if(occupied>.5){
    // The moving cars have a driver on the left. Distances are in the
    // same model space as the seat. The near seat hides a far occupant.
    float drop=.029*tallRoof;
    float coat=headHit(entrance,ray,vec3(-.212,.588-drop,.001),vec3(.127,.148,.054));
    float neck=headHit(entrance,ray,vec3(-.214,.707-drop,.007),vec3(.032,.056,.016));
    float face=headHit(entrance,ray,vec3(-.215,.766-drop,-.005),vec3(.043,.072,.019));
    float nose=headHit(entrance,ray,vec3(-.215,.754-drop,-.023),vec3(.009,.014,.004));
    float jaw=headHit(entrance,ray,vec3(-.215,.729-drop,-.012),vec3(.034,.032,.011));
    face=max(max(face,nose),jaw);
    float hair=headHit(entrance,ray,vec3(-.215,.809-drop,.001),vec3(.047,.053,.022));
    hair=max(hair,headHit(entrance,ray,vec3(-.215,.783-drop,.009),vec3(.044,.062,.015)));
    float nearSide=smoothstep(.15,.4,-entrance.x)*(1.-smoothstep(.016,.116,entrance.z));
    // Through the front pane the driver's head, shoulders and collar
    // occlude the head restraint and both guides. From behind it is
    // the seat back which covers them.
    float front=smoothstep(.23,.68,-normalize(eyeLocal).z)*(1.-smoothstep(-.018,.021,entrance.z));
    float exposed=max(max(nearSide,front),1.-inside);
    vec3 fabric=vec3(.016,.021,.027),skin=vec3(.060,.044,.032);
    #ifdef PASSING_CABIN
    // Project into head space. Only near cars need the modelling of
    // the hairline, brow, belt and the warmer side of the silhouette.
    if(front>.01){
      vec3 size=vec3(.044,.072,.020);
      vec3 u=(entrance-vec3(-.215,.766-drop,-.005))/size;
      vec3 v=normalize(ray/size);
      vec3 delta=u-v*dot(v,u);
      vec3 surface=delta-v*sqrt(max(0.,1.-dot(delta,delta)));
      float profile=smoothstep(-.84,-.32,surface.z);
      hair*=mix(1.,smoothstep(.336,.541,surface.y+.29*profile+.065*surface.x+.037*sin(7.*surface.x)),front);
      float brow=length((vec2(abs(surface.x),surface.y)-vec2(.396,.014))*vec2(3.1,10.5));
      float shadow=1.-smoothstep(.27,1.32,brow);
      float diffuse=clamp(.727+.145*surface.y-.23*surface.x-.122*shadow+.044*nose,.49,1.03);
      skin*=mix(1.,diffuse,front);
      vec2 torso=entrance.xy+ray.xy*((-.027-entrance.z)/max(.0001,ray.z));
      float band=abs(torso.x+.279-.67*(.66-drop-torso.y));
      float belt=1.-smoothstep(.011,.016,band);
      fabric=mix(vec3(.012,.023,.036),vec3(.057,.047,.039),jacketTint*jacketTint)*(1.-.71*belt);
    }
    #endif
    visible=mix(visible,fabric,coat*exposed);
    visible=mix(visible,skin,max(face,neck)*exposed);
    visible=mix(visible,vec3(.004,.004,.006),hair*exposed);
  }
  if(occupied>1.5){
    float jacket=headHit(entrance,ray,vec3(.235,.541,.167),vec3(.12,.157,.048));
    float face=headHit(entrance,ray,vec3(.235,.723,.155),vec3(.05,.082,.021));
    float hair=headHit(entrance,ray,vec3(.235,.767,.164),vec3(.055,.06,.023));
    float exposed=max(smoothstep(.18,.4,entrance.x),1.-inside);
    visible=mix(visible,vec3(.013,.016,.024),jacket*exposed);
    visible=mix(visible,vec3(.071,.053,.039),face*exposed);
    visible=mix(visible,vec3(.007,.007,.01),hair*exposed);
  }
  #ifdef PASSING_CABIN
  if(entrance.z<-.04&&ray.z>.008){
    // The wheel is behind the base of the screen. The mirror stem
    // extends to the header and remains ahead of the driver.
    vec2 wheel=entrance.xy+ray.xy*((-.094-entrance.z)/ray.z)-vec2(-.215,.584);
    float rim=abs(length(wheel*dimensions.xy)-.179);
    float hoop=(1.-smoothstep(.012,.023,rim))*smoothstep(.023,.068,-.051-entrance.z);
    vec2 mirror=abs(entrance.xy+ray.xy*((-.047-entrance.z)/ray.z)-vec2(0.,.884));
    float lens=length(max(vec2(0.),mirror-vec2(.053,.015)));
    float stem=(1.-smoothstep(.01,.016,mirror.x))*step(.884,entrance.y);
    float mount=max(stem,1.-smoothstep(.009,.015,lens))*smoothstep(0.,.018,-.047-entrance.z);
    visible=mix(visible,vec3(.01,.013,.016),max(mount,hoop));
  }
  #endif
  return visible*mix(.66,1.,shade);
}`
