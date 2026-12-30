import {upperDoor,exits,doorZ} from '../sim/walk.js'
import * as T from 'three'
import {titleFrame} from '../sim/brands.js'
import {upperDoors} from '../sim/a380-cabin.js'
import {fuselagePaint,signature,hasBadge} from './livery.js'
import {surfaceFinish} from './finish.js'
import {captureNosePaint,noseCoat} from './nose-coat.js'
import alloyUrl from '../../assets/alloy.webp'
import { randomSequence,paint,attenuateGlow } from './primitives.js'
import { jet } from '../sim/aero.js'
import {a380} from '../sim/models.js'

// A separate UV layout for each surface keeps the circumferential seams on the
// nacelles and the longitudinal seams on the fuselage aligned with the geometry.
function sheet(w,h,draw,target) {
  const c=target?.image||document.createElement('canvas')
  c.width=w
  c.height=h
  const g=c.getContext('2d')
  function line(x,y,X,Y) {
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
  }
  function panel(x,y,w,h,r,color) {
    g.beginPath();g.roundRect(x,y,w,h,r)
    if(color){g.fillStyle=color;g.fill()}
    g.stroke()
  }
  draw(g,line,panel,c)
  const texture=target||new T.CanvasTexture(c)
  texture.needsUpdate=true
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=8
  return texture
}

