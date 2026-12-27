import {roll,precinct} from '../world/district-mods.js';
import {prop} from '../world/city-props.js';

const ink='#293944',shell='#ebe8dd',silver='#8c9ba1',amber='#e4af55',leaf='#68b6aa';
const hues=[leaf,'#bd6151','#345579','#d8ac67','#f1e5cd'];
export function fashionRack(k,u,Z,paint){
 const {box:B,cyl:C,rod:R}=k;
 for(const h of [-1,1])C(u+h*1.14,.87,Z,.052,1.74,.052,silver);
 R(u-1.18,1.68,Z,u+1.18,1.68,Z,.057,silver);
 for(let i=-2;i<=2;i++){
  const X=u+i*.415;B(X,1.076,Z,.34,.81,.51,paint(i+2));B(X,1.4,Z,.37,.24,.71,paint(i+2));
 }
}
// A module owns its collision, prompt and moving pieces. Keep the side of
// the aisle free, even on the narrowest footprint and on mirrored floors.
export function facilityPart(ctx,a,info){
 const {v,k,block,spot}=ctx,{box:B,ball:O,cyl:C,rod:R}=k;
 const {type,x,z,side:s,width:w,depth:d}=a,{color:t,wood,extra:e}=info;
 const pi=Math.PI,wall=x+s*(w*.5-.16),u=x+.19*s;
 const variant=roll(info.id,'equipment/'+type,4);
 const paint=j=>hues[(j+(e??0)+variant)%5];
 const title=(label,sub)=>{
  const strip=variant===1||variant===3;
  if(strip)B(wall+s*.059,2.23,z,.083,.91,2.46,variant===3?wood:ink);
  if(variant===2||variant===3){
   for(const dir of [-1,1])B(wall-s*.086,2.23,z+dir*1.136,.087,.696,.079,leaf);
   B(wall-s*.065,2.694,z,.174,.054,2.25,'#fff4cc');
  }
  v.board(k,wall,2.23,z,strip?2.28:1.96,.72,label,sub,info.program.label,t,-s*pi/2);
 };
 const use=(label,fn,off=0)=>spot(u-s*.98,z+off,label,fn,1.39);
 const note=(name,text)=>use(name,toast=>toast(info.name,text));
 const foot=(X,Z,W,D)=>{
  block(X,Z,W,D);ctx.shadow?.(X,Z,W+.31,D+.31);
 };
 const table=(X,Z,W,D,h=.8,c=wood)=>{
  B(X,h-.046,Z,W,.092,D,c);
  for(const i of [-1,1])for(const j of [-1,1])B(X+i*(W/2-.08),h*.49,Z+j*(D/2-.08),.063,h*.96,.063,ink);
  foot(X,Z,W,D);
 };
 const chair=(X,Z,yaw)=>{
  prop(k,'dining_chair_02',X,0,Z,.57,.89,.54,yaw);foot(X,Z,.56,.54);
 };
 const display=(X,Y,Z,c=t)=>{
  B(X,Y,Z,.94,.59,.081,ink);B(X,Y,Z+.047,.859,.51,.024,c);
  B(X,Y-.38,Z,.072,.24,.07,silver);B(X,Y-.48,Z,.39,.035,.17,ink);
  for(let i=0;i<5;i++)B(X-.36+.126*i,Y-.16+.036*i,Z+.065,.068,.095+.072*i,.019,i%2?shell:amber);
 };
 function moving(X,Y,Z,W,H,D,c,fn){
  if(!ctx.motion){B(X,Y,Z,W,H,D,c);return;}
  const o=v.mesh(v.root,v.materials.unit,v.material({color:c}),type);
  o.position.set(X,Y,Z);o.scale.set(W,H,D);ctx.motion(time=>fn(o,time));
 }
 const cabinet=(X,Z,rows,cols,books=false)=>{
  const len=2.65;
  B(X,1.19,Z,len,2.38,.45,wood);foot(X,Z,len,.47);
  for(let j=0;j<rows;j++){
   const y=.16+j*2.18/rows;
   B(X,y,Z+.24,len,.058,.27,silver);
   for(let i=0;i<cols;i++){
    const ax=X+((i+.5)/cols-.5)*(len-.11),h=(books?.24:.21)+.04*((i*7+j+e)%4);
    B(ax,y+h/2+.03,Z+.266,2.28/cols,h,.17,paint(i+j));
    B(ax,y+h*.65,Z+.355,1.83/cols,.051,.017,shell);
   }
  }
 };
 switch(type){
  case 'ticket':{
   title('自助挂号','登记 • 领取号码');
   for(const j of [-1,1]){
    const Z=z+j*.77;
    B(u,.83,Z,.64,1.66,.89,shell);B(u-s*.33,1.25,Z,.045,.67,.75,t);
    for(let i=0;i<3;i++)B(u-s*.36,1.43-.16*i,Z,.023,.063,.49,i?leaf:shell);
    B(u-s*.34,.72,Z,.12,.09,.42,ink);B(u-s*.43,.72,Z,.16,.022,.25,shell);
    foot(u,Z,.83,.91);
   }
   use('领取模拟排队号',toast=>{
    const number=ctx.visit.queue??=101+info.staff%70;
    toast('门诊 · '+number+' 号','已登记。可到本层候诊，或到诊室报到。');
   });break;
  }
  case 'dispense':
  case 'stacks':{
   const library=type==='stacks';
   title(library?'阅览索引':'药房窗口',library?'自然 • 科学 • 人文':'门诊服务');
   cabinet(u,z-1.65,5,library?16:9,library);
   table(u,z+.19,2.5,.8,1,shell);
   display(u+.57,1.52,z+.17);
   for(let n=0;n<4;n++)B(u-.68,1.038+n*.071,z+.17,.51,.065,.37,paint(n),n*.13);
   let page=0;
   use(library?'翻阅图册':'领取模拟号码单',toast=>toast(library?'借阅展示':'门诊药房',library?
    ['巢湖的候鸟','江淮民居','合肥轨道交通'][page++%3]:'窗口 '+(1+e%3)+' · 游戏服务单 '+(ctx.visit.queue??'待登记')));break;
  }
  case 'consult':
  case 'quality':
  case 'lab':
  case 'draft':{
   const lab=type==='lab'||type==='quality';
   table(u,z,2.55,1,.84,lab?'#c2d9d6':wood);
   if(lab){
    if(variant===1||variant===3){
     B(u-.48,1.03,z-.264,1.31,.367,.228,silver);
     for(let j=0;j<6;j++)B(u-.945+.181*j,1.055,z-.142,.126,.157,.026,paint(j));
    }
    for(let j=0;j<5;j++){
     const X=u-.9+j*.23;
     C(X,.96,z+.14,.148,.24,.148,paint(j));C(X,1.145,z+.14,.071,.155,.071,leaf);
    }
    C(u+.62,.883,z,.53,.086,.53,ink);
    R(u+.78,.89,z,u+.78,1.48,z,.087,silver);
    R(u+.78,1.48,z,u+.54,1.48,z,.11,ink);
    C(u+.52,1.44,z,.16,.46,.16,ink,0,0,-.25);C(u+.47,1.19,z,.095,.096,.095,silver);
    title(type==='quality'?'检测工位':'观察台','样品展示');
    let i=0;
    use('切换观察样本',toast=>toast('观察记录',['叶脉','花粉','松针切片'][i++%3]));
   }else{
    display(u+.48,1.33,z-.18);
    if(variant%2){
     B(u-.143,1.013,z-.208,.34,.323,.228,shell);
     B(u-.143,1.063,z-.085,.277,.146,.038,type==='draft'?ink:leaf);
    }
    prop(k,'desk_lamp_arm_01',u-.81,.84,z-.13,.31,.57,.31);
    for(let j=0;j<4;j++)B(u-.46,.853+j*.017,z+.23,.48,.02,.25,paint(j),.13*j);
    if(type==='draft')use('整理图纸 · ¥30',ctx.startJob);
    else use('诊室报到',toast=>toast('模拟门诊',ctx.visit.queue?'已登记 '+ctx.visit.queue+' 号，候诊完成。':'请先到一楼挂号。'));
   }
   chair(u,z-.86,0);chair(u,z+.93,pi);break;
  }
  case 'ward':
  case 'theatre':{
   const teaching=type==='theatre';
   B(u,.44,z,.86,.37,1.75,ink);B(u,.665,z,1.3,.144,2.42,silver);
   B(u,.813,z,1.26,.19,2.3,teaching?t:shell);
   O(u,.958,z-.79,.97,.2,.51,shell);
   B(u,.938,z+.39,1.28,.105,1.43,teaching?leaf:'#93b7cc');
   for(const j of [-1,1]){
    B(u,.87,z+j*1.19,1.36,.63,.068,shell);
    for(const off of [-1,1])C(u+j*.42,.19,z+off*.76,.29,.11,.29,ink,0,0,pi/2);
   }
   foot(u,z,1.45,2.48);
   if(teaching){
    C(u,2.8,z,.071,.69,.071,silver);
    for(let j=0;j<5;j++){
     const ang=j*pi*.4;
     C(u+.36*Math.cos(ang),2.44,z+.36*Math.sin(ang),.35,.14,.35,shell);
     C(u+.36*Math.cos(ang),2.355,z+.36*Math.sin(ang),.287,.046,.287,'#fff1ac');
    }
    note('查看示教灯','这里是游戏内的手术室陈设展示。');
   }else{
    B(u+s*.98,.43,z-.83,.53,.86,.59,shell);foot(u+s*.98,z-.83,.53,.59);
    C(u+s*.98,1,z-.8,.19,.28,.19,leaf);
    use('在床边休息',()=>ctx.sit(u-s*.46,z,-s*pi/2));
   }
   title(teaching?'示教中心':'护理单元',info.number+' 室');break;
  }
  case 'monitor':
  case 'screen':
  case 'auditorium':{
   const movie=type==='auditorium',patient=type==='monitor';
   const screen={y:1.78,z:z-1.696,width:3.01,height:1.75};
   B(u,screen.y,z-1.78,3.15,1.89,.13,ink);
   const draw=k.face(u,screen.y,screen.z,screen.width,screen.height,()=>{},0,true,384);
   let on=false,frame=-2;
   function paintFrame(seconds){
    const n=on?Math.floor(seconds*8):-1;
    if(frame===n+1||!draw)return;
    frame=n+1;draw((g,W,H)=>{
     g.fillStyle=patient?'#133735':movie?'#26314d':t;g.fillRect(0,0,W,H);
     if(movie){
      g.fillStyle='#f1c284';g.beginPath();g.arc(W*.65,H*.42,H*.18,0,7);g.fill();
      for(let j=0;j<3;j++){
       g.fillStyle=['#938bac','#576789','#27425a'][j];
       for(let i=0;i<W;i++)g.fillRect(i,H*(.56+j*.12+.09*Math.sin(i*.028+j*4+n*.02)),1,H);
      }
     }else{
      g.strokeStyle=leaf;g.lineWidth=3;g.beginPath();
      for(let i=0;i<W;i++){const x=(i+n*2)%74;g.lineTo(i,H*.67+(patient?(x===28?-64:x===30?32:Math.sin(x*.21)*3):Math.sin(i/27+n*.12)*29));}
      g.stroke();
     }
     g.font='bold 20px sans-serif';g.fillStyle=shell;g.fillText(movie?'江淮暮色':patient?'演示屏':'项目展示',20,34);
    });
   }
   paintFrame(0);ctx.motion?.(paintFrame);
   foot(u,z-1.78,3.15,.14);
   for(const j of [-1,0,1]){
    const X=u+j*.83;
    B(X,.46,z+.81,.74,.18,.7,t);B(X,.79,z+1.15,.74,.82,.11,t);B(X,.19,z+.8,.17,.38,.18,silver);
   }
   foot(u,z+.9,2.46,.89);
   use(movie?'播放或暂停短片':'切换演示屏',toast=>{on=!on;toast(on?'开始播放':'暂停播放',info.name);});
   spot(u,z+.26,'坐下观看',()=>ctx.sit(u,z+.8,pi,screen),1.29);break;
  }
  case 'artwall':
  case 'playmat':{
   B(u,.022,z,2.7,.035,3.12,t);
   for(let i=0;i<6;i++){
    const X=u+(i%3-1)*.86,Z=z+(Math.floor(i/3)-.5)*1.07;
    if(type==='playmat'){
     B(X,.25,Z,.49,.46,.49,paint(i),i*.46);
     C(X,.55,Z,.29,.21,.29,shell);
    }else{
     B(X,1,Z,.69,2,.1,wood);B(X,1.27,Z+.06,.59,.79,.049,shell);
     O(X,1.3,Z+.09,.48,.42,.035,paint(i));
    }
    foot(X,Z,.59,.5);
   }
   note('查看作品','本周主题 · 我的城市');break;
  }
  case 'bunk':
   for(const j of [-1,1]){
    const X=u+j*.99;
    for(const Y of [.48,1.75]){
     B(X,Y,z,.91,.15,2.2,wood);B(X,Y+.136,z,.88,.14,2.12,paint(j+1));
     B(X,Y+.241,z-.73,.69,.13,.45,shell);B(X,Y+.31,z+1,.9,.55,.066,silver);
    }
    for(const f of [-1,1])for(const g of [-1,1])B(X+f*.45,1.21,z+g*1.07,.075,2.42,.075,ink);
    foot(X,z,1,2.24);
   }
   note('查看床位','两组上下铺，靠窗设有学习区。');break;
  case 'fitness':
  case 'lockers':{
   if(type==='fitness'){
    for(const j of [-1,1]){
     const X=u+.7*j;
     B(X,.14,z,.86,.23,1.92,ink);
     R(X,.18,z-.84,X,1.21,z-.84,.09,silver);
     B(X,1.15,z-.84,.78,.39,.18,t,0,-.2);foot(X,z,.9,1.96);
    }
    note('查看训练安排','慢跑 • 拉伸 • 自由活动');
   }else{
    for(let i=-2;i<=2;i++)for(let j=0;j<2;j++){
     B(u+i*.55,.57+1.076*j,z,.533,1.05,.56,paint(i+2+j));
     B(u+i*.55,.72+1.076*j,z+.29,.17,.06,.055,ink);
    }
    foot(u,z,2.76,.62);note('查看储物柜','更衣区 · 记得带走随身物品。');
   }
   break;
  }
  case 'pantry':
  case 'buffet':{
   title(type==='pantry'?'咖啡角':'自助取餐','餐具 • 饮品');
   B(u,.48,z,2.7,.95,.91,wood);B(u,.99,z,2.8,.07,1,shell);foot(u,z,2.83,1);
   for(const j of [-1,0,1]){
    const X=u+j*.82;
    if(type==='pantry'){
     C(X,1.28,z,.39,.52,.39,silver);B(X,1.23,z+.19,.23,.24,.13,ink);C(X,1.106,z+.32,.17,.16,.17,paint(j+1));
    }else{
     B(X,1.09,z,.75,.13,.68,silver);
     for(let i=0;i<6;i++)O(X+(i%3-1)*.21,1.2,z-.11+.24*(i%2),.22,.18,.22,paint(i));
    }
   }
   let menu=0;
   use(type==='pantry'?'接一杯饮品':'品尝自助餐',toast=>toast('今日供应',(type==='pantry'?['清茶','咖啡','柠檬水']:['鲜肉小笼','蔬菜沙拉','南瓜粥'])[menu++%3]));
   break;
  }
  case 'roundTable':
  case 'diningHall':
  case 'salon':{
   const tea=type==='salon',radius=tea?.55:.89;
   C(u,.4,z,.32,.8,.32,wood);C(u,.8,z,2*radius,.1,2*radius,tea?wood:shell);
   foot(u,z,radius*2,radius*2);
   for(const j of [-1,1]){
    chair(u,z+j*(radius+.38),j>0?pi:0);
    C(u,.891,z+j*radius*.72,.29,.07,.29,paint(j+1));
   }
   if(!tea)for(const j of [-1,1])chair(u+j*1.27,z,-j*pi/2);
   C(u,1.02,z,.23,.34,.23,t);k.leaves(u,1.29,z,.48,.47,.16);
   spot(u-s*.41,z+radius+.48,'入座休息',()=>ctx.sit(u,z+radius+.38,pi),1.2);break;
  }
  case 'copier':
   B(u,.51,z,.97,1.03,1.25,shell);B(u,1.08,z,1.12,.13,1.36,ink);
   for(let j=0;j<3;j++)B(u-s*.506,.29+j*.24,z,.098,.055,.96,silver);
   B(u-s*.26,1.19,z,.46,.05,.75,shell);foot(u,z,1.12,1.36);
   use('整理打印件 · ¥30',ctx.startJob);break;
  case 'turnstile':
   for(let j=-1;j<=1;j++){
    const X=u+j*1.17;
    B(X,.49,z,.29,.97,1.29,silver);B(X,1.02,z,.31,.11,1.32,ink);
    B(X,1.091,z+.46,.156,.048,.19,leaf);foot(X,z,.33,1.33);
   }
   title('来访登记','访客通道');
   use('领取访客证',toast=>{ctx.visit.pass=true;toast('访客证已登记','可以前往会议室和办公区。');});break;
  case 'fashion':
  case 'electronics':
   for(const j of [-1,1]){
    const Z=z+j*1.34;
    if(type==='fashion'){
     fashionRack(k,u,Z,paint);
     foot(u,Z,2.38,.71);
    }else{
     table(u,Z,2.45,.93);
     for(const i of [-1,1])display(u+i*.53,1.3,Z-.14,paint(j+1));
    }
   }
   use('查看商品',()=>ctx.checkout(info.tenant));break;
  case 'assembly':
  case 'belt':
  case 'dock':{
   const dock=type==='dock';
   B(u,.49,z,1.34,.97,3.85,ink);B(u,.985,z,1.27,.092,3.8,silver);
   const count=7+variant;
   for(let j=-count;j<=count;j++)B(u,1.046,z+j*1.74/count,1.15,.043,.096,ink);
   if(variant%2)for(const sign of [-1,1]){
    B(u+sign*.63,1.518,z+1.383,.093,.912,.12,amber);
    B(u+sign*.63,2.02,z+1.383,.138,.135,.155,sign===1?leaf:amber);
   }
   for(const sign of [-1,1])B(u+sign*.66,1.09,z,.08,.17,3.91,amber);
   foot(u,z,1.46,3.91);
   if(type==='assembly'){
    for(const j of [-1,1])B(u+j*.68,1.52,z,.143,1.37,.58,silver);
    B(u,2.2,z,1.53,.22,.69,t);B(u,1.96,z,.58,.39,.46,amber);
   }
   if(dock){
    prop(k,'rollershutter_door',u,0,z-2.32,2.92,2.63,.19);
    foot(u,z-2.32,2.92,.19);
   }
   for(let j=0;j<3;j++)moving(u,1.316,z,.68,.5,.61,paint(j), (o,time)=>{o.position.z=z+((time*.52+j*1.1)%3.3)-1.65;});
   title(dock?'月台装卸':'生产工位',info.number+' 号');
   use('整理流水线 · ¥30',ctx.startJob);break;
  }
  default:return false;
 }
 return true;
}

