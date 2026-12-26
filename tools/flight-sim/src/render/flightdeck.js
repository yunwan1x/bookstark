import * as T from 'three'
import { clamp } from '../sim/aero.js'
import { mesh, group, box } from './primitives.js'
import { location,attach,column,mat,surface,label,plate,line,dial,base } from './deck-parts.js'
import { modePanel,overhead,pedestal } from './deck-equipment.js'
import { computer } from './cdu.js'
import { patch } from './airframe-geometry.js'

// Reproject the fixed lining textures on a depth mesh. Two low-detail shells
// share the same set of systems and instrument inputs but have different optics.
function lining(root,atlas,wide) {
  const map=new T.Texture(atlas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  map.needsUpdate=true
  const material=new T.MeshBasicMaterial({map,toneMapped:false,alphaTest:.46,side:T.DoubleSide})
  const geo=patch(72,42,(u,v)=>{
    const x=u*1672,y=(1-v)*941
    const side=Math.abs(x-836)/836
    const z=-67+Math.max(0,side-.72)*303+Math.max(0,235-y)*.44+Math.max(0,y-585)*(wide?.55:.16)
    return [...location(x,y,z),u,v]
  })
  mesh(root,geo,material)
  return material
}

function panelScreens(parent,tex,wide){
  const data=wide?[
    [432,434,114,109,574,620,222,202],[1123,434,115,109,574,620,222,202],
    [557,434,111,109,814,620,219,202],[1003,434,111,109,814,620,219,202],
    [738,434,128,109,1185,620,236,202],[878,434,115,109,1443,620,196,202]]:
    [[574,620,222,202],[814,620,219,202],[1185,620,236,202],[1443,620,196,202]]
  const material=new T.MeshBasicMaterial({map:tex,toneMapped:false,transparent:true,depthWrite:false})
  for(const [x,y,w,h,s=x,t=y,sw=w,sh=h] of data){
    const panel=attach(parent,x+w/2,y+h/2,wide?0:62)
    box(panel,mat(0x030507),0,0,-.7,w+1,h+1,1)
    mesh(panel,patch(1,1,(u,v)=>[(u-.5)*w,(v-.5)*h,0,(s+sw*u)/1672,1-(t+sh*(1-v))/941]),material)
  }
  return material
}

function fascia(root,x,y,z,w,h){
  const part=attach(root,x,y,z)
  surface(part,w,h,2,-17)('fascia',c=>{
    line(c,0,h*.15,w,h*.15,'#231911',1)
    for(let i=0;i<Math.floor(w/72);i++){
      const left=19+72*i
      plate(c,left,h*.29,44,Math.min(21,h*.32))
      line(c,left+7,h*.4,left+25,h*.4,'#d2bf9f',1)
    }
  })
}
function station(scene,wide,bind,gauges,background){
  const root=group(scene)
  const shell=lining(root,background,wide)
  const screens=panelScreens(root,gauges,wide)
  const effects=[]
  if(wide){
    effects.push(modePanel(attach(root,834,366,0,1),bind))
    effects.push(overhead(attach(root,836,74,112),bind))
    const consoleRoot=attach(root,836,716,190)
    consoleRoot.rotation.x=-.37
    consoleRoot.scale.y*=.98
    box(consoleRoot,mat(0x211814),0,0,-15,579,277,23)
    effects.push(pedestal(consoleRoot,bind))
    effects.push(computer(group(consoleRoot,-213),bind))
    effects.push(computer(group(consoleRoot,213),bind,true))
    for(const side of [-1,1]){
      const x=836+420*side
      fascia(root,x,595,70,278,87)
      fascia(root,x+side*116,539,70,57,54)
      // Old wheel grips sat on the very bottom row of the outboard screen.
      effects.push(column(attach(root,x,601,258,.97),bind,-side))
    }
  }else{
    effects.push(modePanel(attach(root,1314,500,50,1.5),bind))
    fascia(root,698,890,58,746,124)
    fascia(root,392,815,70,119,53)
    fascia(root,1054,829,70,72,66)
    const brightness=attach(root,180,817,82)
    const knob=dial(brightness,0,0,18,mat(0xbca681))
    bind(brightness,0,0,20,65,75,'dial:brightness','仪表亮度 · 滚轮或拖动调整')
    effects.push(a=>knob.rotation.z=2.6-a.system.lamps*3.9)
    effects.push(column(attach(root,699,966,266,2.53),bind))
  }
  return {root,refresh(a){
    const light=a.wet?.44:1
    shell.color.setScalar(light)
    screens.color.setScalar(a.system.bus?a.system.lamps:0)
    for(const fn of effects)fn(a,a.system.bus?Math.min(1.3,(.62+.38*light)*a.system.lamps):light*.42)
  }}
}

const frames={
  pilot:[836,470.5,1672,941],wide:[836,470.5,1672,941],
  modes:[834,399,596,277],power:[836,714,688,412],ceiling:[836,79,1040,350],
  fmc:[623,714,290,416]
}
export function flightdeck(gaugeCanvas,pilot,overview,input) {
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1672/941,10,2500)
  const map=new T.CanvasTexture(gaugeCanvas)
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const env=document.createElement('canvas')
  env.width=384;env.height=192
  const ctx=env.getContext('2d')
  ctx.fillStyle='#ddd9cf';ctx.fillRect(0,0,384,192)
  ctx.drawImage(overview,0,0,384,192)
  const reflection=new T.CanvasTexture(env)
  reflection.mapping=T.EquirectangularReflectionMapping
  reflection.colorSpace=T.SRGBColorSpace
  scene.environment=reflection
  const sky=new T.HemisphereLight(0xfffffa,0x78706b,1.82)
  const key=new T.DirectionalLight(0xffe1bf,2.27)
  key.position.set(-4,7,5)
  const fill=new T.DirectionalLight(0xc5deff,1.14)
  fill.position.set(4,3,2)
  scene.add(sky,key,fill)
  const captain=station(scene,false,input.register(false),map,pilot)
  const full=station(scene,true,input.register(true),map,overview)
  const drops=mesh(scene,new T.PlaneGeometry(2090,1930),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,toneMapped:false,opacity:.57
  }),0,215,-120)
  let mode='pilot',zoom=1,panX=0,panY=0
  function select(id){
    mode=id;zoom=1;panX=panY=0
    input.hide()
  }
  let screenW=1672,screenH=941
  return {select,
    rain(canvas){
      const map=new T.CanvasTexture(canvas)
      map.colorSpace=T.SRGBColorSpace
      drops.material.map=map
      drops.material.needsUpdate=true
    },
    pan(dx,dy){panX-=dx*screenW;panY-=dy*screenH},
    zoom(f){zoom=clamp(zoom*f,1,2.85)},
    optics(el){
      const wide=mode!=='pilot'
      const {clientWidth:width,clientHeight:height}=el
      const aspect=width/height
      const [x,y,fw,fh]=frames[mode]
      const focused=mode!=='pilot'&&mode!=='wide'
      const portrait=aspect<1
      let h=focused?Math.max(fh,fw/aspect):941
      let w=focused?Math.max(fw,h*aspect):1672
      if(portrait){
        if(!focused){w=wide?1400:985;h=wide?1400:1520}
        else if(mode==='ceiling'){w=1020;h=820}
        else {w=Math.max(fw,350);h=Math.min(1000,w/aspect)}
      }
      screenW=Math.min(1672,w)/zoom;screenH=Math.min(focused?941:1550,h)/zoom
      const ox=clamp(x+panX-screenW*.5,0,1672-screenW)
      const oy=clamp(y+panY-screenH*.5,Math.min(0,941-screenH),941-screenH)
      panX=ox+screenW*.5-x;panY=oy+screenH*.5-y
      const shift=wide?clamp((ox+screenW/2-836)*.065,-26,26):0
      camera.position.set(shift,0,base)
      camera.fov=Math.atan(470.5/base)*360/Math.PI
      camera.setViewOffset(1672,941,ox-shift,oy,screenW,screenH)
      return {wide,ox,oy,w:screenW,h:screenH}
    },
    draw(renderer,a){
      const wide=mode!=='pilot'
      const {clientWidth:width,clientHeight:height}=renderer.domElement
      drops.visible=a.wet
      full.root.visible=wide;captain.root.visible=!wide
      ;(wide?full:captain).refresh(a)
      map.needsUpdate=true
      key.intensity=a.wet?1.12:2.3
      scene.environmentIntensity=a.wet?.57:1.15
      sky.intensity=a.wet?.74:1.82
      renderer.autoClear=false
      try{
        renderer.clearDepth()
        renderer.render(scene,camera)
        input.project(camera,wide,width,height)
      }finally{renderer.autoClear=true}
    }}
}
