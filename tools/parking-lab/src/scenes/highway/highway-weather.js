// Shared daytime air state. Wind moves the cloud layer at a slower angular
// rate near the horizon. Preserve the solar disc and its specular direction.
const {sin,cos}=Math
export function daylightAt(s,time){
  const q=.58*(s-4.26*time)
  const cover=.47*sin(.00473*q-1.25)+.26*cos(.00913*q+.8)+.19*sin(.01917*q)
    +.107*cos(.0393*q+1.3)
  const t=Math.min(1,Math.max(0,(cover+.115)*1.21))
  return 1-.56*t*t*(3-2*t)
}
export function cloudDrift(s,time){
  return [.714*sin(time/830)+.053*sin(time/137),-.187*sin(s/4380)-.119*sin(s/1420)]
}
export const skySample=`
uniform vec2 skyDrift;
vec2 atmosphereUV(vec3 d,float rotation){
  float y=max(.0,d.y);
  vec3 sun=vec3(.456,.739,-.498);
  float weight=y*(1.-smoothstep(.65,.952,dot(d,sun)));
  d=normalize(d+vec3(skyDrift.x,0.,skyDrift.y)*weight);
  return vec2(atan(d.x,-d.z)/6.2831853+rotation,.5+asin(clamp(d.y,-1.,1.))/3.14159265);
}`
