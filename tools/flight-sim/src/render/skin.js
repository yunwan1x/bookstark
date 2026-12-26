import {upperDoor} from '../sim/walk.js'
import * as T from 'three'
import {fuselagePaint} from './livery.js'
import {surfaceFinish} from './finish.js'
import alloyUrl from '../../assets/alloy.webp'
import { randomSequence,paint } from './primitives.js'
import { jet } from '../sim/aero.js'

// A separate UV layout for each surface keeps the circumferential seams on the
// nacelles and the longitudinal seams on the fuselage aligned with the geometry.
function sheet(w,h,draw) {
  const c=document.createElement('canvas')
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
  draw(g,line,panel)
  const texture=new T.CanvasTexture(c)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=8
  return texture
}

function fuselage() {
  return sheet(4096,512,(g,line,panel)=>{
    const toX=z=>(z/jet.length+.5)*4096
    const toY=y=>(5.5-y)*512/9.5
    const rand=randomSequence(303)
    fuselagePaint(g,toX,toY)
    g.strokeStyle='#3d425332'
    g.lineWidth=1
    g.fillStyle='#41445354'
    for(let x=104;x<4096;x+=99){
      line(x,0,x,512)
      for(let y=3;y<512;y+=5)g.fillRect(x+2,y,1,1)
      g.fillStyle='rgba(23,38,42,'+rand()*.036+')'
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
    for(const h of [4.09,2.3,1.17,.04,-.83,-1.42,-2.56])line(0,toY(h),4096,toY(h))
    const window=(x,y,w,h)=>{
      g.lineWidth=1.8
      g.strokeStyle='#c1bfb8'
      panel(x-w/2-1,y-1,w+2,h+2,w*.5,'#fcf9ee')
      const pane=g.createLinearGradient(0,y,0,y+h)
      pane.addColorStop(0,'#0a1118')
      pane.addColorStop(.54,rand()<.13?'#58636a':'#253339')
      pane.addColorStop(1,'#132126')
      g.strokeStyle='#20282c'
      g.lineWidth=1.1
      panel(x-w/2,y,w,h,w*.43,pane)
      g.fillStyle='#a0c3cf86'
      g.fillRect(x-w*.31,y+4,1.2,h*.51)
    }
    const door=(z,upper=false)=>{
      const x=toX(z),y=toY(upper?4.08:1.43),w=upper?44:58,h=upper?87:106
      g.lineWidth=1.8
      g.strokeStyle='#492423'
      panel(x-w/2,y,w,h,9,'#6a070912')
      g.lineWidth=1
      g.strokeStyle='#ffd1c7a6'
      panel(x-w/2+3,y+3,w-6,h-6,7)
      g.fillStyle='#514f4c'
      g.fillRect(x-w/2+3,y+h-4,w-6,5)
      g.fillRect(x-w/2-3,y-5,w+6,1.3)
      g.fillRect(x+9,y+38,3,21)
      g.fillRect(x+10,y+48,7,2)
      g.fillStyle='#b8632c'
      g.fillRect(x+6,y+23,8,2.5)
      window(x-7,y+30,11,19)
    }
    const doors=[-27.7,-13.94,.82,13.54,25.31]
    for(const z of doors)door(z)
    door(upperDoor,true)
    for(let z=-33.55;z<27.4;z+=.685) {
      if(doors.every(d=>Math.abs(d-z)>.97))window(toX(z),toY(.84),15,23)
      if(z>-29.7&&z< -12.8&&Math.abs(z-upperDoor)>.84)window(toX(z),toY(3.7),14,21)
    }
    g.strokeStyle='#44495775'
    g.lineWidth=1.35
    line(toX(-36.43),toY(1.9),toX(-36.43),toY(-2.4))
    line(toX(-36.43)+2,toY(1.9),toX(-36.43)+2,toY(-2.4))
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
  })
}

function nacelle() {
  return sheet(1024,2048,(g,line,panel)=>{
    g.fillStyle='#e7081e'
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
    g.strokeStyle='#872711ab'
    line(50,0,50,2048)
  })
}

function intake() {
  return sheet(2048,512,(g,line)=>{
    // Axial ambient occlusion, brushed lip and drilled acoustic liner.
    const shade=g.createLinearGradient(0,0,0,512)
    for(const [offset,color] of [[0,'#f9f6ee'],[.18,'#d5d6d5'],[.34,'#fbfaff'],[.52,'#d6d0c5'],[.61,'#89847b'],[.98,'#393630']])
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
    for(let y=305;y<482;y+=5)for(let x=y%2*2;x<2048;x+=5)g.fillRect(x,y,2.4,2.4)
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

// At high spool rates the eye integrates over several blade passages.
function fanBlur() {
  return sheet(256,256,g=>{
    const rand=randomSequence(2212)
    const shade=g.createRadialGradient(128,128,25,128,128,129)
    for(const [pos,color] of [[0,'#0b0c0e'],[.22,'#131417'],[.64,'#201f20'],[.93,'#121418'],[1,'#070809']])
      shade.addColorStop(pos,color)
    g.fillStyle=shade
    g.fillRect(0,0,256,256)
    g.lineWidth=.9
    for(let i=32;i<128;i++){
      g.strokeStyle=rand()<.5?'#b3a5890c':'#0000004a'
      g.beginPath()
      g.arc(128,128,i,0,Math.PI*2)
      g.stroke()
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
  const body=fuselage(),cowl=nacelle(),rim=intake()
  const glow=lens()
  function halo(color){
    return new T.SpriteMaterial({map:glow,color,blending:T.AdditiveBlending,depthWrite:false,transparent:true})
  }
  const m={
    ready,
    warm:halo(0xffbf6b),red:halo(0xff2914),green:halo(0x14ff89),flash:halo(0xfffefe),
    blur:new T.MeshBasicMaterial({map:fanBlur(),transparent:true,depthWrite:false}),
    body:coating(0xd5cdc3,.298,.068,body,.011,.77),
    nacelle:coating(0xe8e6e2,.261,.092,cowl,.012,.74),
    intake:coating(0xdad2cd,.246,.83,rim),
    wing:coating(0xd2d4d8,.342,.37,alloy,.015,.33),
    leading:coating(0xe8dfd2,.201,.84,alloy,.012),
    pylon:coating(0xdfd9ce,.31,.26,alloy,.01),
    fin:coating(0xef0a20,.28,.076,alloy,.008,.71),
    spoiler:coating(0xb8bfc4,.37,.31,alloy),
    white:paint(0xf9f8f4,.27,.11),gearDoor:paint(0xc6c4bf,.32,.16),
    glass:coating(0x243944,.165,.24,null,0,.81),frame:paint(0xbdb3a3,.29,.48),
    steel:paint(0xb3b7b7,.31,.65),chrome:paint(0xe1dfd6,.19,.8),
    titanium:paint(0x665f57,.39,.63),carbon:paint(0x161a20,.4,.28),
    spin:paint(0x18191c,.375,.27),rubber:paint(0x262527,.68,.035),
    fan:coating(0xf4f2ed,.5,.32,bladeFinish()),fanEdge:paint(0x736853,.42,.58),
    dark:paint(0x07080a,.9,.01),seam:paint(0x595d5e,.62,.26)
  }
  m.ready=Promise.all([ready,surfaceFinish(m,lighting)])
  m.spoiler.side=T.DoubleSide
  m.intake.bumpMap=rim
  m.intake.bumpScale=.013
  return m
}
