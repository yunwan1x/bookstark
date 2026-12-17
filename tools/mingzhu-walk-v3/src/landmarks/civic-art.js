import {textureImage} from '../rendering/texture-image.js';
import {civicCatalog} from './civic-catalog.js';

const papers=['明珠晨报','街区周刊','周末艺讯'];
const palettes=['#285e68','#a1543c','#477d71','#397666','#32716c','#97733d','#316c73','#476375',
 '#8d715b','#527250','#967041','#aa6a3d','#436f76','#487e89','#8a6549','#46687b',
 '#5b7963','#b27247','#385a58','#55715e','#62794e','#567988','#997046','#985644','#425d66'];
export function civicArt(T){
 const keys=[...civicCatalog.map(r=>r[0]),'map','paper0','paper1','paper2','dial','panel','postal','bookmark','route','water','glass','empty','railcode','bolt'];
 const cols=6,w=240,h=160,rows=Math.ceil(keys.length/cols),canvas=document.createElement('canvas');
 canvas.width=cols*w;canvas.height=rows*h;const g=canvas.getContext('2d');
 const uv={},texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 const text=(txt,x,y,size,ink,max=221,bold=true)=>{g.fillStyle=ink;g.font=(bold?'700 ':'')+size+'px "Microsoft YaHei",sans-serif';g.fillText(txt,x,y,max);};
 function line(x,y,X,Y,ink,width=2){g.strokeStyle=ink;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();}
 function dot(x,y,r,col){g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
 function paint(img){
  keys.forEach((key,i)=>{const x=i%cols*w,y=Math.floor(i/cols)*h;
   g.save();g.translate(x,y);g.beginPath();g.rect(0,0,w,h);g.clip();g.fillStyle='#fff';g.fillRect(0,0,w,h);
   if(key.startsWith('paper')){
    const n=Number(key.slice(-1)),ink=['#954d42','#3e6b70','#71516d'][n];g.fillStyle='#f0e4c9';g.fillRect(0,0,w,h);
    text(papers[n],12,35,30,ink);line(12,43,226,43,ink,3);text(['城市里的早班车','街角的夏日花房','城市音乐周'][n],12,64,15,'#49473e');
    if(img){const a=[7,6,13][n],sw=img.width/4,sh=img.height/4;g.drawImage(img,a%4*sw,Math.floor(a/4)*sh,sw,sh,12,74,98,65);}
    for(let j=0;j<11;j++)for(let k=0;k<2;k++)line(116+k*56,76+j*6,160+k*56-(j%4)*2,76+j*6,'#858071',1.5);
   }else if(key==='dial'){
    g.translate(w/2,h/2);g.scale(w/h,1);dot(0,0,77,'#44534c');dot(0,0,73,'#e8e4cc');
    for(let j=0;j<60;j++){g.save();g.rotate(j*Math.PI/30);line(0,-66,0,j%5?-63:-57,'#47504b',j%5?1:3);g.restore();}
    g.textAlign='center';text('12',0,-41,13,'#343d39');text('3',47,5,12,'#343d39');text('6',0,52,13,'#343d39');text('9',-47,5,12,'#343d39');text('明珠',0,23,8,'#58635b');
   }else if(key==='map'||key==='route'){
    g.fillStyle=key==='map'?'#e7e1ca':'#d8e0d5';g.fillRect(0,0,w,h);text(key==='map'?'公共交通':'文明候车',10,27,19,'#365d61');
    if(key==='map'){for(let j=0;j<18;j++){g.fillStyle=j%3?'#c4c6b4':'#90b69d';g.fillRect(10+j%6*37,40+Math.floor(j/6)*34,29,24);}
     line(14,124,83,65,'#59898c',7);line(83,65,216,76,'#59898c',7);for(const [x,y] of [[20,119],[56,88],[84,65],[130,69],[184,73],[209,75]]){dot(x,y,5,'#faf6de');dot(x,y,2,'#5b7b78');}
    }else{for(let j=0;j<3;j++){dot(25,57+j*34,8,'#518080');text(['排队候车','依次上车','礼让通行'][j],43,64+j*34,18,'#465b54');}}
   }else if(key==='panel'){
    g.fillStyle='#223b40';g.fillRect(0,0,w,h);text('READY',17,42,29,'#a6dbbb');line(14,59,221,59,'#739f98');
    for(let j=0;j<6;j++){g.fillStyle=j<4?'#92c6a9':'#536e71';g.fillRect(16+j*28,81,22,34);}
   }else if(key==='railcode'){g.fillStyle='#334b53';g.fillRect(0,0,w,h);text('合肥南',24,62,36,'#f0eadd');text('检修  ·  04',24,123,35,'#e7e5d9');
   }else if(key==='bolt'){g.fillStyle='#dbc052';g.fillRect(0,0,w,h);g.beginPath();g.moveTo(131,12);g.lineTo(87,86);g.lineTo(113,87);g.lineTo(101,143);g.lineTo(155,60);g.lineTo(128,61);g.closePath();g.fillStyle='#413f33';g.fill();
   }else if(key==='bookmark'){
    g.fillStyle='#e3d0a6';g.fillRect(0,0,w,h);line(119,10,119,153,'#95886c',3);
    for(let i=0;i<8;i++){line(12,40+i*12,99-i%3*5,40+i*12,'#7d7561');line(130,40+i*12,226-i%3*7,40+i*12,'#7d7561');}
    text('街巷手记',13,27,17,'#5a6354');
   }else if(key==='postal'){g.fillStyle='#3b7060';g.fillRect(0,0,w,h);text('邮 政',44,84,53,'#ecdebd');text('POST',78,116,18,'#d7d8c0');}
   else if(key==='water'){g.fillStyle='#e6e6d6';g.fillRect(0,0,w,h);g.beginPath();g.moveTo(54,18);g.bezierCurveTo(5,93,29,123,54,124);g.bezierCurveTo(91,123,98,86,54,18);g.fillStyle='#4d919b';g.fill();text('节约用水',100,85,24,'#39666c',122);}
   else if(i<civicCatalog.length){const col=palettes[i];g.fillStyle=col;g.fillRect(0,0,w,h);line(13,15,65,15,'#e2c998',3);
    text(civicCatalog[i][1],12,93,37,'#faf1d9');line(13,109,225,109,'#d9c89e',2);
    text(['公交候车','书报杂志','冷饮 · 饮水','信 函','充电服务','社区运动','城市运动','打气 · 维修','社区生活','市政园艺','堆放区','环境服务','水岸步道','公共设施','自由取阅','配送服务','园林休憩','儿童乐园','合肥时间','可回收物','养护区','雨具借用','场地服务','市政设施','检修作业'][i],14,137,19,'#e3dcc6');}
   g.restore();uv[key]=[(x+2)/canvas.width,1-(y+h-2)/canvas.height,(x+w-2)/canvas.width,1-(y+2)/canvas.height];
  });texture.needsUpdate=true;
 }
 paint(null);const img=textureImage();img.onload=()=>paint(img);img.src=new URL('./assets/street-campaigns.webp',import.meta.url).href;
 return {uv,material:new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness:.71,metalness:.13}),glass:new T.MeshStandardMaterial({color:'#a6d2cf',transparent:true,opacity:.22,metalness:.24,roughness:.19,depthWrite:false,side:T.DoubleSide})};
}
