// The opaque asphalt writes a water mask into the unused alpha channel
// of the HDR driver image. The lens always outputs opaque pixels. Reuse
// the existing frame and its depth so signals and tail lights move with
// their source, without another world render or colour history.
export const wetReflection=`
uniform vec3 wetHaze;
vec3 wetRoad(vec3 base,vec3 eye,float z,float film){
  vec3 n=cross(dFdx(eye),dFdy(eye));
  vec3 up=vec3(worldFromEye[0].y,worldFromEye[1].y,worldFromEye[2].y);
  if(film<.025||z<1.05||z>74.)return base;
  n*=inversesqrt(max(1e-22,dot(n,n)));
  // Discontinuities alongside car tyres and narrow lane markings.
  if(abs(dot(n,up))<.94)return base;
  if(dot(n,up)<0.)n=-n;
  // The depth buffer loses precision along a shallow line of sight.
  // Keep a level street level, but retain the grade of ramps.
  n=normalize(mix(up,n,smoothstep(.00045,.004,1.-dot(n,up))));
  vec3 ray=reflect(eye/z,n);
  vec4 stepClip=eyeProjection*vec4(mat3(worldFromEye)*ray,0.);
  if(stepClip.w<.25)return base;
  // Fractional screen distance to the vanishing point of the reflected ray.
  vec2 span=.5*stepClip.xy/stepClip.w-(coord-.5);
  float horizon=clamp(dot(ray,up),0.,1.);
  float edge=1.-smoothstep(24.,70.,z);
  float fresnel=.045+.46*pow(1.-horizon,4.);
  // A continuous film above the aggregate preserves a sharper skyline.
  float standing=smoothstep(.945,.997,film);
  float strength=edge*fresnel*film*(1.+.72*standing);
  if(strength<.007)return base;
  // Use diffuse sky radiance beyond the last depth sample and soften
  // the broken silhouettes of distant trees near the horizon.
  vec3 sky=mix(base,wetHaze*.56,.52);
  float cutoff=smoothstep(14.,45.,z);
  if(z>=45.)return mix(base,sky,strength*.83);
  float inverseFar=inverseProjection[2][3]+inverseProjection[3][3];

  float prior=0.;
  for(int i=0;i<10;i++){
    float t=.052+.105*float(i);
    vec2 uv=coord+t*span;
    if(any(greaterThan(abs(uv-.5),vec2(.498))))break;
    float sampleZ=distanceZ(uv);
    // Sky has no depth. Reuse the diffuse horizon instead of treating
    // the far plane as a wall at a finite distance from the puddle.
    if(sampleZ*inverseFar>.998)break;
    float hit=1.-z/sampleZ;
    // Skip pixels in front of the puddle (dashboard, pillars and closer traffic).
    if(hit<.009||hit>t+.008){prior=t;continue;}
    if(hit<prior-.088)continue;
    vec2 at=coord+span*hit;
    float checkZ=distanceZ(at);
    float confidence=1.-smoothstep(.018,.18,abs(checkZ-sampleZ)/sampleZ);
    if(confidence<.02)continue;
    vec4 source=texture2D(image,at);
    if(source.a<.91)continue;
    // Coarse aggregate scatters light along the viewing direction.
    vec2 blur=(span*(.021+.048*(1.-film))+.76*stepUV)*(1.-.68*standing);
    vec3 soft=(texture2D(image,at+blur).rgb+texture2D(image,at-blur).rgb)*.5;
    vec3 light=mix(source.rgb,soft,.60);
    light=mix(light,texture2D(scatterImage,at).rgb,.38-.21*standing);
    // Preserve the soft, sky-coloured lobe at the edge of an occluder.
    vec2 margin=.5-abs(at-.5);
    float visible=smoothstep(.0,.115,min(margin.x,margin.y));
    vec3 reflection=mix(sky,min(light,vec3(1.55)),visible*confidence*(1.-cutoff));
    return mix(base,reflection,strength*.83);
  }
  return mix(base,sky,strength*.83);
}`
