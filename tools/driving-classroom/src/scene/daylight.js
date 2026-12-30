import * as T from 'three'
import {vehicleDepth} from './shadow-body.js'

// Shared directional lighting. Static buildings and foliage are drawn to
// one depth texture, the moving car to a second at the active source pose.
const V=T.Vector3
function sunlight(size,span,height=size,reach=span){
  const target=new T.WebGLRenderTarget(size,height,{depthBuffer:true,
    depthTexture:new T.DepthTexture(size,height,T.UnsignedIntType)})
  const camera=new T.OrthographicCamera(-span,span,reach,-reach,.25,100)
  if(reach!==span)camera.up.set(0,0,-1)
  return {camera,target,matrix:new T.Matrix4()}
}
export const outdoors=`
uniform sampler2D staticDepth,mobileDepth;
uniform mat4 staticLight,mobileLight;
uniform vec2 shadowResolution;
uniform vec3 sun;
#ifdef TRAFFIC
  uniform sampler2D trafficDepth;
  uniform mat4 trafficLight;
#endif
#ifdef HILL
  uniform vec4 hill;
  float streetHeight(float z){
    float a=clamp(z,0.,hill.y);
    return sqrt(hill.x*hill.x-a*a)-hill.x-max(z-hill.y,0.)*hill.z;
  }
#endif
float visibility(sampler2D depths,mat4 matrix,vec3 P,vec2 size,float bias) {
  vec3 tex=(matrix*vec4(P,1.)).xyz*.5+.5;
  float edge=max(abs(tex.x-.5),abs(tex.y-.5));
  if(edge>.493||tex.z<=.0||tex.z>=1.)return 1.;
  vec2 px=tex.xy*size-.5;
  vec2 q=(floor(px)+.5)/size;
  vec2 t=fract(px);
  vec3 d=vec3(1./size,0.);
  vec4 same=vec4(texture2D(depths,q).r,texture2D(depths,q+d.xz).r,
                 texture2D(depths,q+d.zy).r,texture2D(depths,q+d.xy).r);
  float reference=tex.z-bias;
  vec4 on=smoothstep(vec4(reference-.000035),vec4(reference+.000035),same);
  float k=mix(mix(on.x,on.y,t.x),mix(on.z,on.w,t.x),t.y);
  #if defined(ROAD) || defined(MARKING) || defined(CURB)
    // The sun subtends about half a degree. A lantern six metres
    // above the asphalt casts a broader edge than a tyre in contact.
    if(size.x>1024.){
      vec2 p=vec2(1.64,.69)/size;
      vec2 r=vec2(-.69,1.64)/size;
      vec4 outer=vec4(texture2D(depths,tex.xy+p).r,texture2D(depths,tex.xy-p).r,
                      texture2D(depths,tex.xy+r).r,texture2D(depths,tex.xy-r).r);
      vec4 shadow=min(same,outer);
      float blocker=min(min(shadow.x,shadow.y),min(shadow.z,shadow.w));
      float high=smoothstep(.014,.063,reference-blocker);
      vec4 exposed=step(vec4(reference-.00039),outer);
      k=mix(k,dot(exposed,vec4(.25)),.61*high);
    }
  #endif
  return mix(k,1.,smoothstep(.386,.492,edge));
}
float litAt(vec3 P,vec3 normal){
  float k=1.-abs(dot(sun,normal));
  vec3 p=P+normal*(.008*k);
  #ifdef ESTATE
    float fixedPart=visibility(staticDepth,staticLight,p,shadowResolution,.00031+.000268*k);
  #else
    float fixedPart=visibility(staticDepth,staticLight,p,shadowResolution,.000115+.000173*k);
  #endif
  #ifdef TRAFFIC
    fixedPart*=visibility(trafficDepth,trafficLight,p,vec2(512.),.00009+.00013*k);
  #endif
  return fixedPart*visibility(mobileDepth,mobileLight,p,vec2(512.),.00009+.00013*k);
}`
export function daylight(renderer,scene,stage,maps){
  const {hero,course}=stage,center=course.outdoor.origin??[0,0,-2]
  const sun=new V(...(course.outdoor.sun??[.41,.87,-.285])).normalize()
  const fixed=course.outdoor.longRoad?sunlight(1536,19.8,4096,86.4):sunlight(2048,17.4),moving=sunlight(512,3.6)
  const probe=new T.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const uniforms={shadowResolution:{value:new T.Vector2(fixed.target.width,fixed.target.height)},sun:{value:sun},staticDepth:{value:fixed.target.depthTexture},mobileDepth:{value:moving.target.depthTexture},
    staticLight:{value:fixed.matrix},mobileLight:{value:moving.matrix},daySky:{value:probe.texture}}
  const third=stage.traffic?sunlight(512,3.67):null
  if(third){
    uniforms.trafficDepth={value:third.target.depthTexture}
    uniforms.trafficLight={value:third.matrix}
  }
  const grade=course.outdoor.grade
  if(grade)uniforms.hill={value:new T.Vector4(grade.radius,grade.end,grade.gradient,0)}
  const group=stage.garage
  const world=course.outdoor.build({maps,group,stage,uniforms})
  group.traverse(o=>{o.userData.exterior=true})
  // The kerb and mirrors need the full density of the street shadow map.
  // Only the high, wide view sees the courts on the far side of the flats.
  // Keep that depth pass independent, static and shared by the two rows.
  let estate
  if(stage.estate){
    estate=sunlight(1536,43.2)
    for(const mesh of stage.estate){
      const u=mesh.material.uniforms
      u.staticLight={value:estate.matrix}
      u.staticDepth={value:estate.target.depthTexture}
      u.shadowResolution={value:new T.Vector2(estate.target.width,estate.target.height)}
    }
  }
  const depth=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  const cutouts=new Map()
  function foliage(texture){
    if(!cutouts.has(texture))cutouts.set(texture,new T.MeshBasicMaterial({side:T.DoubleSide,map:texture,colorWrite:false,alphaTest:.35}))
    return cutouts.get(texture)
  }
  scene.updateMatrixWorld(true)
  const cars=vehicleDepth(stage,depth)
  function pass(light,point,mobile){
    const {camera,target}=light
    const prev=renderer.getRenderTarget()
    camera.position.copy(point).addScaledVector(sun,42)
    camera.lookAt(point)
    camera.updateMatrixWorld(true)
    light.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(mobile){
      const traffic=light===third,actor=traffic?stage.traffic:hero
      try{
        renderer.setRenderTarget(target);renderer.clear()
        if(actor.visible)renderer.render(cars.select(traffic),camera)
      }finally{renderer.setRenderTarget(prev)}
      return
    }
    const hide=stage.root.children.filter(o=>o.visible&&(o===hero||o===stage.traffic))
    for(const o of hide)o.visible=false
    const hidden=[],casters=[]
    try{
      stage.root.traverseVisible(o=>{
        if(!o.isMesh)return
        if(o.userData.noShadow||o.material.transparent){o.visible=false;hidden.push(o);return}
        casters.push([o,o.material])
        o.material=o.userData.leaf?foliage(o.material.uniforms.image.value):depth
      })
      renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera)
    }finally{
      renderer.setRenderTarget(prev)
      for(const obj of [...hide,...hidden])obj.visible=true
      for(const [o,mat] of casters)o.material=mat
    }
  }
  if(estate){
    try{pass(estate,new V(center[0],8.5,center[2]),false)}
    finally{for(const mesh of stage.estate)mesh.visible=false}
  }
  pass(fixed,new V(...center),false)
  const capture=new T.CubeCamera(.085,180,probe)
  capture.position.set(center[0],1.32,center[2])
  const site=stage.root.children.filter(o=>o!==group&&o.visible)
  for(const o of site)o.visible=false
  try{
    pass(moving,new V(1000,0,0),true)
    if(third)pass(third,new V(1000,0,0),true)
    capture.update(renderer,scene)
  }finally{for(const o of site)o.visible=true}
  let last,fixedAt=center[2]
  return {uniforms,
    invalidate(){last=null},
    setOverhead(value){if(stage.estate)for(const mesh of stage.estate)mesh.visible=value},
    update(f){
      world.update?.(f)
      // On this straight the sun has no longitudinal component.
      // Move an integer number of shadow texels to keep posts stable.
      if(course.outdoor.expressway&&Math.abs(f.z-fixedAt)>27){
        fixedAt=54*Math.round(f.z/54)
        pass(fixed,new V(center[0],0,fixedAt),false)
      }
      if(third&&(!last||f.traffic.some((o,j)=>{
        const t=last.traffic[j]
        return t.x!==o.x||t.z!==o.z||t.yaw!==o.yaw
      }))){
        const closest=f.traffic.reduce((a,b)=>Math.hypot(f.x-a.x,f.z-a.z)<Math.hypot(f.x-b.x,f.z-b.z)?a:b)
        pass(third,new V(closest.x,closest.y||0,closest.z),true)
      }
      if(last&&last.model===f.model&&last.x===f.x&&last.z===f.z&&last.yaw===f.yaw&&last.wheel===f.wheel){last=f;return}
      pass(moving,new V(f.x-1.25*Math.sin(f.yaw),f.y||0,f.z-1.25*Math.cos(f.yaw)),true)
      last=f
    },
    dispose(){
      group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
      world.dispose?.()
      cars.dispose();depth.dispose();cutouts.forEach(mat=>mat.dispose());probe.dispose()
      fixed.target.dispose();moving.target.dispose();third?.target.dispose();estate?.target.dispose()
    }
  }
}
