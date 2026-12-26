// Solar film, empty seats and the opposite window are evaluated along
// the actual view ray. This gives side glass varying parallax in a mirror
// without drawing or sorting a separate transparent car for each row.
export const parkedGlass=`
varying vec3 eyeLocal;
uniform float tallRoof,occupied;
float upholsteryHit(vec3 p,vec3 d,vec3 center,vec3 halfSize){
  vec3 u=(p-center)/halfSize,v=d/halfSize;
  float t=max(0.,-dot(u,v)/max(dot(v,v),.0001));
  vec3 w=u+v*t;
  return 1.-smoothstep(.85,1.043,length(w*abs(w)));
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
    float coat=upholsteryHit(entrance,ray,vec3(-.212,.588-drop,.001),vec3(.127,.148,.054));
    float neck=upholsteryHit(entrance,ray,vec3(-.214,.707-drop,.007),vec3(.032,.056,.016));
    float face=upholsteryHit(entrance,ray,vec3(-.215,.773-drop,-.003),vec3(.044,.076,.021));
    float hair=upholsteryHit(entrance,ray,vec3(-.215,.802-drop,.004),vec3(.048,.058,.020));
    float nearSide=smoothstep(.15,.4,-entrance.x)*(1.-smoothstep(.016,.116,entrance.z));
    float exposed=max(nearSide,1.-inside);
    visible=mix(visible,vec3(.016,.021,.027),coat*exposed);
    visible=mix(visible,vec3(.060,.044,.032),max(face,neck)*exposed);
    visible=mix(visible,vec3(.004,.004,.006),hair*exposed);
  }
  if(occupied>1.5){
    float jacket=upholsteryHit(entrance,ray,vec3(.235,.541,.167),vec3(.12,.157,.048));
    float face=upholsteryHit(entrance,ray,vec3(.235,.723,.155),vec3(.05,.082,.021));
    float hair=upholsteryHit(entrance,ray,vec3(.235,.767,.164),vec3(.055,.06,.023));
    float exposed=max(smoothstep(.18,.4,entrance.x),1.-inside);
    visible=mix(visible,vec3(.013,.016,.024),jacket*exposed);
    visible=mix(visible,vec3(.071,.053,.039),face*exposed);
    visible=mix(visible,vec3(.007,.007,.01),hair*exposed);
  }
  return visible*mix(.66,1.,shade);
}`
