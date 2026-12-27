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
  const aircraft={value:new T.Vector4()},beam={value:new T.Vector3()}
  material.onBeforeCompile=shader=>{
    if(wet){
      shader.uniforms.approachAircraft=aircraft
      shader.uniforms.approachLamp=beam
      shader.vertexShader='varying vec2 field;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfield=(modelMatrix*vec4(position,1.)).xz;')
      shader.fragmentShader='varying vec2 field;uniform vec4 approachAircraft;uniform vec3 approachLamp;\n'+shader.fragmentShader
    }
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
       // At positive pitch both beams move down the runway and fade out.
       if(approachAircraft.w>.001){
         vec2 delta=field-approachAircraft.xy;
         vec2 heading=vec2(sin(approachAircraft.z),-cos(approachAircraft.z));
         float ahead=dot(heading,delta)-approachLamp.z;
         float side=abs(dot(vec2(-heading.y,heading.x),delta));
         float radius=1.8+max(ahead,0.)*.129;
         float lateral=(side-4.85)/radius;
         float height=approachLamp.x-ahead*(.098-approachLamp.y);
         float vertical=height/(.3+.103*max(0.,ahead));
         float focus=exp(-lateral*lateral-vertical*vertical);
         float fade=smoothstep(2.,22.,ahead)*(1.-smoothstep(91.,203.,ahead));
         float grain=texture2D(map,vMapUv).r;
         outgoingLight+=vec3(1.,.896,.717)*(.089+.67*grain)*approachAircraft.w*focus*fade;
       }
       #include <opaque_fragment>`
      :`vec2 coord=gl_FragCoord.xy/screenSize;
       float enamel=texture2D(map,vMapUv).r;
       vec2 shift=vec2(normal.x,normal.y)*.001+(enamel-.29)*vec2(.026,.061);
       vec3 reflection=texture2D(floorReflection,vec2(coord.x,1.-coord.y)+shift,2.13).rgb;
       float edge=1.-abs(dot(normal,normalize(vViewPosition)));
       float reflectance=(.069+.235*pow(edge,2.))*smoothstep(.021,.181,diffuseColor.g);
       // Floor UVs run across the 217 m bay with 17 epoxy tiles.
       vec2 m=(vMapUv-8.5)*(217./17.);
       vec2 seam=abs(fract((m+vec2(2.1,1.8))/6.)-.5)*6.;
       float joint=1.-smoothstep(.006,.021+fwidth(m.x)*.4,min(seam.x,seam.y));
       float wheel=abs(m.x+.046*sin(m.y*.246));
       float track=min(min(abs(wheel-5.5),abs(wheel-1.92)),abs(wheel-.51));
       float ruts=(1.-smoothstep(.075,.48,abs(track-.35)))*smoothstep(-13.,6.,m.y);
       float grit=texture2D(map,vMapUv*.32).g;
       float wash=clamp(.73+.83*grit-.25*ruts,.57,1.11);
       float daylight=smoothstep(8.,72.,m.y);
       vec3 gloss=mix(outgoingLight*.65,reflection,reflectance*wash);
       float pool=exp(-.00115*dot(m,m));
       outgoingLight=gloss*(.79+daylight*.52+.2*pool)*wash*(1.-joint*.45);
       // Soft sky ribbons from the actual north lights between the trusses.
       outgoingLight+=vec3(.065,.078,.098)*(.23+.77*pool)*pow(.5+.5*cos((m.y-9.)*.3491),6.)*smoothstep(.068,.261,enamel);
       #include <opaque_fragment>`)
  }
  return {
    draw(device,scene,camera,visible=true,a){
      if(wet&&a){
        const lit=a.system.bus&&a.system.landing
        aircraft.value.set(a.x,-a.s,a.yaw,lit?1-T.MathUtils.smoothstep(a.h,6,29):0)
        beam.value.set(4.57+a.h,a.pitch,a.model==='a380'?10.75:6.66)
      }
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
