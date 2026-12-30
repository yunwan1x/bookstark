import * as T from 'three'

// Engine, tracking and terminal views are mutually exclusive. Their first
// pass needs the same linear HDR colour and resolved eye depth. Keep the
// sampler uniforms stable even when the backing textures are released.
export function lensTargets(device){
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const size=new T.Vector2(),pixel={value:new T.Vector2()}
  const frame={value:null},depthMap={value:null},occlusionMap={value:null},brightSpots={value:null}
  let buffer,shading,glare,active

  function releaseTerminal(){
    occlusionMap.value=brightSpots.value=null
    shading?.dispose()
    glare?.dispose()
    shading=glare=null
  }
  // A disposed, inactive lens must not evict the current lens's frame.
  // Calling release() without a pass is the ordinary camera / globe path.
  function release(pass){
    if(!buffer||pass&&pass!==active)return
    active=null
    frame.value=depthMap.value=null
    buffer?.dispose()
    buffer=null
    releaseTerminal()
  }
  function prepare(w,h,terminal){
    if(!terminal&&shading)releaseTerminal()
    if(!buffer)buffer=new T.WebGLRenderTarget(w,h,{
      type:T.HalfFloatType,depthTexture:new T.DepthTexture(w,h),
      samples:Math.min(4,device.capabilities.maxSamples)
    })
    else buffer.setSize(w,h)
    frame.value=buffer.texture
    depthMap.value=buffer.depthTexture
    pixel.value.set(1/w,1/h)
    if(!terminal)return
    // Half-resolution contact occlusion and depth, quarter-resolution glare.
    const hw=Math.ceil(w/2),hh=Math.ceil(h/2),qw=Math.ceil(w/4),qh=Math.ceil(h/4)
    if(!shading)shading=new T.WebGLRenderTarget(hw,hh,{type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false})
    else shading.setSize(hw,hh)
    if(!glare)glare=new T.WebGLRenderTarget(qw,qh,{type:T.HalfFloatType,depthBuffer:false,
      generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    else glare.setSize(qw,qh)
    occlusionMap.value=shading.texture
    brightSpots.value=glare.texture
  }
  function draw(scene,eye,finish,ao,threshold){
    try{
      device.getDrawingBufferSize(size)
      if(!size.x||!size.y){release();return}
      prepare(size.x,size.y,!!ao)
      active=finish
      const previous=device.getRenderTarget?.()??null
      const face=device.getActiveCubeFace?.(),mip=device.getActiveMipmapLevel?.()
      try{
        device.setRenderTarget(buffer)
        device.render(scene,eye)
        if(ao){
          // Submit the multisampled scene before the two terminal passes.
          device.getContext().flush()
          device.setRenderTarget(shading)
          device.render(ao,camera)
          device.setRenderTarget(glare)
          device.render(threshold,camera)
        }
      }finally{device.setRenderTarget(previous,face,mip)}
      device.render(finish,camera)
    }catch(error){
      // A failed bind, intermediate pass or composite can leave a partial
      // attachment set. The next draw recreates it with the same materials.
      release()
      throw error
    }
  }
  return {frame,depthMap,pixel,occlusionMap,brightSpots,draw,release}
}
