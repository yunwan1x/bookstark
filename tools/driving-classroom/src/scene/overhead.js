// The top camera is a vertical orthographic projection. Reuse a colour
// and depth pass of the stationary objects only. A new footprint, turning
// wheels, shadows, lamps and the full car are drawn from the current pose.
// No captured image is used for perspective shots or the teaching closeup.
import * as T from 'three'
import {shadowGLSL} from './shading.js'

const vertex=`
varying vec2 screen;
void main(){
  screen=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`
const fragment=`
varying vec2 screen;
uniform sampler2D rgb,hardwareDepth;
uniform vec4 area,room,car;
uniform vec2 bounds;
uniform vec2 depthRange;
${shadowGLSL}
void main(){
  vec2 point=area.xy+area.zw*screen;
  vec2 sampleAt=(point-room.xy)/room.zw;
  float d=texture2D(hardwareDepth,sampleAt).r;
  vec3 background=texture2D(rgb,sampleAt).rgb;
  // Both cameras share their optical axis, height, near and far planes.
  // Only pixels within the thickness of the painted floor receive contact.
  float y=17.-mix(depthRange.x,depthRange.y,d);
  if(y>-.013&&y<.013)background*=heroShadow(point);
  gl_FragDepth=d;
  gl_FragColor=vec4(background,1.);
}`

export function overheadLayer(renderer,scene,stage,light,draw,c){
  const camera=new T.OrthographicCamera(-12,12,9,-9,.014,65)
  camera.up.set(0,0,-1)
  camera.position.set(2.32,17,-2.75)
  camera.lookAt(2.32,0,-2.75)
  camera.updateMatrixWorld()
  const {x,z}=camera.position
  const room=new T.Vector4(x-12,z+9,24,-18),area=new T.Vector4()
  const uniforms={rgb:{value:null},hardwareDepth:{value:null},area:{value:area},room:{value:room},car:{value:new T.Vector4()},
    bounds:{value:new T.Vector2(c.width/2,c.wb)},depthRange:{value:new T.Vector2(camera.near,camera.far)}}
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),
    new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,depthFunc:T.AlwaysDepth}))
  quad.frustumCulled=false
  const projection=new T.Scene()
  projection.add(quad)
  let rt=null
  const layers=stage.root.children.filter(o=>o!==stage.hero)
  function capture(ppm){
    const previous=renderer.getRenderTarget()
    const test=renderer.getScissorTest()
    const viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4())
    if(rt)rt.dispose()
    // 2x linear resolution supplies four coverage samples for distant lines.
    const w=24*ppm,h=18*ppm
    rt=new T.WebGLRenderTarget(w,h,{depthBuffer:true,depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType),
      minFilter:T.LinearFilter,magFilter:T.LinearFilter})
    uniforms.rgb.value=rt.texture
    uniforms.hardwareDepth.value=rt.depthTexture
    const visible=stage.hero.visible
    try{
      stage.hero.visible=false
      renderer.setScissorTest(false)
      renderer.setRenderTarget(rt)
      renderer.clear()
      draw(camera)
    }finally{
      renderer.setRenderTarget(previous)
      renderer.setViewport(viewport);renderer.setScissor(scissor)
      renderer.setScissorTest(test)
      stage.hero.visible=visible
    }
  }
  function render(cam,f,opts){
    const p=cam.position
    area.set(p.x+cam.left,p.z-cam.bottom,cam.right-cam.left,cam.bottom-cam.top)
    if(area.x<room.x||area.x+area.z>room.x+room.z||area.y>room.y||area.y+area.w<room.y+room.w)return false
    const ppm=Math.min(128,Math.ceil(renderer.capabilities.maxTextureSize/24)-1,
      Math.max(48,8*Math.ceil(renderer.domElement.height/12.43*2/8)))
    if(!rt||rt.width<ppm*24){
      light.update({x:800,z:800,yaw:0})
      try{capture(ppm)}finally{light.update(f,!!opts.cutaway)}
    }
    uniforms.car.value.set(f.x,f.z,Math.cos(f.yaw),Math.sin(f.yaw))
    renderer.render(projection,cam)
    const bg=scene.background
    const active=layers.filter(o=>o.visible)
    for(const o of active)o.visible=false
    scene.background=null
    try{draw(cam)}
    finally{
      for(const o of active)o.visible=true
      scene.background=bg
    }
    return true
  }
  function dispose(){
    rt?.dispose();rt=null
    quad.geometry.dispose();quad.material.dispose()
  }
  return {render,dispose}
}
