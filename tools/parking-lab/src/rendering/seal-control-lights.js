// Seal cabin controls and paired outdoor projectors shared with the bus.
// The garage handles its own occlusion. Outdoor circuits light the actual
// road and prop materials and use their shadows.
import * as T from 'three'
import {pillarDepth} from '../vehicles/front-shell.js'
import {rearOpening} from '../cockpit/rear-opening.js'
import {sealLightSource} from '../vehicles/sealdmi-control-lamps.js'

const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
const halfAngle=.41,spread=Math.tan(halfAngle)
// Relative training pattern for right-hand traffic; not factory photometry.
// y is up; straight ahead is (0,0); low has a soft cut-off and a right step.
export function sealOutdoorPattern(high,x,y){
  const e=-.016+.030*smooth(0,.14,x)
  const low=(1-smooth(e-.014,e+.014,y))*Math.exp(-(((y+.055)/.10)**2))*
    (.63*Math.exp(-((x/.12)**2))+.37*Math.exp(-((x/.30)**2)))
  const far=high?Math.exp(-(((y-.003)/.067)**2)-(x/.14)**2):0
  return Math.min(1,low+far*.90)
}
function cookie(high,street=false){
  // A linear 8-bit mask drops the dim skirt to zero in visible steps
  // on nearby asphalt. Preserve sub-byte precision for the brighter
  // free-drive pair. Other rigs retain their original calibration.
  const size=street?128:64
  const a=street?new Uint16Array(size*size*4):new Uint8Array(size*size*4)
  const encode=street?T.DataUtils.toHalfFloat:x=>Math.round(255*x)
  const alpha=encode(1)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=(2*(i+.5)/size-1)*spread,y=(2*(j+.5)/size-1)*spread
    // Grazing rays need more throw to compete with street lighting. Keep
    // the short, steeply downward rays subdued on paint and wet pavement.
    const focus=street?1.-.89*smooth(.038,.16,-y):1
    const v=encode(sealOutdoorPattern(high,x,y)*focus),k=4*(j*size+i)
    a[k]=a[k+1]=a[k+2]=v
    a[k+3]=alpha
  }
  const tex=new T.DataTexture(a,size,size,T.RGBAFormat,street?T.HalfFloatType:T.UnsignedByteType)
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
  return tex
}
export function makeSealOutdoorProjector(scene,keepLights=false){
  const rig=new T.Group();rig.name='Seal headlamp projectors';rig.visible=false
  const maps=[null,cookie(false),cookie(true)]
  let streetMaps
  const [x,h,z]=sealLightSource
  const emitters=[-1,1].map(side=>{
    const lamp=new T.SpotLight(0xfff8e8,0,45,halfAngle,.12,2)
    lamp.position.set(side*x,h,z)
    lamp.target.position.set(side*x,h,z-12)
    lamp.castShadow=true;lamp.shadow.mapSize.set(256,256)
    lamp.shadow.camera.near=.20;lamp.shadow.bias=-.0003
    lamp.shadow.autoUpdate=false
    rig.add(lamp,lamp.target);return lamp
  })
  scene.add(rig)
  let old=0,lastX=NaN,lastY=NaN,lastZ=NaN,lastA=NaN,lastPitch=NaN,lastRoll=NaN
  let mount=sealLightSource,focused=false
  return {rig,emitters,update(p,level,source=sealLightSource,streetCar=false,exposure=1){
    // A journey crosses daylight, tunnels and night streets in one pass.
    // Keep the same shader light count through a switch. A zero-intensity
    // lamp still needs a valid depth sampler on the very first frame.
    rig.visible=keepLights||level>0
    if(!level){
      if(keepLights)for(const lamp of emitters){
        lamp.map=maps[1]
        lamp.intensity=0
        if(!lamp.shadow.map)lamp.shadow.needsUpdate=true
      }
      old=0
      return
    }
    // Reuse the same pair when taking the wheel of a bus. Move the cookie
    // and shadow targets with the lenses, even when the pose is unchanged.
    if(streetCar!==focused){
      focused=streetCar;old=0
      if(focused)streetMaps??=[null,cookie(false,true),cookie(true,true)]
    }
    if(mount!==source){
      mount=source;old=0
      const [x,h,z]=mount
      for(const [i,lamp] of emitters.entries()){
        const side=i?1:-1
        lamp.position.set(side*x,h,z)
        lamp.target.position.set(side*x,h,z-12)
      }
    }
    const y=p.y||0,pitch=p.gradeAngle||0,roll=p.bankAngle||0
    rig.position.set(p.x,y,p.z);rig.rotation.set(pitch,-p.yaw,roll,'YXZ')
    // Keep the light (including its shadow projection) registered to the
    // actual car. Avoid re-rendering either shadow for stationary re-views.
    const changed=level!==old||Math.abs(p.x-lastX)+Math.abs(p.z-lastZ)+Math.abs(y-lastY)>.002||
      Math.abs(p.yaw-lastA)+Math.abs(pitch-lastPitch)+Math.abs(roll-lastRoll)>.0002
    // The eye can adapt while stopped at the lights. Changing exposure
    // alone does not move the projected pattern or invalidate its depth.
    const power=focused?(level===2?11000:5580)*exposure:(level===2?190:120)
    for(const lamp of emitters)lamp.intensity=power
    if(changed){
      for(const lamp of emitters){
        lamp.map=(focused?streetMaps:maps)[level]
        lamp.distance=focused?(level===2?85:48):(level===2?43:25)
        lamp.shadow.needsUpdate=true
      }
      lastX=p.x;lastZ=p.z;lastY=y;lastA=p.yaw;lastPitch=pitch;lastRoll=roll;old=level
    }
  },dispose(){
    scene.remove(rig);for(const lamp of emitters)lamp.dispose()
    maps[1].dispose();maps[2].dispose()
    streetMaps?.[1].dispose();streetMaps?.[2].dispose()
  }}
}

