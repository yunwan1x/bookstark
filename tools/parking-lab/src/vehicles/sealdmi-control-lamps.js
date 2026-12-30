// 2023 1.5T 121 km 尊荣型, stock player vehicle. These are training lights,
// not measured emitter intensity, throw, colour temperature or homologation data.
const supported=(car,layout,hasLocalMod)=>car?.id==='sealdmi'&&!car.custom&&!hasLocalMod&&!!layout
export const supportsSealHeadlamps=(car,layout,hasLocalMod=false)=>supported(car,layout,hasLocalMod)
export const supportsSealCabinLights=supportsSealHeadlamps

// Mean of the two visible projector faces in each housing, slightly forward
// of their cover, determined from the UV-mapped front shell (local metres).
export const sealLightSource=Object.freeze([.717,.797,-2.354])
// Centre of either short clear bumper optic in the modeled stock shell
// (local metres), measured separately from the upper tail/brake band.
export const sealRearLampSource=Object.freeze([.3703,.4816,2.4635])
export function sealLampPoints({x,y=0,z,yaw}){
  const c=Math.cos(yaw),s=Math.sin(yaw),[ax,h,az]=sealLightSource
  return [1,-1].map(sign=>[x+c*ax*sign-s*az,y+h,z+s*ax*sign+c*az])
}

