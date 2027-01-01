import * as T from 'three'
import {boxes,dispose} from './primitives.js'
import {crewSeats} from './cockpit-entry.js'
import {airbusSeats} from './a380-shell.js'
import {deckOrigin} from './windshield-depth.js'

// Only the seat upholstery, crew and hardware are rasterised here. Glass,
// weather, obscuration by the coaming and the surrounding airframe remain
// in the normal pass. Use the seats the walking player can actually visit.
function seats(scene,wide){
  const parts=[]
  function finish(kind,options){
    return new T.MeshStandardMaterial({
      roughness:kind==='wool'?.89:kind==='alloy'?.39:.6,
      metalness:kind==='alloy'?.65:0,...options
    })
  }
  const add=(...p)=>parts.push(p)
  if(wide)airbusSeats(scene,finish,add)
  else crewSeats(scene,finish,false,add)
  boxes(scene,finish('polymer'),parts)
}

// Deck metres follow the door sill frame used in cockpit-entry. The inverse
// transformation is shared by the transmitted ray and the camera. Retain the
// camera tilt and off-axis projection. Clipping to the visible seat rectangle
// spends pixels on faces, not on the distant apron around the aircraft.
export function crewProjection(wide){
  const origin=new T.Matrix4().makeTranslation(...deckOrigin(wide))
  const frame=new T.Matrix4(),screen=new T.Matrix4(),crop=new T.Matrix4()
  const eye=new T.Vector3(),v=new T.Vector4(),size=new T.Vector2()
  const camera=new T.PerspectiveCamera()
  camera.matrixAutoUpdate=false
  const matrix=new T.Matrix4()
  const z=wide?-2.28:-2.124
  function align(device,main,root){
    root.updateWorldMatrix(true,false)
    main.updateWorldMatrix(true,false)
    frame.multiplyMatrices(root.matrixWorld,origin)
    camera.matrix.copy(frame).invert().multiply(main.matrixWorld)
    eye.setFromMatrixPosition(camera.matrix)
    const range=Math.hypot(eye.x,eye.y-1.37,eye.z-z)
    if(range<.16||range>480)return 0
    const ahead=(z-eye.z)/range
    if(ahead<-.38)return 0
    device.getDrawingBufferSize(size)
    const head=.11*size.y*main.projectionMatrix.elements[5]/range
    const gain=T.MathUtils.smoothstep(head,1.4,3.8)*T.MathUtils.smoothstep(ahead,-.38,-.08)
    if(gain<=0)return 0
    camera.updateMatrixWorld(true)
    screen.multiplyMatrices(main.projectionMatrix,camera.matrixWorldInverse)
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    for(let k=0;k<8;k++){
      v.set(k&1?1.23:-1.23,k&2?1.73:.64,z+(k&4?.63:-.68),1).applyMatrix4(screen)
      // Only the forward view of this pass is used. A cut through the
      // box close to the eye must not invert the clip rectangle.
      if(v.w<=0)continue
      left=Math.min(left,v.x/v.w)
      right=Math.max(right,v.x/v.w)
      bottom=Math.min(bottom,v.y/v.w)
      top=Math.max(top,v.y/v.w)
    }
    left=Math.max(-1.08,left-.024)
    right=Math.min(1.08,right+.024)
    bottom=Math.max(-1.08,bottom-.024)
    top=Math.min(1.08,top+.024)
    if(!(right>left&&top>bottom))return 0
    const sx=2/(right-left),sy=2/(top-bottom)
    crop.set(sx,0,0,-.5*sx*(right+left),0,sy,0,-.5*sy*(top+bottom),0,0,1,0,0,0,0,1)
    camera.projectionMatrix.multiplyMatrices(crop,main.projectionMatrix)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    return gain
  }
  return {align,matrix,camera,eye}
}

export function crewPass(wide,level){
  const scene=new T.Scene(),lens=crewProjection(wide)
  const sky=new T.HemisphereLight(0xdde8ff,0x62554e,1)
  const top=new T.DirectionalLight(0xffd9ad,0)
  const front=new T.DirectionalLight(0xffedd9,0)
  const panel=new T.DirectionalLight(0x91cdfc,0)
  top.position.set(.16,1,.34)
  front.position.set(-.36,.58,-1)
  panel.position.set(.13,-.58,-1)
  scene.add(sky,top,front,panel)
  const uniforms={
    crewImage:{value:null},crewMatrix:{value:lens.matrix},
    crewEye:{value:lens.eye},crewMix:{value:0}
  }
  const clear=new T.Color()
  let pilots,buffer,last=-Infinity,ended=false
  function release(){
    uniforms.crewImage.value=null
    buffer?.dispose()
    buffer=null
  }
  function setCrew(crew){
    if(ended){dispose(crew.root);return}
    pilots=crew
    seats(scene,wide)
    scene.add(crew.root)
  }
  function draw(device,main,plane,a,aboard,skyLight,time){
    uniforms.crewMix.value=0
    if(ended||!pilots)return
    const gain=plane.root.visible&&plane.hull.visible?lens.align(device,main,plane.root):0
    if(!gain){
      if(buffer&&(time-last>8||time<last))release()
      return
    }
    if(!buffer){
      const w=level<1?256:512
      buffer=new T.WebGLRenderTarget(w,w*3/8,{generateMipmaps:false})
      buffer.texture.name='Flight crew through windshield'
    }
    const s=a.system,d=s.instruments
    pilots.root.visible=aboard
    if(aboard)pilots.update(a)
    // A headrest or the top of a shoulder sees more overhead light than
    // a vertical backrest. Instrument bounce dies with the display bus.
    const dome=s.bus?d.dome:0,flood=s.bus?d.flood:0
    sky.intensity=.023+skyLight*.49+dome*.33+flood*.08
    top.intensity=.16*skyLight+1.42*dome
    front.intensity=.71*skyLight+.16*flood
    panel.intensity=s.bus?.034*(d.dimPfd+d.dimNd+d.dimSys)+.08*flood:0
    const target=device.getRenderTarget(),alpha=device.getClearAlpha()
    const face=device.getActiveCubeFace(),mip=device.getActiveMipmapLevel()
    const auto=device.autoClear
    device.getClearColor(clear)
    try{
      device.autoClear=false
      device.setRenderTarget(buffer)
      device.setClearColor(0,0)
      device.clear()
      device.render(scene,lens.camera)
      uniforms.crewImage.value=buffer.texture
      uniforms.crewMix.value=gain
      last=time
    }finally{
      device.setRenderTarget(target,face,mip)
      device.setClearColor(clear,alpha)
      device.autoClear=auto
    }
  }
  return {uniforms,draw,setCrew,uploadRoot:scene,get uploadTarget(){return buffer},dispose(){
    if(ended)return
    ended=true
    release()
    dispose(scene)
    scene.clear()
    pilots=null
    uniforms.crewMix.value=0
  }}
}