const domeGLSL=`
uniform vec3 sealDomeOrigin;
uniform float sealDomeState;
float sealReadingSide(vec3 p,vec3 n,vec3 origin,float side){
  vec3 d=p-origin;
  float r2=max(dot(d,d),.0001);vec3 ray=d*inversesqrt(r2);
  // Tilt toward the occupant instead of coating the roof and exterior.
  float cone=smoothstep(.52,.87,dot(ray,normalize(vec3(.43*side,-1.,.17))));
  return cone*max(0.,dot(n,-ray))*(.14/(.050+r2));
}
vec3 sealDomeFinish(vec3 c,vec3 p,vec3 n,vec3 albedo,float surface){
  if(sealDomeState<.5)return c;
  float left=mod(sealDomeState,2.),right=step(1.5,sealDomeState);
  vec3 l=sealDomeOrigin*vec3(-1.,1.,1.),r=sealDomeOrigin;
  float f=left*sealReadingSide(p,n,l,-1.)+right*sealReadingSide(p,n,r,1.);
  c+=albedo*vec3(1.,.87,.72)*f;
  // Only the small translucent face of the two overhead lamp lenses.
  vec3 q=abs(vec3(abs(p.x)-r.x,p.y-r.y,p.z-r.z));
  if(abs(surface-4.)<.25 && q.y<.003 && q.z<.047 && q.x<.010){
    float mask=(1.-smoothstep(.006,.010,q.x))*(1.-smoothstep(.041,.047,q.z));
    c+=vec3(.93,.81,.67)*mask*(p.x<0.?left:right);
  }
  return c;
}
`
export function bindSealReadingLamps(group,car){
  const mat=group.getObjectByName('Passenger backrest')?.material
  if(!mat)return
  const {crown}=rearOpening(car), ft=pillarDepth(car,crown)
  const state={value:0}
  // This is our own pair of cabin shaders (compact/extended); install on
  // this car's unique material, never world/unrelated vehicle materials.
  const output='gl_FragColor=vec4(c,1.);'
  if(!mat.fragmentShader?.includes(output))throw new Error('Seal cabin lighting: trim shader output changed')
  mat.uniforms.sealDomeOrigin={value:new T.Vector3(.083,crown+.014-.035,ft-.004-.004)}
  mat.uniforms.sealDomeState=state
  mat.fragmentShader=domeGLSL+'\n'+mat.fragmentShader.replace(output,'gl_FragColor=vec4(sealDomeFinish(c,local,N,albedo,kind),1.);')
  mat.needsUpdate=true
  return mask=>{state.value=(mask||0)&3}
}