function fuselage(design,wide,nose,target) {
  return sheet(4096,512,(g,line,panel,canvas)=>{
    const toX=z=>(z/jet.length+.5)*4096
    const toY=y=>(5.5-y)*512/9.5
    const rand=randomSequence(303)
    fuselagePaint(g,toX,toY,design)
    if(nose)captureNosePaint(canvas,nose)
    const seal=toX(wide?-34.85:-36.43)
    g.strokeStyle='#3d425332'
    g.lineWidth=1
    g.fillStyle='#41445354'
    for(let x=104;x<4096;x+=99){
      // Consume the same dye sequence on both types, including the
      // omitted barrel bay under the radome and its line of latches.
      const wash=rand()*.036
      if(x<seal+16)continue
      line(x,0,x,512)
      for(let y=3;y<512;y+=5)g.fillRect(x+2,y,1,1)
      g.fillStyle='rgba(23,38,42,'+wash+')'
      g.fillRect(x,0,99,512)
      g.fillStyle='#373d4a48'
    }
    // Belly service hatches and screw rails, just below the livery break.
    g.strokeStyle='#060f1e72'
    g.lineWidth=1.55
    for(const z of [-30.4,-24.5,-22.8,-14.9,-9.2,12.8,15.3]){
      const x=toX(z), y=toY(-1.78)
      panel(x,y,54,34,4,'#51453518')
      g.fillStyle='#8a98a4'
      for(const dx of [4,49])for(const dy of [4,27])g.fillRect(x+dx,y+dy,1.7,1.7)
      g.fillRect(x+21,y+5,11,1.7)
    }
    g.strokeStyle='#3d425332'
    g.lineWidth=1
    // The moulded radome has its own seal and short lightning diverters.
    // The fuselage stringers terminate at the bulkhead behind that seal.
    for(const h of [4.09,2.3,1.17,.04,-.83,-1.42,-2.56])line(seal,toY(h),4096,toY(h))
    // Each strip starts on the real cap. The A380 tip is nearly 96
    // texels from the origin of this shared projection.
    const tip=toX(-(wide?a380:jet).length/2),reach=seal-tip
    const start=wide?-.279:-.491,end=wide?-.296:-.32
    g.lineWidth=.79
    g.strokeStyle='#625e594e'
    for(const f of [-.72,-.3,.3,.72]){
      const h=f*(wide?1.54:1.99)
      g.beginPath()
      g.moveTo(tip+.087*reach,toY(start+.29*h))
      g.bezierCurveTo(tip+.22*reach,toY(start+.63*h),tip+.59*reach,toY(end+.89*h),seal-1,toY(end+h))
      g.stroke()
    }
    // Flush latches and static ports sit behind the radome, below the glass.
    g.lineWidth=.79
    for(let i=0;i<7;i++){
      const y=toY(wide?-1.62+.414*i:-1.79+.49*i)
      g.strokeStyle='#352c2d8a'
      panel(seal+4,y,4.7,7.8,1.58,'#8d8d8582')
      g.fillStyle='#fff8e8ad'
      g.fillRect(seal+5.4,y+1,2,4.2)
    }
    for(const [z,h] of (wide?[[-33.35,-.17],[-32.98,-.17],[-31.9,-.44]]:[[-34.92,-.78],[-34.55,-.78],[-33.33,-1.21]])){
      const x=toX(z),y=toY(h)
      g.strokeStyle='#584d49ab'
      panel(x-4,y-5,8,10,3,'#ad9a85')
      g.fillStyle='#1c1d22'
      g.fillRect(x-1.1,y-1.2,2.2,2.4)
      g.fillStyle='#fff4dcc9'
      g.fillRect(x-2,y+2,4,1)
    }
    const window=(x,y,w,h)=>{
      g.lineWidth=1.8
      g.strokeStyle='#c1bfb8'
      panel(x-w/2-1,y-1,w+2,h+2,w*.5,'#fcf9ee')
      const pane=g.createLinearGradient(0,y,0,y+h)
      pane.addColorStop(0,'#0a1118')
      const blind=rand()
      pane.addColorStop(.38,'#324654')
      pane.addColorStop(.51,'#5a7280')
      pane.addColorStop(.58,'#253339')
      pane.addColorStop(1,'#132126')
      g.strokeStyle='#20282c'
      g.lineWidth=1.1
      panel(x-w/2,y,w,h,w*.43,pane)
      // Keep door vision ports unobstructed. Cabin blinds sit behind
      // the gasket and catch a narrow dark shadow along the bottom rail.
      if(w>11&&blind<.17){
        g.save()
        g.clip()
        const drop=h*(blind<.064?.92:.42)
        g.fillStyle='#9ca39f'
        g.fillRect(x-w/2,y,w,drop)
        g.fillStyle='#45505a'
        g.fillRect(x-w/2,y+drop-1.5,w,1.5)
        g.restore()
      }
      g.fillStyle='#a0c3cf86'
      g.fillRect(x-w*.31,y+4,1.2,h*.51)
    }
    const door=(z,upper=false)=>{
      const x=toX(z),y=toY(upper?4.08:1.43),w=upper?44:58,h=upper?87:106
      // The plug has its own skin. Stop the barrel seams at the seal,
      // continuing only the painted ribbon over the removable panel.
      g.save()
      g.beginPath()
      g.roundRect(x-w/2,y,w,h,9)
      g.clip()
      fuselagePaint(g,toX,toY,design)
      g.restore()
      g.lineWidth=2.6
      g.strokeStyle='#321e20'
      panel(x-w/2,y,w,h,9,'#47061118')
      g.lineWidth=2.1
      g.strokeStyle='#ffefe1dc'
      panel(x-w/2+3,y+3,w-6,h-6,7)
      // Rain gutter, scuff plate and recessed external release lever.
      g.fillStyle='#492629'
      g.fillRect(x-w/2-3,y-5,w+6,2)
      g.fillRect(x-w/2+5,y+h-6,w-10,5)
      g.fillStyle='#cbc4b6'
      g.fillRect(x-w/2-3,y-6,w+6,1.3)
      g.fillRect(x-w/2+5,y+h-5,w-10,3)
      g.strokeStyle='#681118'
      g.lineWidth=1.4
      panel(x+5,y+39,10,23,3,'#42171b')
      g.fillStyle='#ded9cc'
      g.fillRect(x+8,y+41,3,17)
      g.fillRect(x+8,y+55,6,3)
      g.fillRect(x+5,y+32,10,4)
      // Raised hinge fairings, inspection dots and an illustrated release
      // path. These are small enough to resolve on the two boarding cameras.
      for(const dy of [16,h-24]){
        const hinge=g.createLinearGradient(0,y+dy,0,y+dy+7)
        hinge.addColorStop(0,'#f8eee6')
        hinge.addColorStop(.35,'#c0b9ac')
        hinge.addColorStop(1,'#73685f')
        g.lineWidth=.65
        g.strokeStyle='#564f4acb'
        panel(x-w/2-5,y+dy,10,7,1,hinge)
        line(x-w/2+1,y+dy,x-w/2+1,y+dy+7)
      }
      g.fillStyle='#a72320'
      g.fillRect(x+4,y+31,12,2.3)
      g.fillStyle='#273035aa'
      for(let i=0;i<3;i++)g.fillRect(x+4,y+34.3+i*1.6,11-i,.74)
      g.lineWidth=1.28
      g.strokeStyle='#aa2824'
      g.beginPath()
      g.arc(x+9,y+56,10.2,.1,1.95)
      g.stroke()
      line(x+5,y+65.3,x+7,y+68.7)
      line(x+5,y+65.3,x+9,y+64.7)
      for(let i=0;i<6;i++)g.fillRect(x-w/2+8+i*(w-17)/5,y+h-4.55,1,1.7)
      window(x-7,y+(upper?21:32),11,19)
    }
    const doors=[doorZ,...exits,wide?21.61:25.31]
    for(const z of doors)door(z)
    for(const z of wide?upperDoors:[upperDoor])door(z,true)
    // Match the physical window bays in the nose, main and upper liners.
    // The galley aft of the last cabin bay has no passenger glazing.
    for(const [start,pitch,count] of wide?[[-30.4,.68,4],[-26.95,.666,71]]:[[-35.42,.68,9],[-26.95,.666,77]]){
      for(let i=0;i<count;i++){
        const z=start+(i+.5)*pitch
        if(doors.every(d=>Math.abs(d-z)>.97))window(toX(z),toY(.84),15,23)
      }
    }
    if(wide){
      for(let z=-25.901;z<=18.8;z+=.666)
        if(upperDoors.every(d=>Math.abs(z-d)>.84))window(toX(z),toY(3.36),14,21)
    }else for(let i=0;i<28;i++){
      const z=-30.23+i*.666
      if(z>=-28.95&&z<=-13&&Math.abs(z+.333-upperDoor)>=.84)
        window(toX(z+.333),toY(3.7),14,21)
    }
    if(!nose){
      g.strokeStyle='#4449574b'
      g.lineWidth=.68
      line(seal,toY(1.9),seal,toY(-2.4))
    }
    for(const z of [-24.1,-18.6,16.3,22.4]){
      g.strokeStyle='#857d6d88'
      panel(toX(z),toY(-.65),124,67,7)
      g.strokeStyle='#b2ae9e55'
      panel(toX(z)+5,toY(-.65)+4,114,60,5)
    }
    for(let i=0;i<14;i++){
      g.fillStyle='#202733cc'
      g.fillRect(toX(29)+i*5,toY(.76),2.8,17)
    }
  },target)
}

