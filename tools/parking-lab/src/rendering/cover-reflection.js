import * as T from 'three'
import {skyLight} from './sky-vault.js'

// A freestanding roof can fit entirely between two rolling probes.
// Keep its bounds in world space, independent of the selected road and
// of the camera. Include room for the last cockpit probe behind the car.
export function coverReflection(roofs,sky,type){
  if(!sky||!roofs.length)return
  const centre=new T.Vector4(0,0,0,0),half=new T.Vector3()
  // Keep the sampler format and filtering stable from the first vehicle
  // draw. A zero scale means that this target has no usable image yet.
  const target=new T.WebGLRenderTarget(256,256,{type,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const soffit={value:target.texture},soffitScale={value:0}
  const covers=roofs.map(({box,root})=>({
    root,c:box.getCenter(new T.Vector3()),h:box.getSize(new T.Vector3()).multiplyScalar(.5)
  }))
  let next,cached,day,dusk,weather
  return {target,uniforms:{...sky,coverCentre:{value:centre},coverHalf:{value:half},soffit,soffitScale},update(p){
    centre.w=0
    next=null
    let nearest=64*64
    for(const roof of covers){
      const {c,h}=roof
      const dx=Math.max(0,Math.abs(p.x-c.x)-h.x)
      const dz=Math.max(0,Math.abs(p.z-c.z)-h.z)
      const d=dx*dx+dz*dz
      if(d>=nearest)continue
      nearest=d
      next=roof
      centre.set(c.x,c.y,c.z,1)
      half.copy(h)
    }
    if(nearest>30*30)next=null
    soffitScale.value=next&&next===cached?target.width/(2*Math.min(half.x,half.z)):0
  },capture(renderer,scene,q,fog){
    if(!next||renderer.xr.enabled)return
    if(next===cached&&weather===q.weather&&Math.abs(day-q.day)<=.13&&Math.abs(dusk-q.dusk)<=.2)return
    // A journey can reopen on a bus far from the owner's parked car.
    // Do not cache an empty view of an unloaded service station.
    for(let o=next.root.parent;o;o=o.parent)if(!o.visible)return
    cached=null
    soffitScale.value=0
    captureCeiling(renderer,scene,next,target,fog)
    soffitScale.value=target.width/(2*Math.min(half.x,half.z))
    cached=next
    day=q.day;dusk=q.dusk;weather=q.weather
  },dispose(){target.dispose()}}
}

// A station groups the same finish across its entire site, sometimes
// over 200 m. Its bounding sphere alone would send even the pavement
// through the soffit pass. Check for one contributing triangle before
// asking WebGL for a program. Never trim the visible geometry or index.
function reachesCeiling(mesh,box){
  const {index,attributes,morphAttributes}=mesh.geometry
  const p=attributes.position
  if(!p||mesh.isSkinnedMesh||morphAttributes.position)return true
  const m=mesh.matrixWorld
  const local=box.clone().applyMatrix4(m.clone().invert())
  // The toll barrier pivots in a set of instances. Test the current
  // transforms, including raised arms, without caching the closed pose.
  if(mesh.isInstancedMesh){
    const bounds=new T.Box3().setFromBufferAttribute(p)
    const area=new T.Box3(),matrix=new T.Matrix4()
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      if(area.copy(bounds).applyMatrix4(matrix).intersectsBox(local))return true
    }
    return false
  }
  const upright=!m.elements[4]&&!m.elements[6]
  const triangle=new T.Triangle(),{a,b,c}=triangle
  const indices=index?.array,count=index?.count??p.count
  for(let i=0;i<count;i+=3){
    if(indices)triangle.setFromAttributeAndIndices(p,indices[i],indices[i+1],indices[i+2])
    else triangle.setFromAttributeAndIndices(p,i,i+1,i+2)
    // A wall parallel to the viewing direction has no projected area.
    if(upright&&(a.x-b.x)*(c.z-b.z)===(a.z-b.z)*(c.x-b.x))continue
    if(local.intersectsTriangle(triangle))return true
  }
  return false
}

// A distant cube face has too few texels to resolve downlights. Reuse
// the real roof meshes and the same lighting, once per site and light.
function captureCeiling(renderer,scene,{root,c,h},target,fog){
  const camera=new T.OrthographicCamera(-h.x,h.x,h.z,-h.z,.02,2*h.y+1.1)
  camera.up.set(0,0,1)
  camera.position.set(c.x,c.y-h.y-1,c.z)
  camera.lookAt(c)
  camera.layers.set(29)
  const box=new T.Box3(c.clone().sub(h),c.clone().add(h))
  box.min.y=camera.position.y+camera.near
  box.max.y=camera.position.y+camera.far
  const masks=[],materials=[]
  const ground=new T.Color(0,0,0)
  function include(o){
    masks.push([o,o.layers.mask])
    o.layers.enable(29)
  }
  const old=[renderer.autoClear,scene.fog,renderer.shadowMap.needsUpdate,root.visible]
  const before=[renderer.getRenderTarget(),renderer.getActiveCubeFace(),renderer.getActiveMipmapLevel()]
  try{
    root.visible=true
    root.updateWorldMatrix(true,true)
    scene.traverseVisible(o=>{
      if(o.isLight)include(o)
      if(o.isHemisphereLight)ground.add(o.groundColor.clone().multiplyScalar(o.intensity/Math.PI))
    })
    root.traverseVisible(o=>{
      if(!o.isMesh||!reachesCeiling(o,box))return
      include(o)
      // A flat soffit sees the ground hemisphere at every sample.
      // Keep the original geometry, print, emitters and depth ordering.
      const project=o.material.userData?.underside
      if(project){
        materials.push([o,o.material])
        o.material=project(ground,scene.environment?scene.environmentIntensity:0)
      }
    })
    renderer.autoClear=true
    scene.fog=fog
    renderer.shadowMap.needsUpdate=false
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
  }finally{
    for(const [o,material] of materials)o.material=material
    for(const [o,mask] of masks)o.layers.mask=mask
    ;[renderer.autoClear,scene.fog,renderer.shadowMap.needsUpdate,root.visible]=old
    renderer.setRenderTarget(...before)
  }
}

export const coverShader='#define JOURNEY_WEATHER\n'+skyLight+`
uniform vec4 coverCentre;
uniform vec3 coverHalf;
uniform sampler2D soffit;
uniform float soffitScale;
// For an upward ray starting below the slab, project its silhouette
// along each pair of axes. A positive separation on any axis misses.
// Unlike an infinite ceiling this includes the exposed edge on approach.
float roofMask(vec3 offset,vec3 ray,float spread){
  if(ray.y<=.015||offset.y>=-coverHalf.y)return 0.;
  vec3 d=abs(ray);
  vec3 reach=coverHalf.yzx*d.zxy+coverHalf.zxy*d.yzx;
  vec3 gap=abs(cross(offset,ray))-reach;
  // At the zenith a vertical edge projects to a point. Only the two
  // horizontal edges constrain the silhouette there.
  float side=gap.y/max(.001,d.x+d.z);
  float edge=max(gap.x,gap.z);
  if(d.x+d.z>.001)edge=max(edge,side);
  float width=max(.01,spread*length(offset));
  return 1.-smoothstep(-width,width,edge);
}
// Both captures see the very same point on the roof. Resolve the
// silhouette and the ortho image just once, even during a crossfade.
struct RoofHit{float spread,mask,range;vec3 point,light;};
RoofHit projectRoof(vec3 p,vec3 beam,float spread){
  RoofHit hit=RoofHit(spread,0.,0.,vec3(0.),vec3(0.));
  if(coverCentre.w<.5)return hit;
  vec3 offset=p-coverCentre.xyz;
  hit.mask=roofMask(offset,beam,spread);
  if(hit.mask<=0.)return hit;
  vec3 d=mix(vec3(-1.),vec3(1.),step(vec3(0.),beam))*max(abs(beam),vec3(.0001));
  vec3 t=(-sign(d)*coverHalf-offset)/d;
  float range=max(t.x,max(t.y,t.z));
  hit.point=offset+beam*range;
  if(soffitScale>0.&&range==t.y){
    vec2 uv=.5+.5*hit.point.xz/coverHalf.xz;
    float footprint=soffitScale*spread*range*inversesqrt(beam.y);
    hit.light=textureLod(soffit,uv,log2(max(1.,footprint))).rgb;
  }else hit.range=range;
  return hit;
}
vec4 underCover(samplerCube image,vec3 ray,float mip,vec3 eye,RoofHit hit){
  if(coverCentre.w<.5)return vec4(textureLod(image,ray,mip).rgb,0.);
  vec3 capture=eye-coverCentre.xyz;
  vec3 local=hit.light;
  if(hit.range>0.){
    // Each cube has a different view of the fascia and texel footprint.
    vec3 at=hit.point-capture;
    float level=mip+log2(max(.001,hit.range)/max(.001,length(at)));
    local=textureLod(image,at,max(0.,level)).rgb;
  }
  if(hit.mask>=1.)return vec4(local,0.);
  // Alpha is the uncovered sky missing from this capture. Blend the
  // premultiplied contributions before sampling the common panorama.
  float blocked=roofMask(capture,ray,hit.spread*1.8);
  vec3 outside=vec3(0.);
  if(blocked<1.)outside=textureLod(image,ray,mip).rgb*(1.-blocked);
  return mix(vec4(outside,blocked),vec4(local,0.),hit.mask);
}
vec3 uncoverSky(vec4 color,vec3 beam,float spread){
  if(color.a<=0.)return color.rgb;
  vec2 uv=atmosphereUV(beam,rotation);
  float level=log2(float(textureSize(sky,0).x)*spread/3.14159);
  return color.rgb+color.a*exposeSky(textureLod(sky,uv,level).rgb,beam.y);
}
`
