import * as T from 'three'
import {sheet,tex,stroke,label,rad} from './geom.js'
import {structureMaterial} from '../highway/highway-scenery-materials.js'
import {asphalt} from './asphalt.js'
import {waterMaterial} from './waterside.js'
import {signboards} from './neighbourhood.js'
import {list} from './route.js'
import {canopyAtlas,leafMaterial} from '../highway/highway-texture.js'
const DS=T.DoubleSide
const solid=(options={})=>new T.MeshLambertMaterial({vertexColors:true,side:DS,...options})
const lit=(options={})=>new T.MeshBasicMaterial({vertexColors:true,side:DS,...options})
function paving(image){
 return sheet(512,512,c=>{
   const w=image.width/3
   c.drawImage(image,6,w+5,w-12,w-10,0,0,512,512)
 })
}
function reflective(c,w,h){
  c.save()
  c.globalCompositeOperation='source-atop'
  const film=c.createLinearGradient(w*.2,0,w*.29,h)
  for(const [v,color] of [[0,'#0b172b50'],[.05,'#8dafcf29'],[.36,'#9acaf20c'],[.86,'#02193016'],[1,'#0a1b304d']])
    film.addColorStop(v,color)
  c.fillStyle=film
  c.fillRect(0,0,w,h)
  for(const u of [.026,.974])for(const v of [.079,.921]){
    stroke(c,w*u-2.8,h*v-2.8,5.6,5.6,3,'#7892a4','#35516d',.9)
    stroke(c,w*u-1.65,h*v-2.2,3,2,1,'#e8edf0')
  }
  c.restore()
}
export function badgeText(text,hint,col='#0654a4'){
 return sheet(704,256,(c,w,h)=>{
  stroke(c,1,1,w-2,h-2,15,col,'#7992ab',2)
  stroke(c,10,10,w-20,h-20,11,null,'#f6fbff',6)
  label(c,text,w/2,hint?91:118,hint?108:130,'#fbfcff',624)
  if(hint)label(c,hint,w/2,191,49,'#fbfcff',639,600)
  reflective(c,w,h)
 })
}
function direction(text,sub,dir,dist='',col='#00744c'){
 return sheet(832,384,(c,w,h)=>{
  stroke(c,1,1,w-2,h-2,23,col)
  stroke(c,12,12,w-24,h-24,18,null,'#f1faf4',9)
  c.save();c.translate(131,dist?147:194);c.rotate(dir*39*rad);c.fillStyle='#fff'
  c.fill(new Path2D('M-17 88V-23H-63L0 -109 63 -23H17V88Z'));c.restore()
  label(c,text,493,dist?110:145,118,'#fff',536)
  label(c,sub,493,dist?204:260,56,'#fff',536,600)
  if(dist){stroke(c,60,266,710,3,1,'#ffffff99');label(c,dist,415,309,58,'#fff',690)}
  reflective(c,w,h)
 })
}
function digital(symbol,staticFace=false){
 return sheet(256,256,(c,w,h)=>{
  const bg=staticFace?'#f5f7f9':'#11171c'
  stroke(c,1,1,w-2,h-2,8,bg,'#50585c',4)
  stroke(c,7,7,w-14,h-14,6,null,staticFace?'#293037':'#677077',3)
  const color=staticFace?'#171c23':symbol==='x'?'#ff3736':symbol==='down'?'#37ff91':'#f3ffff'
  c.strokeStyle=c.fillStyle=c.shadowColor=color;c.lineWidth=staticFace?24:20;c.shadowBlur=staticFace?0:9;c.lineJoin='round'
  if(symbol==='right'){c.translate(w,0);c.scale(-1,1);symbol='left'}
  if(symbol==='x')c.stroke(new Path2D('M51 51L205 205 M51 205L205 51'))
  else if(symbol==='left')c.fill(new Path2D('M169 222V137Q169 114 139 114H105V151L37 99L105 42V80H150Q202 80 202 137V222Z'))
  else{
    if(symbol==='down'){c.translate(0,h);c.scale(1,-1)}
    c.fill(new Path2D('M109 223V110H54L128 33L202 110H147V223Z'))
  }
  if(staticFace){reflective(c,w,h);return}
  c.shadowBlur=0;c.fillStyle='#08172a66'
  for(let i=16;i<245;i+=6){c.fillRect(i,15,1,227);c.fillRect(15,i,227,1)}
 })
}
function signalAtlas(){
 return sheet(768,1280,c=>{
   for(let stage=0;stage<6;stage++){
     c.save()
     const ped=stage>2,h=ped?504:640,n=ped?2:3,r=ped?97:88
     c.translate(stage%3*256,ped?640:0);c.scale(1,640/h)
     stroke(c,0,0,256,h,17,'#13191c','#57616a',7)
     for(let i=0;i<n;i++){
       const y=(i+.5)*h/n,active=i===stage%3
       const hue=ped&&i===1?2:i,ink=['#ff2517','#ffc21f','#18f89d'][hue]
       c.save();c.translate(128,y)
       stroke(c,-r-11,-r-11,(r+11)*2,(r+11)*2,r+11,'#080e10','#364147',4)
       const lens=c.createRadialGradient(-6,4,5,0,0,r)
       const lit=active&&!ped
       lens.addColorStop(0,lit?['#ff5c37','#fff593','#39ffbd'][hue]:'#252c30')
       lens.addColorStop(.79,lit?ink:['#2a181a','#232323','#102423'][hue])
       lens.addColorStop(1,lit?['#bb0c08','#be6403','#04934a'][hue]:'#090b0e')
       if(active){c.shadowColor=ink;c.shadowBlur=ped?9:18}
       stroke(c,-r,-r,r*2,r*2,r,lens)
       if(ped&&active){
         c.fillStyle=c.strokeStyle=ink;c.lineWidth=15;c.lineCap=c.lineJoin='round'
         stroke(c,i?0:-16,-78,32,32,16,ink)
         c.stroke(new Path2D(i?'M-52 6L-34-26L4-33L-12 10L-55 58 M-12 10L18 26L34 65 M-1-7L42 12L56 1':'M-36 17V-22L-23-32H23L36-22V17 M-15 63V-27H15V63 M0-25V13'))
       }
       c.shadowBlur=0
       if(lit){
         c.fillStyle='#080d102d'
         for(let a=-72;a<=72;a+=8)for(let v=-72;v<=72;v+=8)if(a*a+v*v<r*r)c.fillRect(a,v,4,4)
       }
       c.restore()
     }
     c.restore()
   }
 })
}
// The aggregate shows through older road paint. Compute one set of world
// coordinates for arrows, crosswalks and lines so that each independent
// polygon doesn't repeat its own miniature texture or crawl as tiles move.
function roadPaint(grit){
 const paint=solid({polygonOffset:true,polygonOffsetFactor:-1.1,polygonOffsetUnits:-1,emissive:0x0f0e0c})
 paint.onBeforeCompile=shader=>{
   shader.uniforms.grit={value:grit}
   const varying='varying highp vec2 paintGrid;\n'
   shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\npaintGrid=position.xz*.221;')
   shader.fragmentShader=varying+'uniform sampler2D grit;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     float stone=texture2D(grit,paintGrid).g;
     float pigment=.864+.136*clamp((stone-.077)*24.,-1.,1.);
     diffuseColor.rgb*=pigment-.24*(1.-smoothstep(.012,.036,stone));
   `)
 }
 return paint
}
export function materials(images){
 const m={solid:solid(),slab:solid({map:tex(images.slab,true)}),road:asphalt(images),grass:solid({map:tex(images.grass,true)}),
   rail:structureMaterial(images.zinc,true,images.zincSurface),
   pave:solid({map:tex(paving(images.city_kit),true,6)}),
   trim:solid(),blocks:solid({map:tex(images.city_blocks,false,6),emissive:0x141519}),
   shop:solid({map:tex(images.city_shop,false,8),emissive:0x171713}),
   fascia:solid({map:tex(signboards(),false,8),emissive:0x111316}),
   kit:solid({map:tex(images.city_kit,false,6),polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
   post:new T.MeshPhongMaterial({vertexColors:true,side:DS,specular:0x484f54,shininess:25}),
   bark:solid({map:tex(images.cut,true,4)}),glass:solid({color:0xb7d2ea}),
   curbLine:lit({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
   lineShade:lit({transparent:true,depthWrite:false,opacity:.11,polygonOffset:true,polygonOffsetFactor:-.67,polygonOffsetUnits:-1}),water:waterMaterial(images),
   hamlet:solid({map:tex(images.hamlet,false,4)}),homestead:solid({map:tex(images.homestead,false,4)}),
   hills:solid({map:tex(images.hills,true,2)}),
   glow:lit(),wall:solid(),leaf:leafMaterial(canopyAtlas(images))}
 m.paint=roadPaint(m.road.map)
 function board(id,img,options={}){if(m[id])throw Error(id+' duplicate');m[id]=lit({map:tex(img,false,6),side:T.FrontSide,alphaTest:.43,...options});return m[id]}
 for(let it of list)if(it.sign)board(it.key,sheet(256,256,(c,w,h)=>{
   c.drawImage(images[it.key],0,0,w,h)
   c.globalCompositeOperation='source-atop'
   const film=c.createLinearGradient(30,0,143,h)
   film.addColorStop(0,'#c3e2ff26');film.addColorStop(.37,'#95a8bd0c');film.addColorStop(1,'#0a1b3031')
   c.fillStyle=film;c.fillRect(0,0,w,h)
 }))
 for(let speed of [30,40,50,60]){
  board('max'+speed,sheet(256,256,c=>{stroke(c,1,1,254,254,127,'white');stroke(c,18,18,220,220,110,null,'#e82131',24);label(c,''+speed,128,125,144,'#0c1017',180,800)}))
 }
 board('lamps',signalAtlas(),{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}).color.multiplyScalar(1.18)
 for(let symbol of ['x','up','left','right','down'])board('led'+symbol,digital(symbol))
 for(let symbol of ['up','left','right'])board('turn'+symbol,digital(symbol,true))
 let signs=[
  ['street','榆 林 巷','YULIN XIANG'],['work','前 方 封 闭','道路施工','#d26008'],
  ['binhe','滨 河 街','BINHE JIE'],['north','明 珠 路','MINGZHU LU'],['roadTitle','长青大道','CHANGQING DADAO'],
  ['bus','公交专用','7:00–9:00   17:00–19:00'],['station','明珠路站','12  ·  37  ·  126 路','#067669'],
  ['river','双 桥 路','SHUANGQIAO LU'],['east','滨河街东门','BINHE JIE   E. GATE'],
  ['vms','可变车道','按车道指示行驶'],['tide','潮汐车道','注意车道信号'],
  ['exit','滨 河 街','出口  12','#007347'],['br1','石拱一桥','限宽路段'],['br2','石拱二桥','限宽路段'],
  ['remain','车距确认','保持车距','#007347']
 ]
 for(let [id,t,u,col] of signs)board(id,badgeText(t,u,col))
 for(let [id,t,u,d,km,col] of [
  ['towards','南环快速路','S. Ring Expwy',0,'','#0656a4'],['city','长青大道','Changqing Ave',0,'','#0657aa'],
  ['main','机场 · 东港','Airport    Donggang',0,''],['branch','滨河街','Binhe St',1,'出口  12'],
  ['first','滨河街','Binhe St',1,'出口  12     500 m'],['second','滨河街','Binhe St',1,'出口  12     200 m'],
  ['turn','沿江东路','Yanjiang Rd',-1,'','#1458aa']
 ])board(id,direction(t,u,d,km,col))
 for(let [key,dist] of [['S31',170],['S32',110]])board(key+'extent',sheet(420,131,(c,w,h)=>{stroke(c,1,1,w-2,h-2,10,'#f8f9f7','#313639',5);label(c,'前方  '+dist+' m',210,60,78,'#192327',383)}))
 for(let i=0;i<=100;i+=50)board('gap'+i,sheet(420,220,(c,w,h)=>{stroke(c,3,3,w-6,h-6,18,'#067653','#f7fbf1',7);label(c,i+' m',210,105,125,'#fff',379)}))
 for(let n of ['停','公','交','专','用','站','直','行']){
  board('ink'+n,sheet(256,256,(c,w,h)=>label(c,n,128,119,226,'#fff',240,900)),{side:DS,polygonOffset:true,polygonOffsetFactor:-1.25,polygonOffsetUnits:-2})
 }
 board('chev',sheet(160,230,c=>{c.fillStyle='#26436d';c.fillRect(0,0,160,230);c.fillStyle='#ffda62';c.fill(new Path2D('M0 0H62L156 115L62 230H0L94 115Z'))}))
 board('hazard',sheet(640,120,c=>{c.fillStyle='#fff';c.fillRect(0,0,640,120);c.fillStyle='#cf3d29';for(let j=-1;j<9;j++)c.fill(new Path2D('M'+(80*j)+' 0h39l-50 120h-39Z'))}))
 board('ad',sheet(460,580,c=>{
  let g=c.createLinearGradient(0,0,280,550);g.addColorStop(0,'#addfeb');g.addColorStop(1,'#e1dec2');c.fillStyle=g;c.fillRect(0,0,460,580)
  label(c,'沿江绿道',230,96,82,'#264f62');label(c,'在滨河遇见春天',230,177,40,'#264f62')
  for(let j=0;j<4;j++){c.fillStyle=['#7bafa5','#568376','#3b6f5e','#224e44'][j];c.beginPath();c.moveTo(0,580);for(let i=0;i<465;i+=3)c.lineTo(i,330+j*68+42*Math.sin(.012*i+j));c.lineTo(460,580);c.fill()}
  label(c,'滨河公园    12 路直达',230,521,35)
 }))
 return m
}
