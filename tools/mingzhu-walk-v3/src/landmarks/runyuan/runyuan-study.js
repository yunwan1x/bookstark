import {actor,seatActor,visitAt,walk} from '../../gameplay/daily-life.js';
import {interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {clamp01,inRect,venueMap,venueScene,venueWalker} from '../venues/venue-walk.js';

const storey=3.12,upper=storey*2;
const front=1.72,rear=-3.04,half=storey/2;
const west=-19.54,split=-16.76,east=-13.98;
const bounds=[-19.55,-12.8,19.55,14.0],stairwell=[west,rear-1.27,east,front];
const foyer=[west,front,-11.78,7.04],door=[-16.25,6.99];
const counter=[-9.90,11.65],checkout=[-9.90,10.53],chair=[8.43,-5.48];
const oak='#be9c73',edge='#846749',paper='#f5e9d7',metal='#4b4c4a',white='#eee9df';
const loanKey='mingzhu:momo-library:loan';
const books=[
 {id:'alleys',title:'合肥街巷手记',shelf:[-11.21,-6.84],section:'城市与地方文献',
  passage:'转过路口，卖早点的摊位正收起蒸笼。再走几步，街上的声音绕进了小区，变成孩子们骑车经过花坛的铃响。'},
 {id:'water',title:'湖边观察笔记',shelf:[-6.66,-6.84],section:'自然观察',
  passage:'风从水面推来细纹，到岸边才碎成一圈圈的亮点。蹲下来看看，叶背上还留着昨晚的水珠。'},
 {id:'map',title:'跟着小路回家',shelf:[-2.11,-6.84],section:'儿童绘本',
  passage:'小橙把每个路口画成一个小方块。她给图书馆添了一片叶子，因为上楼时总能看见绿绿的叶子垂下来。'},
];
const spines=['#e7dac3','#b65c47','#7c8b92','#d3ad64','#aabb9a','#597266','#eae9df','#6d5355','#a89976','#536178'];

function inkLotus(g,w,h){
 g.scale(w/580,h/705);g.fillStyle='#e9e6dc';g.fillRect(0,0,580,705);
 for(const [x,y,a,s] of [[160,437,-.3,1.0],[399,487,.29,1.14],[234,566,.46,.84]]){
  g.save();g.translate(x,y);g.rotate(a);g.scale(s,s);
  const shade=g.createRadialGradient(-18,-13,8,0,0,150);shade.addColorStop(0,'#424849');shade.addColorStop(.75,'#707973c2');shade.addColorStop(1,'#70797300');
  g.scale(1,.51);g.fillStyle=shade;g.beginPath();g.arc(0,0,150,0,Math.PI*2);g.fill();g.restore();
 }
 for(const [x,y,s] of [[116,262,.88],[346,224,1.08],[411,351,.65]]){
  g.strokeStyle='#555f5b';g.lineWidth=3;g.beginPath();g.moveTo(x-22,668);g.quadraticCurveTo(x+36,y+230,x,y+21);g.stroke();
  for(let i=0;i<8;i++){
   g.save();g.translate(x,y+23);g.rotate((i-3.5)*.29);g.scale(s,s);
   g.fillStyle=i%2?'#f4dad4':'#d69190';g.globalAlpha=.64;g.beginPath();g.moveTo(0,0);
   g.bezierCurveTo(-17,-14,-18,-47,3,-72);g.bezierCurveTo(19,-56,22,-16,0,0);g.fill();g.restore();
  }
 }
 g.fillStyle='#4c4d45';g.font='34px serif';for(const [i,c] of [...'荷风入墨'].entries())g.fillText(c,468,71+i*40);
 g.fillStyle='#985046';g.fillRect(474,236,30,33);g.fillStyle='#f5d7c7';g.font='18px serif';g.fillText('墨',479,259);
}

export function runyuanStudy(T,materials,entry,seated,chime){
 const v=venueScene(T,materials,entry,'#cad8d7'),k=v.kit(),b=k.box;
 const tile=interiorFinish(T,'porcelain'),wood=interiorFinish(T,'laminate'),concrete=interiorFinish(T,'concrete');
 const textile=interiorFinish(T,'fabric'),ribbed=interiorFinish(T,'ribbedMetal'),light=interiorLight(T),glass=v.glass(0xd3e4e1);
 const volumes=[],lightPool=['#f8eaca','#faf5dc'];
 function block(material,x,y,z,w,h,d,tint){k.finishBox(material,x,y,z,w,h,d,tint);}
 function floor(a,z,X,Z,y,tint='#a6aaa7'){block(tile,(a+X)/2,y-.096,(z+Z)/2,X-a,.192,Z-z,tint);}
 function reserve(x,z,w,d){volumes.push([x-w/2-.21,z-d/2-.20,x+w/2+.21,z+d/2+.20]);}
 function sign(x,y,z,w,h,title,sub='',angle=0){return v.board(k,x,y,z,w,h,title,sub,'悦·书房','#61574a',angle);}
 for(const n of [0,1]){
  const y=n*storey;floor(foyer[0],front,foyer[2],foyer[3],y,'#b7b0a3');
  for(const x of [west,-11.79])b(x,y+1.49,4.43,.11,2.98,5.45,white);
  for(const x of [-18.52,-12.82])b(x,y+1.38,7.08,2.07,2.76,.11,white);
  b(-16.24,y+2.55,7.08,2.55,.43,.11,white);
  block(glass,-16.25,y+1.11,7.08,2.46,2.22,.038,'#d4dfd9');
  sign(-12.96,y+1.76,2.99,1.50,.48,n?'场景导览　继续上楼':'默墨书房 · 场景示意','游戏内沿左侧楼梯',-Math.PI/2);
  const count=9,length=front-rear;
  floor(west,rear-1.27,east,rear+.02,y+half,'#b9b2a5');
  for(const side of [0,1]){
   const x=side?-15.39:-18.11;
   for(let i=0;i<count;i++){
    const z=side?rear+(i+.5)*length/count:front-(i+.5)*length/count;
    const stepY=y+(side+(i+1)/count)*half;
    block(tile,x,stepY-.115,z,2.66,.23,length/count+.016,'#b5aca0');
    block(wood,x,stepY,z+(side?-.224:.224),2.65,.035,.069,edge);
   }
   const railX=split+(side?.105:-.105),lo=y+(side?storey:0),hi=y+half;
   k.rod(railX,lo+.93,front,railX,hi+.93,rear,.068,'#8a6745');
   for(let i=0;i<=17;i++){
    const t=i/17,z=front+(rear-front)*t,h=lo+(hi-lo)*t;
    b(railX,h+.46,z,.028,.91,.036,'#f1f0ea');
   }
  }
 }
 b(west,4.44,-1.25,.115,8.92,6.02,white);b(east,4.44,-1.20,.122,8.92,6.13,white);
 for(const x of [-18.87,-14.65])b(x,4.51,rear-1.21,1.40,9.00,.10,white);
 b(-16.76,1.98,rear-1.21,2.82,3.96,.10,white);b(-16.76,7.52,rear-1.21,2.82,3.08,.10,white);
 block(glass,-16.76,4.97,rear-1.132,2.64,1.98,.040,'#c8dfdb');
 b(-16.76,4.97,rear-1.43,2.86,2.17,.032,'#c3dadb');
 for(let i=0;i<6;i++)b(-18.089+i*.524,4.96,rear-1.086,.035,2.04,.065,'#4d5552');
 k.face(east-.068,3.84,-.71,4.91,5.36,inkLotus,-Math.PI/2,false,448);
 k.face(-16.76,2.29,rear-1.149,2.80,3.32,inkLotus,0,false,320);
 for(let i=0;i<29;i++){
  const x=west+.21+(i%9)*.59,z=rear-.78+(i%7)*.18;
  k.leaves(x,7.61-(i%5)*.106,z,.62+(i%3)*.27,.67+(i%7)*.092,i*1.22);
 }
 for(const x of [-17.48,-15.02])b(x,1.11,7.012,.055,2.22,.06,metal);
 block(wood,-16.25,2.34,7.014,2.63,.20,.09,edge);
 sign(-16.25,2.42,6.93,2.48,.49,'出口 · 北海路');
 b(-16.25,.016,6.46,2.33,.035,.80,'#696353');

 floor(bounds[0],bounds[1],bounds[2],stairwell[1],upper);
 floor(east,stairwell[1],bounds[2],front,upper);
 floor(bounds[0],front,bounds[2],bounds[3],upper);
 for(const x of [-19.63,19.63])block(concrete,x,upper+1.57,.57,.17,3.12,26.94,white);
 block(concrete,0,upper+1.55,-12.87,39.3,3.1,.14,white);
 block(concrete,0,upper+.34,13.99,39.3,.69,.16,'#dbd3c2');
 block(concrete,0,upper+2.75,13.99,39.3,.68,.16,'#dbd3c2');
 block(glass,0,upper+1.55,13.99,39.2,1.94,.034,'#c4dcd9');
 for(let x=-19.5;x<19.65;x+=1.95){b(x,upper+1.58,14,.052,1.93,.075,metal);b(x,upper+.54,14.29,1.92,.08,.29,'#b5ad9f');}
 for(const x of [-17,-13,5.1,9.2,13.1,17]){
  b(x,upper-1.68,19.0,3.74,6.82,1.23,'#b9b5a3');
  for(const dx of [-.90,.90])for(const y of [-.49,1.06])b(x+dx,upper+y,18.37,1.18,.76,.05,'#7c989a');
 }
 block(ribbed,0,upper+3.02,.55,39.32,.16,26.95,'#aaada7');
 for(const x of [-17.7,-12.8,-7.9,-3,1.91,6.9,11.8,16.8]){
  b(x,upper+2.87,.50,.115,.11,26.8,metal);
  for(const z of [-11,-7,-2,3,7.4,11.2]){
   k.cyl(x,upper+2.69,z,.129,.25,.129,metal);
   k.part(materials.round,light,x,upper+2.55,z,.118,.021,.118,lightPool[x>0?1:0]);
  }
 }
 for(const z of [-8.5,-2.1,4.32,10.73])b(0,upper+2.88,z,39.2,.13,.15,metal);
 for(const [x,z] of [[-6.6,-4.8],[9.3,6.36]]){
  const glow=new T.PointLight(0xffead3,17,10,2);glow.position.set(x,upper+2.53,z);v.root.add(glow);
 }
 sign(-12.00,upper+2.50,2.54,2.40,.57,'默墨书房 · 场景示意','借还服务　→　阅览区',-Math.PI/2);
 sign(6.90,upper+2.33,-12.76,3.46,.76,'静音阅览区','城市与自然　·　文学　·　儿童绘本');

 function shelf(x,z,length,index){
  reserve(x,z,.94,length);const y=upper;
  for(const edgeZ of [-length/2,length/2])block(wood,x,y+1.18,z+edgeZ,.95,2.36,.066,oak);
  block(wood,x,y+1.18,z,.065,2.36,length,oak);
  for(let r=0;r<6;r++){
   const base=y+.103+r*.445;block(wood,x,base,z,.94,.062,length,oak);
   if(r===5)break;
   const count=Math.floor(length/.133);
   for(const side of [-1,1])for(let i=0;i<count;i++){
    const n=(index*47+r*13+i*17+(side+1)*19),h=.210+(n%10)*.011,w=.060+(n%8)*.007;
    const zz=z+(i+.52-count*.5)*length/count;
    b(x+side*.288,base+.034+h/2,zz,.252,h,w,spines[n%spines.length]);
    if(n%3)b(x+side*.417,base+.093,zz,.012,.041,w*.72,'#e8dec6');
   }
  }
  sign(x,y+2.23,z+length/2+.044,.86,.24,books[index%3].section);
 }
 for(const [i,x] of [-12.19,-7.64,-3.09,1.46,6.01].entries()){
  shelf(x,-7.16,6.1,i);shelf(x,-.37,4.4,i+3);
 }
 for(const z of [-8.3,-3.6,1.1,5.8])shelf(18.61,z,4.56,3);
 function table(x,z,w,d,height){
  block(wood,x,upper+height,z,w,.065,d,oak);reserve(x,z,w,d);
  for(const dx of [-1,1])for(const dz of [-1,1])b(x+dx*(w/2-.084),upper+height/2,z+dz*(d/2-.076),.077,height,.081,edge);
 }
 function seat(x,z,dir,low){
  const h=low?.34:.44;
  block(wood,x,upper+h,z,.49,.063,.47,oak);
  if(dir)b(x,upper+h+.235,z+dir*.21,.48,.44,.06,oak);
  else b(x-.22,upper+h+.235,z,.06,.44,.48,oak);
  for(const dx of [-.19,.19])for(const dz of [-.17,.17])b(x+dx,upper+h/2,z+dz,.053,h,.053,edge);
  reserve(x,z,.49,.47);
 }
 for(const z of [-5.48,.09,5.66]){
  table(11.01,z,3.38,1.38,.757);
  for(const side of [-1,1])for(const dx of [-1.07,0,1.07])seat(11.01+dx,z+side*1.01,side,false);
  for(const dx of [-1.03,0,1.03]){
   b(11.01+dx,upper+.812,z-.08,.255,.032,.189,paper);
   b(11.01+dx,upper+.793,z+.005,.268,.024,.235,spines[(z===.09?4:2)+Math.round(dx)+1]);
  }
  b(11.0,upper+.798,z+.23,2.24,.038,.106,metal);
 }
 seat(...chair,0,false);
 block(textile,11.64,upper+.015,10.19,9.15,.027,4.70,'#687c68');
 table(11.56,10.50,2.68,1.30,.572);
 for(const [i,x] of [10.86,12.26].entries()){
  seat(x,11.55,1,true);
  b(x,upper+.626,10.79,.479,.035,.341,spines[3+i*3],i*.21-.11);
  for(const s of [-1,1]){
   b(x+s*.106,upper+.653,10.79,.214,.027,.309,paper,i*.21-.11,0,s*.10);
   for(let line=0;line<4;line++)b(x+s*.103,upper+.665,10.838+line*.025,.149,.004,.007,spines[i+2]);
  }
  b(x-.107,upper+.669,10.723,.119,.006,.076,spines[4+i*3]);
 }
 for(const [i,x] of [13.46,13.88,14.3].entries()){
  b(x,upper+.29,12.03,.39,.56,.38,spines[i+2]);reserve(x,12.03,.39,.38);
  b(x,upper+.609,12.03,.355,.086,.335,spines[6+i]);
 }
 sign(12.07,upper+2.41,13.85,3.69,.72,'亲子绘本角','周末故事会　·　用后归架',Math.PI);
 table(...counter,3.85,1.07,1.003);
 for(let i=0;i<4;i++)b(-8.60+i*.13,upper+1.074,11.68,.237,.043,.309,spines[i]);
 b(-10.74,upper+1.18,11.39,.51,.29,.055,'#36504c');
 b(-10.74,upper+1.18,11.356,.425,.215,.019,'#a1baad');
 sign(-9.86,upper+1.36,11.1,1.41,.46,'借阅 · 还书');
 table(-9.70,6.50,2.59,1.19,.78);
 for(let i=0;i<10;i++)b(-10.67+i*.21,upper+.839,6.47,.188,.077+(i%4)*.018,.29,spines[i]);
 sign(-9.70,upper+1.09,6.15,.96,.32,'本周推荐');
 v.finish();

 function floorAt(x,z,y){
  if(x>=west+.16&&x<=east-.16&&z<=front&&z>=stairwell[1]+.16){
   if(z>rear+.035&&Math.abs(x-split)<.14)return null;
   const t=clamp01((front-z)/(front-rear)),offset=(x<split?t:2-t)*half;
   const level=Math.round((y-offset)/storey);return level>=0&&level<2?level*storey+offset:null;
  }
  if(y>upper-.31&&inRect(x,z,bounds,.23)&&!inRect(x,z,stairwell)&&!volumes.some(zone=>inRect(x,z,zone)))return upper;
  if(inRect(x,z,[foyer[0],front-.15,foyer[2],foyer[3]],.15)&&y<upper-.31){const n=Math.round(y/storey);return n<2?n*storey:null;}
  return null;
 }
 const walker=venueWalker(v,[door[0],5.92,Math.PI,0,-.016],floorAt),p=walker.p;
 function resident(name,style,child=false,role){const who=actor({seated},v.root,style,child,role);who.group.name=name;return who;}
 const librarian=resident('整理借阅册的馆员','checkout'),visitor=resident('挑书的读者',2),adult=resident('陪读的家长',0),child=resident('正在看绘本的孩子',1,true),reader=resident('长桌读者',2,false,'senior');
 const route=[[0,-14.66,3.16],[4,-11.16,3.16],[9,-11.16,-6.9],[14,-11.16,-6.9,-Math.PI/2,'选书'],[21,-11.16,-6.9],
  [26,-11.16,3.16],[31,-14.66,3.16],[36,-14.66,3.16]];
 let time=0,held=null,borrowed=null;
 try{borrowed=books.find(book=>book.id===localStorage.getItem(loanKey))??null;}catch{}
 function loan(book){borrowed=book;try{if(book)localStorage.setItem(loanKey,book.id);else localStorage.removeItem(loanKey);}catch{}}
 const level=()=>Math.round(p.y/storey)+1;
 const near=([x,z],r)=>Math.hypot(p.x-x,p.z-z)<r;
 function target(){
  if(p.y<.19&&near(door,1.37))return {key:'exit',label:'走出默墨书房'};
  if(p.y<upper-.09)return null;
  if(p.seated)return {key:'stand',label:'离开阅览座位'};
  if(near(checkout,1.05))return borrowed?{key:'return',label:'归还《'+borrowed.title+'》'}:held?{key:'borrow',label:'登记借阅'}:{key:'desk',label:'查看借阅说明'};
  const book=books.find(book=>near(book.shelf,.85));if(book)return {key:'book',book,label:'翻看《'+book.title+'》'};
  if(near(chair,.89))return {key:'read',label:'在长桌坐下阅读'};
  return null;
 }
 function use(toast){
  const action=target();if(!action)return true;
  switch(action.key){
   case 'exit':return false;
   case 'book':held=action.book;toast?.(held.title,held.passage);break;
   case 'desk':toast?.('借阅服务','从书架选一本书，来服务台登记。每次借一本。');break;
   case 'borrow':loan(held);held=null;chime?.();toast?.('借阅已登记','《'+borrowed.title+'》已记入游戏借阅记录。');break;
   case 'return':{const title=borrowed.title;loan(null);chime?.();toast?.('已还书','《'+title+'》已归还。');break;}
   case 'read':{const book=held??borrowed;walker.place(...chair,Math.PI/2,-.22,upper,true);toast?.(book?.title??'长桌阅览',book?.passage??'窗边有空位，可以先到书架选一本。');break;}
   case 'stand':walker.place(chair[0]-.64,chair[1],-Math.PI/2,0,upper);break;
  }
  return true;
 }
 function frame(renderer,aspect,keys,dt){
  walker.step(keys,dt);time+=dt;
  if(p.y>upper-storey){
   walk(librarian,time,-9.90,upper,12.52,Math.PI);librarian.rig.forearmR.rotation.x=-1.3+.27*Math.sin(time*1.85);
   const q=visitAt(route,time%36);walk(visitor,time,q.x,upper,q.z,q.yaw,q.moving?1:0);visitor.group.userData.activity=q.activity??'走动';
   if(q.activity)visitor.rig.forearmR.rotation.x=-1.38;
   for(const [who,x,z,h] of [[adult,10.83,11.65,.539],[child,12.24,11.62,.45],[reader,11.00,.09-1.01,.526]]){
    const toward=z<1?0:Math.PI;seatActor(who,time,x,z,toward,upper+h-.878*who.stride);
    who.rig.head.rotation.x=.24+.05*Math.sin(time*.93+x);who.rig.forearmL.rotation.x=-1.03;
    who.rig.forearmR.rotation.x=-1.24+.15*Math.sin(time*1.37+x);
   }
  }
  walker.look(renderer,aspect,dt);
 }
 const visit={...entry,get name(){return '默墨书房 · 游戏'+(p.y>upper-.09?'阅览区':'楼梯间');}};
 return {visit,scene:v.scene,frame,use,get prompt(){return target()?.label??'';},get position(){return walker.position;},
  get location(){return {floor:level(),elevation:p.y,selected:held?.id,loan:borrowed?.id,seated:p.seated};},
  drawMap(g){venueMap(g,p,p.y>upper-.09?[[-19.5,-12.8,19.5,14,'#7a7464',''],[-13,-10,6,2,'#917960','书架'],
   [8,-8,16,7,'#526e63','阅览'],[8,8,16,13,'#7c8b6b','亲子'],[-12,10,-7,13,'#566964','借还'],[west,rear-1.1,east,front,'#485d58','楼梯']]:
    [[...foyer,'#958672','入口'],[...stairwell,'#6c8780','上楼']],bounds,visit.name,p.y>upper-.09?[[...checkout,'#efc982']]:[]);},
  orbit:walker.orbit,dispose:v.dispose};
}