function nacelle(design,target) {
  return sheet(1024,2048,(g,line,panel)=>{
    g.fillStyle=design?.id==='chinasouthernairlines'?'#f3f4ef':design?.paint||'#e7081e'
    g.fillRect(0,0,1024,2048)
    // Draw in unfolded shell coordinates, forward -> aft, 0 -> 360 degrees.
    g.translate(0,2048);g.scale(.5,2);g.rotate(-Math.PI/2)
    g.strokeStyle='#41191c87'
    g.lineWidth=1.3
    g.fillStyle='#4a463fc3'
    for(const x of [6,187,612,623,974]){
      line(x,0,x,2048)
      for(let y=0;y<2048;y+=9)g.fillRect(x+4,y,2.1,2.1)
    }
    g.strokeStyle='#4d504e78'
    for(const y of [174,441,583,850,1264,1540,1810]){
      line(0,y,1024,y)
      for(let x=0;x<1024;x+=13)g.fillRect(x,y+3,1.9,1.9)
    }
    for(const y of [37,985]){
      g.strokeStyle='#474e50'
      panel(417,y-33,76,57,5)
      panel(434,y-28,41,6,2,'#858580')
      panel(646,y-8,31,14,3,'#888686')
      panel(82,y-3,19,5,1)
      for(let i=0;i<5;i++)panel(100+i*175,y+239,23,10,2,'#939490')
      g.fillStyle='#a6402d'
      g.fillRect(462,y+76,16,3)
      g.fillStyle='#313638'
      g.fillRect(458,y+81,22,2)
    }
    // Recessed flush latches sit under the painted legend. Leave the
    // translating sleeve joint free so no handle spans the two cowls.
    for(const side of [-1,1]){
      const y=1536+side*235
      for(const x of [221,336,451,566,691,892]){
        g.strokeStyle='#281e21'
        g.lineWidth=1.3
        panel(x-18,y-6,36,12,3,'#2b2828')
        panel(x-16,y-5,22,9,2,'#b5ac9f')
        g.fillStyle='#e5dfd8'
        g.fillRect(x-14,y-4,18,2)
        g.fillStyle='#756960'
        g.fillRect(x+9,y-3,6,6)
      }
      g.strokeStyle='#3f2425ba'
      panel(260,y+side*43-23,69,46,7)
      panel(277,y+side*43-20,36,6,2,'#574e4c')
      for(let i=0;i<5;i++){
        g.fillStyle='#341e24'
        g.fillRect(767+i*9,y+side*46-11,4,22)
        g.fillStyle='#f7e4cd76'
        g.fillRect(771+i*9,y+side*46-11,1.8,22)
      }
    }
    g.strokeStyle='#872711ab'
    line(50,0,50,2048)
  },target)
}

