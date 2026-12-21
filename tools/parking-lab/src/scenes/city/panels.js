import {curtainGlass} from './skyline.js'
import * as T from 'three'
import {sheet,tex,stroke,label,rad} from './geom.js'
import {structureMaterial} from '../highway/highway-scenery-materials.js'
import {asphalt} from './asphalt.js'
import {waterMaterial} from './waterside.js'
import {signboards} from './neighbourhood.js'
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
function digital(symbol){
 return sheet(256,256,(c,w,h)=>{
  const bg='#11171c'
  stroke(c,1,1,w-2,h-2,8,bg,'#50585c',4)
  stroke(c,7,7,w-14,h-14,6,null,'#677077',3)
  const color=symbol==='x'?'#ff3736':symbol==='down'?'#37ff91':'#f3ffff'
  c.strokeStyle=c.fillStyle=c.shadowColor=color;c.lineWidth=20;c.shadowBlur=9;c.lineJoin='round'
  if(symbol==='right'){c.translate(w,0);c.scale(-1,1);symbol='left'}
  if(symbol==='x')c.stroke(new Path2D('M51 51L205 205 M51 205L205 51'))
  else if(symbol==='left')c.fill(new Path2D('M169 222V137Q169 114 139 114H105V151L37 99L105 42V80H150Q202 80 202 137V222Z'))
  else{
    if(symbol==='down'){c.translate(0,h);c.scale(1,-1)}
    c.fill(new Path2D('M109 223V110H54L128 33L202 110H147V223Z'))
  }
  c.shadowBlur=0;c.fillStyle='#08172a66'
  for(let i=16;i<245;i+=6){c.fillRect(i,15,1,227);c.fillRect(15,i,227,1)}
 })
}
function signalAtlas(){
 const w=240,h=560
 return sheet(w*3,h*5,c=>{
   for(let row=0;row<5;row++)for(let phase=0;phase<3;phase++){
     c.save()
     const ped=row===1,H=ped?462:h,n=ped?2:3,r=ped?91:79
     c.translate(phase*w,row*h);c.scale(1,h/H)
     stroke(c,0,0,w,H,14,'#15191b','#b8c0c1',8)
     stroke(c,9,9,w-18,H-18,10,null,'#41494c',3)
     for(let i=0;i<n;i++){
       const y=(i+.5)*H/n,active=i===phase
       const hue=ped&&i===1?2:i,ink=['#ff211b','#ffbf12','#13ffa1'][hue]
       c.save();c.translate(w/2,y)
       stroke(c,-r-10,-r-10,(r+10)*2,(r+10)*2,r+10,'#070b0c','#303638',4)
       const lens=c.createRadialGradient(-5,3,3,0,0,r),lit=active&&row===0
       lens.addColorStop(0,lit?['#ff614d','#fff5a5','#56ffbf'][hue]:'#22292b')
       lens.addColorStop(.8,lit?ink:['#21191c','#212324','#122123'][hue])
       lens.addColorStop(1,lit?['#bd0a08','#b96503','#03865a'][hue]:'#090b0e')
       if(active){c.shadowColor=ink;c.shadowBlur=row===0?18:7}
       stroke(c,-r,-r,r*2,r*2,r,lens)
       if(active){
         c.fillStyle=c.strokeStyle=ink;c.lineWidth=15;c.lineCap=c.lineJoin='round'
         if(ped){
           stroke(c,i?0:-16,-78,32,32,16,ink)
           c.stroke(new Path2D(i?'M-52 6L-34-26L4-33L-12 10L-55 58 M-12 10L18 26L34 65 M-1-7L42 12L56 1':'M-36 17V-22L-23-32H23L36-22V17 M-15 63V-27H15V63 M0-25V13'))
         }else if(row===2||row===3){
           if(row===3)c.scale(-1,1)
           c.stroke(new Path2D('M-11-47L-61 0L-11 47M-58 0H61'))
         }else if(row===4){
           c.lineWidth=8
           for(const x of [-39,39]){
             c.beginPath();c.arc(x,21,23,0,Math.PI*2);c.stroke()
           }
           c.stroke(new Path2D('M-39 21L-15-16H24L0 21H-39M0 21L-22-33H-32H-14M39 21L16-43H32'))
         }
       }
       c.shadowBlur=0
       if(active){
         c.fillStyle='#080d102d'
         for(let a=-80;a<=80;a+=7)for(let v=-80;v<=80;v+=7)if(a*a+v*v<r*r)c.fillRect(a,v,3.6,3.6)
       }
       c.restore()
     }
     c.restore()
   }
 })
}
function secondsAtlas(){
 return sheet(1100,172,c=>{
   c.fillStyle='#13181b';c.fillRect(0,0,1100,172)
   const glyphs=[119,36,93,109,46,107,123,37,127,111]
   for(let i=0;i<10;i++){
     c.save();c.translate(i*100+10,12)
     const cols=[[9,0,62,12],[0,9,12,57],[68,9,12,57],[9,68,62,12],[0,81,12,57],[68,81,12,57],[9,136,62,12]]
     for(const [j,v] of cols.entries()){
       c.fillStyle=glyphs[i]&(1<<j)?'#ff3429':'#271c1d'
       stroke(c,...v,4,c.fillStyle)
     }
     c.restore()
   }
 })
}
// The dark insert is an LED face inside a single blue lane assignment sign.
function lanesBoard(){
 return sheet(1280,440,(c,w,h)=>{
   stroke(c,1,1,w-2,h-2,19,'#0953ad','#a5bccf',4)
   stroke(c,14,14,w-28,h-28,12,null,'#f9fbff',7)
   c.fillStyle='#fff'
   for(let i=1;i<5;i++){
     for(let y=39;y<406;y+=80)c.fillRect(8+i*253-9,y,18,45)
     c.save();c.translate(129+i*253,225)
     c.fill(new Path2D(i===4?'M-56 144V-29L49-104L17-144L110-127L90-31L64-69L-14-9V144Z':'M-20 147V-54H-66L0-163L67-54H20V147Z'))
     c.restore()
   }
   reflective(c,w,h)
   stroke(c,34,29,200,382,9,'#0e161c','#87939c',5)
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
   towers:curtainGlass(images.city_towers),crown:solid(),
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
 // All static regulatory, warning and service plates share a single draw
 // per street tile. The clear coat is evaluated in cell-local coordinates.
 board('signs',images.city_signs).onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec2 cellPos=fract(vMapUv*8.);
     diffuseColor.rgb*=.86+.19*cellPos.y+.035*cellPos.x;
   `)
 }
 for(let speed of [30,40,50,60]){
  board('max'+speed,sheet(256,256,c=>{stroke(c,1,1,254,254,127,'white');stroke(c,18,18,220,220,110,null,'#e82131',24);label(c,''+speed,128,125,144,'#0c1017',180,800)}))
 }
 board('lamps',signalAtlas(),{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}).color.multiplyScalar(1.18)
 for(let symbol of ['x','up','left','right','down'])board('led'+symbol,digital(symbol))
 board('seconds',secondsAtlas())
 board('lanesBoard',lanesBoard())
 for(const [key,title] of [['courtesy','各行其道'],['enterLeft','左转进待转区']])board(key,sheet(480,124,(c,w,h)=>{
    stroke(c,0,0,w,h,6,'#0a1419','#66747b',4)
    label(c,title,240,61,99,'#58ffa6',431)
    c.fillStyle='#131c2347'
    for(let i=11;i<w;i+=6)c.fillRect(i,3,1.13,h-6)
 }))
 let signs=[
  ['localTunnel','长 青 隧 道','','#23484d'],
  ['street','榆 林 巷','YULIN XIANG'],['work','前 方 封 闭','道路施工','#d26008'],
  ['binhe','滨 河 街','BINHE JIE'],['north','明 珠 路','MINGZHU LU'],['roadTitle','长青大道','CHANGQING DADAO'],
  ['station','明珠路站','12  ·  37  ·  126 路','#067669'],
  ['river','双 桥 路','SHUANGQIAO LU'],['east','滨河街东门','BINHE JIE   E. GATE'],
  ['vms','可变车道','按车道指示行驶'],['tide','潮汐车道','注意车道信号'],
  ['exit','滨 河 街','出口  12','#007347'],['br1','石拱一桥','限宽路段'],['br2','石拱二桥','限宽路段'],
  ['remain','车距确认','保持车距','#007347']
 ]
 for(const [id,title] of [['school','学校'],['bus','7:00–9:00   17:00–19:00']]){
   const w=id==='bus'?640:320
   board(id,sheet(w,124,c=>{
     stroke(c,1,1,w-2,122,10,'#fafbf9','#252729',5)
     label(c,title,w*.5,59,id==='bus'?53:84,'#1e262a',w-31)
   }))
 }
 for(let [id,t,u,col] of signs)board(id,badgeText(t,u,col))
 for(let [id,t,u,d,km,col] of [
  ['localRoute','长青隧道','Changqing Tunnel',0,'','#0757af'],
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
 board('cycleInk',sheet(248,300,c=>{
   c.strokeStyle='#fff';c.lineWidth=13;c.lineJoin=c.lineCap='round'
   for(const x of [55,193]){c.beginPath();c.ellipse(x,175,39,71,0,0,Math.PI*2);c.stroke()}
   c.stroke(new Path2D('M55 175L107 80H165L136 175H55M136 175L96 54H76H111M193 175L155 35H183'))
 }),{side:DS,polygonOffset:true,polygonOffsetFactor:-1.25,polygonOffsetUnits:-2})
 board('hazard',sheet(640,120,c=>{c.fillStyle='#fff';c.fillRect(0,0,640,120);c.fillStyle='#cf3d29';for(let j=-1;j<9;j++)c.fill(new Path2D('M'+(80*j)+' 0h39l-50 120h-39Z'))}))
 board('ad',sheet(460,580,c=>{
  let g=c.createLinearGradient(0,0,280,550);g.addColorStop(0,'#addfeb');g.addColorStop(1,'#e1dec2');c.fillStyle=g;c.fillRect(0,0,460,580)
  label(c,'沿江绿道',230,96,82,'#264f62');label(c,'在滨河遇见春天',230,177,40,'#264f62')
  for(let j=0;j<4;j++){c.fillStyle=['#7bafa5','#568376','#3b6f5e','#224e44'][j];c.beginPath();c.moveTo(0,580);for(let i=0;i<465;i+=3)c.lineTo(i,330+j*68+42*Math.sin(.012*i+j));c.lineTo(460,580);c.fill()}
  label(c,'滨河公园    12 路直达',230,521,35)
 }))
 return m
}
