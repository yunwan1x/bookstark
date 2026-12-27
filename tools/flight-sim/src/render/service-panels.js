import * as T from 'three'
import {canvas} from './terrain.js'

// One atlas for the entire ramp fleet. Inset all tiles to protect
// distant mip levels. Vehicle lettering always faces outwards.
export function decal(id,reverse=false,aspect=1){
  const u=(id%4)*.25+.003,v=1-Math.floor(id/4)*.25-.003
  const right=u+.244
  const [a,b]=reverse?[right,u]:[u,right]
  // Crop the warning pattern vertically to keep its stripes at 45° on narrow bumpers.
  const height=.244/Math.max(1,aspect)
  return [a,v-height,b,v-height,b,v,a,v]
}
export function servicePanels(dusk){
  const sheet=canvas(1024,1024),g=sheet.getContext('2d')
  const tile=id=>g.setTransform(1,0,0,1,(id%4)*256,Math.floor(id/4)*256)
  function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
  function line(x,y,u,v,c,t=2){
    g.strokeStyle=c;g.lineWidth=t;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  function box(x,y,w,h,r,col){
    g.fillStyle=col;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
  }
  function label(txt,x,y,h,color,w=220){
    g.fillStyle=color;g.font='bold '+h+'px sans-serif';g.textAlign='center';g.fillText(txt,x,y,w)
  }
  function glass(x,y,w,h){
    box(x,y,w,h,6,'#121f29')
    const tint=g.createLinearGradient(0,y,0,y+h)
    tint?.addColorStop(0,dusk?'#acb6a8':'#657f91')
    tint?.addColorStop(.37,dusk?'#616462':'#425766')
    tint?.addColorStop(.44,'#273440')
    tint?.addColorStop(1,'#192937')
    box(x+3,y+3,w-6,h-6,5,tint||'#334956')
    for(let i=0;i<w-16;i+=22)rect(x+9+i,y+h*.49,3,h*.33,'#101b2475')
    rect(x+4,y+7,w-8,h*.08,dusk?'#fff6be':'#a8c3d143')
    for(const f of [.14,.79])line(x+f*w,y+4,x+f*w,y+h-8,'#e6d29d58',2)
  }
  const black='#19232e',yellow='#f2b837'
  rect(0,0,1024,1024,'#f4f4ee')
  tile(0)
  glass(0,0,256,256)
  rect(0,204,256,52,'#1a273180')
  line(44,236,123,157,black,6)
  line(53,161,207,152,black,6)
  tile(1)
  rect(0,0,256,256,'#3a434b')
  rect(4,9,248,238,'#d6dbdc')
  for(const x of [14,57,102])box(x,30,40,171,10,'#f2f5ef')
  rect(163,15,85,214,'#eb8c2b')
  for(let i=0;i<13;i++)rect(9+18*i,16,4,225,'#59626f49')
  tile(2)
  rect(0,0,256,256,'#c9d1d6')
  for(let i=0;i<33;i++)rect(0,4+i*8,256,2,'#9eacb2')
  rect(0,25,256,12,'#465c69')
  rect(0,172,256,58,'#26435c')
  label('GROUND  SUPPORT',128,213,30,'#e3e7e6')
  tile(3)
  rect(0,0,256,256,'#212b30')
  for(const x of [50,127,204]){
    for(const [r,c] of [[38,'#101c20'],[34,'#525960'],[27,'#d6d7c8'],[22,'#e7ead9']]){
      g.beginPath();g.ellipse(x,61,r,r*1.87,0,0,7);g.fillStyle=c;g.fill()
    }
    line(x-14,73,x+14,52,'#525556',4)
    rect(x-11,135,22,74,'#8b9798')
    rect(x-22,160,44,18,'#e6a03e')
    rect(x-13,181,26,12,'#bd4832')
  }
  tile(4)
  glass(0,0,256,256)
  rect(0,198,256,58,'#17202ada')
  line(29,237,94,166,black,4);line(44,170,137,166,'#0a151b',5)
  line(141,237,184,156,black,4);line(141,162,232,154,'#0a151b',5)
  box(41,15,174,36,5,'#11191b')
  label('APRON  04',128,42,24,'#ffc05a')
  tile(5)
  rect(0,0,256,256,'#dae0df')
  for(let i=0;i<11;i++)rect(14,13+i*13,228,7,'#3b4447')
  rect(0,171,256,20,yellow)
  rect(0,227,256,29,black)
  label('AIR SIDE',128,216,22,'#293b49')
  tile(6)
  glass(0,0,256,256)
  rect(38,0,6,256,black);rect(201,0,4,256,black)
  tile(7)
  rect(0,0,256,256,'#e6e9e8')
  for(let i=0;i<26;i++)rect(0,10+i*9,256,1,'#85909987')
  rect(0,173,256,17,'#247075')
  rect(0,194,256,7,yellow)
  label('RAMP',129,108,38,'#144956')
  label('SERVICES',128,135,19,'#164352')
  tile(8)
  rect(0,0,256,256,'#ced3d1')
  for(let i=0;i<22;i++)rect(5,i*11,246,1,'#839095')
  for(const x of [8,125,243,62,188]){
    rect(x,0,5,254,'#606d74')
    rect(x+2,0,2,254,'#e6eceb')
    for(const y of [27,108,208])rect(x-6,y,17,8,'#687078')
  }
  for(const x of [25,171])rect(x,209,50,8,'#b22d14')
  tile(9)
  rect(0,0,256,256,'#475e67')
  for(let i=0;i<21;i++){
    const x=i*13
    line(x,9,x+Math.sin(i*3)*7,245,'#19202c78',5)
    line(x+5,9,x+6,245,'#9aaab55a',3)
  }
  for(let i=0;i<4;i++)rect(15+i*73,5,6,246,'#1e2c36')
  rect(0,196,256,9,'#d0cebc')
  tile(10)
  rect(0,0,256,256,'#1c2a31')
  for(const x of [20,135])for(let i=0;i<10;i++){
    rect(x,21+i*21,101,11,'#465258')
    rect(x,21+i*21,101,3,'#7e8a8d')
  }
  tile(11)
  rect(0,0,256,256,'#e5e5db')
  rect(3,8,250,102,'#9f2d25')
  label('JET A-1',128,87,71,'#fffde7')
  label('FLAMMABLE',128,153,32,black)
  rect(62,175,132,63,'#ed9420')
  label('1863',128,224,48,black)
  tile(12)
  rect(0,0,256,256,'#edc051')
  for(let i=-7;i<7;i++)line(i*41,0,256+i*41,256,'#272e32',15)
  tile(13)
  rect(0,0,256,256,'#172534')
  rect(2,15,252,69,'#8195a2')
  rect(2,121,252,95,'#445663')
  rect(2,86,252,24,'#acb7bb')
  tile(14)
  const circle=(x,y,r,col)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=col;g.fill()}
  circle(128,128,128,'#686f71');circle(128,128,118,'#c0c6c9')
  circle(128,128,110,'#848c8d');circle(128,128,81,'#d0d3d1')
  circle(128,128,46,'#4f565c');circle(128,128,37,'#b2b7b5')
  for(let i=0;i<10;i++){
    const t=i*Math.PI/5
    for(const [d,r,color] of [[96,12,black],[63,10,'#51585a'],[61,6,'#b4bebe']])
      circle(128+Math.cos(t)*d,128+Math.sin(t)*d,r,color)
  }
  tile(15)
  rect(0,0,256,256,'#ffffff')
  // Low-contrast weathering is shared by the white enamel and metal tiles.
  g.setTransform(1,0,0,1,0,0)
  for(let i=0;i<3600;i++){
    const x=(i*523.7)%1024,y=(i*i*1.693)%1024
    rect(x,y,1.4,1+(i%6),'#2615070c')
  }
  const texture=new T.CanvasTexture(sheet)
  texture.anisotropy=4
  texture.colorSpace=T.SRGBColorSpace
  return texture
}
