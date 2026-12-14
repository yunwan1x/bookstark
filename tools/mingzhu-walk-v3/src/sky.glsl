uniform float dusk;
uniform float nightSky;
uniform float rainSky;
uniform float ibl;
uniform vec3 sunDirection;
uniform sampler2D clouds;
varying vec3 direction;

float skyHash(vec2 p) {
  p = fract(p*vec2(.3183099,.3678794) + .1)*41.13;
  return fract(p.x*p.y*(p.x+p.y));
}

void main() {
  vec3 ray = normalize(direction);
  float h = max(0., ray.y), up = pow(h,.56);
  vec3 horizon = mix(vec3(.745,.815,.836),vec3(.974,.679,.465),dusk);
  vec3 zenith = mix(vec3(.234,.481,.665),vec3(.160,.235,.365),dusk);
  horizon = mix(horizon,vec3(.23,.30,.37),rainSky);
  zenith = mix(zenith,vec3(.115,.153,.20),rainSky);
  vec3 sky = mix(horizon,zenith,up);
  float sun = max(0.,dot(ray,sunDirection));
  sky += mix(vec3(.085,.074,.046),vec3(.24,.104,.03),dusk)*pow(sun,15.)*(1.-rainSky);
  sky = mix(sky,vec3(1.,.975,.84),smoothstep(.99983,.99998,sun)*(1.-rainSky));
  vec2 uv = vec2(atan(ray.z,ray.x)/6.2831853+.5,asin(clamp(h,0.,1.))/1.5707963);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + .5);
  dy.x -= floor(dy.x + .5);
  vec3 field = texture2DGradEXT(clouds,uv,dx,dy).rgb;
  vec2 scale = vec2(-2.,.61);
  float wisps = texture2DGradEXT(clouds,vec2(1.,.12)+uv*scale,dx*scale,dy*scale).r;
  float light = mix(field.g,field.b,dusk)+.16*(wisps-.43);
  vec3 underside = mix(vec3(.53,.60,.69),vec3(.382,.349,.403),dusk);
  vec3 lit = mix(vec3(.971,.963,.927),vec3(1.,.776,.536),dusk);
  vec3 cloud = mix(underside,lit,smoothstep(.06,.94,light));
  cloud += vec3(.18,.149,.086)*pow(sun,7.)*(1.-field.r);
  cloud = mix(cloud,vec3(.225,.268,.322)*(light*.55+.58),rainSky);
  cloud = mix(horizon,cloud,smoothstep(0.,.29,h)*.81+.19);
  float alpha = smoothstep(.013,.92,field.r*(.92+.17*wisps))*smoothstep(.003,.117,h);
  vec3 radiance = mix(sky,cloud,alpha);

  if (nightSky > 0.) {
    vec3 dark = mix(vec3(.165,.213,.272),vec3(.037,.065,.116),pow(h,.39));
    dark = mix(dark,dark*vec3(.74,.76,.82),alpha*.6);
    vec3 moonDir = normalize(vec3(-.36,.24,.80));
    float moon = max(0.,dot(ray,moonDir));
    dark += vec3(.29,.335,.36)*pow(moon,290.);
    dark = mix(dark, vec3(.88,.913,.865),smoothstep(.99986,.99997,moon)*(1.-alpha*.4));
    if (ibl < .5) {
      vec2 coord = uv*vec2(910.,420.);
      vec2 cell = floor(coord);
      float seed = skyHash(cell);
      vec2 offset = fract(coord)-vec2(.17+seed*.66, .2+skyHash(cell+17.)*.6);
      float star = (1.-smoothstep(.08,.28,length(offset))) * step(.987,seed);
      dark += vec3(.69,.77,.88)*star*(1.-alpha)*smoothstep(.09,.33,h);
    }
    radiance = mix(radiance,dark,nightSky);
  }

  if (ibl > .5) {
    radiance = pow(radiance,vec3(2.2));
    vec3 ground = mix(vec3(.109,.114,.103),vec3(.065,.046,.042),dusk);
    ground = mix(ground,vec3(.035,.049,.073),max(nightSky,rainSky));
    radiance = mix(ground,radiance,smoothstep(-.22,.08,ray.y));
    // A low skyline clips the sky reflected in clear coat and storefront glass.
    float column = floor(uv.x*52.);
    float roof = (skyHash(vec2(column,3.))*.096+.016);
    float silhouette = 1.-smoothstep(roof-.007,roof+.011,ray.y);
    silhouette *= smoothstep(-.075,.007,ray.y);
    radiance *= 1.-silhouette*.42;
    float windows = step(.56,skyHash(floor(vec2(uv.x*148.,ray.y*72.))));
    radiance += vec3(.72,.36,.155)*silhouette*windows*nightSky*.24;
    radiance += pow(sun,43.)*mix(vec3(1.10,.88,.64),vec3(1.42,.57,.24),dusk)*(1.-max(nightSky,rainSky));
  }
  gl_FragColor = vec4(radiance,1.);
}
