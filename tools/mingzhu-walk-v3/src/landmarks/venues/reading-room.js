import {actor,seatActor,visitAt,walk} from '../../gameplay/daily-life.js';
import {interiorContact,interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {inRect,venueMap,venueScene,venueWalker} from './venue-walk.js';

const pi=Math.PI;
const metal='#454c50';
const spines=['#a05043','#91955d','#d2b77b','#577789','#dfd6c4','#715c4b','#496a5a','#a9969b'];
const libraries={
  'visit-nanyanLibrary':{
    name:'悦·书房',wood:'#a8866b',accent:'#2e535b',floor:'oakFloor',tone:'#d9c9b3',
    width:11.6,depth:15.2,height:4.15,shelf:-6.15,
    zones:['文学馆','阅童馆','绘本馆'],
    service:'图书借还',secondary:'亲子共读 · 绘本馆',
    books:[
      ['湖边的故事','I · 文学馆','清晨的湖畔，跑步的人从柳树下经过。','坐一会儿，听风把水面吹出细纹。'],
      ['南艳湖观鸟手记','Q · 自然角','黄昏时，白鹭沿浅滩寻找小鱼。','隔一段距离看鸟，留出它们停歇的空间。'],
      ['一片叶子的旅行','绘本 · 亲子阅读','一片小叶落到水上，沿着风慢慢漂。','它越过岸边的芦苇，等下一阵风来。'],
    ],
  },
  'visit-qingyuanWendiange':{
    name:'文典阁',wood:'#c1a57f',accent:'#694841',floor:'terrazzo',tone:'#c6c4b9',
    width:12.6,depth:16.2,height:5.48,shelf:-6.8,
    zones:['A 区展陈','B 区阅览','C 区报告厅'],
    service:'总服务台 · 还书',secondary:'B 区 · 开架阅览',
    books:[
      ['江淮书院小记','G · 教育与文化','书院讲学，也收藏典籍。','读书、校勘和刻印，让书从一个地方传到另一个地方。'],
      ['徽州文书选读','K · 地方文献','契约和账簿留下了村落生活的细节。','读旧文书时，可以先从时间、地点和人物查起。'],
      ['给自习者的笔记','Z · 读书方法','把检索词分成主题、作者和年代。','找到馆藏记录后，再按索书号定位书架。'],
    ],
  },
  'visit-campusLibrary':{
    name:'翡翠湖校区图书馆',wood:'#a49783',accent:'#375764',floor:'platformGranite',tone:'#c0c4bd',
    width:13.2,depth:16.6,height:6.86,shelf:-7.2,
    zones:['阅览区','工程书架','电子阅览'],
    service:'自助借还',secondary:'馆藏检索 · 自助打印',
    books:[
      ['看懂一座桥','U · 交通工程','桥面上的荷载，经由支座传到桥墩。','在湖边观察一座桥，可以先找它的跨和支承。'],
      ['材料与日常','TB · 工程技术','同一块金属，表面加工会改变它的光泽。','观察栏杆、车门和桌腿，就能看到不同的表面处理。'],
      ['城市步行记录','TU · 城乡规划','量一段过街距离，留意等候区是否有树荫。','街道的宽度、路缘和人行入口会影响步行路线。'],
    ],
  },
};

function titleBoard(v,k,x,y,z,width,height,title,sub,tone,rotation=0){
  v.board(k,x,y,z,width,height,title,sub,'阅览服务',tone,rotation);
}

function windows(v,k,style){
  const {T}=v,{width:w,depth:d,height:h}=style;
  const glass=v.material({color:0xb7d9df,roughness:.22,opacity:.15,transparent:true,depthWrite:false});
  const sky=v.material({color:0xbdd1d5,toneMapped:false},true);
  k.box(w,.26,0,.27,.52,d*2,'#c3c5bd');
  k.box(w,h-.40,0,.31,.80,d*2,'#e4e4d9');
  k.finishBox(interiorFinish(T,'steel'),w,1.24,0,.17,.066,d*2,'#556065');
  for(let z=-d;z<=d;z+=d/4)k.box(w,1.92,z,.21,3.15,.087,metal);
  k.plant(glass,w+.07,1.92,0,d*2,2.86,1,'#eefcff',-pi/2);
  k.plant(sky,w+5.7,3.8,0,d*3,11,1,'#ffffff',-pi/2);
  k.box(w+3.0,-.09,0,6.2,.18,d*2,'#818d75');
  for(let j=0;j<9;j++){
    const z=-d+2.1+j*d*.222,x=w+3.0+.56*Math.cos(j*3.9);
    k.rod(x,0,z,x+.12,3.44,z+.16,.14,'#6d6555');
    for(let i=0;i<3;i++)k.leaves(x+i*.18,2.4+i*.69,z+i*.15,1.81,2.82,i*.9+j);
  }
}

function shell(v,k,style,lake,engineering){
  const {T}=v,{width:w,depth:d,height:h}=style,plaster=interiorFinish(T,'limePlaster');
  const ceiling=interiorFinish(T,'acoustic'),light=interiorLight(T);
  k.finishBox(interiorFinish(T,style.floor),0,-.112,0,w*2,.225,d*2,style.tone);
  k.finishBox(plaster,-w,h/2,0,.26,h,d*2,'#e9e7dc');
  k.finishBox(plaster,0,h/2,-d,w*2,h,.26,'#e7e3d7');
  for(const side of [-1,1]){
    k.finishBox(plaster,side*(w+1.5)/2,h/2,d,w-1.5,h,.26,'#e2e2da');
    k.box(side*1.51,1.36,d-.14,.126,2.74,.23,metal);
  }
  k.box(0,(h+2.73)/2,d,3.02,h-2.73,.26,'#e5e6dc');
  k.finishBox(interiorFinish(T,'ribbedMetal'),0,.013,d-.18,2.95,.015,.36,'#a1a9a5');
  k.box(0,.006,d-1,3.05,.017,1.45,'#52636a');
  k.finishBox(ceiling,0,h+.03,0,w*2,.18,d*2,'#dfded6');
  windows(v,k,style);
  titleBoard(v,k,0,2.94,d-.168,2.40,.44,'出口','返回室外','#386857',pi);
  for(const z of [-11,-5.4,.2,5.8,11.4]){
    if(lake){
      k.box(0,h-.24,z,w*1.82,.049,.054,metal);
      for(const x of [-8.6,-4.3,.4,4.6,8.6]){
        k.cyl(x,h-.39,z,.094,.26,.094,metal,0,x>0?.27:-.3);
        k.part(v.materials.round,light,x,h-.524,z,.073,.011,.073,'#fff1ca');
      }
    }else for(const x of [-7.4,0,7.4]){
      const y=engineering&&x===0?h-.24:engineering?3.72:h-.16;
      k.box(x,y+.048,z,4.46,.108,.365,'#d1d4ce');
      k.finishBox(light,x,y-.014,z,4.13,.018,.294,'#fff4d5');
    }
    for(const x of [-w+.64,w-.65])if(!lake)k.finishBox(plaster,x,h/2,z,.51,h,.53,'#dfddd3');
  }
  if(engineering){
    // The curved upper rim is visible from the public lobby.
    for(let i=-15;i<=15;i++){
      const a=i*.097,x=10.6*Math.sin(a),z=1.64-5.87*Math.cos(a);
      const yaw=-Math.atan2(5.87*Math.sin(a),10.6*Math.cos(a));
      k.finishBox(ceiling,x,3.96,z,1.15,.31,1.93,'#dedfd8',yaw);
      k.finishBox(interiorFinish(T,'steel'),x,4.49,z,1.14,.92,.14,'#939d9d',yaw);
      k.box(x,5.00,z,.99,.066,.12,'#627174',yaw);
      k.box(x,5.22,z+.37,.045,.45,.06,'#768287',yaw);
    }
  }
}

function cabinet(v,k,style,x,z,w,h,index){
  const wood=interiorFinish(v.T,'laminate'),clad=interiorFinish(v.T,'powderCoat');
  const rows=h<1.45?2:4;
  k.finishBox(wood,x,h/2,z-.25,w,h,.096,style.wood);
  for(const side of [-1,1])k.finishBox(wood,x+w*.485*side,h/2,z,.11,h,.58,style.wood);
  for(let row=0;row<=rows;row++){
    const y=.135+row*(h-.17)/rows;
    k.finishBox(wood,x,y,z,w,.073,.57,style.wood);
    if(row===rows)break;
    let at=x-w/2+.15;
    for(let j=0;j<38&&at<x+w/2-.23;j++){
      const code=(j*11+row*13+index*17)%37,wide=.053+.008*(code%21),height=(h-.17)/rows*(.53+.020*(code%17));
      const depth=.19+.01*(code%8),mid=at+wide/2,yaw=(code%7===0?.11:0);
      if(j%9===7){at+=.16;continue;}
      k.box(mid,y+.038+height/2,z+.045,wide,height,depth,spines[code%spines.length],yaw);
      k.box(mid,y+.069,z+.048+depth*.509,wide*.83,.024,.003,'#e1dccc',yaw);
      at+=wide+.014;
    }
  }
  k.finishBox(clad,x,h+.15,z+.16,w*.78,.245,.091,style.accent);
  titleBoard(v,k,x,h+.15,z+.213,w*.75,.22,style.books[index][1],'',style.accent);
  k.solid(x,z,w/2,.31);
}

function table(v,k,style,x,z,w,d,height){
  const wood=interiorFinish(v.T,'laminate');
  k.finishBox(wood,x,height,z,w,.074,d,style.wood);
  for(const u of [-1,1])for(const a of [-1,1])k.box(x+u*(w/2-.13),height*.48,z+a*(d/2-.11),.075,height*.96,.075,metal);
  k.plant(interiorContact(v.T),x,.006,z,w+.63,d+.61,1,'#fff',0,-pi/2);
  k.solid(x,z,w/2,d/2);
}

function chair(v,k,x,z,height,color){
  const quilt=interiorFinish(v.T,'seatWeave');
  k.finishBox(quilt,x,height,z,.54,.087,.50,color);
  k.finishBox(quilt,x,height+.22,z+.21,.53,.386,.105,color);
  for(const u of [-.21,.21])for(const a of [-.18,.18])k.box(x+u,height*.44,z+a,.05,height*.9,.051,metal);
  k.solid(x,z,.265,.27);
}

function desk(v,k,style,x,z,device,caption,sub){
  const {T}=v,wood=interiorFinish(T,'laminate'),metallic=interiorFinish(T,'powderCoat');
  const w=device?.84:3.64;
  k.finishBox(wood,x,.49,z,w,.98,.92,device?'#dbded9':style.wood);
  k.finishBox(interiorFinish(T,'quartz'),x,1.033,z,w+.08,.085,1.00,'#dedbd3');
  k.finishBox(metallic,x,1.36,z-.28,device?.57:.86,.45,.111,metal,0,-.19);
  v.board(k,x,1.383,z-.205,device?.52:.79,.36,caption,sub,'',style.accent);
  k.box(x,1.083,z+.15,.385,.048,.293,'#445153');
  k.solid(x,z,w/2,.53);
  k.plant(interiorContact(T),x,.007,z,w+.44,1.31,1,'#fff',0,-pi/2);
}

// Keep punctuation with the preceding character when using the compact spread.
function readingLines(text){
  const chars=Array.from(text),lines=[];
  while(chars.length){
    let count=Math.min(4,chars.length);
    if(count>1&&(chars[count]==='，'||chars[count]==='。'))count--;
    lines.push(chars.splice(0,count).join(''));
  }
  return lines;
}
function openBook(v){
  const {T}=v,canvas=document.createElement('canvas');canvas.width=512;canvas.height=352;
  const context=canvas.getContext('2d'),texture=v.texture(canvas);
  const model=v.mesh(v.root,v.materials.panel,v.material({map:texture,roughness:.90,side:T.DoubleSide}),'阅览桌 · 展开的图书');
  model.position.set(5.72,.81,.25);model.rotation.x=-pi/2;model.scale.set(.71,.50,1);model.visible=false;
  return {model,paint(book,page,portrait=false){
    context.fillStyle='#665650';context.fillRect(0,0,512,352);
    context.fillStyle='#f2ead8';context.fillRect(8,6,496,336);
    const crease=context.createLinearGradient(228,0,286,0);
    crease.addColorStop(0,'#f2ead8');crease.addColorStop(.49,'#b8ad91');crease.addColorStop(1,'#f2ead8');
    context.fillStyle=crease;context.fillRect(227,6,59,336);
    if(portrait){
      const title=Array.from(book[0]),half=Math.ceil(title.length/2),split=book[1].indexOf(' · ')+3;
      context.fillStyle='#3a4a4c';context.font='bold 46px sans-serif';
      context.fillText(title.slice(0,half).join(''),26,102,198);
      context.fillText(title.slice(half).join(''),26,158,198);
      context.font='36px sans-serif';
      context.fillText(book[1].slice(0,split),26,226,192);
      context.fillText(book[1].slice(split),26,270,192);
      context.fillStyle='#bda985';context.fillRect(26,190,170,2);
      context.fillStyle='#46463e';context.font='48px sans-serif';
      readingLines(book[2+page]).forEach((line,i)=>context.fillText(line,294,80+54*i,196));
      context.font='26px sans-serif';context.fillText(String(page+1),454,331);
      texture.needsUpdate=true;
      return;
    }
    context.fillStyle='#3a4a4c';context.font='bold 25px sans-serif';context.fillText(book[0],26,66,198);
    context.font='20px sans-serif';context.fillText(book[1],26,108,192);
    context.fillStyle='#bda985';context.fillRect(26,131,170,2);
    context.fillStyle='#46463e';context.font='19px sans-serif';
    const passage=book[2+page];
    for(let i=0;i<passage.length;i+=10)context.fillText(passage.slice(i,i+10),294,98+3.4*i,185);
    context.fillText(String(page+1),454,313);texture.needsUpdate=true;
  }};
}

export function readingRoom(T,materials,entry,makePerson,audio){
  const style=libraries[entry.key],lake=entry.key==='visit-nanyanLibrary',engineering=entry.key==='visit-campusLibrary';
  const {width:w,depth:d,shelf,accent}=style,bounds=[-w,-d,w,d],blocks=[];
  const v=venueScene(T,materials,entry,0xbccbc9),k=v.kit(v.root,(...box)=>blocks.push(box));
  v.sky.intensity=2.02;v.key.position.set(w,10,5);v.key.intensity=1.66;
  shell(v,k,style,lake,engineering);
  titleBoard(v,k,0,3.21,-d+.16,7.2,.66,style.name,style.secondary,accent);
  titleBoard(v,k,-4.62,3.12,1.94,2.94,.42,style.zones[0],'沿左侧过道',accent);
  titleBoard(v,k,4.62,3.12,1.94,2.94,.42,style.zones[1],style.zones[2],accent);
  titleBoard(v,k,-6.28,2.29,7.84,3.35,.45,style.service,'问询 · 图书整理',accent);
  desk(v,k,style,-6.28,7.76,false,'读者服务','阅览与还书');
  desk(v,k,style,4.68,8.64,true,'馆藏索引','索书号 · 分区');
  const printer=engineering?{x:7.51,z:8.64}:null;
  if(printer)desk(v,k,style,printer.x,printer.z,true,'自助打印','提交任务 · 取纸');
  else if(!lake)for(let i=0;i<12;i++){
    const x=7.1+i%4*.42,y=.34+Math.floor(i/4)*.55;
    k.finishBox(interiorFinish(T,'powderCoat'),x,y,11,.40,.51,.55,'#b5bab3');
    k.box(x+.13,y,11.292,.028,.099,.035,metal);
    if(i<4)k.solid(x,11,.20,.29);
  }
  const shelves=[-2.55,-6.65,-10.89].map((z,i)=>{
    const x=lake&&i===2?6.3:shelf;
    cabinet(v,k,style,x,z,lake?4.45:4.92,lake&&i===2?1.34:2.48,i);
    if(!lake)cabinet(v,k,style,-x,z,4.42,2.22,i);
    return {x,z:z+.95,book:i};
  });
  table(v,k,style,6.60,-.04,3.78,1.12,.764);
  table(v,k,style,7.54,4.46,3.73,1.13,.764);
  for(const [x,z] of [[5.72,1.04],[7.29,1.04],[6.77,5.56],[8.30,5.56]]){
    chair(v,k,x,z,.454,lake?'#8a9b7f':engineering?'#5b797d':'#b47455');
    if(x!==5.72)k.box(x,.818,z-1.09,.36,.039,.26,spines[Math.round(x*7)%spines.length],.11);
    k.cyl(x+.43,.858,z-1.11,.082,.104,.082,'#b4c0b4');
  }
  if(lake){
    k.plant(v.material({color:0x87988c,roughness:.98}),7,.006,-6.47,6.7,3.8,1,'#fff',0,-pi/2);
    table(v,k,style,6.9,-6.48,2.36,.96,.548);
    chair(v,k,6.2,-5.52,.303,'#ddac70');chair(v,k,7.6,-5.52,.303,'#77a096');
    titleBoard(v,k,6.42,2.11,-10.55,4.31,.48,'绘本馆','阅童馆 · 亲子共读','#466e62');
  }
  for(const [i,x,z] of [[0,-w+1.03,11],[1,w-1.11,10.9],[2,w-1.1,-3.42]]){
    k.planter(x,z,1.07,.72,i+32);
    k.box(x,.288,z,.136,.109,.39,'#555b56');
  }
  v.finish();
  const clear=(x,z)=>inRect(x,z,bounds,.40)&&!blocks.some(([X,Z,w,h])=>Math.abs(x-X)<w+.27&&Math.abs(z-Z)<h+.27);
  const walkable=venueWalker(v,[0,d-1.17,pi,0,.015],(x,z)=>clear(x,z)?0:null),p=walkable.p;
  const pages=openBook(v);
  const readingPointer=lake?globalThis.matchMedia?.('(pointer: coarse)'):null;
  let portraitReading=false;
  const deskReader=actor({seated:makePerson},v.root,2),otherReader=actor({seated:makePerson},v.root,3,lake);
  const attendant=actor({seated:makePerson},v.root,1,false,'staff'),visitor=actor({seated:makePerson},v.root,0);
  deskReader.group.name='长桌 · 阅览者';otherReader.group.name=lake?'绘本馆 · 小读者':'窗边 · 自习者';
  attendant.group.name='读者服务台 · 管理员';visitor.group.name='书架 · 进出读者';
  if(lake)otherReader.group.scale.setScalar(.81);
  const route=[[0,1.12,d-.66],[6,1.12,2.5],[9,1.12,-1.6],[14,shelf,-1.6,pi,'挑书'],
    [19,shelf,-1.6],[24,1.12,-1.6],[29,1.12,7.2],[34,1.12,d-.66]];
  const exit={x:0,z:d-1.04},info={x:4.68,z:9.67},counter={x:-6.28,z:8.93},seat={x:5.00,z:1.27};
  const zones=[[-w,-d,0,3.2,'#4e6761',style.zones[0]],[0,-d,w,3.2,'#596a75',style.zones[1]],
    [-w,3.2,0,d,'#5e6a61','服务台'],[0,3.2,w,d,'#546369','馆藏索引']];
  const isNear=(spot,r)=>Math.hypot(p.x-spot.x,p.z-spot.z)<r;
  const printFront=printer&&{x:printer.x,z:printer.z+1.03};
  const atPrinter=()=>printFront&&p.z>printer.z&&isNear(printFront,1.05);
  let book=null,leaf=0,match=0,clock=0,slip=null;
  const slipText=i=>'《'+style.books[i][0]+'》 · '+style.books[i][1]+' · 从入口数左侧第'+(i+1)+'排书架';
  const atExit=()=>Math.abs(p.x)<1.7&&p.z>d-2.13;
  const shelfAt=()=>shelves.find(s=>isNear(s,1.32));
  function leaveSeat(){pages.model.visible=false;walkable.place(seat.x,seat.z,pi);}
  return {
    visit:entry,soundRoom:'museum',clear,
    frame(renderer,aspect,keys,dt){
      clock+=dt;
      if(p.seated&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown'].some(key=>keys.has(key)))leaveSeat();
      else walkable.step(keys,dt);
      const portrait=readingPointer?.matches===true&&aspect<1;
      if(portrait!==portraitReading){
        portraitReading=portrait;
        if(p.seated&&book&&pages.model.visible)pages.paint(book,leaf,portraitReading);
      }
      const target=visitAt(route,(clock+9)%34);
      walk(visitor,clock,target.x,0,target.z,target.yaw,target.moving?.49:0);
      if(target.activity){visitor.rig.head.rotation.x=.19;visitor.rig.forearmR.rotation.x=-.81;}
      seatActor(deskReader,clock,7.29,1.04,pi);
      seatActor(otherReader,clock,lake?6.2:8.30,lake?-5.52:5.56,pi,lake?-.24:undefined);
      for(const [i,reader] of [deskReader,otherReader].entries()){
        reader.rig.head.rotation.x=.38+.047*Math.sin(clock*.9+i);
        reader.rig.forearmL.rotation.x=-.94-.14*Math.sin(clock*1.25+i);
      }
      walk(attendant,clock,-6.28,0,6.93,0);
      attendant.rig.forearmR.rotation.x=-.62+.24*Math.sin(clock*1.9);
      if(portraitReading&&p.seated&&book&&pages.model.visible){
        const data=v.camera.userData,had=Object.hasOwn(data,'portraitReadingEye'),old=data.portraitReadingEye;
        data.portraitReadingEye=true;
        try{walkable.look(renderer,aspect,dt);}
        finally{if(had)data.portraitReadingEye=old;else delete data.portraitReadingEye;}
      }else walkable.look(renderer,aspect,dt);
    },
    use(toast){
      if(p.seated){
        if(book&&leaf===0){leaf=1;pages.paint(book,leaf,portraitReading);toast(book[0],book[3]);}
        else leaveSeat();
        return true;
      }
      if(atExit())return false;
      const shelf=shelfAt();
      if(shelf){
        const title=style.books[shelf.book];
        if(book===title){book=null;toast('已放回书架',title[0]);}
        else if(book)toast('请先归还手中的书',book[0]);
        else{
          book=title;
          if(slip===shelf.book)slip=null;
          toast('取阅《'+book[0]+'》','到长桌坐下翻阅。');
        }
      }else if(isNear(info,1.35)){
        const title=style.books[match++%style.books.length];toast(title[0],title[1]+' · 对应书架可取阅。');
      }else if(isNear(counter,1.52)){
        if(book){toast('已还书',book[0]);book=null;audio.playGateScan?.();}
        else toast(style.service,style.secondary);
      }else if(atPrinter()){
        if(!match)toast('先查阅馆藏','在旁边的馆藏索引按 F 查询，再回来领取游戏索书条。');
        else{
          const index=(match-1)%style.books.length;
          if(book===style.books[index]){
            slip=null;
            toast('这本书已取阅','可以到阅览长桌坐下翻阅。');
          }else{
            slip=index;
            toast('已领取游戏索书条',slipText(slip));
          }
        }
      }else if(isNear(seat,1.04)){
        walkable.place(5.72,1.04,pi,book?-.47:0,0,true);leaf=0;
        pages.model.visible=!!book;
        if(book){pages.paint(book,0,portraitReading);toast(book[0],book[2]);}
      }
      return true;
    },
    drawMap(g){venueMap(g,p,zones,bounds,style.name,[[exit.x,exit.z,'#f2ce89'],[info.x,info.z,'#b5d6b3'],[seat.x,seat.z,'#b5d6b3']]);},
    orbit:walkable.orbit,dispose:v.dispose,
    get position(){return walkable.position;},
    get exits(){return {exit,info};},
    get detail(){
      if(p.seated)return book?'F 翻页或合书 · W 起身':'F 起身';
      if(book)return '取阅中 · '+book[0];
      return slip===null?'沿导视前往书架与阅览长桌。':'找书 · '+slipText(slip);
    },
    get prompt(){
      if(p.seated)return book&&leaf===0?'翻到下一页':'起身';
      if(atExit())return '出门';
      const shelf=shelfAt();
      if(shelf)return book===style.books[shelf.book]?'图书放回本架':book?'查看书架':'取阅《'+style.books[shelf.book][0]+'》';
      if(isNear(info,1.35))return '查阅馆藏';
      if(isNear(counter,1.52))return book?'归还图书':style.service;
      if(atPrinter())return '领取游戏索书条';
      return isNear(seat,1.04)?'在长桌入座':'';
    }
  };
}
