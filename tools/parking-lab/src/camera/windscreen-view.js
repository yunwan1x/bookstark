import * as T from 'three'
import {litSignals,LEFT,RIGHT} from '../vehicles/turn-indicators.js'
import {windscreenDepth} from '../vehicles/front-shell.js'
import {worldLight} from '../rendering/world-light.js'

// A virtual image a few metres in front of the car. Intersect each ray through
// the combiner with the image plane, so eye translation, head turns and FOV
// changes produce parallax. It is never drawn over a pillar or a door mirror.
function headUp(glass,car){
  const canvas=document.createElement('canvas')
  canvas.width=600;canvas.height=168
  const ctx=canvas.getContext('2d')
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const ink=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{ink:{value:texture},offset:{value:new T.Vector3(-.21*car.w,car.eye-.49,-7.4)},brightness:{value:1}},
    vertexShader:`
      varying vec3 p,d;
      void main(){
        p=position;
        vec4 w=modelMatrix*vec4(position,1.);
        vec3 ray=w.xyz-cameraPosition;
        d=vec3(dot(ray,modelMatrix[0].xyz),dot(ray,modelMatrix[1].xyz),dot(ray,modelMatrix[2].xyz));
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      varying vec3 p,d;
      uniform vec3 offset;
      uniform float brightness;
      uniform sampler2D ink;
      void main(){
        vec3 eye=p-d;
        vec2 q=(eye.xy-offset.xy+d.xy*(eye.z-offset.z)/max(.05,-d.z))/vec2(1.57,.44)+.5;
        if(any(greaterThan(abs(q-.5),vec2(.5))))discard;
        float fade=1.-smoothstep(.124,.204,abs(eye.x-offset.x));
        fade*=1.-smoothstep(.126,.205,abs(eye.y-offset.y-.49));
        vec4 digits=texture2D(ink,q);
        vec4 ghost=texture2D(ink,q+vec2(.001,.020));
        vec3 glow=digits.rgb+.038*ghost.rgb*ghost.a;
        float a=.37+.58*smoothstep(.04,.49,max(glow.g,glow.r));
        gl_FragColor=vec4(glow*1.31,digits.a*fade*a*brightness);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const display=new T.Mesh(glass.geometry,ink)
  display.raycast=()=>{}
  display.name='Virtual speed readout'
  display.renderOrder=10
  glass.add(display)
  let last
  return {update(s,cfg){
    display.visible=!!cfg.hud&&cfg.occupant?.power!==false&&cfg.view===0&&cfg.expand<0&&!cfg.sensorCapture&&!cfg.measure&&!cfg.quiz
    if(!display.visible)return
    const moving=T.MathUtils.smoothstep(Math.abs(s.v),.03,.82)
    // The combiner has to compete with sunlit asphalt when stopped on a
    // street, while a garage has a much lower adaptation level.
    const day=worldLight.outdoorEnv.value
    // Sunlit pavement stays bright at rest. Keep the speed readout
    // legible when pausing to check a parking position.
    const street=.77+.192*worldLight.illumination.value+.025*moving
    ink.uniforms.brightness.value=s.highway?1:day?street:.39+.44*moving
    const speed=(Math.abs(s.v)*3.6).toFixed(s.highway?0:1)
    const signals=litSignals(s)
    const key=s.gear+' '+speed+' '+signals+' '+!!s.highway
    if(last===key)return
    last=key
    ctx.clearRect(0,0,600,168)
    ctx.save()
    if(!s.highway){ctx.translate(300,84);ctx.scale(.846,.846);ctx.translate(-300,-84)}
    ctx.textAlign='right';ctx.textBaseline='middle'
    ctx.shadowBlur=3;ctx.shadowColor='rgba(126,232,235,.42)'
    ctx.strokeStyle='rgba(0,16,24,.80)';ctx.lineJoin='round';ctx.lineWidth=7
    function draw(value,x,y){ctx.strokeText(value,x,y);ctx.fillText(value,x,y)}
    ctx.fillStyle='#f0fffe';ctx.font='600 125px Arial'
    draw(speed,376,88)
    const left=376-ctx.measureText(speed).width-79
    ctx.fillStyle='#d5f9ff';ctx.font='600 58px Arial';ctx.textAlign='left'
    draw('km/h',389,108)
    ctx.fillStyle=s.gear==='R'?'#ffdb83':'#9bfde7'
    ctx.font='600 67px Arial'
    draw(s.gear,left,99)
    for(const blink of [-1,1])if(signals&(blink<0?LEFT:RIGHT)){
      ctx.fillStyle='#60ffb4'
      ctx.save();ctx.translate(blink<0?45:554,87);ctx.scale(blink,1)
      ctx.beginPath()
      for(const [x,y] of [[27,0],[-4,-24],[-4,-9],[-26,-9],[-26,9],[-4,9],[-4,24]])ctx.lineTo(x,y)
      ctx.fill();ctx.restore()
    }
    ctx.restore()
    texture.needsUpdate=true
  },dispose(){texture.dispose()}}
}

// The camera is reflected through the actual sloping windscreen in world
// coordinates. Its oblique near plane clips the wipers, scuttle and objects
// outside the cabin. Only interior surfaces contribute to the double image.
export function glassView(cabin,car){
  const glass=cabin.getObjectByName('Laminated front glass')
  const omitted=[glass,cabin.getObjectByName('Tapered side glass'),
    cabin.getObjectByName('Bonnet'),cabin.getObjectByName('Driver mirrors')].filter(Boolean)
  const rt=new T.WebGLRenderTarget(384,224,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true})
  const lens=new T.PerspectiveCamera(),up=new T.Vector3(),forward=new T.Vector3()
  const clearColor=new T.Color()
  const pivot=new T.Vector3(0,.61*car.h,windscreenDepth(car,0,.61*car.h))
  const rake=(windscreenDepth(car,0,.946*car.h)-pivot.z)/(.336*car.h)
  const normal=new T.Vector3(0,-rake,1).normalize()
  const pane=new T.Plane().setFromNormalAndCoplanarPoint(normal,pivot)
  const plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4()
  const data=glass.material.uniforms
  data.dashView.value=rt.texture
  const hud=headUp(glass,car)
  // Used both by the reflection renderer and by its two display producers.
  // The latter must see the exact same virtual eye and oblique near plane.
  function reflectionEye(eye,cfg){
    if(cfg.sensorCapture||cfg.measure||Math.abs(cfg.look)>1.72)return null
    plane.copy(pane).applyMatrix4(cabin.matrixWorld)
    if(plane.distanceToPoint(eye.position)<=.012)return
    lens.position.copy(eye.position).addScaledVector(plane.normal,-2*plane.distanceToPoint(eye.position))
    up.set(0,1,0).applyQuaternion(eye.quaternion).reflect(plane.normal)
    forward.set(0,0,-1).applyQuaternion(eye.quaternion).reflect(plane.normal)
    lens.up.copy(up)
    lens.lookAt(forward.add(lens.position))
    lens.updateMatrixWorld()
    lens.projectionMatrix.copy(eye.projectionMatrix)
    plane.applyMatrix4(lens.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    q.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(eye.projectionMatrixInverse)
    const divisor=clip.dot(q)
    if(divisor<.001)return
    clip.multiplyScalar(2/divisor)
    const e=lens.projectionMatrix.elements
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    return lens
  }
  return {reflectionEye,draw(renderer,eye,state,cfg,trimViews,reuse=false){
    hud.update(state,cfg)
    if(reuse)return
    data.dashReady.value=0
    cabin.updateMatrixWorld(true)
    if(!reflectionEye(eye,cfg))return
    const old=renderer.getRenderTarget(),face=renderer.getActiveCubeFace()
    renderer.getClearColor(clearColor)
    const alpha=renderer.getClearAlpha()
    const shown=omitted.map(o=>o.visible)
    try{
      for(const obj of omitted)obj.visible=false
      data.dashTransform.value.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse).multiply(cabin.matrixWorld)
      rt.setSize(Math.round(416*Math.min(eye.aspect,1)),Math.round(416*Math.min(1/eye.aspect,1)))
      // The reflected ray can go out of the side window. In that case
      // there is no illuminated dash to reflect. Do not reuse the sky
      // colour left by the outside render as an opaque reflection.
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(rt);renderer.clear()
      if(trimViews)trimViews.draw('windscreen',lens,()=>renderer.render(cabin,lens))
      else renderer.render(cabin,lens)
      data.dashReady.value=1
    }finally{
      omitted.forEach((obj,i)=>obj.visible=shown[i])
      renderer.setClearColor(clearColor,alpha)
      renderer.setRenderTarget(old,face)
    }
  },dispose(){rt.dispose();hud.dispose()}}
}
