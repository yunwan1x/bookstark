import * as T from 'three'

// Shared by the cockpit and cabin. Only the active view can own a copy.
// Keep it in the main buffer's colour space until the shader samples it.
export function paneCapture(name='Cabin window refraction'){
  const outside={value:null},size=new T.Vector2(),buffer=new T.Vector2()
  function release(){
    outside.value?.dispose()
    outside.value=null
    size.set(0,0)
  }
  return {
    uniforms:{paneOutside:outside,paneSize:{value:size}},
    // Copy the opaque scene and atmospheric veil once, immediately before
    // drawing the wet glass. Do not render a second view of the scene.
    capture(renderer){
      if(renderer.getRenderTarget()){
        size.set(0,0)
        return
      }
      const {x,y}=renderer.getDrawingBufferSize(buffer)
      // Bound the transient colour attachment even on high-DPI monitors.
      if(!x||!y||x*y>4194304){release();return}
      if(outside.value?.image.width!==x||outside.value.image.height!==y){
        release()
        const colour=outside.value=new T.FramebufferTexture(x,y)
        colour.name=name
        colour.magFilter=colour.minFilter=T.LinearFilter
      }
      renderer.copyFramebufferToTexture(outside.value)
      size.set(x,y)
    },
    release
  }
}
