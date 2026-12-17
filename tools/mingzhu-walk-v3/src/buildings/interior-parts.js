import {featureWall,pendant} from './decor-details.js';
import {prop} from '../world/city-props.js';

const paper='#f2eee1',brass='#b49a68',steel='#47565b',milk='#faf8f1';
const inks=['#be5842','#63a293','#546d90','#e3ae55','#d8ad94'];
// Build from room-local anchors. All floor furniture registers its footprint
// through the same collision callback as the original rooms.
export function interiorParts(ctx,plan,info,family){
 const {k,block,spot}=ctx,{box,cyl,ball}=k;
 const {decor,wood,color,extra}=info,{cloth}=decor;
 const sit=(x,z,yaw)=>()=>ctx.sit(x,z,yaw);
 const pot=(x,y,z,tone)=>{
  cyl(x,y+.115,z,.24,.23,.24,tone);
  cyl(x,y+.218,z,.28,.047,.28,tone);k.leaves(x,y+.45,z,.53,.54,.31);
 };
 function lamp(x,z){
  if(decor.lamp)return pendant(ctx,x,z,decor);
  cyl(x,2.9,z,.033,.54,.033,steel);
  cyl(x,2.65,z,.21,.12,.21,brass);
  ball(x,2.57,z,.29,.19,.29,milk);
 }
 function runner(x,z,w,d){
  box(x,.018,z,w,.024,d,cloth);
  for(const side of [-1,1])for(let i=0;i<2;i++)box(x,.034,z+side*(d*.5-.085-i*.068),w-.045,.006,.026,color);
 }
 function drawers(x,z,side,len,height,n,finish){
  box(x,height/2,z,.47,height,len,wood);block(x,z,.48,len);
  const unit=len/n;
  for(let i=0;i<n;i++){
   const p=z-len/2+(i+.5)*unit;
   box(x-side*.24,height*.516,p,.038,height*.94,unit-.025,finish);
   box(x-side*.27,height*.59,p-.13*unit,.039,.17,.027,brass);
  }
 }
 function table(x,z,w,d,y=.76){
  box(x,y-.041,z,w,.082,d,wood);block(x,z,w,d);
  for(const i of [-1,1])for(const j of [-1,1])box(x+i*(w*.5-.11),y*.45,z+j*(d*.5-.11),.077,y*.9,.077,steel);
 }
 function machine(x,z,s){
  box(x,.49,z,.66,.96,.68,milk);block(x,z,.66,.68);
  for(const [i,diameter] of [.49,.415,.34].entries())cyl(x-s*(.34+i*.013),.44,z,diameter,.03,diameter,[steel,'#9eb9bb','#446478'][i],0,0,Math.PI/2);
  box(x-s*.35,.84,z-.1,.03,.096,.34,steel);
  box(x,1.056,z,.33,.12,.51,cloth);box(x,1.14,z,.27,.062,.46,paper);
 }
 function area(a){
  const {type,x,z,side:s,width:w,depth:d}=a;
  const far=z-d/2,outer=x+s*w/2,edge=outer-s*.36;
  const title=(label,desc)=>spot(x,z,label,toast=>toast(label,desc),1.2);
  if(type==='bath')bathroom(a);
  else if(type==='dining'||type==='meeting'){
   const meeting=type==='meeting',tx=x-s*.29;
   const positions=meeting?[-1.2,0,1.2]:[-.49,.49];
   table(tx,z,meeting?1.1:1.53,meeting?3.76:1.03);
   for(const sign of [-1,1])for(const p of positions){
    if(meeting&&sign===-s&&p===0)continue; // clear the door side
    const X=meeting?tx+sign*.94:tx+p,Z=meeting?z+p:z+sign*.9;
    const angle=meeting?-sign*Math.PI/2:sign>0?Math.PI:0;
    prop(k,'dining_chair_02',X,0,Z,.52,.9,.55,angle);
    block(X,Z,.54,.54);
    if(meeting){
     box(tx+sign*.32,.773,Z,.28,.02,.32,paper);cyl(tx+sign*.21,.843,Z-.27,.095,.152,.095,milk);
    }else{
     cyl(X,.775,z+sign*.33,.314,.025,.314,paper);
     ball(X,.812,z+sign*.33,.205,.08,.21,inks[extra%5]);
     cyl(X+.17,.834,z+sign*.22,.095,.14,.095,milk);
    }
   }
   if(meeting){
    box(edge+s*.24,1.57,z,.098,1.41,2.54,steel);
    for(let i=0;i<8;i++)box(edge+s*.18,1.04+i*.057,z-.91+i*.25,.04,.13+i*.11,.145,inks[i%5]);
    spot(tx-s*1.32,z,'整理会议文件 · ¥30',ctx.startJob,1.43);
   }else{
    for(const t of [-.48,0,.48])lamp(tx+t,z);
    pot(tx,.76,z,brass);
    drawers(edge,z,s,1.97,.91,3,decor.wall);pot(edge,.91,z+.61,color);
    spot(tx-1,z+.83,'坐到餐桌旁',sit(tx-.49,z+.9,Math.PI),1.16);
   }
  }else if(type==='foyer'||type==='closet'){
   const tall=type==='closet';
   drawers(edge,z,s,d-.4,tall?2.36:1.04,tall?4:3,decor.wall);
   if(!tall){
    box(outer-s*.157,1.76,z,.108,1.24,1.23,wood);
    box(outer-s*.22,1.76,z,.043,1.16,1.16,'#9eb1b1');
    pot(edge,1.04,z+.55,color);
    for(let j=0;j<4;j++)ball(edge-s*.5,.092,z-.58+j*.179,.294,.158,.146,j<2?color:steel);
    runner(x,z,1.22,1.5);
   }else{
    const az=far+.31;
    box(x,1.13,az,1.83,2.26,.53,wood);box(x,1.16,az+.28,1.73,2.06,.034,'#544338');
    block(x,az,1.85,.63);
    k.rod(x-.84,2.07,az+.31,x+.84,2.07,az+.31,.04,brass);
    for(let i=0;i<8;i++){
     const side=x-.73+i*.205;
     box(side,1.86,az+.31,.028,.4,.04,paper);box(side,1.34,az+.32,.173,.91+i%3*.08,.28,inks[i%5]);
    }
    title('查看衣帽间','外套按季节收在挂衣区，随身物品放在侧柜里。');
   }
  }else if(type==='balcony'||type==='utility'){
   const open=type==='balcony';
   box(x,.025,far+.068,w-.11,.033,.074,steel);
   machine(edge,z+.37,s);
   if(open){
    const rim=outer-s*.106;
    box(rim,1.75,z,.05,1.91,d-.24,'#9bbac3');
    for(let i=-1;i<=1;i++)box(rim-s*.04,1.73,z+i*(d-.3)*.5,.052,2.01,.065,steel);
    box(rim-s*.029,.815,z,.24,.09,d-.15,paper);
    for(let j=0;j<3;j++)pot(x+(j-1)*.58,.02,far+.32,inks[(extra+j)%5]);
    block(x,far+.32,1.48,.34);
    k.rod(x-.96,2.57,z,x+.96,2.57,z,.036,steel);
    for(let j=0;j<3;j++){
     const X=x+(j-1)*.51;
     box(X,2.29,z,.44,.57,.05,[cloth,decor.wall,color][j]);
     box(X,2.1,z+.031,.44,.034,.016,paper);
    }
    title('查看阳台','窗边放着几盆绿植，晾衣架上挂着刚洗好的毛巾。');
   }else{
    drawers(edge,far+.4,s,.63,2.22,1,paper);
    for(let i=0;i<3;i++){
     box(x,1.15+i*.39,far+.21,1.64,.046,.35,wood);
     for(let j=0;j<=3;j++)cyl(x-.55+j*.36,1.32+i*.39,far+.21,.149,.295,.14,inks[(i+j)%5]);
    }
    title('查看家政间','清洁用品分层收纳，洗烘区留出了操作空间。');
   }
  }else if(type==='kids'){
   const bx=x+s*.4,bz=far+1.23;
   box(bx,.27,bz,1.24,.48,2.08,wood);
   box(bx,.56,bz,1.2,.19,2.03,cloth);
   block(bx,bz,1.26,2.1);
   ball(bx,.697,bz-.64,.81,.18,.43,paper);
   for(let i=0;i<6;i++)box(bx,.67,bz-.29+i*.21,1.19,.028,.083,i%2?decor.wall:color);
   for(let i=0;i<3;i++)box(bx+s*.14,.697+i*.009,bz-.18+i*.34,.41,.012,.28,paper,.31*i);
   const desk=z+d/2-.43;
   table(x,desk,1.87,.67);
   prop(k,'desk_lamp_arm_01',x-s*.64,.76,desk,.33,.52,.31);
   prop(k,'book_encyclopedia_set_01',x+s*.58,.76,desk,.42,.31,.23);
   prop(k,'SchoolChair_01',x-s*.65,0,desk-.66,.55,.89,.53);
   block(x-s*.65,desk-.66,.55,.54);
   spot(x-s*1.12,desk-.71,'坐下自习',sit(x-s*.65,desk-.66,0),1.15);
   for(let i=0;i<4;i++)box(edge,1.57+i*.21,z-.45,.53,.18,.61,inks[(extra+i)%5]);
   spot(bx-s*.85,bz,'在床边休息',sit(bx-s*.44,bz,-s*Math.PI/2),1.11);
  }else if(type==='tea'){
   runner(x,z,2.63,2.48);table(x,z,1.42,.74,.44);
   for(const sign of [-1,1]){
    cyl(x,.116,z+sign*.87,.78,.16,.78,cloth);block(x,z+sign*.87,.69,.69);
    cyl(x+.22,.51,z+sign*.17,.122,.133,.122,paper);
   }
   ball(x-.16,.58,z,.34,.3,.34,steel);cyl(x-.16,.74,z,.21,.035,.21,wood);
   for(let i=0;i<10;i++)box(edge+s*.18,1.61,z-.99+i*.22,.13,2.83,.058,wood);
   spot(x-s*.8,z+.89,'在茶席坐下',sit(x,z+.87,Math.PI),1.3);
  }else if(type==='studio'){
   const az=z-.56;
   table(x,z+.87,1.92,.83);
   for(const side of [-1,1])k.rod(x+.32*side,.05,az,x+.12*side,1.96,az-.19,.057,wood);
   box(x,1.36,az,1.04,.91,.058,wood);
   box(x,1.37,az+.037,.97,.847,.023,paper);
   for(let j=0;j<4;j++)ball(x-.24+j*.156,1.27+Math.sin(j*2)*.178,az+.064,.32,.36,.027,inks[j]);
   block(x,az,.84,.46);
   for(let j=0;j<6;j++)cyl(x-.45+j*.18,.87,z+.86,.12,.22,.12,inks[j%5]);
   title('查看画架','桌面摆着调色杯和一张还没画完的水彩。');
  }else if(type==='exam'){
   box(x,.46,z,1.95,.86,.85,steel);box(x,.97,z,2.14,.17,.97,'#bad5cd');
   block(x,z,2.14,.97);
   drawers(edge,z-1.29,s,1.42,1.93,3,paper);
   for(let i=0;i<7;i++)box(x-.92+i*.29,1.26,far+.19+i%2*.05,.32,2.41,.081,i%2?'#a4c7c8':'#bad7d7');
   title('查看检查室','检查床和器械柜已经整理好。');
  }else return false;
  return true;
 }
 // Each kit fits the same occupied volumes as the leather sofa and coffee
 // table. Keep the sitting position and the route to it independent of style.
 function salon(a,tx,sz){
  const {x,side:s,width:w}=a,X=x+s*w/2,bx=X-s*.66;
  const {finishSet:f}=ctx;
  const clothBox=ctx.fabric??box,soft=f?.soft??((_,...args)=>box(...args));
  const style=decor.sofa??(decor.id+extra)%4,art=((info.staff>>>8)+decor.id+1)%4;
  const ivory='#efe7d7',piping='#d6bc99',warm='#a1603f';
  const tone=[ivory,decor.trim,color,'#d1b89a'][style],rug=style%2?cloth:color;
  const pattern=decor.rug??'woven';
  if(pattern==='oval'){
   const disk=f?.oval??cyl;
   for(const [i,pad] of [0,.12,.167].entries())disk(x,.018+i*.006,sz,w*.715-pad,.019,2.78-pad,i===1?ivory:rug);
  }else clothBox(x,.019,sz,w*.73,.025,2.75,rug);
  if(pattern==='stripe'){
   for(let j=-6;j<=6;j++)box(x,.034,sz+j*.205,w*.73-.019,.005,j%2?.018:.069,j%2?wood:ivory);
  }
  if(pattern==='border'||pattern==='woven')for(const sgn of [-1,1]){
   const ink=style%2?color:ivory;
   for(let n=0;n<2;n++){
    const pad=.087+n*.06;
    box(x,.034,sz+sgn*(1.375-pad),w*.73-2*pad,.006,.018,ink);
    box(x+sgn*(w*.365-pad),.034,sz,.018,.006,2.75-2*pad,ink);
   }
   if(pattern==='woven')for(let j=0;j<14;j++){
    box(x+(j-6.5)*w*.049,.025,sz+sgn*1.401,.039,.012,.078,rug);
    if(style!==2&&j%2)box(x+(j-6.5)*w*.048,.034,sz+sgn*1.116,.098,.006,.098,ink,.785);
   }
  }
  ctx.shadow?.(bx,sz,1.51,3.3,.041);
  ctx.shadow?.(tx,sz,1.36,1.96,.04);
  // A continuous plinth, separate seat/back cushions, welt and feet.
  const count=style===0||style===1?2:3;
  box(bx,.175,sz,.87,.099,2.24,wood);
  soft('seat',bx,.247,sz,.91,.146,2.3,tone);
  soft('seat',bx+s*.36,.626,sz,.196,.76,2.26,tone);
  for(const i of [-1,1]){
   for(const j of [-1,1])cyl(bx+j*.336,.09,sz+i*.969,.059,.155,.059,style%2?steel:brass);
   if(style===1){
    soft('seat',bx,.501,sz+i*1.099,.936,.593,.197,tone);
    cyl(bx,.771,sz+i*1.099,.212,.936,.212,tone,0,0,Math.PI/2);
   }else soft('seat',bx,.461,sz+i*1.099,.956,style===0?.423:.53,.169,tone);
   if(style===3)box(bx,.736,sz+i*1.099,.955,.054,.175,wood);
  }
  for(let i=0;i<count;i++){
   const z=sz+(i-(count-1)*.5)*2.04/count;
   const len=2.04/count;
   soft('seat',bx-s*.062,.401,z,.803,.216,len-.012,tone);
   soft('seat',bx+s*.198,style===3?.701:.757,z,.248,style===3?.547:.665,len-.014,tone,0,0,-s*.167);
   box(bx-s*.464,.412,z,.01,.011,len-.144,decor.trim);
   if(style===1)for(let j=-1;j<=1;j++)ball(bx+s*.078,.753,z+j*.24,.037,.037,.037,wood);
  }
  for(const side of [-1,1]){
   const c=side<0?(style===2?ivory:color):(style===3?cloth:extra%2?cloth:warm);
   ctx.shadow?.(bx-s*.087,sz+side*.75,.381,.653,.51);
   soft('cushion',bx-s*.118,.712,sz+side*.75,.458,.229,.454,c,side*.245,-side*.11,s*1.23);
   if(side<0&&style%2===0)soft('cushion',bx-s*.19,.649,sz-.46,.34,.182,.394,piping,-.23,.16,s*1.12);
  }
  // Each table occupies the same envelope as the interactive target.
  if(decor.table==='open'||decor.table==='stone'||decor.table==='low'){
   const slab=decor.table==='stone'?(f?.stone??box):box;
   slab(tx,.427,sz,.743,.079,1.333,decor.table==='stone'?ivory:wood);
   if(decor.table==='low'){
    for(const sign of [-1,1])box(tx,.226,sz+sign*.482,.557,.369,.115,wood);
    for(let j=-3;j<=3;j++)box(tx+j*.078,.152,sz,.062,.04,1.142,wood);
   }else for(const sign of [-1,1]){
    for(const j of [-1,1])box(tx+j*.314,.213,sz+sign*.572,.036,.399,.036,decor.metal);
    box(tx,.034,sz+sign*.572,.665,.033,.036,decor.metal);
   }
  }else if(decor.table==='round'||extra%2===0){
   const round=f?.round??cyl;
   round(tx,.432,sz,.754,.065,1.282,wood);
   round(tx,.394,sz,.704,.025,1.23,'#65462e');
   round(tx,.223,sz,.354,.328,.62,wood);
   for(let j=0;j<22;j++){
    const angle=Math.PI*j/11;
    cyl(tx+.175*Math.cos(angle),.229,sz+.312*Math.sin(angle),.019,.284,.019,wood);
   }
   round(tx,.069,sz,.406,.042,.703,'#504338');
  }else prop(k,'modern_coffee_table_01',tx,.04,sz,.72,.41,1.32);
  const wall=(y,z,depth,h,width,c)=>box(X-s*depth*.5,y,sz+z,depth,h,width,c);
  // Two wall washers above the sofa. Their positions match the wall shader.
  for(const j of [-1,1]){
   const Z=sz+j*1.28;
   cyl(X-s*.51,3.071,Z,.176,.1,.176,brass);
   f?.glow(X-s*.51,3.015,Z,.093,.015,.093,milk);
  }
  if(decor.backdrop)return featureWall(ctx,a,sz,info);
  if(art===0){
   // Bookshelves with end panels and a reading sconce.
   wall(1.9,0,.19,.048,2.34,wood);
   for(let i=0;i<9;i++){
    const h=.241+((info.staff>>i)&7)*.016;
    box(X-s*.107,1.924+h/2,sz-.94+i*.09,.171,h,.077,inks[(i+extra)%5]);
   }
   pot(X-s*.18,1.924,sz+.62,cloth);
   wall(2.41,-.56,.21,.067,1.05,brass);
   wall(2.36,-.56,.17,.034,.98,milk);
  }else if(art===1){
   (f?.wall??box)(X-s*.073,1.64,sz,.146,2.89,2.76,decor.wall);
   for(const sign of [-1,1])for(let i=0;i<6;i++)wall(1.64,sign*(1.04+i*.055),.177,2.87,.034,wood);
   const rim=X-s*.193;
   for(const [i,diam] of [.78,.706].entries())cyl(rim-s*.035*i,1.95,sz,diam,.048,diam,i?paper:wood,0,0,Math.PI/2);
   for(let j=0;j<12;j++){
    const angle=j*Math.PI/6;
    ball(rim-s*.069,1.95+.293*Math.cos(angle),sz+.293*Math.sin(angle),.019,.031,.031,steel);
   }
   ctx.wallClock?.(rim-s*.082,1.95,sz,s,steel);
  }else if(art===2){
   wall(1.91,0,.147,1.23,2.24,wood);
   k.face(X-s*.154,1.91,sz,2.12,1.11,(g,w,h)=>{
    g.fillStyle=paper;g.fillRect(0,0,w,h);
    g.fillStyle='#cb7948';g.beginPath();g.arc(w*.71,h*.29,h*.116,0,2*Math.PI);g.fill();
    for(let n=0;n<4;n++){
     g.fillStyle=[decor.trim,cloth,color,'#263f43'][n];g.beginPath();g.moveTo(0,h);
     for(let i=0;i<=w;i+=2){
      const q=(i+n*117+extra*107)/w;
      g.lineTo(i,h*(.478+n*.117+.115*Math.sin(12*q)+.043*Math.cos(38*q)+.009*Math.sin(123*q)));
     }
     g.lineTo(w,h);g.fill();
    }
   },-s*Math.PI/2,false,384);
  }else for(const i of [-1,0,1]){
   wall(1.87,i*.78,.139,.99,.707,wood);
   wall(1.87,i*.78,.164,.92,.641,paper);
   const ink=[color,'#c38e63','#446467'][i+1],r=i?.29:.42;
   ball(X-s*.166,1.92+i*.115,sz+i*.78,.021,r,r,ink);
   for(let j=0;j<4;j++)box(X-s*.17,1.55+j*.042,sz+i*.78,.013,.021,.45-j*.05,ink);
  }
 }
 // Sanitary fittings share the counter and shower anchors of the floor plan.
 function bathroom(a){
  const {x,z,side:s,width:w,depth:d}=a,far=z-d/2,outer=x+s*w*.5;
  const vanity=outer-s*.81,shower=x-s*(w*.5-.64);
  const {tile=box,metal=box,stone=box,glow=box}=ctx.finishSet??{};
  tile(outer-s*.083,1.63,z,.03,3.07,d-.13,'#eee9df');
  tile(x,1.63,far+.076,w-.115,3.07,.027,'#eee9df');
  box(vanity,.488,far+.36,1.24,.838,.59,wood);
  for(let j=0;j<2;j++){
   box(vanity,.299+j*.407,far+.662,1.193,.385,.051,decor.trim);
   metal(vanity,.404+j*.409,far+.713,.359,.026,.057,brass);
  }
  // Sloped porcelain rim, inset basin and waste, with a chrome mixer.
  stone(vanity,.901,far+.36,1.32,.091,.65,milk);
  cyl(vanity,.955,far+.41,.736,.041,.409,'#f5f4eb');
  cyl(vanity,.977,far+.41,.661,.012,.339,'#b5c5c1');
  cyl(vanity,.985,far+.41,.586,.009,.283,'#d9e0dd');
  cyl(vanity,.992,far+.41,.059,.008,.056,steel);
  cyl(vanity,1.062,far+.17,.06,.241,.06,'#859594');
  metal(vanity,1.166,far+.25,.069,.035,.205,'#b3c8cc');
  metal(vanity+.047,1.196,far+.17,.125,.023,.037,steel);
  block(vanity,far+.36,1.32,.65);
  metal(vanity,1.671,far+.115,1.195,1.01,.052,steel);
  k.face(vanity,1.671,far+.144,1.14,.95,(g,W,H)=>{
   // Frosted silvering, fixed highlights only. No second scene render.
   const grad=g.createLinearGradient(0,0,W,H);
   for(const [t,c] of [[0,'#ced9d9'],[.28,'#eef0eb'],[.31,'#c7d3d5'],[.71,'#9eacac'],[1,'#e4e2d6']])grad.addColorStop(t,c);
   g.fillStyle=grad;g.fillRect(0,0,W,H);
   g.fillStyle='#ebfaf732';g.fillRect(W*.61,0,W*.093,H);g.fillRect(W*.724,0,W*.02,H);
  },0,false,192);
  metal(vanity,2.215,far+.167,1.21,.053,.152,steel);
  glow(vanity,2.186,far+.195,1.16,.033,.126,milk);
  for(const side of [-1,1])for(let i=0;i<2;i++){
   const px=vanity+side*(.439+i*.126),Z=far+.284;
   const h=.17+.073*i;
   cyl(px,.952+h*.5,Z,.091,h,.091,i?color:milk);
   cyl(px,.961+h,Z,.048,.044,.049,brass);
   cyl(px,.95+h*.48,Z,.094,.046,.094,i?paper:cloth);
  }
  const tz=z+d/2-.52;
  box(outer-s*.218,.546,tz,.286,.826,.57,'#efeee8');
  metal(outer-s*.232,.965,tz,.074,.024,.148,'#a7b2b5');
  ball(outer-s*.59,.282,tz,.76,.493,.557,'#f6f6ee');
  cyl(outer-s*.56,.151,tz,.431,.286,.38,'#f2f4ee');
  cyl(outer-s*.62,.5,tz,.698,.062,.523,'#f7f7f1');
  cyl(outer-s*.62,.531,tz,.652,.02,.489,'#e7ece7');
  block(outer-s*.53,tz,.96,.62);
  const rail=outer-s*.277;
  for(const dir of [-1,1])metal(outer-s*.183,1.61,tz+dir*.328,.196,.039,.034,steel);
  metal(rail,1.61,tz,.038,.04,.721,steel);
  (ctx.fabric??box)(rail-s*.028,1.337,tz,.055,.573,.414,cloth);
  box(rail-s*.061,1.112,tz,.018,.029,.402,milk);
  cyl(shower,1.485,far+.14,.039,1.438,.039,steel);
  k.rod(shower,2.19,far+.14,shower,2.19,far+.51,.036,steel);
  cyl(shower,2.159,far+.51,.381,.051,.381,steel);
  metal(shower,.934,far+.163,.42,.071,.12,steel);
  for(let i=0;i<13;i++){
   const a=i*Math.PI/13,b=(i+1)*Math.PI/13;
   k.rod(shower-.135*Math.cos(a),.911-.46*Math.sin(a),far+.224,shower-.135*Math.cos(b),.911-.46*Math.sin(b),far+.224,.016,steel);
  }
  const seam=shower+s*.55;
  metal(seam,.038,z,.04,.04,d-.12,steel);
  metal(seam,1.18,far+.111,.047,2.28,.039,steel);
  metal(seam,2.315,far+d*.233,.047,.038,d*.416,steel);
  metal(shower,.023,far+.475,.124,.01,.124,steel);
  for(let j=-2;j<=2;j++)box(shower+j*.022,.03,far+.475,.01,.006,.098,'#2a3840');
 }
 function kitchen(a){
  const {x,z,side:s,width:w,depth:d}=a,u=x+s*(w*.5-.28);
  const {metal=box,stone=box,wash=box,glow=box}=ctx.finishSet??{};
  const n=Math.max(4,Math.round((d-.32)/.69)),len=(d-.32)/n;
  const oven=Math.max(0,Math.round((n-1)*.5-.64/len)),hob=(oven-(n-1)*.5)*len;
  const handle=decor.metal??brass;
  const panel=(dx,y,offset,width,h,depth,c)=>box(u-s*dx,y,z+offset,width,h,depth,c);
  wash(u+s*.189,1.34,z,.028,.716,d-.24,decor.wall);
  panel(0,.462,0,.601,.914,d-.32,wood);
  stone(u,.964,z,.675,.082,d-.25,'#fffaef');
  panel(.309,.082,0,.021,.131,d-.331,'#5e5042');
  glow(u-s*.201,1.654,z,.058,.019,d-.55,paper);
  for(let i=0;i<n;i++){
   const off=(i-(n-1)*.5)*len;
   panel(.014,2.069,off,.446,.793,len-.01,wood);
   for(const upper of [true,false]){
    if(!upper&&i===oven)continue;
    const dx=upper?.254:.319,h=upper?.781:.746,Y=upper?2.069:.528;
    const ink=upper?decor.wall:decor.front==='slat'?wood:decor.trim;
    panel(dx,Y,off,.038,h,len-.016,ink);
    if(decor.front==='shaker'||decor.front==='frame'){
     const rim=decor.front==='shaker'?.071:.029;
     for(const sign of [-1,1]){
      panel(dx+.026,Y+sign*(h-rim)/2,off,.018,rim,len-.016,ink);
      panel(dx+.026,Y,off+sign*(len-rim-.016)/2,.018,h-2*rim,rim,ink);
     }
    }else if(decor.front==='slat'&&!upper&&i!==n-1){
     for(let j=-4;j<=4;j++)panel(dx+.027,Y,off+j*len/10,.021,h,.032,wood);
    }
    if(decor.front!=='flush')metal(u-s*(dx+.049),upper?1.743:.813,z+off,.038,.024,len*.39,handle);
   }
   if(i===n-1)for(const h of [.339,.574]){
    panel(.342,h,off,.02,.012,len-.015,'#9e8772');
    metal(u-s*.353,h-.052,z+off,.032,.024,len*.39,handle);
   }
  }
  // Built-in oven and extractor align with the cooktop.
  panel(.351,.512,hob,.055,.715,len-.018,steel);
  panel(.383,.453,hob,.022,.455,len-.108,'#1c2b34');
  metal(u-s*.417,.69,z+hob,.055,.046,len-.106,'#b1b5b3');
  for(const j of [-1,1])cyl(u-s*.409,.791,z+hob+j*.203,.075,.054,.075,'#c0b4a1',0,0,Math.PI/2);
  panel(.03,1.017,hob,.494,.027,.821,'#212e36');
  for(const j of [-1,1]){
   cyl(u,1.035,z+hob+j*.193,.282,.014,.282,'#84908b');
   cyl(u,1.044,z+hob+j*.193,.259,.013,.259,'#263037');
  }
  metal(u,1.641,z+hob,.627,.104,.862,steel);
  glow(u-s*.321,1.633,z+hob+.02,.018,.012,.45,paper);
  metal(u,1.018,z+.477,.497,.027,.67,'#94a5a5');
  panel(.012,1.034,.477,.396,.012,.548,'#637880');
  panel(.012,1.043,.477,.337,.009,.489,'#8c9c9e');
  cyl(u-s*.022,1.053,z+.407,.069,.016,.07,steel);
  for(let i=0;i<9;i++){
   const a=i*Math.PI/9,b=(i+1)*Math.PI/9;
   k.rod(u+s*(.08+.107*Math.cos(a)),1.231+.104*Math.sin(a),z+.48,
         u+s*(.08+.107*Math.cos(b)),1.231+.104*Math.sin(b),z+.48,.028,steel);
  }
  cyl(u+s*.187,1.132,z+.48,.043,.239,.043,steel);
  for(let j=0;j<3;j++){
   const Z=z+.887+j*.147;
   cyl(u,1.12,Z,.123,.214,.123,j===1?color:milk);
   cyl(u,1.243,Z,.127,.032,.128,wood);
  }
 }
 function finish(a){
  const {type,x,z,side:s,width:w,depth:d}=a,far=z-d/2,edge=x+s*(w/2-.44);
  if(type==='lounge'){
   const tx=x-.22*s,sz=z+.34;
   const cupZ=sz-.349;
   ctx.shadow?.(tx+.022,cupZ,.292,.266,.469);
   ctx.shadow?.(tx+.017,sz+.145,extra%2?.564:.273,extra%2?.604:.246,.47);
   cyl(tx,.481,cupZ,.185,.023,.185,wood);
   cyl(tx,.534,cupZ,.101,.092,.101,paper);
   cyl(tx,.581,cupZ,.083,.006,.083,'#634232');
   box(tx+s*.065,.534,cupZ,.045,.049,.018,paper);
   if(family&&family.hobby!==1&&family.hobby!==2){
    const u=tx,v=sz+.125;
    if(family.hobby===0){
     cyl(u,.497,v,.39,.036,.39,paper);
     for(let i=0;i<3;i++)ball(u+.081*Math.sin(i*2.1),.564,v+.084*Math.cos(i*2.1),.138,.096,.137,'#d79250');
    }else if(family.hobby===3){
     box(u,.576,v,.31,.205,.14,steel);box(u-.051,.705,v,.113,.06,.09,brass);
     k.rod(u,.58,v+.06,u,.58,v+.18,.124,'#223238');
    }else if(family.hobby===4){
     box(u,.511,v,.424,.055,.424,'#ce9354');
     for(let j=-3;j<=3;j++){
      box(u+.05*j,.54,v,.003,.003,.37,wood);box(u,.54,v+.05*j,.37,.003,.003,wood);
      cyl(u+.05*j,.553,v+.05*((j*j)%6-2),.041,.022,.041,j%2?paper:steel);
     }
    }else for(let j=-1;j<=1;j++){
     cyl(u+.124*j,.571,v,.097,.19,.097,inks[j+2]);cyl(u+.124*j,.68,v,.112,.018,.112,wood);
    }
   }else if(family?family.hobby===1:extra%2){
    box(tx,.483,sz+.128,.395,.036,.469,paper,.165);
    box(tx,.504,sz+.128,.398,.009,.47,color,.165);
    for(let j=0;j<4;j++)box(tx-.03,.51,sz+.061+j*.016,.196,.004,.008,paper,.165);
   }else{
    ball(tx,.548,sz+.088,.173,.18,.181,paper);
    cyl(tx,.634,sz+.088,.073,.093,.073,paper);
    for(let i=-2;i<=2;i++){
     const Y=.84+Math.cos(i*2)*.081,px=tx+i*.055,pz=sz+.089+.087*i;
     k.rod(tx,.676,sz+.088,px,Y,pz,.007,'#526743');
     ball(px,Y,pz,.067,.033,.137,i%2?'#637e51':'#829469',i*.73,.31);
    }
   }
   if(extra%3===0&&far>-plan.D+.01){
    box(x,1.83,far+.175,1.85,1.07,.067,'#242d35');
    box(x,1.83,far+.22,1.77,.99,.035,'#3b4c55');
    for(let j=0;j<5;j++)box(x-.46+j*.218,1.83,far+.244,.12,.13+(j%3)*.13,.012,inks[j]);
   }
  }else if(type==='kitchen'){
   if(plan.zones.some(r=>r.type==='dining')){
    const fx=x-s*.67;
    box(fx,1.01,far+.49,.86,2.02,.82,'#bfc4c2');
    block(fx,far+.49,.86,.83);
    box(fx,1.19,far+.91,.851,.048,.023,steel);
    box(fx,1.58,far+.932,.028,.73,.03,steel);
    for(let j=0;j<4;j++)box(fx-.26+j*.128,1.6+j%2*.094,far+.95,.081,.108,.016,inks[j]);
   }
   kitchen(a);
  }else if(type==='bed'){
   const px=x+s*.38;
   const width=d<4?1.55:1.91;
   if(!decor.headboard){
    (ctx.finishSet?.soft??((_,...args)=>box(...args)))('seat',px,.917,far+.268,width+.023,.646,.089,cloth);
    for(const j of [-1,0,1])box(px+j*width*.258,.95,far+.313,.013,.471,.011,decor.wall);
   }
   if(extra%2)lamp(x,far+2.28);
  }
 }
 return {area,finish,salon};
}
