import {shadeMaterial} from './ground-shade.js'
import {kerbAtlas} from './kerb.js'
import {curtainGlass} from './skyline.js'
import * as T from 'three'
import {sheet,tex,stroke,label,rad} from './geom.js'
import {structureMaterial} from '../highway/highway-scenery-materials.js'
import {asphalt} from './asphalt.js'
import {waterMaterial} from './waterside.js'
import {signboards} from './neighbourhood.js'
import {canopyAtlas,leafMaterial} from '../highway/highway-texture.js'
import {signalAtlas,secondsAtlas,digital,messageBoard} from './signal-optics.js'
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
  // Keep the fine prismatic marks below the letter strokes in contrast.
  // The existing mip chain removes them in the driving view.
  const foil=sheet(6,8,p=>{
    p.scale(.6,2/3)
    p.fillStyle='#d6edff0a'
    p.fill(new Path2D('M0 0H5L2.5 5ZM5 6H10L7.5 11Z'))
    p.fillStyle='#05213408'
    p.fill(new Path2D('M5 0H10L7.5 5ZM0 6H5L2.5 11Z'))
  })
  c.fillStyle=c.createPattern(foil,'repeat');c.fillRect(0,0,w,h)
  const film=c.createLinearGradient(w*.25,0,w*.31,h)
  for(const [v,color] of [[0,'#0b172b76'],[.045,'#acc3dd34'],[.25,'#bddfff0f'],[.53,'#08396019'],[.86,'#06172820'],[1,'#0a1b3060']])
    film.addColorStop(v,color)
  c.fillStyle=film
  c.fillRect(0,0,w,h)
  stroke(c,3,3,w-6,h-6,12,null,'#dbeaf374',1.6)
  for(const u of [.026,.974])for(const v of [.079,.921]){
    stroke(c,w*u-3.9,h*v-3.15,7.8,7.8,4,'#0d253282')
    stroke(c,w*u-3.1,h*v-3.1,6.2,6.2,3.1,'#7d94a1','#405268',.85)
    stroke(c,w*u-2.35,h*v-2.5,4.5,2.8,1.25,'#d9e2e8')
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
function roadPaint(grit,wearMap){
 const paint=solid({polygonOffset:true,polygonOffsetFactor:-1.1,polygonOffsetUnits:-1,emissive:0x0f0e0c})
 paint.onBeforeCompile=shader=>{
   shader.uniforms.grit={value:grit}
   shader.uniforms.cityWear={value:wearMap}
   const varying='varying highp vec2 paintGrid;\n'
   shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\npaintGrid=position.xz*.221;')
   shader.fragmentShader=varying+'uniform sampler2D grit,cityWear;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     float stone=texture2D(grit,paintGrid).g;
     vec3 wear=texture2D(cityWear,paintGrid*.407).rgb;
     float pigment=.852+.134*clamp((stone-.077)*21.,-1.,1.);
     float chip=1.-smoothstep(.13,.416,wear.g*.76+stone*2.18);
     float trace=1.-smoothstep(.18,.456,wear.r);
     diffuseColor.rgb*=max(.27,pigment-.49*chip-.17*trace);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.061,.066,.075),.13*chip);
   `)
 }
 return paint
}
// Share the guardrail's sRGB zinc map. Rods carry circumference and axial
// distance, with U starting at four on tall posts and two on braces.
// Project flat parts in the tile frame so the grain survives rebasing.
function metalwork(map){
 const post=new T.MeshPhongMaterial({vertexColors:true,side:DS,specular:0x535a5d,shininess:34})
 post.onBeforeCompile=shader=>{
   shader.uniforms.zincSheet={value:map}
   const varying='varying highp vec3 metalCoord;\n'
   shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vec3 an=abs(normal);
     vec2 plane=an.y>.69?position.xz:vec2(an.x>an.z?position.z:position.x,position.y);
     metalCoord=vec3(uv.x>1.5?uv:plane,uv.x>3.9?uv.y:2.);
   `)
   shader.fragmentShader=varying+'uniform sampler2D zincSheet;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     float flakes=texture2D(zincSheet,metalCoord.xy*1.16).g;
     float zinc=clamp(.925+1.54*(flakes-.425),.66,1.23);
     float splash=1.-smoothstep(.25,1.04,metalCoord.z);
     diffuseColor.rgb*=zinc*(1.-splash*vec3(.16,.20,.23));
   `)
 }
 return post
}
export function materials(images){
 const m={solid:solid(),slab:solid({map:tex(images.slab,true)}),road:asphalt(images),repair:solid({map:tex(images.city_repair,true,6)}),grass:solid({map:tex(images.grass,true)}),
   rail:structureMaterial(images.zinc,true,images.zincSurface),
   pave:solid({map:tex(paving(images.city_kit),true,6)}),
   kerb:solid({map:tex(kerbAtlas(images.slab),true,6)}),
   towers:curtainGlass(images.city_towers),crown:solid(),
   trim:solid(),blocks:solid({map:tex(images.city_blocks,false,6),emissive:0x141519}),
   shop:solid({map:tex(images.city_shop,false,8),emissive:0x171713}),
   fascia:solid({map:tex(signboards(),false,8),emissive:0x111316}),
   kit:solid({map:tex(images.city_kit,false,6),polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
   bark:solid({map:tex(images.cut,true,4)}),glass:solid({color:0xb7d2ea}),
   curbLine:lit({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
   lineShade:shadeMaterial(),water:waterMaterial(images),
   hamlet:solid({map:tex(images.hamlet,false,4)}),homestead:solid({map:tex(images.homestead,false,4)}),
   hills:solid({map:tex(images.hills,true,2)}),
   glow:lit(),wall:solid(),leaf:leafMaterial(canopyAtlas(images))}
 m.paint=roadPaint(m.road.map,m.road.userData.wear)
 m.post=metalwork(m.rail.map)
 function board(id,img,options={}){if(m[id])throw Error(id+' duplicate');m[id]=lit({map:tex(img,false,6),side:T.FrontSide,alphaTest:.43,...options});return m[id]}
 // All static regulatory, warning and service plates share a single draw
 // per street tile. The clear coat is evaluated in cell-local coordinates.
 board('signs',images.city_signs).onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec2 cellPos=fract(vMapUv*8.);
     float foil=dot(cellPos,vec2(.16,.84));
     float glint=1.-smoothstep(.0,.21,abs(foil-.77));
     diffuseColor.rgb*=.82+.19*cellPos.y+.039*cellPos.x+.101*glint;
   `)
 }
 for(let speed of [30,40,50,60]){
  board('max'+speed,sheet(256,256,c=>{stroke(c,1,1,254,254,127,'white');stroke(c,18,18,220,220,110,null,'#e82131',24);label(c,''+speed,128,125,144,'#0c1017',180,800)}))
 }
 // Retain saturated LED colours in the outdoor ACES pass. Fog still
 // attenuates the entire fixture together with its arm and nearby signs.
 const led={toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}
 board('lamps',signalAtlas(),led)
 for(let symbol of ['x','up','left','right','down'])board('led'+symbol,digital(symbol),led)
 board('seconds',secondsAtlas(),led)
 board('lanesBoard',lanesBoard())
 board('courtesy',messageBoard('各行其道'),led)
 board('enterLeft',messageBoard('左转进待转区'),led)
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
 board('timetable',sheet(384,480,c=>{
  c.fillStyle='#f5f6ed';c.fillRect(0,0,384,480)
  c.fillStyle='#086759';c.fillRect(0,0,384,82)
  label(c,'明珠路站',192,40,43)
  for(const [i,[route,destination,color]] of [[12,'滨河公园','#186e57'],[37,'明珠路站','#146d84'],[126,'长青大道','#40814a']].entries()){
    const y=128+i*120
    stroke(c,20,y-22,89,45,7,color)
    label(c,route+' 路',64,y,25)
    label(c,destination,130,y,27,'#162f34',207,700,'left')
    if(route===37){label(c,'本站停靠',22,y+49,20,'#31464b',204,500,'left');continue}
    c.fillStyle=color;c.fillRect(36,y+49,308,5)
    for(let j=0;j<8;j++)stroke(c,26+j*44,y+41,20,20,10,j===1?'#e05540':'white',color,4)
  }
  label(c,'先下后上    有序乘车',192,458,18,'#234f54')
 }))
 board('ad',sheet(460,580,c=>{
  let g=c.createLinearGradient(0,0,280,550);g.addColorStop(0,'#addfeb');g.addColorStop(1,'#e1dec2');c.fillStyle=g;c.fillRect(0,0,460,580)
  label(c,'沿江绿道',230,96,82,'#264f62');label(c,'在滨河遇见春天',230,177,40,'#264f62')
  for(let j=0;j<4;j++){c.fillStyle=['#7bafa5','#568376','#3b6f5e','#224e44'][j];c.beginPath();c.moveTo(0,580);for(let i=0;i<465;i+=3)c.lineTo(i,330+j*68+42*Math.sin(.012*i+j));c.lineTo(460,580);c.fill()}
  label(c,'滨河公园    12 路直达',230,521,35)
 }))
 return m
}