function intake() {
  return sheet(2048,512,(g,line)=>{
    // Axial ambient occlusion, brushed lip and drilled acoustic liner.
    const shade=g.createLinearGradient(0,0,0,512)
    for(const [offset,color] of [[0,'#f9f6ee'],[.18,'#d5d6d5'],[.34,'#fbfaff'],[.52,'#d6d0c5'],[.61,'#acaeab'],[.79,'#979d9f'],[.98,'#747b81']])
      shade.addColorStop(offset,color)
    g.fillStyle=shade;g.fillRect(0,0,2048,512)
    const rand=randomSequence(14)
    for(let i=0;i<12500;i++){
      g.fillStyle=rand()<.5?'#36281315':'#ffffff26'
      g.fillRect(rand()*2048,rand()*320,rand()*85,.64)
    }
    g.strokeStyle='#42423fc4'
    g.fillStyle='#17171798'
    for(let x=0;x<2048;x+=256){
      g.fillStyle=x%512?'#ffd0920a':'#374d610a'
      g.fillRect(x,0,256,276)
      g.fillStyle='#171717b8'
      g.lineWidth=1.65
      line(x,0,x,512)
      for(let y=3;y<512;y+=8)g.fillRect(x+3,y,1.8,1.8)
    }
    g.lineWidth=1.05
    for(const y of [16,264,281,298,485,492]){
      line(0,y,2048,y)
      for(let x=0;x<2048;x+=9)g.fillRect(x,y+3,1.8,1.8)
    }
    // Leave solid flanges around each perforated liner panel. A pale
    // lower edge catches light below the dark opening of each bore.
    for(let j=0;j<16;j++){
      const left=j*128
      g.fillStyle=j%2?'#29344a13':'#eee6d610'
      g.fillRect(left+3,301,122,182)
      g.fillStyle='#4a5056'
      g.fillRect(left,300,1.6,184)
      for(const [color,offset] of [['#f1ebde98',1.1],['#10161acc',0]]){
        g.fillStyle=color
        for(let y=306;y<480;y+=3)for(let x=5+y%2*2;x<124;x+=5)
          g.fillRect(left+x,y+offset,2.6,1.65)
      }
      g.fillStyle='#33383c'
      for(let y=313;y<480;y+=23)g.fillRect(left+1,y,2,2)
    }
  })
}

// Highlights fall off where each swept blade slips behind its neighbour.
function bladeFinish(){
  return sheet(128,128,g=>{
    const chord=g.createLinearGradient(0,0,128,0)
    for(const [p,c] of [[0,'#564f45'],[.17,'#343436'],[.58,'#1a1a1d'],[1,'#08090a']])
      chord.addColorStop(p,c)
    g.fillStyle=chord
    g.fillRect(0,0,128,128)
    const span=g.createLinearGradient(0,0,0,128)
    span.addColorStop(0,'#100e10b8')
    span.addColorStop(.21,'#100e1000')
    span.addColorStop(.81,'#100e1000')
    span.addColorStop(1,'#100e10bd')
    g.fillStyle=span
    g.fillRect(0,0,128,128)
    // Faint composite lay-up and spanwise scuffs, strongest near the
    // polished leading edge. Preserve the dark gap at the trailing edge.
    const grain=randomSequence(476)
    for(let i=0;i<560;i++){
      const x=grain()**1.6*106,y=grain()*128
      g.fillStyle=grain()>.48?'#ccd4dc15':'#090c132b'
      g.fillRect(x,y,.42,3+grain()*27)
    }
    g.fillStyle='#7c8b9933'
    g.fillRect(6,0,1.4,128)
    g.fillStyle='#b5babd32'
    g.fillRect(0,116,105,1.1)
    g.fillStyle='#04071086'
    g.fillRect(0,118,105,1.1)
  })
}

