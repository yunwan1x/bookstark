// Brand references identify game liveries only. Artwork and short captions
// are composed here; no external logos, endpoints or per-vehicle textures.
const legacy=[
  ['晴橙','鲜榨阳光 · 一口晴天'],['湖畔茶','一杯好茶 · 满城清香'],
  ['星野咖啡','让每天香气满满'],['绿光派对','把快乐带回家'],
  ['麦香坊','每日新烤 · 趁热分享'],['云速达','同城速递 · 用心送达'],
  ['花屿','给生活一束鲜花'],['清泉','山间清冽 · 自然甘甜'],
];
// Name, game copy, body, secondary, spot colour, illustration.
const local=[
 ['老乡鸡','肥西老母鸡汤','006945','06a060','ffdf72','soup'],
 ['卡旺卡','一杯合肥奶茶','8e3020','db542f','ffdb91','boba'],
 ['詹记','现烤桃酥','aa152b','e73720','ffcd63','cookie'],
 ['洽洽','香瓜子','b9111e','eb3024','ffd141','seeds'],
 ['刘鸿盛','庐州老味 · 冬菇鸡饺','762322','ae4132','f9d490','dumpling'],
 ['王仁和','米粉 · 热汤上桌','a62a13','df491b','fff292','noodle'],
 ['合肥百大','逛一逛庐州商圈','832471','d82a63','ffc755','bags'],
 ['富光','随行杯 · 一路相伴','0c3962','037fa5','69e2e6','flask'],
 ['科大讯飞','智能语音','142780','1c61de','53edff','wave'],
 ['江淮汽车','合肥智造','902027','ee3036','ffcd86','auto'],
 ['阳光电源','光伏 · 储能','b44506','f1650d','ffda65','solar'],
 ['国轩高科','新能源动力电池','063d71','0088a4','5fffb3','cell'],
 ['美菱','鲜食冷藏','003577','057ec6','9dedff','fridge'],
 ['荣事达','智慧家电','015642','018f91','9df2e7','washer'],
 ['志邦家居','厨房与生活','7b3818','cb5a1e','ffdf8f','home'],
 ['长鑫存储','合肥 · 存储芯片','032b4a','175e9c','7ef4fa','chip'],
];
const national=[
 ['顺丰速运','快递 · 城际配送','1b202a','424b59','f74b44','express'],
 ['京东物流','仓储 · 配送','b40616','f02623','fcda82','parcel'],
 ['中国邮政','邮路连万家','004531','088048','ffda3b','mail'],
 ['中通快递','快递到家','083c91','0084da','fad45a','parcel'],
 ['圆通速递','城际速递','44237f','843fb3','ffad38','express'],
 ['韵达快递','包裹在路上','603606','b9650b','ffe024','parcel'],
 ['德邦快递','大件运输','1b2a68','29438f','ffcb36','van'],
 ['菜鸟','快递驿站','004d90','008ed3','8bf8ff','mail'],
 ['可口可乐','冰爽可乐','ae000a','ee101b','fff2e6','bottle'],
 ['百事可乐','气泡碰撞','001951','0349ad','ff363d','can'],
 ['农夫山泉','饮用天然水','a30a17','eb2026','aff3c6','water'],
 ['伊利','草原鲜奶','093085','0063b8','72e187','milk'],
 ['蒙牛','纯牛奶','004b37','01864b','b0e66c','milk'],
 ['元气森林','气泡水','123345','26698a','e7f7fc','water'],
 ['瑞幸咖啡','冰咖啡','001075','143eb3','80d0ff','coffee'],
 ['肯德基','炸鸡 · 汉堡','94121b','e81426','ffbc48','burger'],
 ['比亚迪','新能源出行','920e25','c72c40','f6c8b4','auto'],
 ['蔚来','智能电动汽车','083b4a','027783','65eee5','auto'],
 ['小米','智能生活','c83506','f9670c','ffe2b1','phone'],
 ['华为','移动影像','611424','b92547','ffe0a5','phone'],
 ['海尔','智慧冰箱','052e68','0770b1','73e3fb','fridge'],
 ['美的','变频空调','00438b','008ed0','a3f1fe','ac'],
 ['中国移动','移动通信','003d8c','007eb1','91da41','signal'],
 ['中国电信','光纤宽带','142574','1854ae','87eef6','signal'],
];
export const campaigns=[...legacy,...local,...national];
export const atlasCols=6,atlasRows=Math.ceil(campaigns.length/atlasCols);
const white='#fffaf0',shade='#192338',gold='#f4a137',wood='#9a4d22';
function art(g,i){
  const [name,note,bg,second,spot,type]=campaigns[i],a='#'+bg,b='#'+second,c='#'+spot;
  const grad=(x,y,X,Y,...cols)=>{
    const p=g.createLinearGradient(x,y,X,Y);cols.forEach((col,k)=>p.addColorStop(k/(cols.length-1),col));return p;
  };
  function dot(x,y,r,col,h=r,turn=0){
    g.beginPath();g.ellipse(x,y,r,h,turn,0,Math.PI*2);g.fillStyle=col;g.fill();
  }
  function bar(x,y,w,h,col,r=0){
    g.fillStyle=col;
    if(!r||!g.roundRect){g.fillRect(x,y,w,h);return}
    g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
  }
  function path(d,col,width=0){
    const p=new Path2D(d);
    if(width){g.strokeStyle=col;g.lineWidth=width;g.stroke(p);}
    else{g.fillStyle=col;g.fill(p);}
  }
  function label(s,x,y,size,color,limit,weight=900){
    g.font=weight+' '+size+'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
    g.textBaseline='middle';g.textAlign='center';g.fillStyle=color;
    g.fillText(s,x,y,limit);
  }
  function rotate(angle,fn){g.save();g.rotate(angle);fn();g.restore()}
  const silver=grad(-55,0,56,0,'#9bb4cb',white,'#d1deec','#6c89a1');
  bar(0,0,400,200,grad(0,40,395,125,a,b));
  g.lineJoin='round';g.lineCap='round';
  const layout=(i+(i>>2))%4;
  if(layout===0){
    dot(354,76,153,b);dot(361,50,121,c);
    path('M-10 198 Q120 130 250 176 T425 141 L425 205H-10Z',c);
  }else if(layout===1){
    path('M346 -2H413V214H212Z',c);
    for(let j=0;j<3;j++)path('M'+(310-j*21)+' 0l-41 62',white,3);
    path('M-10 190L270 156 100 205H-10Z',b);
  }else if(layout===2){
    for(let j=0;j<21;j++)rotate(0,()=>{
      g.translate(323,102);g.rotate(j*Math.PI/10.5);
      path('M0 0L260 -13V9Z','#ffffff16');
    });
    dot(325,103,79,c);dot(325,103,71,b);
    path('M0 183Q152 198 229 167L-10 206Z',c);
  }else{
    path('M0 171L210 192Q293 189 410 76V205H0Z',c);
    path('M0 180L200 202Q300 199 405 115V210H0Z',a);
    for(let j=0;j<8;j++)dot(396-j*20,18+(j%2)*9,3,white);
  }
  const serif=type==='cookie'||type==='dumpling';
  if(serif){bar(26,31,33,6,c,3);bar(64,31,16,6,c,3)}
  bar(0,0,295,200,grad(0,0,295,0,a+'44',a+'80',a+'00'));
  g.save();g.translate(116,87);g.transform(1,layout===1?-.05:0,serif?0:-.085,1,0,0);
  const size=name.length>3?57:68;
  label(name,2,4,size,'#00000033',201);label(name,0,0,size,white,201);
  g.restore();
  label(note,116,143,22,white,198,600);
  bar(99,164,34,3,c,1);
  g.translate(321,99);g.scale(.94,.94);
  dot(2,72,66,'#0919284a',9);
  const metal=grad(-40,0,40,0,'#b0cad6','#fff','#f5f7f5','#98a5be');
  const stripe=grad(-48,0,44,0,a,b,c);
  if(['soup','dumpling','noodle'].includes(type)){
    path('M-70 0Q-57 66 0 66T70 0Z',metal);bar(-30,57,60,10,white,4);
    dot(0,0,70,white,27);dot(0,0,63,gold,22);
    for(let k=0;k<9;k++){
      const x=43*Math.cos(2.4*k),y=11*Math.sin(2.4*k);
      if(type==='noodle'){dot(x*.75,y,22,'#ffe1a0',6);dot(x*.75,y,17,gold,4)}
      else dot(x,y,15,type==='soup'?'#ffdc91':white,10,.4*k);
      dot(x+5,y,4,'#43833a',2);
    }
    path('M-23 -28Q-43 -45 -22 -64M6 -29Q24 -46 7 -69','#ffffffc9',5);
    for(const x of [7,18])path('M'+x+' -1l57 -69',wood,5);
    path('M-51 35Q0 66 51 35',b,5);
  }else if(type==='cookie'||type==='seeds'){
    for(let j=0;j<3;j++)rotate(-.45+j*.45,()=>{
      const seed=type==='seeds';
      if(seed){
        g.translate(0,j===1?-4:9);
        path('M0 -80Q-57 64 0 70Q57 64 0 -80',shade);
        path('M-3 -56Q-37 58 -2 59M6 -44Q29 42 5 59','#e7c087',5);
      }else{
        g.translate(32-j*29,j*27-27);
        dot(1,7,50,wood,42);dot(0,0,50,'#d97621',43);
        dot(1,-3,45,'#ffbf57',39);
        for(let h=1;h<48;h++)dot(Math.cos(h*7)*h*.87,Math.sin(h*7)*h*.74,3,h%4?'#fff3c6':wood,1.4,h);
      }
    });
  }else if(['boba','coffee','can','flask','bottle','water'].includes(type)){
    g.rotate(.16);
    const cup=type==='boba'||type==='coffee',clear=type==='water'||type==='bottle';
    if(cup){
      bar(7,-89,10,48,shade,3);
      path('M-46 -51H46L33 70H-33Z',metal);
      path('M-40 -40H40L28 65H-28Z',type==='coffee'?wood:'#cc9552');
      bar(-50,-58,100,14,white,6);
      for(let j=0;j<11;j++)dot((j%5-2)*11+(j%2)*3,57-11*Math.floor(j/5),5,shade);
    }else{
      if(clear){bar(-15,-73,30,31,metal,5);bar(-18,-79,36,14,b,4)}
      bar(-34,clear?-54:-68,68,139-(clear?15:0),metal,clear?18:10);
      if(!clear)bar(-33,-70,66,type==='flask'?19:7,shade,3);
      for(const y of [-42,49,57])bar(-30,y,60,3,'#91acbc',2);
    }
    bar(-35,-26,70,67,grad(-36,0,36,0,a,b,a),5);
    label(name,0,5,16,white,59);
    bar(-27,-40,5,91,'#ffffff63',2);
    for(let h=0;h<7;h++)dot(39+17*Math.sin(h+1),-62+h*18,2+h%3,'#ffffffba');
  }else if(type==='milk'){
    g.rotate(.14);path('M-37 -49L-21 -77H22L36 -49V70H-37Z',metal);
    bar(-34,-13,68,46,b);label(name,0,9,24,white,66);bar(-24,-80,49,7,c);
    path('M-37 55Q-14 36 36 49V70H-37Z','#56ab42');dot(6,-52,11,white,8);
  }else if(type==='burger'){
    for(const [y,h,col] of [[46,35,'#d87324'],[33,12,'#66ab3b'],[19,24,'#752d19'],[4,9,gold],[-7,16,'#9f2d13'],[-19,8,'#8abe32']])bar(-64,y-12,128,h,col,8);
    path('M-66 -28C-65 -94 65 -94 66 -28Z','#ffbb52');
    for(let j=0;j<12;j++)dot(44*Math.sin(j*4),-42-j%3*8,4,white,1.8,j);

  }else if(type==='parcel'||type==='express'||type==='bags'||type==='mail'){
    for(let j=0;j<4;j++)bar(-79+j%2*15,-24+16*j,48,4,white,2);
    g.rotate(-.13);
    if(type==='mail'){
      bar(-58,-42,124,92,white,7);
      path('M-54 -35L3 9L61 -35M-55 40L-12 -2M59 40L18 -2',a,6);
    }else if(type==='bags'){
      for(const [x,y,color] of [[-54,-36,c],[-2,-13,white]]){
        bar(x,y,67,87,color,6);g.translate(x,y);
        path('M12 21V0Q33 -59 54 0V21',white,6);g.translate(-x,-y);
      }
    }else{
      path('M-54 -39L5 -64L67 -42L7 -18Z',white);
      path('M-54 -35L4 -14V58L-54 35Z','#ffc367');
      path('M9 -14L67 -38V32L9 58Z','#bc6525');
      path('M-31 -47L26 -26V1L42 -5V-32L-15 -54Z',b);
      path('M-44 15L-7 29M-44 25L-18 35',white,5);
      if(type==='express')path('M-16 -19H41L-2 12H16L-23 46L-13 18H-39Z',c);
    }
  }else if(type==='auto'||type==='van'){
    const van=type==='van',suv=i===41;
    if(van)bar(-74,-56,93,83,silver,5);
    else path(suv?'M-67 14L-59 -35L10 -39L48 -3L60 7Z':'M-71 16Q-31 -60 41 -5L63 12Z',metal);
    if(!van)path(suv?'M-52 -29L9 -32L40 -3H-57Z':'M-46 -1Q-17 -33 32 -3Z',shade);
    if(van){path('M24 29V-39H51L69 -6V29Z',white);path('M29 -33H48L61 -9H29Z',shade)}
    else bar(-5,-28,5,30,white);
    bar(-74,-1,148,36,metal,10);bar(-67,20,135,6,c,3);
    for(const x of [-45,47]){dot(x,31,18,shade);dot(x,31,10,silver);dot(x,31,5,a)}
    bar(54,3,21,6,white,3);bar(-74,2,13,7,'#fb271d',2);
  }else if(type==='wave'||type==='signal'||type==='chip'){
    if(type==='wave')for(let k=-9;k<=9;k++){
      const h=12+95*Math.sin(k*.6)**2*(1-Math.abs(k)*.086);
      bar(k*8,-h/2,6,h,k%3?white:c,3);
    }
    if(type==='signal'){
      for(let j=0;j<3;j++){
        g.lineWidth=9;g.strokeStyle=j===1?c:white;g.beginPath();
        g.arc(0,33,38+j*27,-2.42,-.72);g.stroke();
      }
      dot(0,34,12,c);
    }
    if(type==='chip'){
      for(let j=0;j<4;j++)rotate(j*Math.PI*.5,()=>{
        for(let x=-36;x<=36;x+=9)bar(x,-66,4,21,silver);
      });
      bar(-49,-49,98,98,shade,8);bar(-40,-40,80,80,metal,4);
      for(let j=0;j<4;j++)bar((j%2)*36-34,Math.floor(j/2)*36-34,32,32,stripe,3);
    }
  }else if(type==='solar'){
    dot(14,-36,33,c);
    path('M-79 45L-42 -17H75L41 45Z','#15336c');
    for(let k=0;k<6;k++)path('M'+(-77+23.4*k)+' 44l35 -60',white,2);
    for(let k=0;k<4;k++)bar(-43-11.7*k,-18+20*k,118,2,white);
    bar(-32,46,47,6,metal);
  }else if(type==='home'){
    bar(-64,-53,128,119,metal);bar(-59,-48,118,110,'#725130');
    for(let j=-1;j<=1;j++){bar(-17+j*39,-48,37,41,white);bar(-17+j*39,17,37,44,white)}
    bar(-68,13,136,5,c);dot(-35,4,9,'#6a9b34');
  }else if(type==='ac'){
    bar(-72,-45,144,59,metal,10);bar(-65,-4,130,11,shade,4);
    for(let j=0;j<3;j++)path('M'+(-28+j*34)+' 17q-25 21 -5 41',white,5);
    dot(51,-25,4,b);
  }else{
    const phone=type==='phone',battery=type==='cell';
    g.rotate(phone?.19:-.06);
    if(battery)bar(-17,-74,34,16,metal,4);
    bar(-42,-65,84,135,phone?shade:metal,phone?13:7);
    if(phone){
      bar(-38,-60,76,125,grad(-38,-60,35,65,b,c,b),11);
      for(const [x,y] of [[-21,-43],[3,-43],[-21,-18]]){
        dot(x,y,11,shade);dot(x-2,y-2,4,'#7593be');
      }
    }else if(battery){
      for(let j=0;j<4;j++)bar(-34,-54+j*29,68,26,c,3);
      path('M12 -43L-22 7H-2L-12 43L26 -10H6Z',a);
    }else if(type==='washer'){
      bar(-35,-56,70,18,shade,4);dot(0,10,36,shade);dot(0,10,28,stripe);dot(-14,1,6,'#ffffff70');
    }else{
      bar(-41,19,82,3,shade);bar(3,-63,2,81,shade);bar(-21,-41,14,27,a,3);
    }
  }
}
// Six columns by eight rows. The eight original photographs are sampled from
// the existing WebP. A failed decode must not block the other forty designs.
export function paintAtlas(canvas,letters,legacyImage=null){
  const w=canvas.width/atlasCols,h=w/2,g=canvas.getContext('2d');
  if(legacyImage){
    const sw=legacyImage.width/2,sh=legacyImage.height/4;
    for(let i=0;i<legacy.length;i++)g.drawImage(legacyImage,(i%2)*sw,(i>>1)*sh,sw,sh,(i%atlasCols)*w,Math.floor(i/atlasCols)*h,w,h);
    return;
  }
  const text=letters.getContext('2d');
  text.textAlign='center';text.textBaseline='middle';text.fillStyle='#fff';
  text.font='bold 23px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
  campaigns.forEach((row,i)=>{
    const x=i%atlasCols,y=Math.floor(i/atlasCols);
    text.fillText(row[1],x*320+160,y*32+16,305);
    if(i<legacy.length)return;
    g.save();g.translate(x*w,y*h);g.scale(w/400,w/400);
    g.beginPath();g.rect(0,0,400,200);g.clip();art(g,i);g.restore();
  });
}
