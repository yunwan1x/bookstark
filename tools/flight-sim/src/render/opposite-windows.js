// Deck coordinates, metres. Fit |X| over (Y,Z) on each welded side
// pane, using its face vertices, edge midpoints and triangle centroids.
// The forward cheeks need a cubic residual. The rear panes are close to
// quadrics. These numbers describe our loft, not manufacturer dimensions.
// In order: sill, aft post, head rail, forward post. Each line normal
// accounts for the local pane slope, converting YZ offsets to metres on
// the glass. Tests tie the calibration to both real airframe meshes.
const boeing=[
  {centre:[1.70647,1.5488,-2.6706],slope:[-.98971,.56548],
    curve:[-.43489,.60283,-.36043],bow:[-.24497,.51372,-.52692,.28862],
    edges:[[-1.22422,-.10595,-.45496],[-.95887,.89291,-.36083],
      [1.29390,.14659,-.49440],[1.40221,-1.25697,-.51050]],radius:.029},
  {centre:[2.10905,1.4802,-1.7208],slope:[-.69996,.21110],
    curve:[-.17738,.11776,-.11754],bow:[0,0,0,0],
    edges:[[-1.16127,-.03362,-.38913],[-.67894,.87224,-.38636],
      [1.25194,.09350,-.43696],[.90934,-.87069,-.39081]],radius:.029}
]
const airbus=[
  {centre:[2.00680,1.5391,-2.3214],slope:[-.60145,.66482],
    curve:[-.30396,.51813,-.22096],bow:[-.10283,.32245,-.45471,.12574],
    edges:[[-1.08096,-.06991,-.44690],[-.54342,1.05121,-.50055],
      [1.09459,.13705,-.47213],[1.20741,-1.29623,-.63942]],radius:.074},
  {centre:[2.48498,1.4848,-1.4404],slope:[-.36458,.41350],
    curve:[-.15713,.11452,-.04251],bow:[0,0,0,0],
    edges:[[-1.02908,.01241,-.38422],[.27518,.99519,-.31994],
      [1.06553,.11813,-.40267],[.46746,-1.05047,-.34342]],radius:.1}
]
export const oppositePanes=wide=>wide?airbus:boeing

// Only bake the two panes for the active airframe. No extra texture,
// ray loop, uniforms or render pass are required.
export function oppositeWindows(wide){
  const vector=a=>'vec'+a.length+'('+a.map(n=>n.toFixed(5)).join(',')+')'
  const [forward,aft]=oppositePanes(wide).map(({centre,slope,curve,bow,edges,radius})=>
    'farPane(start,travel,width,'+[centre,slope,curve,bow,...edges].map(vector).join(',')+','+radius+')')
  return `
  vec2 farPane(vec3 start,vec3 travel,float width,vec3 centre,vec2 slope,
      vec3 curve,vec4 bow,vec3 sill,vec3 aftPost,vec3 rail,vec3 forePost,float radius){
    vec2 p=start.yz-centre.yz;
    vec2 v=travel.yz;
    mat2 Q=mat2(curve.x,.5*curve.y,.5*curve.y,curve.z);
    vec2 bend=Q*p;
    // Solve for the outward crossing of the curved cheek. Choose the
    // stable root even when the ray is nearly parallel to the tangent.
    float a=dot(v,Q*v);
    float b=abs(travel.x)-dot(v,slope+2.*bend);
    float c=abs(start.x)+centre.x+dot(p,slope+bend);
    float disc=b*b-4.*a*c;
    if(disc<.0025||(b<0.&&a>=0.))return vec2(1.,7.);
    float rate=sqrt(disc);
    float t=b>=0.?2.*c/(b+rate):(b-rate)/(2.*a);
    vec2 q=p+v*t;
    if(t<.05||t>7.2||any(greaterThan(abs(q),vec2(.76,1.23)+width)))return vec2(1.,7.);
    // One Newton correction for the cubic bow of the forward pane.
    // The zero coefficients on the rear pane fold away at compile time.
    vec3 powers=q.xxy*q.xyy;
    vec2 grad=vec2(dot(bow.xyz*vec3(3.,2.,1.),powers),
                   dot(bow.yzw*vec3(1.,2.,3.),powers));
    t+=dot(grad,q)/(3.*max(.08,rate-dot(grad,v)));
    if(t<.1||t>7.||t*abs(travel.x)-abs(start.x)<1.)return vec2(1.,7.);
    vec3 hit=vec3(p+v*t,1.);
    vec2 edge=vec2(max(dot(sill,hit),dot(rail,hit)),
                   max(dot(forePost,hit),dot(aftPost,hit)));
    // Match the inner 16 mm reveal of the exterior laminate.
    edge+=radius+.016;
    float aperture=length(max(edge,0.))+min(max(edge.x,edge.y),0.)-radius;
    return vec2(aperture,t);
  }
  vec2 farWindow(vec3 start,vec3 travel,float width){
    // A ray heading out of the near side, or too nearly along the
    // centreline to reach the other side, must not show a lit window.
    if(start.x*travel.x>=0.||7.*abs(travel.x)<abs(start.x)+1.-width)return vec2(1.,7.);
    vec2 forwardGlass=`+forward+`;
    vec2 aftGlass=`+aft+`;
    return forwardGlass.x<aftGlass.x?forwardGlass:aftGlass;
  }`
}
