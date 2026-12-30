import * as T from 'three'
import {angles,opening} from './mirror-opening.js'
import {guardedGlass} from './glass-clearance.js'
import {mirror,lensPoint} from '../model/optics.js'
const V=T.Vector3
const vertex=`
varying vec2 v;
void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`
const fragment=`
uniform sampler2D source,depths,profile;
uniform mat4 clip,toLens;
uniform vec3 X,Y,N,E,C;
uniform float invR;
uniform bool outside;
uniform vec2 extent,range;
varying vec2 v;
vec2 screen(vec3 p){
  vec4 q=clip*vec4(p,1.);
  return .5+.5*q.xy/q.w;
}
float distAt(vec2 uv){
  return range.x*range.y/(range.y-texture2D(depths,uv).x*(range.y-range.x));
}
void main(){
  vec2 xy=(v-.5)*extent;
  float c=sqrt(1.-dot(xy,xy)*invR*invR);
  vec3 offset=X*xy.x+Y*xy.y;
  vec3 M=C+offset-N*(dot(xy,xy)*invR/(1.+c));
  vec3 normal=offset*invR+N*c;
  vec3 ray=reflect(normalize(M-E),normal);
  vec3 origin=(toLens*vec4(M,1.)).xyz;
  vec3 dir=(toLens*vec4(ray,0.)).xyz;
  // Each texel has a different origin and reflected direction. The
  // virtual camera only supplies a depth image for the spherical rays.
  vec2 first=screen(origin+.045*dir),last=screen(origin+64.*dir);
  vec2 uv=last;
  float best=1.e6,deep=0.;
  for(int j=0;j<=10;j++){
    vec2 q=mix(first,last,float(j)*.1);
    float d=distAt(q);
    float t=(-d-origin.z)/dir.z;
    if(t<.005||t>=best)continue;
    if(best>1.e5&&d>deep){uv=q;deep=d;}
    vec2 projected=screen(origin+t*dir);
    float z2=distAt(projected);
    if(abs(z2-d)>.038*d+.002)continue;
    best=t;
    uv=screen(origin+((-z2-origin.z)/dir.z)*dir);
  }
  // The floor is a known plane. Adjacent depth samples on a long slope
  // can be many centimetres apart. Resolve that hit analytically when
  // the corresponding depth agrees, keeping nearer wheels and columns.
  if(ray.y<-.012){
    float t=(.0015-M.y)/ray.y;
    vec3 floorPos=origin+t*dir;
    vec2 floorUV=screen(floorPos);
    if(t>.01&&best>=t*.944&&abs(distAt(floorUV)+floorPos.z)<.017-.012*floorPos.z)uv=floorUV;
  }
  vec3 rgb=texture2D(source,clamp(uv,.001,.999)).rgb;
  // The exterior observer looks through the actual recessed housing.
  // The seat-specific opening texture would remove good glass on the
  // far edge. The rim and the curved patch already mask this view.
  if(outside){
    gl_FragColor=vec4(rgb*vec3(.94,.975,.99),1.);
    return;
  }
  vec2 rel=v-.5;
  float a=atan(rel.y,rel.x+1.e-8)*.159154943+.5/${angles.toFixed(1)};
  vec2 data=texture2D(profile,vec2(a,.5)).rg;
  float radius=dot(data,vec2(256.,1.))/257.;
  float gap=radius-length(rel);
  float feather=max(.0004,fwidth(length(rel))*.61);
  vec3 lip=vec3(.048,.056,.062)+vec3(.027,.032,.035)*exp(-abs(gap)*75.);
  gl_FragColor=vec4(mix(lip,rgb*vec3(.94,.975,.99),smoothstep(-feather,feather,gap)),1.);
}
`
// A close-up shows exactly one lens. It can use a common, lazily
// allocated 4x MSAA target. Cabin mirrors each need their own small
// texture because all three may be read during the same draw.
function target(width,height,samples){
  return new T.WebGLRenderTarget(width,height,{samples,minFilter:T.LinearFilter,magFilter:T.LinearFilter,
    depthTexture:new T.DepthTexture(width,height,T.UnsignedIntType)})
}
export const closeupTarget=renderer=>target(920,546,Math.min(renderer.capabilities.maxSamples,4))
export function reflection(renderer,stage,side,options,render,closeup){
  const surface=stage.mounts[side].getObjectByName('MirrorSurface_'+side)
  const cabin=target(side==='center'?360:272,168,0)
  const camera=new T.PerspectiveCamera(45,1,.03,stage.traffic?128:74)
  const proj=new T.Matrix4(),view=new T.Matrix4()
  const g=guardedGlass(stage,mirror(side,options),true)
  const profile=new T.DataTexture(opening(g),angles,1,T.RGFormat)
  profile.minFilter=profile.magFilter=T.LinearFilter
  profile.wrapS=T.RepeatWrapping
  profile.needsUpdate=true
  const uniforms={profile,source:cabin.texture,depths:cabin.depthTexture,clip:proj,toLens:view,
    outside:false,X:new V(),Y:new V(),N:new V(),C:new V(),E:new V(),extent:new T.Vector2(),range:new T.Vector2(),invR:0}
  const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    uniforms:Object.fromEntries(Object.entries(uniforms).map(([k,value])=>[k,{value}]))})
  surface.material=mat
  const R=1/g.r
  mat.uniforms.invR.value=R
  uniforms.extent.set(g.w,g.h)
  function draw(large=false,observer=null){
    // A second optical solution shares the display target, never the
    // seated eye or its inverse-picking profile. Both the bounds and
    // the shader must use this exact eye in the same coordinate system.
    const lens=observer?{...g,eye:observer}:g
    mat.uniforms.outside.value=!!observer
    const rt=large?closeup:cabin
    mat.uniforms.source.value=rt.texture
    mat.uniforms.depths.value=rt.depthTexture
    const world=stage.hero.matrixWorld
    const dir=v=>v.transformDirection(world)
    const ctr=uniforms.C.copy(g.center).applyMatrix4(world)
    const eye=uniforms.E.copy(lens.eye).applyMatrix4(world)
    dir(uniforms.Y.copy(g.up));dir(uniforms.X.copy(g.right));dir(uniforms.N.copy(g.n))
    const axis=dir(lensPoint(lens,.5,.5).ray)
    const depth=1/(1/ctr.distanceTo(eye)+2*R/(.25+.75*axis.dot(uniforms.N)))
    camera.position.copy(ctr).addScaledVector(axis,-depth)
    camera.up.copy(uniforms.Y)
    camera.lookAt(ctr)
    camera.near=Math.max(.021,depth-.075)
    camera.updateMatrixWorld()
    view.copy(camera.matrixWorldInverse)
    let dx=0,dy=0
    for(const x of [0,1])for(const y of [0,1]){
      const {p,ray}=lensPoint(lens,x,y)
      for(const v of [p.applyMatrix4(world).applyMatrix4(view),dir(ray).transformDirection(view)]){
        dx=Math.max(dx,Math.abs(v.x/v.z));dy=Math.max(dy,Math.abs(v.y/v.z))
      }
    }
    camera.aspect=dx/dy
    camera.fov=360/Math.PI*Math.atan(dy*1.058)
    camera.updateProjectionMatrix()
    proj.copy(camera.projectionMatrix)
    uniforms.range.set(camera.near,camera.far)
    const prev=renderer.getRenderTarget()
    const scissor=renderer.getScissorTest()
    renderer.setScissorTest(false)
    const hidden=Object.values(stage.mounts)
    // The arm is inside the cap, entirely behind the spherical patch.
    // A virtual camera starts farther back than the glass. Do not let
    // hardware behind the glass enter its depth buffer.
    const arm=stage.hero.getObjectByName('Arm_'+side)
    if(arm)hidden.push(arm)
    const saved=hidden.map(o=>o.visible)
    for(const o of hidden)o.visible=false
    renderer.setRenderTarget(rt)
    renderer.clear()
    render(camera)
    renderer.setRenderTarget(prev)
    renderer.setScissorTest(scissor)
    hidden.forEach((o,i)=>o.visible=saved[i])
  }
  function configure(config){
    const next=mirror(side,config)
    if(g.eye.equals(next.eye)&&g.orientation.equals(next.orientation))return
    Object.assign(g,next)
    guardedGlass(stage,g,true)
    opening(g,profile.image.data)
    profile.needsUpdate=true
  }
  return {surface,draw,g,configure,dispose(){cabin.dispose();profile.dispose();mat.dispose()}}
}
