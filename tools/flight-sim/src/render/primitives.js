import * as T from 'three'

export function mesh(parent,geo,mat,x=0,y=0,z=0) {
  const part=new T.Mesh(geo,mat)
  parent.add(part)
  part.position.set(x,y,z)
  return part
}
export function box(parent,mat,x,y,z,width,height,length) {
  return mesh(parent,new T.BoxGeometry(width,height,length),mat,x,y,z)
}
export function group(parent,x=0,y=0,z=0) {
  const obj=new T.Group()
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
export const paint=(color,roughness=.6,metalness=.05)=>new T.MeshStandardMaterial({color,metalness,roughness})
export const unlit=(color)=>new T.MeshBasicMaterial({color})
export function randomSequence(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

export function boxes(parent,material,items,geometry=new T.BoxGeometry(1,1,1)) {
  const out=new T.InstancedMesh(geometry,material,items.length)
  const transform=new T.Object3D()
  items.forEach(([x,y,z,w,h,d,color,angle=0],i)=>{
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.rotation.y=angle
    transform.updateMatrix()
    out.setMatrixAt(i,transform.matrix)
    if(color!==undefined)out.setColorAt(i,new T.Color(color))
  })
  parent.add(out)
  return out
}
function resourcesOf(root,visit){
  root.traverse(o=>{
    if(o.isInstancedMesh)visit(o)
    if(o.isSkinnedMesh&&o.skeleton)visit(o.skeleton)
    if(o.geometry)visit(o.geometry)
    if(o.material)for(const m of [o.material].flat()){
      visit(m)
      for(const tex of m.userData?.textures||[])if(tex)visit(tex)
      for(const val of Object.values(m))if(val?.isTexture)visit(val)
    }
  })
}

// A restored WebGL context has a new buffer and VAO cache. Retire the old
// per-object listeners while their context is still lost, including objects
// in inactive stations and offscreen passes. Keep CPU owners (materials,
// skeletons, object trees, canvas images and their callbacks) alive.
export function releaseUploads(device,roots,extra=[]){
  const uploads=new Set(),materials=new Set()
  function texture(t){
    if(t?.isTexture)uploads.add(t.renderTarget||t)
    else if(t?.isRenderTarget)uploads.add(t)
  }
  function samplers(uniforms){
    if(!uniforms)return
    for(const {value} of Object.values(uniforms)){
      if(Array.isArray(value))value.forEach(texture)
      else texture(value)
    }
  }
  function visit(item){
    if(item.isMaterial){
      if(materials.has(item))return
      materials.add(item)
      samplers(item.uniforms)
      // Standard materials can acquire extra samplers in onBeforeCompile.
      if(device.properties.has(item))samplers(device.properties.get(item).uniforms)
    }else if(item.isBufferGeometry||item.isInstancedMesh){
      uploads.add(item)
      texture(item.morphTexture)
    }else if(item.isTexture)texture(item)
    else texture(item.boneTexture)
  }
  for(const root of roots)if(root){
    texture(root.environment)
    texture(root.background)
    resourcesOf(root,visit)
  }
  extra.forEach(texture)
  for(const resource of uploads)resource.dispatchEvent({type:'dispose'})
}

export function dispose(root){
  const resources=new Set()
  resourcesOf(root,r=>resources.add(r))
  resources.forEach(r=>r.dispose())
  root.removeFromParent()
}

// A departing terminal can share textures, skinned geometry and even whole
// materials with the passenger cabin or with an airport currently detached
// from the render tree. Destroy only resources unique to this visit.
export function retireBranch(root,owners,shared=[]){
  root.removeFromParent()
  const pending=new Set()
  resourcesOf(root,item=>pending.add(item))
  for(const item of shared)pending.delete(item)
  for(const owner of owners){
    if(!owner||owner===root)continue
    resourcesOf(owner,item=>{
      pending.delete(item)
      // Uniforms can borrow sheets from another group, including sampler
      // arrays. Owning passes register their own images in userData.textures.
      if(item.isMaterial&&item.uniforms)for(const {value} of Object.values(item.uniforms)){
        if(value?.isTexture)pending.delete(value)
        if(Array.isArray(value))for(const tex of value)if(tex?.isTexture)pending.delete(tex)
      }
    })
  }
  pending.forEach(item=>item.dispose())
  root.clear()
}

// Ordinary fog mixes an object with air colour. Adding that result over
// already fogged scenery would deposit yet more light for every hidden
// lamp. Attenuate additive radiance over its full path instead.
export function attenuateGlow(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',`
    #ifdef USE_FOG
      vFogDepth=length(mvPosition.xyz);
    #endif`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float opticalPath=vFogDepth*fogDensity;
        gl_FragColor.a*=exp(-.72*opticalPath*opticalPath);
      #else
        gl_FragColor.a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
      #endif
    #endif`)
}
