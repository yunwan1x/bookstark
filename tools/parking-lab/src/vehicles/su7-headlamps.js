// Original SU7 Max parking optics and shared imported journey lamp mounts.
// No measured intensity, cutoff/pattern, aim, or ADB behaviour is claimed.
export const supportsHeadlamps=(car,layout,hasLocalMod=false)=>
  !!layout&&!layout.highway&&!car?.custom&&!hasLocalMod&&
  (layout.freeDrive?car?.id==='su7'||car?.id==='golf':car?.id==='su7'&&!layout.outdoor)
export const headlampLevel=mode=>mode==='high'?2:mode==='low'?1:0

// Close to the four light elements in the imported SU7 lens (local metres).
// Advance the effective point to the front of the clear cover, not inside
// the painted nose. -Z is forward in the model.
export const su7LightSource=Object.freeze([.707,.624,-2.291])
// The two Golf cells span 464–516 mm from the centreline. Move the
// source just ahead of the inboard cover (z = -2.02 m).
export const golfLightSource=Object.freeze([.500,.642,-2.031])
const stockBody=[1.963,1.440,4.997]
const constants=[.017,.032,.039,.010,.084,.222,.098,.040,.110,.048,.68,23,42,3.05,3.15,220,238]
const [cut,step,lowAim,cutEdge,lowWidth,spillWidth,down,
  highAim,highWidth,highHeight,near,lowEnd,highEnd,lowFade,highFade,lowPower,highPower]=constants
const gl=v=>v.toFixed(4)
const [lc,rs,la,ce,lw,sw,lo,ha,hw,hh,ne,le,he,lf,hf,lp,hp]=constants.map(gl)
export const su7LampPoints=pose=>lampPair(pose,su7LightSource)
export const golfLampPoints=pose=>lampPair(pose,golfLightSource)
function lampPair(pose,lens){
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  return [1,-1].map(side=>{
    const [x,y,z]=lens
    return [pose.x+c*x*side-s*z,(pose.y??0)+y,pose.z+s*x*side+c*z]
  })
}
const smooth=(a,b,v)=>{const f=Math.min(1,Math.max(0,(v-a)/(b-a)));return f*f*(3-2*f)}
const fall=(r,limit,fade)=>1-smooth(limit-fade,limit,r)
const bell=x=>Math.exp(-x*x)

// Scalar reference for the shader. Based on angular shape and Lambert's
// cosine law at the receiving surface; values are relative linear light.
export function su7Beam(level,origin,right,forward,p,n){
  if(!level)return 0
  const dx=p[0]-origin[0],dy=p[1]-origin[1],dz=p[2]-origin[2]
  const depth=dx*forward[0]+dz*forward[1]
  if(depth<=.28)return 0
  const side=(dx*right[0]+dz*right[1])/depth,y=dy/depth
  if(Math.abs(side)>.56||y>.35||y<-.65)return 0
  const d2=dx*dx+dy*dy+dz*dz
  const incidence=Math.max(0,-(n[0]*dx+n[1]*dy+n[2]*dz)/Math.sqrt(d2))
  if(!incidence)return 0
  const edge=-cut+step*smooth(0,.13,side)
  const low=(1-smooth(edge-cutEdge,edge+cutEdge,y))*
    (.71*bell(side/lowWidth)+.29*bell(side/spillWidth))*bell((y+lowAim)/down)*
    fall(depth,lowEnd,lowFade)*lowPower
  const high=level===2?bell(side/highWidth)*bell((y-highAim)/highHeight)*fall(depth,highEnd,highFade)*highPower:0
  return (low+high)*incidence*smooth(.28,1.4,depth)/(d2+near*near)
}

