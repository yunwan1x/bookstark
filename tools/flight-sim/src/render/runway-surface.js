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