function lens() {
  return sheet(128,128,g=>{
    const glow=g.createRadialGradient(64,64,0,64,64,64)
    for(const [pos,color] of [[0,'#ffffffff'],[.066,'#ffffffed'],[.143,'#ffffff93'],[.36,'#ffffff34'],[1,'#ffffff00']])
      glow.addColorStop(pos,color)
    g.fillStyle=glow;g.fillRect(0,0,128,128)
    g.translate(64,64)
    const gleam=g.createLinearGradient(-64,0,64,0)
    gleam.addColorStop(0,'#ffffff00')
    gleam.addColorStop(.5,'#ffffffdd')
    gleam.addColorStop(1,'#ffffff00')
    g.fillStyle=gleam
    for(let n=0;n<4;n++){
      g.fillRect(-64,-.7,128,1.4)
      g.rotate(Math.PI/4)
    }
  })
}

export function aircraftMaterials(lighting) {
  const alloy=new T.Texture()
  const ready=new T.ImageLoader().loadAsync(alloyUrl).then(image=>{
    alloy.image=image
    alloy.needsUpdate=true
  })
  alloy.wrapS=alloy.wrapT=T.RepeatWrapping
  alloy.anisotropy=8
  alloy.colorSpace=T.SRGBColorSpace
  const coating=(color,roughness,metalness,map,bumpScale=0,lacquer=0)=>{
    const mat=lacquer?new T.MeshPhysicalMaterial({
      color,roughness,metalness,clearcoat:lacquer,clearcoatRoughness:.165,
      specularIntensity:.86
    }):paint(color,roughness,metalness)
    if(map)mat.map=map
    if(bumpScale){mat.bumpMap=alloy;mat.bumpScale=bumpScale}
    return mat
  }
  const design=lighting?.livery,wide=lighting?.model==='a380'
  const nose=lighting?sheet(512,256,()=>{}):null
  const body=fuselage(design,wide,nose),cowl=nacelle(design),rim=intake()
  const glow=lens()
  function halo(color){
    const mat=new T.SpriteMaterial({map:glow,color,blending:T.AdditiveBlending,depthWrite:false,transparent:true})
    mat.onBeforeCompile=attenuateGlow
    return mat
  }
  const m={
    ready,
    warm:halo(0xffbf6b),red:halo(0xff2914),green:halo(0x14ff89),flash:halo(0xfffefe),
    // Dielectric enamel with a smoother clear film over the sheet metal.
    body:coating(0xd5cdc3,.326,.012,body,.005,.67),
    nacelle:coating(0xe8e6e2,.261,.092,cowl,.012,.74),
    intake:coating(0xdad2cd,.246,.83,rim),
    wing:coating(0xd2d4d8,.342,.37,alloy,.015,.33),
    leading:coating(0xe8dfd2,.201,.84,alloy,.012),
    pylon:coating(0xdfd9ce,.31,.26,alloy,.01),
    fin:coating(design?.paint||0xef0a20,.28,.076,alloy,.008,.71),
    spoiler:coating(0xb8bfc4,.37,.31,alloy),
    white:paint(0xf9f8f4,.27,.11),gearDoor:paint(0xc6c4bf,.32,.16),
    glass:coating(0x243944,.165,.24,null,0,.81),frame:paint(0xbdb3a3,.29,.48),
    steel:paint(0xb3b7b7,.31,.65),chrome:paint(0xe1dfd6,.19,.8),
    titanium:paint(0x665f57,.39,.63),carbon:paint(0x161a20,.4,.28),
    spin:paint(0x18191c,.375,.27),rubber:paint(0x262527,.68,.035),
    fan:coating(0xf4f2ed,.5,.32,bladeFinish()),fanEdge:paint(0x9e9b91,.33,.63),
    dark:paint(0x07080a,.9,.01),seam:paint(0x595d5e,.62,.26)
  }
  m.titleFrame={value:new T.Vector4(...titleFrame(design))}
  m.bareCowling={value:+(design?.id==='chinasouthernairlines')}
  m.badge={value:+hasBadge(design)}
  if(lighting?.sky)m.signature=signature(design)
  m.repaint=next=>{
    fuselage(next,wide,nose,body)
    nacelle(next,cowl)
    m.fin.color.set(next.paint)
    m.titleFrame.value.set(...titleFrame(next))
    m.badge.value=+hasBadge(next)
    m.bareCowling.value=+(next.id==='chinasouthernairlines')
    if(m.signature)signature(next,m.signature)
  }
  m.ready=Promise.all([ready,surfaceFinish(m,lighting).then(()=>{
    if(nose)noseCoat(m.body,nose)
  })])
  m.spoiler.side=T.DoubleSide
  m.intake.bumpMap=rim
  m.intake.bumpScale=.013
  return m
}
