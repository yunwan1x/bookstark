import * as T from 'three'

const layer=3

// The sloped landing and bridge are still looking into the concourse
// through a wide doorway. Keep the floor and its shadows continuous here.
export function gatePolishAmount(walk){
  if(!walk?.jetway)return 0
  if(walk.zone==='gate')return 1
  if(walk.zone!=='bridge'&&walk.zone!=='entrance')return 0
  return 1-T.MathUtils.smoothstep(walk.z,-54,walk.zone==='entrance'?-50:-49)
}
// The same display FOV and lateral axis are used by the real and virtual
// eyes. Only y is inverted in the floor lookup. An oblique near plane
// keeps the service level and underside of the slab out of the view.
export function reflectCamera(camera,other,y){
  other.copy(camera,false)
  other.layers.set(layer)
  other.position.y=2*y-camera.position.y
  const forward=camera.getWorldDirection(new T.Vector3())
  forward.y*=-1
  other.up.set(0,1,0).applyQuaternion(camera.quaternion)
  other.up.x*=-1
  other.up.z*=-1
  other.lookAt(forward.add(other.position))
  other.updateMatrixWorld()
  const plane=new T.Plane(new T.Vector3(0,1,0),-y+.001)
  plane.applyMatrix4(other.matrixWorldInverse)
  const clip=new T.Vector4(...plane.normal.toArray(),plane.constant)
  const p=other.projectionMatrix.elements
  const far=new T.Vector4((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14])
  const denominator=clip.dot(far)
  if(denominator<=.001)return false
  clip.multiplyScalar(2/denominator)
  p[2]=clip.x
  p[6]=clip.y
  p[10]=clip.z+1
  p[14]=clip.w
  other.projectionMatrixInverse.copy(other.projectionMatrix).invert()
  return true
}

export function gateReflection(scene,hall,people,pilot,night){
  const floor=hall.getObjectByName('Departures terrazzo')
  // The local pass draws just the interior. Do not replicate the terrain,
  // the aircraft, or the shadow pass for the whole airport.
  for(const group of [hall,people,pilot])group.traverse(o=>{
    if(o.isMesh&&o!==floor)o.layers.enable(layer)
  })
  const pass=floor.userData.polish
  const mirror=planarReflection(scene,night,layer)
  return {draw:(...args)=>mirror.draw(...args,5.6,pass),dispose:mirror.dispose}
}

export function planarReflection(scene,night,channel){
  const lights=scene.children.filter(o=>o.isLight)
  for(const light of lights)light.layers.enable(channel)
  const camera=new T.PerspectiveCamera(),clear=new T.Color()
  let buffer
  return {
    draw(device,eye,visible,software,y,pass){
      pass.on.value=0
      if(!visible||eye.position.y<=y+.02||!reflectCamera(eye,camera,y))return
      camera.layers.set(channel)
      // PCF uses comparison samplers. The first main pass must allocate
      // their depth textures before the mirror reuses that shadow atlas.
      if(lights.some(light=>light.castShadow&&!light.shadow.map))return
      device.getDrawingBufferSize(pass.size.value)
      const width=software?352:Math.min(832,Math.max(320,Math.round(pass.size.value.x*.58)))
      const height=Math.min(800,Math.round(width/eye.aspect))
      buffer??=new T.WebGLRenderTarget(width,height,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
      buffer.setSize(width,height)
      const old=device.getRenderTarget(),alpha=device.getClearAlpha()
      const {autoUpdate,needsUpdate}=device.shadowMap
      device.getClearColor(clear)
      try{
        device.shadowMap.autoUpdate=false
        device.shadowMap.needsUpdate=false
        device.setClearColor(night?0x273047:0xbac2cc,1)
        device.setRenderTarget(buffer)
        device.render(scene,camera)
        pass.image.value=buffer.texture
        pass.on.value=+visible
      }finally{
        device.setRenderTarget(old)
        device.setClearColor(clear,alpha)
        Object.assign(device.shadowMap,{autoUpdate,needsUpdate})
      }
    },
    dispose(){buffer?.dispose()}
  }
}
