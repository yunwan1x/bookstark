import * as T from 'three'

// Reflect the camera about y=0. Reversing the up axis restores the winding of
// faces in the reflected view. The floor samples the flipped result in screen space.
export function floorReflection(floor,software,wet=false) {
  const width=software?608:1024
  const buffer=new T.WebGLRenderTarget(width,Math.round(width*9/16),{
    generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter
  })
  const reflected=new T.PerspectiveCamera(),size=new T.Vector2(),aim=new T.Vector3()
  const material=floor.material,active={value:1},clearColor=new T.Color()
  material.onBeforeCompile=shader=>{
    shader.uniforms.floorReflection={value:buffer.texture}
    shader.uniforms.activeReflection=active
    shader.uniforms.screenSize={value:size}
    shader.fragmentShader='uniform sampler2D floorReflection; uniform float activeReflection; uniform vec2 screenSize;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      wet?`if(activeReflection>.5){
         vec2 xy=gl_FragCoord.xy/screenSize;
         float grit=texture2D(map,vMapUv).r;
         float coarse=texture2D(map,vMapUv*.25).r;
         vec2 shift=vec2(grit-.14,coarse-.13)*vec2(.08,.24);
         vec4 reflection=texture2D(floorReflection,vec2(xy.x,1.-xy.y)+shift,1.15);
         float strength=clamp(.44-.85*grit,.1,.45);
         outgoingLight=mix(outgoingLight,reflection.rgb,strength*reflection.a);
       }
       #include <opaque_fragment>`
      :`vec2 coord=gl_FragCoord.xy/screenSize;
       float enamel=texture2D(map,vMapUv).r;
       vec2 shift=vec2(normal.x,normal.y)*.001+(enamel-.29)*vec2(.026,.061);
       vec3 reflection=texture2D(floorReflection,vec2(coord.x,1.-coord.y)+shift,2.13).rgb;
       float edge=1.-abs(dot(normal,normalize(vViewPosition)));
       float reflectance=(.083+.22*pow(edge,2.))*smoothstep(.032,.206,diffuseColor.g);
       outgoingLight=mix(outgoingLight,reflection,reflectance);
       #include <opaque_fragment>`)
  }
  return {
    draw(device,scene,camera,visible=true){
      active.value=+visible
      if(!visible)return
      device.getDrawingBufferSize(size)
      reflected.copy(camera,false)
      reflected.position.y*=-1
      camera.getWorldDirection(aim)
      aim.y*=-1
      reflected.up.set(0,1,0).applyQuaternion(camera.quaternion).multiply(new T.Vector3(-1,1,-1))
      reflected.lookAt(aim.add(reflected.position))
      const alpha=device.getClearAlpha()
      device.getClearColor(clearColor)
      if(wet){
        reflected.layers.set(1)
        device.setClearColor(0,0)
      }
      floor.visible=false
      try{
        device.setRenderTarget(buffer)
        device.render(scene,reflected)
      } finally{
        device.setRenderTarget(null)
        device.setClearColor(clearColor,alpha)
        floor.visible=true
      }
    },
    dispose(){buffer.dispose()}
  }
}