// Pixel coordinates on the existing 1536x1024 optics sheet, expressed as
// normalized UV. Illuminate the glass windows of the two projector cells,
// not the chrome overhang or the unlit portion of the same lens. No new map.
const boxes=[[.456,.725,.087,.016,.057],[.748,.787,.071,.018,.024]]
const sm=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
function face(u,v,[x,y,w,h,m]){
  const dx=u-x,dy=v-y-m*dx
  return (1-sm(.86,1,Math.abs(dx)/w))*(1-sm(.80,1,Math.abs(dy)/h))
}
// Scalar counterpart for UV/mesh regression; passage from low to high is
// a training approximation, not a claim about which OE chip is energized.
export function sealProjectorMask(z,kind,u,v,level){
  if(z>=0||kind!==10||level<1)return 0
  return (.5*face(u,v,boxes[0])+.82*face(u,v,boxes[1]))*(level===2?1.38:1)
}
export const sealGuideHeight=Object.freeze([.620,.668])
// The high stop lamp is behind the lower edge of the sloping rear glass.
// Half-width and fore/aft aperture in body fractions. Fitted to 2023
// photographs, not OE photometry. The glass and lamp share one depth.
export const highStop=Object.freeze({halfWidth:.134,z:.38,halfLength:.0046})
export const sealHeadlampGLSL=`
uniform float sealBeamLevel,sealRearFog;
float sealEmitter(vec2 uv,vec4 box,float slope,float gain){
  vec2 q=uv-box.xy;
  q.y-=slope*q.x;
  vec2 t=abs(q)/box.zw;
  float core=(1.-smoothstep(.86,1.,t.x))*(1.-smoothstep(.80,1.,t.y));
  // For a distant cell integrate the slanted footprint. The half extents
  // are the integrals of the two original smooth edges, in lens units.
  vec2 pixel=max(fwidth(q)/box.zw,vec2(.0001));
  vec2 radius=vec2(.93,.90);
  vec2 covered=clamp(.5*pixel+radius-t,vec2(0.),min(pixel,2.*radius))/pixel;
  core=mix(core,covered.x*covered.y,smoothstep(.20,.68,max(pixel.x,pixel.y)));
  // Scattering stays close to the two sloping lens windows. The narrow
  // vertical footprint otherwise vanishes between pixels at driving range.
  float skirt=1.-smoothstep(.54,1.92,length(t*vec2(1.,.58)));
  return core+gain*(3.15*core+.43*skirt);
}
// Integrate a narrow emitter across the projected pixel. At a distance
// its brightness falls with coverage instead of jumping between samples.
float sealStrip(float d,float halfSize){
  float pixel=max(.00001,fwidth(d));
  return clamp((halfSize+.5*pixel-abs(d))/pixel,0.,min(1.,2.*halfSize/pixel));
}
vec3 sealTail(vec3 c,vec2 uv,float brake){
  // Use the physical lens UV, including the curved outboard return.
  // All dimensions below are pixels of the existing 1536 x 1024 sheet.
  vec2 p=vec2(uv.x,1.-uv.y)*vec2(1536.,1024.);
  float x=p.x,y=p.y;
  float upper=655.-.005*x-.032*max(0.,x-962.)-.076*max(0.,x-1340.);
  float bottom=910.-.031*(1280.-x)-.00009*(1280.-x)*(1280.-x);
  float arc=length(vec2(x-1280.,y-694.))-216.;
  float edge=mix(y-bottom,arc,smoothstep(1260.,1300.,x));
  float low=sealStrip(edge,8.)*smoothstep(123.,171.,x)*smoothstep(667.,700.,y);
  float ribbon=sealStrip(y-upper,7.5)*(1.-smoothstep(1477.,1500.,x));
  // Staggered chevrons. At driving distance the pixel covers multiple
  // elements; integrate their fill factor, preserving the diffuser.
  vec2 tile=vec2(x+.24*(y-742.),y+.051*max(0.,x-1250.))/vec2(89.,36.);
  float footprint=max(fwidth(tile.x),fwidth(tile.y));
  tile.x+=.5*mod(floor(tile.y),2.);
  vec2 q=fract(tile)-.5;
  float cell=1.-smoothstep(.31,.42,abs(q.x)+.65*abs(q.y+.39*abs(q.x)));
  cell=mix(cell,.39,smoothstep(.32,.95,footprint));
  float panel=smoothstep(164.,310.,x)*(1.-smoothstep(1403.,1462.,x))
    *smoothstep(726.,757.,y)*(1.-smoothstep(-43.,-14.,edge));
  float stop=sealStrip(y-718.+.05*max(x-1080.,0.),8.)
    *smoothstep(414.,460.,x)*(1.-smoothstep(1160.,1220.,x));
  float running=step(.5,sealBeamLevel);
  float dots=panel*(.072+.928*cell);
  float light=running*(.97*ribbon+.88*low+.32*dots);
  light+=brake*(1.71*stop+1.86*dots+.43*low);
  c*=1.-.46*panel;
  return c*(1.-.71*clamp(light,0.,1.))+vec3(1.08,.008,.003)*light;
}
vec3 sealLampFinish(vec3 c,vec3 pos,float surface,vec2 uv,float brake,vec3 view){
  if(brake>.5&&abs(surface-2.)<.13&&pos.z>.34&&pos.y>.71&&view.z>0.){
    float strip=sealStrip(pos.x,${highStop.halfWidth})*
      sealStrip(pos.z-${highStop.z}+.013*pos.x*pos.x,${highStop.halfLength});
    c+=strip*vec3(2.14,.019,.007)*smoothstep(.03,.38,normalize(view).z);
  }
  if(pos.z>0.&&abs(surface-10.)<.13&&uv.x>.0001&&(sealBeamLevel>.5||brake>.5))
    return sealTail(c,uv,brake);
  if(sealBeamLevel<.5)return c;
  // Only the short left clear optical insert. Preserve part of its facet
  // pattern under the red emitter; the adjacent red strip is passive.
  if(sealRearFog>.5 && pos.x<0. && pos.z>.35 && pos.y<.41 && abs(surface-4.)<.13)
    return vec3(1.02+min(c.r,.9)*.29,.009+c.g*.018,.003+c.b*.008);
  if(pos.z<-.32 && abs(surface-10.)<.13){
    float gain=lensGain(view);
    float a=sealEmitter(uv,vec4(.456,.725,.087,.016),.057,gain);
    float b=sealEmitter(uv,vec4(.748,.787,.071,.018),.024,gain);
    c+=vec3(1.,.976,.925)*(.5*a+.82*b)*(sealBeamLevel>1.5?1.38:1.);
  }
  return c;
}
`
