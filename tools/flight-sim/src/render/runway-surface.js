// Coordinates and wear are shared by the dry overlay, aggregate finish,
// wet paint and wet asphalt. Rough mineral peaks break up the edge of a
// tread. Use unperturbed derivatives to avoid blurring it at close range.
export function coverage(mask){
  return `
    float farEnd=step(.5*(rubberEnds.y+rubberEnds.w),station);
    vec2 centre=mix(rubberEnds.xy,rubberEnds.zw,farEnd);
    vec2 offset=(vec2(field.x,station)-centre)*mix(1.,-1.,farEnd)/vec2(24.,1024.);
    vec2 historyUv=vec2(.5+offset.x,.75-.5*(farEnd+offset.y));
    float grainBreak=clamp((grit-.098)*7.,-.52,.84);
    vec2 wornUv=historyUv+grainBreak*vec2(.0026,.00011);
    float deposit=textureGrad(${mask},wornUv,dFdx(historyUv),dFdy(historyUv)).a;
    float edge=1.-smoothstep(.435,.498,max(abs(offset.x),abs(offset.y)));
    rubber=clamp(deposit*(1.+(.56-grainBreak)*(1.-deposit)),0.,1.)*edge;
  `
}

// FAA AC 150/5370-10H P-621, 6 mm transverse cuts on 38 mm centres.
// Representative dimensions only. Average subpixel cuts before Nyquist.
export const runwayBed=`
  vec2 field=vMapUv*vec2(18.,-18.);
  vec2 footprint=max(fwidth(field),vec2(.0008));
  float across=abs(field.x);
  float station=-field.y;
  float grit=sampledDiffuseColor.r;
  float seam=abs(fract(field.x*.2+.5)-.5)*5.;
  float joint=(1.-smoothstep(.007,.011+footprint.x,seam))*min(1.,.022/footprint.x);
  joint*=step(2.,across)*step(across,29.);
  float pixel=footprint.y/.038;
  float cut=abs(fract(station/.038+.5)-.5);
  float groove=clamp((.003/.038-cut)/pixel+.5,0.,min(1.,.006/.038/pixel));
  groove=mix(groove,.006/.038,smoothstep(.18,.49,pixel))*(1.-smoothstep(27.,28.,across));
  float rubber=0.;
  #ifdef USE_ROUGHNESSMAP
    ${coverage('roughnessMap')}
  #endif
`

// Shared by concrete and both paint colours. The pigment covers the
// aggregate, but the expansion gap passes through the entire surface.
export const apronTile=19
export const apronJoint=`
  vec2 block=vMapUv*3.;
  vec2 seam=abs(fract(block+.5)-.5);
  vec2 aa=max(fwidth(block),vec2(.001));
  vec2 cut=1.-smoothstep(vec2(.003),aa+.003,seam);
  float joint=max(cut.x*min(.42,.014/aa.x),cut.y*min(.42,.014/aa.y));
`
export const apronPigment=`
  float loss=.31*(1.-smoothstep(.14,.42,grain));
  vec3 pigment=diffuse*(.68+.18*smoothstep(.16,.52,grain));
  #ifdef USE_COLOR
    pigment*=vColor.rgb;
  #endif
  diffuseColor.rgb=mix(pigment,sampledDiffuseColor.rgb,loss)*(1.-joint);
`

// Both paving batches store airport-local x and station in the map UVs.
// A single pair of broad lobes approximates the four wing-root lenses.
// Keep the heading, range and cut-off identical across the material joint.
export const approachBeam=`
  uniform vec4 approachAircraft,approachLamp;
  vec3 landingBeam(vec2 field,float response,float surfaceY){
    if(approachAircraft.w<=.001)return vec3(0.);
    vec2 delta=field-approachAircraft.xy;
    vec2 heading=vec2(sin(approachAircraft.z),-cos(approachAircraft.z));
    float ahead=dot(heading,delta)-approachLamp.z;
    if(ahead<=2.||ahead>=203.)return vec3(0.);
    float side=abs(dot(vec2(-heading.y,heading.x),delta));
    float lateral=(side-4.85)/(1.8+ahead*.129);
    if(abs(lateral)>3.5)return vec3(0.);
    float height=approachLamp.x-surfaceY-ahead*(.098-approachLamp.y);
    float vertical=height/(.3+.103*ahead);
    float focus=exp(-lateral*lateral-vertical*vertical);
    float fade=smoothstep(2.,22.,ahead)*(1.-smoothstep(91.,203.,ahead));
    return vec3(1.,.896,.717)*response*approachAircraft.w*focus*fade;
  }
`

export const pavementBeam=approachBeam+`
  uniform vec4 bellyBeacon;
  // A wet ground pixel reflects the lower light towards the eye if its
  // microfacet normal bisects those two directions. The elongated glint
  // therefore turns with the eye and breaks up over dry or recessed areas.
  vec3 wetBeacon(vec2 field,float water,float rough,float response){
    if(bellyBeacon.w<=.001||cameraPosition.y<=0.)return vec3(0.);
    vec3 surface=vec3(field.x,0.,field.y);
    vec3 l=bellyBeacon.xyz-surface;
    float r2=dot(l,l);
    if(r2>=1600.)return vec3(0.);
    l*=inversesqrt(max(.0001,r2));
    vec3 v=normalize(cameraPosition-surface);
    vec3 h=normalize(v+l);
    float nl=max(.001,l.y);
    float nv=max(.001,v.y);
    float alpha=mix(.216,.064,water)+.046*rough;
    float a2=alpha*alpha;
    float d=1.-(1.-a2)*h.y*h.y;
    float distribution=.31831*a2/(d*d);
    float masking=.5/(nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl));
    float f=.020+.98*pow(clamp(1.-dot(l,h),0.,1.),5.);
    float film=distribution*masking*f*(.12+.88*water);
    float power=bellyBeacon.w*(1.-smoothstep(625.,1600.,r2))*nl/max(1.,r2);
    // Relative energy in scene-linear units, with no additional shadow pass.
    return vec3(1.,.034,.011)*power*(1.35*film+.24*response);
  }
`