// The exact static occlusion implementation is supplied by the garage.
export const garageHeadlampGLSL=`
uniform vec3 su7DriverLamp, su7PassengerLamp;
uniform vec2 su7Right;
uniform float su7BeamLevel;
float su7Bell(float v){return exp(-v*v);}
float su7BeamAt(vec3 q,vec3 n,vec3 source){
  vec3 d=q-source;
  float f=dot(d.xz,vec2(su7Right.y,-su7Right.x));
  if(f<=.28||f>${he})return 0.;
  float x=dot(d.xz,su7Right)/f,y=d.y/f;
  if(abs(x)>.56||y>.35||y<-.65)return 0.;
  float r2=dot(d,d);
  float ground=max(0.,dot(n,-d)*inversesqrt(r2));
  if(ground<=0.)return 0.;
  float cutoff=-${lc}+${rs}*smoothstep(0.,.13,x);
  float low=(1.-smoothstep(cutoff-${ce},cutoff+${ce},y))
    *(.71*su7Bell(x/${lw})+.29*su7Bell(x/${sw}))
    *su7Bell((y+${la})/${lo})*(1.-smoothstep(${le}-${lf},${le},f))*${lp};
  float high=0.;
  if(su7BeamLevel>1.5)
    high=su7Bell(x/${hw})*su7Bell((y-${ha})/${hh})*(1.-smoothstep(${he}-${hf},${he},f))*${hp};
  float intensity=(low+high)*ground*smoothstep(.28,1.4,f)/(r2+${ne}*${ne});
  return intensity>.0005?intensity*su7Occlusion(source,d,r2):0.;
}
vec3 su7GarageLight(vec3 p,vec3 n){
  if(su7BeamLevel<.5)return vec3(0.);
  float intensity=su7BeamAt(p,n,su7DriverLamp)+su7BeamAt(p,n,su7PassengerLamp);
  return vec3(1.,.97,.899)*(intensity/(1.+.63*intensity));
}
`

// Four inner modules authored onto the existing clear cover. It is not a
// body-wide mask, texture wash or overlaid lens card. x/y are local metres
// chosen from the fit to the imported mesh, not the vehicle's CAD.
const band=(a,b,c,v)=>1-smooth(a,b,Math.abs(v-c))
export function su7HeadlightMask(p,surface,level){
  if(!level||surface!==11||p[2]>-1.91)return 0
  const x=Math.abs(p[0]),y=p[1]-.29*(x-.71)
  const row=band(.019,.031,.662,y)*smooth(.640,.647,y)
    +band(.015,.027,.602,y)*(1-smooth(.617,.624,y))*(level===2?1.30:.44)
  const col=band(.028,.042,.636,x)+band(.032,.046,.769,x)
  return row*col
}
// The same-generation assembly has a horizontal guide between the two
// tiers. Don't replace the entire white outside projector with amber.
export function su7FrontIndicatorMask(p,surface,bounds=stockBody){
  if(surface!==11||p[2]/bounds[2]*stockBody[2]>-1.91)return 0
  const x=Math.abs(p[0]/bounds[0]*stockBody[0]),y=p[1]/bounds[1]*stockBody[1]-.29*(x-.71)
  return smooth(.551,.570,x)*(1-smooth(.844,.879,x))*band(.0038,.0064,.632,y)
}
export const su7OpticalGLSL=`
uniform float su7LightMode;
float su7FourModules(vec3 p){
  float x=abs(p.x),y=p.y-.29*(x-.71);
  float upper=(1.-smoothstep(.019,.031,abs(y-.662)))*smoothstep(.640,.647,y);
  float lower=(1.-smoothstep(.015,.027,abs(y-.602)))*(1.-smoothstep(.617,.624,y));
  float internal=1.-smoothstep(.028,.042,abs(x-.636));
  float exterior=1.-smoothstep(.032,.046,abs(x-.769));
  float modules=(upper+lower*(su7LightMode>1.5?1.30:.44))*(internal+exterior);
  #ifdef JOURNEY_LAMPS
  float dx=min(abs(x-.636),abs(x-.769));
  float dy=min(abs(y-.662),abs(y-.602));
  float skirt=1.-smoothstep(.51,1.56,length(vec2(dx/.042,dy/.028)));
  modules+=lensGain(eyeLocal)*(2.43*modules+.30*skirt);
  #endif
  return modules;
}
float su7FrontIndicator(vec3 relative,float surface){
  // The painted shell scales with adjusted dimensions but its material
  // identifying the guide doesn't change. Read in stock equivalent metres.
  vec3 p=relative*vec3(${stockBody.map(gl).join(',')});
  if(abs(surface-11.)>.08||p.z>-1.91)return 0.;
  float x=abs(p.x),y=p.y-.29*(x-.71);
  return smoothstep(.551,.570,x)*(1.-smoothstep(.844,.879,x))*
    (1.-smoothstep(.0038,.0064,abs(y-.632)));
}
// The journey position guide is separate from the four front modules.
vec3 su7FrontHeadlampEmission(vec3 p,float surface){
  if(su7LightMode<.5)return vec3(0.);
  if(abs(surface-11.)<.12&&p.z<-1.91)
    return vec3(.90,.94,1.)*su7FourModules(p)*.95;
  return vec3(0.);
}
`
