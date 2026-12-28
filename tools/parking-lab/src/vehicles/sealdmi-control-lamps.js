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
export const sealHeadlampGLSL=`
uniform float sealBeamLevel,sealRearFog;
float sealEmitter(vec2 uv,vec4 box,float slope,float gain){
  vec2 q=uv-box.xy;
  q.y-=slope*q.x;
  vec2 t=abs(q)/box.zw;
  float core=(1.-smoothstep(.86,1.,t.x))*(1.-smoothstep(.80,1.,t.y));
  // Scattering stays close to the two sloping lens windows. The narrow
  // vertical footprint otherwise vanishes between pixels at driving range.
  float skirt=1.-smoothstep(.54,1.92,length(t*vec2(1.,.58)));
  return core+gain*(3.15*core+.43*skirt);
}
vec3 sealLampFinish(vec3 c,vec3 pos,float surface,vec2 uv,float brake,vec3 view){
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
  // Only the existing thin rear optical guide, never the high brake lamp,
  // bumper reflector, reversing lens or paint. The strip spans y/h=.624–.664.
  if(pos.z>.35 && abs(surface-5.)<.13 && pos.y>${sealGuideHeight[0]} && pos.y<${sealGuideHeight[1]} && brake<.5)
    c=mix(c,vec3(.73,.009,.004),.90);
  return c;
}
`
