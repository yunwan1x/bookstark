// The living room looks south to the enclosed laundry balcony. The hall and TV sit on the east side.
import {landmarkKit} from '../landmarks/landmark-kit.js';
export function stockHanger(rod,x,z,top,neck,shoulder,half){
 rod(x,top,z,x,neck,z,.013,'#b4b7b1');
 rod(x,neck,z,x-half,shoulder,z,.013,'#c1c2b8');
 rod(x+half,shoulder,z,x,neck,z,.013,'#c1c2b8');
}
export function furnish201({T,m,root,k,b,solid,owned,rounded,random}){
 const white='#eeeae2',honey='#bd986f',edge='#92734f',metal='#465051',charcoal='#222a2d';
 function local(name,x,z,yaw,build,material){
   const group=new T.Group();group.name=name;group.position.set(x,0,z);group.rotation.y=yaw;root.add(group);
   const p=landmarkKit(T,material??m,group,()=>0);build(p,group);p.finish();return group;
 }
 function print(p,x,y,z,w,h,draw){p.face(x,y,z,w,h,draw,0,false,256);}
 function ring(p,x,y,z,r,width,col){for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
   p.rod(x+r*Math.cos(a),y+r*Math.sin(a),z,x+r*Math.cos(b),y+r*Math.sin(b),z,width,col);}}
 const palette=['#f0e9d9','#75a7b8','#ad6d58','#d1b469','#78968c','#d6dad4','#777d90','#bd8793'];
 // Rounded leather and separate seams allow the seat cushions to catch the daylight.
 const leather=new T.MeshStandardMaterial({roughness:.44,metalness:.025});leather.defines={MZ_INTERIOR_FINISH:1};owned.push(leather);
 local('黑色皮沙发',3.12,7.76,Math.PI/2,p=>{
   p.box(0,.23,0,2.53,.27,.81,'#283034');
   for(let i=0;i<3;i++){const x=(i-1)*.77;
     p.box(x,.42,.075,.755,.20,.65,'#303a3e');p.box(x,.68,-.30,.764,.56,.19,'#353e41',0,-.10);
     p.box(x,.91,-.29,.71,.17,.17,'#364044');p.box(x,.498,.337,.70,.013,.017,'#475053');}
   for(const side of [-1,1]){p.box(side*1.22,.51,.01,.15,.35,.82,'#323b40');p.box(side*1.22,.69,.02,.15,.055,.78,'#434c4e');}
 },{...m,unit:rounded,shape:leather});solid(3.12,7.76,.83,2.58);
 local('沙发旁的矮柜与平板',3.10,6.06,0,p=>{
   p.box(0,.29,0,.82,.54,.68,'#d9d4c8');p.box(0,.58,0,.84,.055,.70,white);
   p.box(.13,.70,.06,.44,.028,.27,'#555959');p.box(-.15,.73,.09,.39,.043,.25,'#dac5a3',.22);
   p.box(-.05,.78,-.04,.24,.38,.055,'#7395ab',0,-.19);p.box(-.05,1.02,-.045,.53,.32,.033,'#4c6d8f',0,-.14);
   p.rod(-.14,.93,.045,-.32,.76,.13,.008,'#e1ded4');p.rod(-.32,.76,.13,-.37,.60,.15,.008,'#e1ded4');
   p.box(.25,.63,.18,.049,.025,.16,charcoal);p.box(-.24,.642,.18,.19,.036,.12,'#adc4c2');
 });solid(3.10,6.06,.85,.68);
 local('走廊旁的开放木格书架',5.88,6.41,-Math.PI/2,p=>{
   const w=1.38,d=.34,rows=5,h=2.12;
   for(let j=0;j<=rows;j++)p.box(0,.055+j*h/rows,0,w,.029,d,honey);
   for(let i=0;i<=3;i++)p.box(-w/2+i*w/3,1.116,0,.035,h+.045,d,honey);
   for(let row=0;row<rows;row++)for(let col=0;col<3;col++){
     const x=(col-1)*w/3,y=.073+row*h/rows;
     if((col+row)%3===1){
       for(let i=0;i<6;i++){const bx=x-.168+i*.049,bh=.19+random()*.12,sub=palette[(col*3+row+i)%8];
         p.box(bx,y+bh*.5,-.015,.036,bh,.20,sub,0,0,i===5?-.15:0);
         p.box(bx,y+bh*.64,.088,.021,.010,.006,'#ded9c8');}
     }else if(row===1&&col===2){
       for(let i=0;i<6;i++){const a=-.28+i*.12,bx=x-.13+i*.043;
         p.box(bx,y+.14,0,.027,.271+i%3*.025,.21,palette[(i+1)%8],0,0,a);
         p.box(bx-.12*Math.sin(a),y+.24,.108,.022,.032,.006,'#eae4d5',0,0,a);}
     }else if(row===3&&col===2){p.cyl(x,y+.125,0,.21,.25,.21,'#d4cab3');p.cyl(x,y+.269,0,.22,.055,.22,'#a79473');}
     else{for(let i=0;i<4+col;i++){const a=random()*.09-.045;
       p.box(x+.009*i,y+.012+i*.023,0,.34-random()*.06,.017,.235,palette[(row*2+i)%8],a);
       p.box(x+.009*i,y+.022+i*.023,.002,.30,.006,.225,'#e5decf',a);}}
   }
   for(const [x,y,col] of [[.03,.91,'#e0e0d5'],[.15,.89,'#738e9c']]){
     for(let j=0;j<14;j++){const a=j*.37,bb=(j+1)*.37;p.rod(x+.061*Math.sin(a),y-.12+.13*Math.cos(a),.177,
       x+.061*Math.sin(bb),y-.12+.13*Math.cos(bb),.177,.007,col);}
     p.rod(x,y,.17,x+.014,y+.085,.12,.008,col);
   }
   for(const [xx,yy] of [[-.46,.115],[-.02,1.37],[.41,1.79]])print(p,xx,yy,.123,.29,.064,(g,w,h)=>{
     g.fillStyle='#e4dcc8';g.fillRect(0,0,w,h);g.fillStyle='#5b7280';g.font='bold '+Math.floor(h*.74)+'px sans-serif';
     g.fillText(yy<.2?'生活手册':yy>1.5?'自然观察':'城市画报',w*.04,h*.8,w*.92);
   });
   p.cyl(.08,.995,.06,.09,.12,.09,'#d7ddd3');for(let j=0;j<4;j++)p.rod(.055+j*.015,1.02,.06,.043+j*.025,1.14,.07,.011,palette[j]);
 });solid(5.88,6.41,.34,1.41);
 local('书架边的红色收纳桶',5.57,7.22,0,p=>{p.cyl(0,.19,0,.27,.33,.27,'#ad493c');
   for(const y of [.031,.355])p.cyl(0,y,0,.283,.025,.283,'#a5ada6');p.cyl(0,.37,0,.241,.022,.241,'#bec6bd');});
 local('电视、木脚架与落地扇',5.78,8.04,-Math.PI/2,p=>{
   p.box(0,1.23,0,1.50,.89,.055,'#242a29');p.box(0,1.23,.033,1.456,.84,.014,'#151e24');
   print(p,0,1.24,.044,1.44,.82,(g,w,h)=>{const grad=g.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#344044');grad.addColorStop(.50,'#172025');grad.addColorStop(1,'#10181d');g.fillStyle=grad;g.fillRect(0,0,w,h);});
   for(const s of [-1,1])p.rod(s*.38,.07,.16,s*.19,.88,0,.046,honey);
   p.box(0,.25,0,1.08,.06,.45,honey);p.box(.25,.33,.03,.32,.08,.24,'#f0e9dc');
   const x=1.01,z=.12;p.cyl(x,.035,z,.36,.062,.34,charcoal);p.cyl(x,.54,z,.035,.98,.035,charcoal);
   p.ball(x,1.09,z,.35,.35,.13,'#374043');
   for(let j=0;j<4;j++){const a=j*Math.PI/2;p.ball(x+.079*Math.cos(a),1.09+.079*Math.sin(a),z+.07,.15,.075,.024,'#586465',0,0,a);}
   for(const r of [.079,.13,.186])ring(p,x,1.09,z+.093,r,.008,'#424a49');
   for(let i=0;i<16;i++){const a=i*Math.PI/8;p.rod(x,1.09,z+.11,x+.185*Math.cos(a),1.09+.185*Math.sin(a),z+.093,.005,'#59615e');}
   p.cyl(x,1.09,z+.115,.044,.015,.044,'#444e4d',0,Math.PI/2);
 });solid(5.75,8.04,.53,1.55);solid(5.66,9.05,.36,.36);
 // The white wall radiator and bins form a small play corner beside the bedroom door.
 local('暖气片与玩具角',7.82,5.69,0,p=>{
   p.box(0,.47,0,1.04,.57,.075,'#edece5');
   for(let i=0;i<21;i++)p.box(-.476+i*.047,.47,.042,.021,.52,.019,'#d6d8cf');
   p.rod(.53,.66,0,.64,.66,0,.040,'#a4aaa4');p.cyl(.64,.68,0,.061,.084,.061,white);
   for(const [x,z,w,col] of [[-.38,.24,.33,'#6b9eac'],[.32,.32,.43,'#d3aa49']]){
     p.box(x,.035,z,w,.043,.27,col);
     for(const s of [-1,1]){p.box(x+s*(w/2-.01),.12,z,.022,.18,.27,col);p.box(x,.12,z+s*.123,w,.18,.024,col);}
     for(let i=0;i<6;i++)p.box(x+(i%3-1)*.074,.15+Math.floor(i/3)*.045,z,.061,.055,.096,palette[i]);}
   p.ball(-.07,.093,.56,.21,.15,.13,'#ae5546');p.ball(-.15,.18,.57,.11,.14,.12,'#bd6455');
   for(const xx of [-.13,-.01])for(const zz of [.51,.59])p.ball(xx,.046,zz,.061,.08,.049,'#7a5343');
   p.ball(-.15,.266,.56,.043,.09,.038,'#87483e');
 });solid(7.82,5.83,1.17,.50);
 local('过道收纳柜与挂衣格',9.14,5.71,0,p=>{
   const x=-.48;
   p.box(x,1.14,-.094,1.12,2.25,.026,'#a38768');
   for(const u of [-1.03,-.31,.08])p.box(u,1.14,.045,.024,2.28,.32,honey);
   for(const y of [.045,.43,1.59,2.27])p.box(x,y,.05,1.14,.031,.34,honey);
   for(const u of [-.76,-.20])p.box(u,1.94,.22,.546,.63,.038,'#d9d1bf');
   p.box(-.67,.245,.215,.69,.35,.032,'#d3cbb7');
   p.rod(-.96,1.49,.083,-.39,1.49,.083,.019,'#a3aca3');
   p.rod(-.81,1.40,.10,-.71,1.48,.10,.012,metal);p.rod(-.71,1.48,.10,-.61,1.40,.10,.012,metal);
   p.box(-.72,1.11,.13,.31,.51,.086,'#365d58',0,0,.05);
   for(const side of [-1,1])p.box(-.72+side*.166,1.22,.13,.112,.27,.084,'#3d635e',0,0,side*.31);
   p.box(-.72,1.23,.18,.009,.35,.008,'#344f49');p.box(-.65,1.24,.18,.046,.041,.009,'#b0beb1');
   p.box(-.11,.765,.13,.29,.34,.16,'#b1ac8c');p.rod(-.18,.93,.14,-.15,1.04,.14,.013,edge);p.rod(-.15,1.04,.14,-.05,.93,.14,.013,edge);
   for(const u of [-.14,.016])p.ball(u,.52,.13,.12,.096,.18,'#5d685e');
 });solid(8.66,5.79,1.15,.38);
 local('浅木平门与黑色把手',7.17,5.53,Math.PI/2,p=>{
   // Open against the jamb, preserving the full measured opening into the main bedroom.
   p.box(-.40,1.08,0,.79,2.12,.045,honey);p.cyl(-.69,1.01,.032,.063,.026,.065,'#353a39',0,Math.PI/2);
   p.box(-.642,1.013,.065,.125,.026,.033,'#343b3a');for(const y of [.23,1.84])p.cyl(-.022,y,0,.023,.087,.023,charcoal);
 });solid(7.17,5.94,.052,.82);
 for(const [z,tone] of [[7.06,'#bad0bb'],[7.83,'#b6c7c6'],[8.59,'#aec1b8']]){
   k.face(2.658,1.79,z,.49,.67,(g,w,h)=>{g.fillStyle='#eee5d3';g.fillRect(0,0,w,h);g.fillStyle=tone;g.fillRect(4,4,w-8,h-8);
     for(let j=0;j<80;j++){g.globalAlpha=.16+random()*.3;g.fillStyle=palette[j%8];g.beginPath();g.ellipse(w*random(),h*random(),w*.09,h*.04,random()*3,0,7);g.fill();}g.globalAlpha=1;},Math.PI/2,false,128);
 }
 // Washer lies along the east return. From the sofa it appears to the left of the central window.
 local('阳台洗衣柜',5.77,10.08,-Math.PI/2,p=>{
   p.box(0,.45,0,1.42,.87,.53,honey);p.box(0,.91,.01,1.47,.062,.60,'#edeade');
   const x=.36;p.box(x,.45,.277,.64,.83,.047,'#939c99');
   p.cyl(x,.46,.313,.48,.074,.48,'#4c5554',0,Math.PI/2);p.cyl(x,.46,.353,.37,.017,.37,'#64716e',0,Math.PI/2);
   ring(p,x,.46,.368,.194,.018,'#c0c7c1');
   p.box(x,.785,.311,.51,.087,.016,'#d3d8ce');p.box(x-.13,.787,.322,.15,.045,.014,'#53625e');
   for(const xx of [-.55,-.20])p.box(xx,.46,.279,.33,.79,.032,honey);
   p.ball(-.32,.99,.02,.40,.14,.26,'#adbdb0');p.cyl(-.59,1.06,-.12,.095,.24,.095,'#cf9280');
 });solid(5.77,10.08,.60,1.48);
 local('晾衣杆和衣架',5.69,10.04,0,p=>{
   p.rod(0,2.54,-.65,0,2.54,.70,.025,'#dfdfd3');
   for(let i=0;i<4;i++){const z=-.45+i*.29;
     stockHanger(p.rod,0,z,2.53,2.45,2.35,.16);
     p.box(0,2.10,z,.32,.49,.057,['#465d68','#e1d7c2','#57657a','#bfae98'][i],.13*i);
   }
 });
 local('儿童滑板车',4.58,10.52,Math.PI/2,p=>{
   for(const z of [-.25,.24])p.cyl(0,.075,z,.14,.050,.14,'#3e4948',Math.PI/2,Math.PI/2);
   p.box(0,.105,0,.14,.046,.50,'#b0c947');p.rod(0,.11,.20,0,.66,.24,.032,'#b9cc5e');
   p.box(0,.67,.24,.26,.036,.043,'#485852');
 });solid(4.58,10.52,.53,.17);
 local('纱帘和窗顶风口',4.35,9.29,0,p=>{
   p.box(0,2.62,0,3.41,.16,.19,'#eeeae0');
   for(let j=0;j<4;j++)p.box(0,2.61+j*.019,-.105,2.86,.007,.009,'#b7b8ae');
   for(const side of [-1,1])for(let j=0;j<9;j++){const x=side*(1.30+j*.037);
     p.cyl(x,1.34,-.06+.032*Math.sin(j*1.74),.058,2.52,.075,j%2?'#eeeae1':'#dfdcd1');}
 });
 k.ball(5.55,.15,9.05,.29,.29,.29,'#83a8c0');
 const glass=new T.MeshPhysicalMaterial({color:'#c0d3ce',roughness:.18,metalness:.02,transparent:true,opacity:.12,depthWrite:false,side:T.DoubleSide});owned.push(glass);
 local('封窗、开启的侧窗和把手',4.35,10.86,0,(p,group)=>{
   const frame='#70807e';
   p.box(0,.334,0,3.51,.66,.12,'#e3ded1');p.box(0,.674,0,3.51,.048,.17,'#b8bdb4');
   p.box(0,2.55,0,3.51,.35,.14,'#e8e5da');
   for(const x of [-1.70,-.82,.82,1.70])p.box(x,1.52,0,.055,1.75,.076,frame);
   for(const y of [.70,2.377])p.box(0,y,0,3.46,.048,.08,frame);
   for(const side of [-1,1]){p.box(side*1.26,1.07,0,.88,.042,.071,frame);
     const angle=side*.22,z=-.093;
     for(const y of [1.10,2.35])p.box(side*1.26,y,z,.83,.043,.043,frame,angle);
     p.box(side*.86,1.72,z-.087,.035,1.27,.041,frame);p.box(side*.89,1.73,z-.12,.067,.093,.025,'#b6bab2');}
   const pane=new T.Mesh(m.panel,glass);pane.position.set(0,1.54,0);pane.scale.set(3.42,1.66,1);group.add(pane);
 });solid(4.35,10.86,3.51,.13);
}
