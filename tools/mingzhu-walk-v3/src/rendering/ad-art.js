import {textureImage} from './texture-image.js';
// Original in-game campaigns. Each subject has three independently typeset advertisements.
const series = [
  ['#681d24','#ffdb96','food', [['金脆鸡堡','HOT & CRISP','脆皮鸡排 · 酸黄瓜'],['午休套餐','LUNCH CLUB','汉堡配薯角'],['深夜加餐','LATE BITE','夜间窗口供应']]],
  ['#473225','#f8cf89','food', [['慢炖鸡汤','THE BROTH','一锅鲜汤，趁热喝'],['家常炖盅','HUAI KITCHEN','徽州小馆 · 午市'],['巷口热汤','SOUP BAR','葱花与新米饭']]],
  ['#453530','#f3d8ae','cafe', [['冰拿铁','COLD BREW','双份浓缩 · 18元'],['清晨出炉','BAKE HOUSE','黄油可颂与咖啡'],['街角咖啡','CORNER CAFÉ','手冲吧台开放']]],
  ['#15504c','#ffe2a2','food', [['鲜橙到市','CITRUS SEASON','当季甜橙 · 整筐到店'],['果园直送','ORCHARD','新鲜到货，现切果盒'],['橘子汽水','SODA CLUB','气泡水配鲜果']]],
  ['#11565d','#ffe1ae','sport', [['夜场开球','AFTER DARK','奥体中心 · 篮球训练'],['周末练球','OPEN COURT','场边集合 · 自由热身'],['篮下见','HOOP SESSION','社区篮球交流赛']]],
  ['#4e2032','#ffe4bf','culture', [['午夜放映','MIDNIGHT FILM','正大影城 · 夜场'],['银幕重逢','CINEMA CLUB','城市电影展映'],['周末双场','DOUBLE FEATURE','光影长廊 · 七楼影城']]],
  ['#603847','#fce8d8','garden', [['花开有时','PETAL STUDIO','本周花房 · 芍药'],['街角花信','FRESH STEMS','手绑花束与当季枝叶'],['一束春光','FLOWER MARKET','邻里鲜花市集']]],
  ['#193e49','#dbf0df','motor', [['城市夜行','ELECTRIC DRIVE','纯电出行体验'],['静享旅程','NIGHT TOUR','流线车身 · 城市巡游'],['出发去兜风','CITY MOTORS','街区试驾季']]],
  ['#533c32','#f9d79e','sport', [['沿湖开跑','LAKE RUN','湖岸步道 · 慢跑'],['轻步出发','STRIDE LAB','城市跑鞋系列'],['破风训练','TRACK CLUB','田径场 · 跑步训练']]],
  ['#223b65','#efdeb4','culture', [['街头取景','STREET FRAME','城市摄影散步'],['胶片来信','ANALOG LAB','街角冲印 · 作品展'],['镜头里的城','PHOTO WALK','明珠街区摄影季']]],
  ['#715943','#fff0ca','home', [['木樨香氛','OSMANTHUS','邻里香氛工作室'],['温室来信','GREEN HOUSE','草木香调 · 新作'],['琥珀时刻','AMBER EDIT','居家香氛选集']]],
  ['#3f5f50','#f8eac6','cafe', [['山间清茶','LEAF & CUP','一盏春茶 · 手工冲泡'],['冷泡上新','TEA STUDIO','茉莉与新芽'],['茶席开放','AFTERNOON TEA','街角茶事 · 午后场']]],
  ['#1d3c50','#fbe2b9','food', [['热笼出炉','BAMBOO STEAM','手包小笼 · 鲜汤'],['晨市早茶','BREAKFAST','明珠晨市 · 每日开蒸'],['趁热开笼','STEAM HOUSE','鲜肉小笼与姜丝']]],
  ['#513056','#ffd094','culture', [['桥畔回声','RIVER SOUND','街区露天音乐会'],['落日现场','SUNSET LIVE','草坪舞台 · 傍晚开演'],['合肥夜音','HEFEI NIGHTS','城市独立乐队演出']]],
  ['#62413e','#ffdec6','home', [['听见街区','STEREO LAB','头戴耳机 · 试听'],['声音漫游','CITY SOUND','独立唱片与试听角'],['此刻入耳','LISTEN IN','随身音响集合店']]],
  ['#244b60','#ffe4cc','culture', [['折扇新作','FOLD STUDIO','手工折扇 · 竹骨漆面'],['扇舞明珠','FAN DANCE','明珠广场 · 居民扇舞'],['徽风手作','CRAFT FAIR','城市手艺人市集']]],
];
const posters=[
  ['culture','#254e67','#f4d9a4','街角黑胶','VINYL HOUR','独立唱片交换会','城市试听室','SIDE B','每周六 14:00 试听'],
  ['culture','#843e39','#ffe6ae','徽州印刻','PRINT LAB','版画工作坊','街区画室','OPEN STUDIO','速写与木刻体验'],
  ['culture','#305855','#f9e4be','翻页小集','BOOK FAIR','旧书与手作刊物','夜读书局','AFTER HOURS','周末读书会'],
  ['sport','#855234','#f8e5bc','骑行日','CYCLE DAY','共享单车环街骑游','单车工坊','BIKE WORKS','社区单车保养'],
  ['motor','#315563','#ffd892','出站去逛街','NEXT STOP','地铁口街区导览','换乘生活','ON THE LINE','公共交通出行周'],
  ['garden','#374575','#f7c4a1','湖岸落日','LAKESIDE','公园黄昏漫步','日出步道','FIRST LIGHT','沿岸晨间散步'],
  ['garden','#456441','#f7df99','绿植交换','PLANT SWAP','花盆与插枝交换','阳台种植','GROW CLUB','邻里园艺小课堂'],
  ['home','#824c46','#f6dcc4','街坊陶社','CLAY ROOM','手作陶器与釉色','捏一只杯','KILN DAY','周末陶艺体验'],
  ['home','#326356','#e0f2cc','街坊药箱','NEIGHBOUR CARE','社区药房 · 日常用品','药师在店','LOCAL PHARMACY','药房服务时段见店内'],
  ['home','#374b5c','#f3d1a1','镜框试戴','FRAME FIT','板材镜框 · 街角眼镜行','镜片工房','OPTICAL STUDIO','眼镜清洗与调校'],
  ['culture','#794338','#ffe3ac','街坊理发','BARBER SHOP','理发 · 修面 · 热毛巾','剪个夏天','FRESH CUT','街角发廊预约'],
  ['home','#525872','#ffe4c1','衣物修补','THREAD WORKS','补线 · 缩脚 · 改衣长','织物护理','FABRIC CARE','干洗与针织养护'],
  ['home','#265556','#f4d295','街坊五金','TOOL ROOM','工具配件 · 家用耗材','修修补补','THE WORKSHOP','修鞋配钥匙 · 便民服务'],
  ['food','#365a79','#fff1cb','清晨鲜奶','MORNING DAIRY','冷藏鲜奶 · 玻璃瓶装','牧场酸奶','DAIRY BAR','原味发酵 · 每日到店'],
  ['home','#9a5335','#ffebbb','包裹到站','PARCEL POST','社区驿站 · 凭码取件','街坊邮局','NEIGHBOUR POST','明信片与包裹寄递'],
  ['food','#713e32','#ffe5ab','手擀汤面','NOODLE BAR','一碗热面 · 葱花浇头','巷口面摊','LANE NOODLES','手擀面与红油馄饨'],
];
export const campaigns=series.flatMap(([bg,ink,topic,items],photo)=>items.map(([title,en,detail],style)=>({title,en,detail,style,photo,bg,ink,topic})));
for(const [motif,[topic,bg,ink,t1,e1,d1,t2,e2,d2]] of posters.entries()){
  for(const [style,[title,en,detail]] of [[t1,e1,d1],[t2,e2,d2]].entries())
    campaigns.push({title,en,detail,style,photo:16+motif,bg,ink,topic});
}
const COLS=8,W=384,H=176,ROWS=Math.ceil(campaigns.length/COLS);
function box(tall){return tall?[251,2,131,172]:[2,2,246,111];}
export function adUV(i,tall=false){
  const [x,y,w,h]=box(tall),ox=(i%COLS)*W+x,oy=Math.floor(i/COLS)*H+y;
  return [(ox+1)/(COLS*W),1-(oy+h-1)/(ROWS*H),(ox+w-1)/(COLS*W),1-(oy+1)/(ROWS*H)];
}
function illustrated(g,id,x,y,w,h){
  const [bg,fg,accent]=[['#b95742','#262f35','#efbe76'],['#d2ab77','#333d49','#b34c41'],
    ['#d3b98c','#475d63','#a85f4c'],['#d9955f','#293d46','#f8e6bc'],['#9ebdb2','#3b5559','#df8c50'],
    ['#e9aa7b','#373e68','#efcc92'],['#e1c89e','#436450','#9e654c'],['#bc8b79','#694741','#ebcca2'],
    ['#e4dfb3','#2d5c51','#e99a77'],['#bbd7cd','#344352','#d37d57'],['#ecc19a','#354951','#a74940'],
    ['#e4c7a3','#4c5774','#b45e50'],['#deb875','#335252','#bb6146'],['#bacfc3','#395c78','#f6ebcc'],
    ['#efd198','#6c493d','#cd8252'],['#efc28b','#51453c','#a65041']][id];
  g.save();g.translate(x,y);g.scale(w/128,h/110);g.fillStyle=bg;g.fillRect(0,0,128,110);
  const circle=(a,b,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(a,b,r,0,2*Math.PI);g.fill();};
  const line=(x1,y1,x2,y2,c,weight)=>{g.strokeStyle=c;g.lineWidth=weight;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();};
  if(id===0){
    circle(73,59,51,fg);for(let r=20;r<49;r+=3){g.strokeStyle='#b5b29c66';g.lineWidth=.6;g.beginPath();g.arc(73,59,r,.3,5.1);g.stroke();}
    circle(73,59,15,accent);circle(73,59,2,fg);
  }else if(id===1){
    for(let j=0;j<4;j++){const x=9+j*27,y=29+(j%2)*12;g.fillStyle=j%2?accent:fg;g.fillRect(x,y,25,94-y);
      line(x-4,y+1,x+12,y-12,fg,3);line(x+12,y-12,x+29,y+1,fg,3);g.fillStyle=bg;g.fillRect(x+8,y+9,8,25);}
  }else if(id===2){
    g.translate(64,62);g.rotate(-.19);for(let j=0;j<4;j++){g.fillStyle=j%2?accent:fg;g.fillRect(-43+j*2,-31+j*15,81,12);
      g.fillStyle='#f3d7a6';g.fillRect(-35+j*2,-25+j*15,65,3);}
  }else if(id===3){
    for(const a of [34,95]){circle(a,75,21,fg);circle(a,75,17,bg);for(let j=0;j<10;j++)line(a,75,a+17*Math.cos(j*.628),75+17*Math.sin(j*.628),fg,.6);}
    for(const [a,b,c,d] of [[34,75,54,45],[34,75,65,74],[54,45,65,74],[54,45,84,45],[65,74,84,45],[81,34,95,75],[47,40,60,40],[81,34,94,31]])line(a,b,c,d,fg,3);
  }else if(id===4){
    g.fillStyle=fg;g.beginPath();g.roundRect(39,11,56,84,9);g.fill();
    g.fillStyle=bg;g.fillRect(45,25,44,30);g.fillStyle=fg;g.fillRect(66,24,3,33);
    circle(50,73,4,accent);circle(84,73,4,accent);
    line(49,91,39,110,fg,4);line(83,91,94,110,fg,4);
  }else if(id===5){
    circle(82,37,23,accent);for(let j=0;j<6;j++){g.fillStyle=j%2?fg:'#70627b';g.beginPath();g.moveTo(0,64+j*9);
      g.bezierCurveTo(40,29+j*10,83,88+j*5,128,52+j*8);g.lineTo(128,110);g.lineTo(0,110);g.fill();}
  }else if(id===6){
    for(let j=0;j<5;j++){let a=-.93+j*.47;g.save();g.translate(68,95);g.rotate(a);g.fillStyle=j%2?fg:'#839159';
      g.beginPath();g.ellipse(0,-28,10,32,a*.1,0,2*Math.PI);g.fill();g.restore();}g.fillStyle=accent;g.fillRect(48,89,39,19);
  }else if(id===7){
    for(let j=0;j<2;j++){let x=44+j*38;g.fillStyle=j?fg:accent;g.beginPath();g.moveTo(x-11,29-j*8);g.lineTo(x+11,29-j*8);
      g.bezierCurveTo(x+6,52,x+29,57,x+18,91);g.quadraticCurveTo(x,99,x-18,91);g.bezierCurveTo(x-28,58,x-7,51,x-11,29-j*8);g.fill();}
  }else if(id===8){
    g.fillStyle=fg;g.fillRect(24,36,83,58);g.fillRect(46,24,39,14);
    g.fillStyle=bg;g.fillRect(51,29,28,7);g.fillStyle=accent;g.fillRect(59,46,14,37);g.fillRect(48,58,36,13);
  }else if(id===9){
    for(const a of [39,88]){circle(a,60,23,fg);circle(a,60,18,bg);line(a-9,55,a+2,47,accent,2);}
    line(59,56,69,56,fg,4);line(16,57,9,41,fg,4);line(109,57,117,39,fg,4);
  }else if(id===10){
    g.fillStyle=fg;g.fillRect(41,9,45,8);g.fillRect(41,91,45,8);g.fillStyle='#f4e5ce';g.fillRect(44,17,39,74);
    g.save();g.beginPath();g.rect(44,17,39,74);g.clip();
    for(let j=-1;j<5;j++){line(39,34+j*25,88,7+j*25,accent,9);line(39,46+j*25,88,19+j*25,fg,5);}g.restore();
  }else if(id===11){
    g.fillStyle=fg;g.fillRect(28,26,45,59);g.fillRect(24,21,53,7);g.fillRect(24,84,53,7);
    for(let j=0;j<8;j++)line(29,31+j*6,71,29+j*6,accent,2);
    line(77,87,99,23,fg,2.4);g.strokeStyle=accent;g.beginPath();g.ellipse(99,22,3,6,.3,0,Math.PI*2);g.stroke();
  }else if(id===12){
    g.save();g.translate(62,59);g.rotate(.59);g.fillStyle=fg;g.fillRect(-6,-20,12,61);
    circle(0,-22,17,fg);g.fillStyle=bg;g.fillRect(-8,-43,16,22);circle(0,36,2.5,bg);g.restore();
    circle(87,76,13,accent);circle(87,76,7,bg);
  }else if(id===13){
    g.fillStyle=accent;g.beginPath();g.moveTo(44,34);g.lineTo(49,25);g.lineTo(49,16);g.lineTo(73,16);
    g.lineTo(73,25);g.lineTo(81,39);g.lineTo(81,93);g.lineTo(42,93);g.closePath();g.fill();
    g.fillStyle=fg;g.fillRect(47,12,28,7);g.fillRect(42,50,39,26);circle(61,63,7,accent);
  }else if(id===14){
    g.fillStyle=fg;g.fillRect(25,37,81,56);g.fillStyle=accent;g.fillRect(29,41,73,48);
    g.fillStyle=bg;g.fillRect(58,41,13,25);g.fillRect(73,70,21,11);line(75,74,89,74,fg,1);line(75,77,84,77,fg,1);
    line(29,31,99,22,fg,3);line(24,24,75,17,fg,2);
  }else{
    circle(64,59,38,fg);g.fillStyle=bg;g.fillRect(18,10,95,49);
    g.fillStyle=fg;g.fillRect(23,55,82,5);g.fillRect(48,91,32,5);line(70,51,102,15,accent,4);line(76,50,111,23,accent,3);
    for(let j=0;j<4;j++){g.strokeStyle=accent;g.lineWidth=2;g.beginPath();g.moveTo(37+j*8,52);
      g.bezierCurveTo(32+j*8,44,47+j*8,42,40+j*8,34);g.stroke();}
  }
  g.restore();
}
function crop(g,img,index,x,y,w,h){
  if(index>=16){illustrated(g,index-16,x,y,w,h);return;}
  const sw=img.width/4,sh=img.height/4;
  const scale=Math.max(w/(sw-4),h/(sh-4)),dw=w/scale,dh=h/scale;
  g.drawImage(img,(index%4+.5)*sw-dw/2,(Math.floor(index/4)+.5)*sh-dh/2,dw,dh,x,y,w,h);
}
const sans='"Noto Sans CJK SC","Microsoft YaHei",sans-serif';
const serif='"Noto Serif CJK SC","Songti SC",serif';
function creative(g,ad,w,h,tall,img){
  const {style,bg,ink,title,en,detail,photo}=ad;
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  if(img||photo>=16){
    if(style===1&&!tall){crop(g,img,photo,0,0,w*.58,h);}
    else if(tall){crop(g,img,photo,0,0,w,h*(style===2?1:.67));}
    else crop(g,img,photo,w*.36,0,w*.64,h);
  }
  const right=style===1&&!tall,over=style===2;
  if(over||(!tall&&!right)){
    const grad=tall?g.createLinearGradient(0,h*.32,0,h):g.createLinearGradient(w*.32,0,w*.75,0);
    grad.addColorStop(0,bg+(tall?'00':'ff'));grad.addColorStop(1,bg+(tall?'ff':'00'));
    g.fillStyle=grad;g.fillRect(0,0,w,h);
  }
  if(tall&&!over){g.fillStyle=bg;g.beginPath();g.moveTo(0,h*.63);g.lineTo(w,h*(style===1?.54:.65));g.lineTo(w,h);g.lineTo(0,h);g.fill();}
  const x=tall?8:right?w*.60:10,maximum=tall?w-15:right?w*.37:w*.51;
  g.textAlign='left';g.fillStyle=ink;
  const top=tall?h*.71:h*.24;
  g.font='bold '+(tall?9:10)+'px sans-serif';g.fillText(en,x,top,maximum);
  g.font='800 '+(tall?24:30)+'px '+(style===1?serif:sans);g.fillText(title,x,top+(tall?27:36),maximum);
  g.fillRect(x,top+(tall?32:44),Math.min(maximum,36),1.4);
  g.font='600 '+(tall?10:11)+'px '+sans;g.fillText(detail,x,top+(tall?45:61),maximum);
}
export function createAdArt(T){
  const canvas=document.createElement('canvas');canvas.width=COLS*W;canvas.height=ROWS*H;
  const g=canvas.getContext('2d',{alpha:false}),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  function draw(img){
    campaigns.forEach((ad,i)=>{for(const tall of [false,true]){
      const [x,y,w,h]=box(tall);g.save();g.translate((i%COLS)*W+x,Math.floor(i/COLS)*H+y);
      g.beginPath();g.rect(0,0,w,h);g.clip();creative(g,ad,w,h,tall,img);g.restore();
    }});texture.needsUpdate=true;
  }
  draw(null);
  const sheet=textureImage();sheet.onload=()=>draw(sheet);sheet.src=new URL('./assets/street-campaigns.webp',import.meta.url).href;
  const dark={value:0},clock={value:0};
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  material.customProgramCacheKey=()=>'city-advertising-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.adDusk=dark;shader.uniforms.adClock=clock;
    shader.vertexShader='attribute vec4 adCycle; varying vec4 vAdCycle;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vAdCycle=adCycle;');
    shader.fragmentShader='varying vec4 vAdCycle;uniform float adDusk;uniform float adClock;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 primary=texture2D(map,vMapUv);
      if(vAdCycle.w>0.0){
        float stage=mod(adClock+vAdCycle.w,16.);
        float blend=smoothstep(7.6,8.,stage)*(1.-smoothstep(15.6,16.,stage));
        primary=mix(primary,texture2D(map,vMapUv+vAdCycle.xy),blend);
      }
      diffuseColor*=primary;
      diffuseColor.rgb*=mix(.93,mix(.19,1.18,vAdCycle.z),adDusk);
    `);
  };
  return {material,texture,sheet,dark,clock};
}
// Match the window display to the business on its fascia. Addresses stay stable across visits.
const shopSubjects=[
  [0],[1],[0],[12],[1],[1],[31,1],[1],[31],[12],[2],[11,3],[2],[3,11],[11],
  [3,29],[3],[3],[3,29],[3],[6,22],[6],[24],[24],[25],[26],[26],
  [17,18],[18],[18,17],[17,9],[28],[28],[27],[12,11],[29],[1],[9],[27],[30],[12,31],[10,18],[2],
];
export function campaignForShop(shop){
  const subjects=shopSubjects[shop.themeId]??[18];
  const subject=subjects[shop.seed%subjects.length],variant=shop.seed>>>5;
  return subject<16?subject*3+variant%3:48+(subject-16)*2+variant%2;
}
