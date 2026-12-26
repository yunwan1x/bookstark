import * as T from 'three'
import { clamp } from '../sim/aero.js'
import { mesh, group, box } from './primitives.js'
import {rounded} from './interior-materials.js'
import { location,coatHardware,attach,column,mat,surface,label,plate,line,dial,base } from './deck-parts.js'
import { modePanel,overhead,pedestal,cabinPanel } from './deck-equipment.js'
import {standby} from './standby.js'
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
  // Preserve the apertures and projected detail of the fixed lining.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 cell=floor(vMapUv*vec2(2820.,1580.));
      float grain=fract(sin(dot(cell,vec2(3.82,23.16)))*13482.)-.5;
      float trim=1.-smoothstep(.09,.28,diffuseColor.r);
      diffuseColor.rgb*=1.+grain*trim*.108;
      diffuseColor.rgb+=vec3(.004,.005,.006)*trim*diffuseColor.a*diffuse.r;
    `)
  }
  const geo=patch(72,42,(u,v)=>{
    const x=u*1672,y=(1-v)*941
    const side=Math.abs(x-836)/836
    const z=-67+Math.max(0,side-.72)*303+Math.max(0,235-y)*.44+Math.max(0,y-585)*(wide?.55:.16)
    return [...location(x,y,z),u,v]
  })
  mesh(root,geo,material)
  return material
}

function panelScreens(parent,tex,wide,bind){
  const data=wide?[
    [432,434,114,109,574,620,222,202],[1123,434,115,109,574,620,222,202],
    [557,434,111,109,814,620,219,202],[1003,434,111,109,814,620,219,202],
    [738,434,128,109,1185,620,236,202],[878,434,115,109,1443,620,196,202]]:
    [[574,620,222,202],[814,620,219,202],[1185,620,236,202],[1443,620,196,202]]
  const material=new T.MeshBasicMaterial({map:tex,toneMapped:false,transparent:true,depthWrite:false})
  const lip=mat(0x363330,.56,.08,'rubber')
  const edge=mat(0x62584c,.49,.44)
  const glass=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{strength:{value:1}},
    vertexShader:`
      varying vec2 coord;
      varying vec3 view;
      void main(){
        coord=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        view=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 coord;
      varying vec3 view;
      uniform float strength;
      void main(){
        vec2 p=coord;
        vec3 dir=normalize(view);
        vec2 inset=min(coord,1.-coord);
        float rim=exp(-95.*min(inset.x,inset.y));
        float t=p.y-.21*p.x+dir.x*.34;
        float reflection=smoothstep(.47,.72,t)*.068+.013*exp(-61.*abs(t-.53));
        float gleam=pow(max(0.,t),7.)*.052;
        gl_FragColor=vec4(.41,.59,.72,(.019+reflection+gleam+rim*.15)*strength);
        #include <colorspace_fragment>
      }`})
  parent.userData.glass=glass.uniforms.strength
  for(const [x,y,w,h,s=x,t=y,sw=w,sh=h] of data){
    const panel=attach(parent,x+w/2,y+h/2,wide?0:62)
    const kind=({574:'pfd',814:'nd',1185:'engines',1443:'status'})[s]
    bind(panel,0,0,0,w,h,'info:'+kind)
    const zone=(l,t,r,b,id)=>bind(panel,((l+r)/2-s-sw/2)*w/sw,(620+sh/2-(t+b)/2)*h/sh,0,
      (r-l)*w/sw,(b-t)*h/sh,'info:'+id)
    if(kind==='pfd'){
      zone(574,620,796,651,'fma')
      zone(574,651,626,796,'ias')
      zone(742,651,796,796,'altitude')
      zone(730,666,742,784,'glide')
      zone(641,782,728,797,'course')
      zone(574,797,796,822,'rate')
    }else if(kind==='engines'){
      for(let i=0;i<4;i++)zone(1187+i*54,651,1241+i*54,784,'n1-'+i)
    }else if(kind==='status'){
      for(let i=0;i<6;i++)zone(1443,625+i*30,1639,655+i*30,'system-'+i)
    }
    const b=wide?2.4:3.15
    mesh(panel,rounded(w+b*2.8,h+b*2.8,3.8,1.8),edge,0,0,-2.67)
    mesh(panel,rounded(w+b*1.85,h+b*1.85,2.42,1.17),lip,0,0,-1.48)
    box(panel,mat(0x030507),0,0,-.16,w+.3,h+.3,.22)
    mesh(panel,patch(1,1,(u,v)=>[(u-.5)*w,(v-.5)*h,0,(s+sw*u)/1672,1-(t+sh*(1-v))/941]),material)
    const pane=mesh(panel,new T.PlaneGeometry(w,h),glass,0,0,.12)
    pane.renderOrder=2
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
function station(scene,wide,bind,gauges,background,finish){
  const root=group(scene)
  root.userData.finish=finish
  const shell=lining(root,background,wide)
  const screens=panelScreens(root,gauges,wide,bind)
  // These labels follow the actual projected surface through zoom and pan.
  // Decorative areas deliberately leave the pointer available to the camera.
  const area=(x,y,w,h,name,z=0)=>bind(attach(root,x,y,z),0,0,0,w,h,'info:static',name)
  if(wide){
    for(const side of [-1,1]){
      const px=dx=>836+side*dx
      area(px(636),480,40,58,'驾驶员肩部加热')
      area(px(598),480,36,58,'驾驶员脚部加热')
      area(px(580),443,33,26,'地图灯')
      area(px(633),533,131,42,'前仪表板亮度调节')
      area(px(586),93,265,102,'顶板辅助电气开关')
      area(px(727),617,217,116,'侧窗与侧台控制')
      area(px(788),582,85,76,'侧台通讯设备')
      area(px(766),60,129,117,'驾驶舱阅读灯与通风口')
      area(px(510),502,78,94,'显示器选择与调光')
      area(px(197),902,146,78,'无线电调谐面板')
      area(px(261),363,40,62,'主警告灯')
      area(px(261),566,113,39,'显示器选择旋钮')
    }
    area(700,437,44,49,'备用姿态仪')
    area(700,496,44,55,'备用航向仪')
    area(836,564,208,38,'中央显示面板调光')
    area(701,558,53,44,'备用显示器调光')
    area(836,909,182,65,'音频与无线电控制')
  }else{
    area(172,694,72,68,'驾驶员肩部加热')
    area(241,694,65,68,'驾驶员脚部加热')
    area(278,620,51,49,'地图灯')
    area(395,751,85,109,'显示器模式与范围选择')
    area(1096,634,85,83,'备用姿态仪')
    area(1096,737,85,89,'备用航向仪')
    area(910,476,72,81,'主警告灯')
    area(1454,879,435,90,'显示器选择与调光')
    area(1096,851,106,119,'备用显示器调光')
    area(552,425,650,49,'前风挡雨刷')
    area(1349,416,611,44,'前风挡雨刷')
    area(405,812,140,55,'驾驶盘下方调光开关')
  }
  const effects=[standby(root,wide)]
  if(wide){
    effects.push(modePanel(attach(root,834,366,0,1),bind))
    effects.push(overhead(attach(root,836,74,112),bind))
    effects.push(cabinPanel(attach(root,836,179,112),bind))
    const consoleRoot=attach(root,836,716,190)
    consoleRoot.rotation.x=-.37
    consoleRoot.scale.y*=.98
    // The sides continue beneath the key panels down to the radio stack.
    mesh(consoleRoot,rounded(591,287,84,6),mat(0x40342f,.65,.15),0,-2,-47)
    mesh(consoleRoot,rounded(583,278,18,4),mat(0x201a18,.74,.09),0,0,-12)
    const end=mat(0x5c4739,.54,.16),band=mat(0x938976,.5,.57)
    for(const side of [-1,1]){
      mesh(consoleRoot,rounded(9,278,27,3),end,side*290,-2,-9)
      mesh(consoleRoot,rounded(2,274,5,.72),band,side*286,0,1)
    }
    mesh(consoleRoot,rounded(579,9,24,3),end,0,-136,-9)
    mesh(consoleRoot,rounded(572,1.4,4,.6),band,0,-132,1)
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
  coatHardware(root,finish)
  return {root,refresh(a,light){
    root.userData.glass.value=light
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
export function flightdeck(gaugeCanvas,pilot,overview,input,finish) {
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
  const captain=station(scene,false,input.register(false),map,pilot,finish)
  const full=station(scene,true,input.register(true),map,overview,finish)
  const drops=mesh(scene,new T.PlaneGeometry(2090,1930),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,toneMapped:false,opacity:.57
  }),0,215,-120)
  let dusk=false
  let mode='pilot',zoom=1,panX=0,panY=0
  function select(id){
    mode=id;zoom=1;panX=panY=0
    input.hide()
  }
  let screenW=1672,screenH=941
  return {select,
    lighting(weather){dusk=weather==='sunset'},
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
      ;(wide?full:captain).refresh(a,a.wet?.44:dusk?.78:1)
      map.needsUpdate=true
      key.color.setHex(dusk?0xffb173:0xffe1bf)
      key.position.set(-4,dusk?1.9:7,5)
      key.intensity=a.wet?.96:dusk?2.32:2.64
      fill.intensity=a.wet?.69:dusk?.86:1.24
      scene.environmentIntensity=a.wet?.46:dusk?.77:1.12
      sky.intensity=a.wet?.82:dusk?1.31:1.76
      renderer.autoClear=false
      try{
        renderer.clearDepth()
        renderer.render(scene,camera)
        input.project(camera,wide,width,height)
      }finally{renderer.autoClear=true}
    }}
}