// A building shares its public finish and wayfinding. Overhead services
// follow the room's actual function. Leave doors, glass and work surfaces
// where the functional layout put them.
export function facilityFinish(ctx,plan,info){
 const {entry,k,v}=ctx,{type,wing,tone,lot}=entry.facility;
 const {box:B,cyl:C,rod:R,ball:O}=k,d=precinct(entry.x,entry.z);
 const key=lot?.id??entry.seed;
 const variant=roll(key,'ceiling/'+d.id,3),accent=variant===0?d.ink:variant===1?d.trim:tone;
 const quiet=type==='hotel',h=3.05;
 const wayfinding=type==='hospital'||type==='office'||type==='school';
 if(wayfinding){
  // Raised marker towards reception. No collidable object along the aisle.
  for(const a of [-1,1])B(a*.516,2.989,plan.D-2,.032,.381,.032,silver);
  v.board(k,0,2.681,plan.D-2,1.59,.449,info.program.label,wing+'  ·  '+info.address,entry.facility.scale,tone);
  for(const a of [-1,1]){
   B(a*.742,.009,-.34,.053,.012,plan.D*2-3.53,accent);
   for(let j=-1;j<=1;j++)B(a*.692,.011,j*1.48,.062,.012,.312,tone,a*.418);
  }
 }
 for(const a of plan.zones){
  if(a.type==='bath')continue;
  const {x,z,side:s,width:w,depth:L}=a;
  const K=roll(info.id,'display/'+a.type,3),u=x+s*(w*.5-.138);
  // Narrow reveals around the existing wall-mounted equipment.
  B(u,2.931,z,.124,.192,L-.23,accent);
  if(type==='hospital'){
   // Curtain tracks above treatment bays, louvred air returns elsewhere.
   if(['ward','consult','theatre','monitor'].includes(a.type)){
    for(const side of [-1,1]){
     const t=z+side*1.54;
     B(x,h,t,w-.64,.082,.068,silver);
     for(let j=0;j<7;j++){
      B(u-s*(j*.081+.146),2.21,t+(j%2)*.062,.096,1.616,.093,j%2?'#91bfc1':'#afdad1');
     }
    }
   }else{
    B(x,3.07,z+1.17,1.473,.084,.629,shell);
    for(let j=-3;j<=3;j++)B(x,3.021,z+1.176+j*.075,1.239,.036,.03,silver);
   }
   if(a.type==='reception'){
    B(x,2.531,.143,2.224,.445,.079,ink);
    v.board(k,x,2.536,.202,2.133,.387,'门诊服务','挂号  ·  候诊  ·  就诊','导诊',tone);
   }
  }else if(type==='school'){
   // Student work rail, pinned sheets and a wall clock.
   B(u,2.41,z,.107,.684,2.412,'#ae8255');
   for(let j=-2;j<=2;j++){
    const q=z+j*.447;
    B(u-s*.082,2.407,q,.046,.484,.355,shell);
    for(let i=0;i<3;i++)B(u-s*.11,2.534-i*.106,q,.015,i?.033:.079,.23,i?ink:hues[(j+K+2)%5]);
    O(u-s*.135,2.626,q,.04,.045,.041,amber);
   }
   if(L>4){
    const Z=z+1.622;
    C(u-s*.084,2.436,Z,.546,.077,.546,accent,Math.PI/2,Math.PI/2);
    C(u-s*.134,2.436,Z,.484,.033,.484,shell,Math.PI/2,Math.PI/2);
    B(u-s*.16,2.531,Z,.036,.193,.026,ink);
    B(u-s*.16,2.436,Z+.082,.035,.03,.177,ink);
   }
  }else if(type==='industry'){
   // Service raceways, suspended drops and branch pipes.
   for(const i of [-1,1]){
    const t=x+i*.974;
    B(t,2.981,z,.246,.202,L-.173,i===1?accent:silver);
    R(t,2.798,z-L*.444,t,2.798,z+L*.444,.107,i===1?'#ad5539':silver);
    for(let j=-1;j<=1;j++)B(t,2.922,z+j*L*.342,.315,.309,.055,ink);
   }
  }else if(quiet){
   // Layered curtain pelmets and bedside pendants in hotel rooms.
   B(u-s*.091,2.748,z,.301,.216,L-.21,info.wood);
   for(const i of [-1,1]){
    const t=x+i*Math.min(1.41,w*.36);
    C(t,2.791,z,.026,.59,.026,ink);
    C(t,2.456,z,.289+.061*K,.192,.289+.061*K,accent);
    O(t,2.356,z,.195,.172,.195,'#fff1c2');
   }
  }else if(type==='mall'){
   // Track spots face both displays, clear of the centre price boards.
   for(const side of [-1,1]){
    const t=x+side*w*.3;
    B(t,h,z,.069,.086,L-.44,ink);
    for(let j=-1;j<=1;j++){
     const Z=z+j*L*.308;
     C(t,2.926,Z,.116,.243,.116,accent,Math.PI/2,side*.446);
     O(t-side*.047,2.824,Z,.109,.077,.112,'#fff3c9');
    }
   }
  }else{
   // Office acoustic baffles, alternately felt, timber or painted metal.
   for(let j=-3;j<=3;j++){
    const c=K===0?info.wood:j%2?accent:info.trim;
    B(x+j*.424,2.998,z,.113,.213,L-.638,c);
   }
  }
 }
}
