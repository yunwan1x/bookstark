import * as T from 'three'
import {jet} from '../sim/aero.js'

// Reference points from Goodyear Aviation Data Book, radial tables
// (2022 p.11 and archived p.13). Loaded radius bands in inches. The
// 32PR nose entry is a size proxy, not a rating for the installed tyre.
const nose50={lbf:57100,psi:220,lo:20.83,hi:21.90}
const main52={lbf:66500,psi:227,lo:21.60,hi:22.75}
const main1400={lbf:74950,psi:249,lo:22.35,hi:23.60}

function compliance(radius,nose,wide,axles){
  // 747-8 AC §7.2 (psi), A380 AC §7-2-0 WV000 (bar).
  const spec=nose?nose50:wide?main1400:main52
  const pressure=wide?(nose?14.1:15)*1e5:(nose?167:221)*6894.76
  const drop=radius-(spec.lo+spec.hi)*.5*.0254
  // Visual interpolation by per-tyre load / inflation pressure. The
  // runway model already supplies lift, load transfer and strut travel.
  return drop/(spec.lbf*4.44822)*(spec.psi*6894.76/pressure)/(2*axles)
}

const smooth=T.MathUtils.smoothstep

// The welded pair has mirrored rotations. Positive profile V walks
// towards the outside of each tyre. Keep both beads fixed to the rim.
function profile(geometry,radius){
  if(geometry.hasAttribute('tyreSection'))return
  const {position:p,uv}=geometry.attributes
  const section=new T.BufferAttribute(new Float32Array(4*p.count),4)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),r=Math.hypot(y,p.getZ(i))
    const side=uv.getY(i)-.5,v=.5-Math.abs(side)
    const wall=smooth(v,.024,.17)*(1-smooth(v,.21,.344))
    const bulge=.34*radius*wall*smooth(-y/r,.65,.985)*Math.sign(side*p.getX(i))
    section.setXYZW(i,r,smooth(v,.095,.31),bulge,radius)
  }
  geometry.setAttribute('tyreSection',section)
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=radius*.06 // envelope for both loaded sidewalls
}

// Three uses getVertexPosition for picking and precise Box3 queries.
// Keep the corresponding colour/depth shader below in sync. YZ scale
// carries the loaded radius to all passes without per-draw uniforms.
function contactVertex(index,out){
  const {position,tyreSection:s}=this.geometry.attributes
  out.fromBufferAttribute(position,index)
  const f=this.scale.y
  if(f>=.999999)return out
  const r=s.getX(index),q=-out.y/r-f,b=.45*(1-f)
  const relief=q<=-b?0:q>=b?q:(q+b)**2/(4*b)
  const y=out.y+r*relief*s.getY(index),z=out.z
  const m=this.matrixWorld.elements,c=m[5],d=m[9],scale=f*Math.hypot(c,d)
  return out.set(out.x+s.getZ(index)*(1-f),(c*y-d*z)/scale,(d*y+c*z)/scale)
}

export function tyreContact(axles,rubber,depth,radius,nose,wide){
  const wheels=axles.map(axle=>{
    const tyre=axle.children.find(part=>part.material===rubber)
    profile(tyre.geometry,radius)
    tyre.customDepthMaterial=depth
    tyre.getVertexPosition=contactVertex
    return tyre
  })
  const metresPerNewton=compliance(radius,nose,wide,axles.length)
  return (a,i,extension)=>{
    const load=a.ground?.loads?.[i]
    let drop=0
    if(a.grounded&&a.gear>=.999&&a.h<=.001&&load>0&&a.mass>0&&(!nose||a.ground.nose!==false)){
      // Normalized truck shares appear before touchdown compression
      // builds up. Ease in over the first 5 cm and cap transient loads.
      const force=a.mass*jet.g*load
      drop=Math.min(.175*radius,force*metresPerNewton)*smooth(.18-extension,0,.05)
    }
    const f=1-drop/radius
    if(wheels[0].scale.y!==f)for(const tyre of wheels){
      tyre.scale.set(1,f,f)
      tyre.updateMatrix() // airframe freezes local matrices after assembly
    }
    return drop
  }
}

// Lock the angular sampling lattice to the pavement even when the rims
// are spinning. Advance the original belt UVs instead. A soft knee
// joins the contact patch to the circular carcass. Each groove keeps
// its own, slightly smaller radius and remains open in the footprint.
const deformation=`
  vec3 tyrePoint=position;
  float tyreRatio=length(modelMatrix[1].xyz)/length(modelMatrix[0].xyz);
  #ifdef TYRE_FINISH
    vec3 tyreNormal=normal;
    tyreOcclusion=0.;
  #endif
  if(tyreRatio<.999999){
    vec2 up=normalize(vec2(modelMatrix[1].y,modelMatrix[2].y));
    vec2 aft=vec2(-up.y,up.x);
    float compression=1.-tyreRatio;
    float knee=.45*compression;
    float inset=-position.y/tyreSection.x-tyreRatio;
    float arc=max(0.,inset+knee);
    float relief=inset>=knee?inset:arc*arc/(4.*knee);
    tyrePoint.y+=tyreSection.x*relief*tyreSection.y;
    tyrePoint.x+=tyreSection.z*compression;
    #ifdef TYRE_FINISH
      vMapUv.x+=sign(position.x)*atan(up.y,up.x)/6.28318530718;
      float height=tyrePoint.y+tyreSection.w*tyreRatio;
      tyreOcclusion=(1.-smoothstep(.005,.13,height))*smoothstep(0.,.035,compression);
      float wallSlope=2.-4.*smoothstep(.265,.355,abs(uv.y-.5));
      tyreNormal.yz+=position.yz*tyreNormal.x*wallSlope*tyreSection.z*compression/
        (tyreSection.x*tyreSection.x);
      tyreNormal.z*=1.-tyreSection.y*smoothstep(-knee,knee,inset);
      tyreNormal.yz=(up*tyreNormal.y+aft*tyreNormal.z)*tyreRatio;
    #endif
    tyrePoint.yz=(up*tyrePoint.y+aft*tyrePoint.z)/tyreRatio;
  }`

export function tyreVertex(shader,finish){
  shader.vertexShader=(finish?'#define TYRE_FINISH\nvarying float tyreOcclusion;\n':'')+
    'attribute vec4 tyreSection;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\n'+deformation)
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=tyrePoint;')
  if(finish)shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',
    '#include <beginnormal_vertex>\nobjectNormal=tyreNormal;')
}
