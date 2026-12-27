import {civicCatalog} from './civic-catalog.js';
import {benchSlats,binBodyAndLid,rodBetween} from './landmark-kit.js';

const steel='#778783',iron='#445451',stone='#b3afa0',oak='#ab8160',cream='#e6d9bd',ink='#303c40';
const goods=['#ae6555','#638d84','#ddbc78','#6d839c','#ae9472','#d6caa9'];
const recycleBinProfile={body:{y:.55,w:.61,h:1.01,d:.68},lid:{y:1.09,w:.68,h:.10,d:.76}};
const recyclePaints=['#667772','#4b8797','#8b9168','#a26352'];
const civicBenchSlats={
 seat:{count:4,y:.49,z:-.17,step:.105,h:.06,d:.087},
 back:{count:3,y:.66,z:-.25,step:.112,h:.09,d:.06}
};
export function civicGeometry(T,shapes,art,kind,variation){
 const key=civicCatalog[kind][0],color=variation?'#497b77':'#426b7a';
 const wood=variation?'#936e54':oak;
 const solid={p:[],n:[],c:[],u:[]},glass={p:[],n:[],c:[],u:[]},pose=new T.Object3D(),tint=new T.Color(),v=new T.Vector3(),normal=new T.Vector3();
 // These two models use the original stock index within each transformed
 // piece. Never weld across pieces, and keep each original triangle order.
 const indexed=key==='flowers'||key==='nursery';
 if(indexed){solid.i=[];glass.i=[];}
 function piece(geom,x,y,z,w,h,d,col,yaw=0,pitch=0,roll=0,print=null,bag=solid){
  const g=shapes[geom],a=g.attributes,idx=g.index;
  pose.position.set(x,y,z);pose.rotation.set(pitch,yaw,roll,'YXZ');pose.scale.set(w,h,d);pose.updateMatrix();tint.set(col);
  const [l,b,r,t]=art.uv[print??'empty'];
  const seen=indexed?new Map():null;
  for(let j=0;j<(idx?.count??a.position.count);j++){const i=idx?idx.getX(j):j;
   if(seen){
    let row=seen.get(i);
    if(row!==undefined){bag.i.push(row);continue;}
    row=bag.p.length/3;seen.set(i,row);bag.i.push(row);
   }
   v.fromBufferAttribute(a.position,i).applyMatrix4(pose.matrix);
   normal.fromBufferAttribute(a.normal,i);normal.set(normal.x/w,normal.y/h,normal.z/d).normalize().applyQuaternion(pose.quaternion);
   bag.p.push(v.x,v.y,v.z);bag.n.push(normal.x,normal.y,normal.z);bag.c.push(tint.r,tint.g,tint.b);
   bag.u.push(print?l+a.uv.getX(i)*(r-l):(l+r)/2,print?b+a.uv.getY(i)*(t-b):(b+t)/2);
  }
 }
 const B=(...v)=>piece('box',...v),C=(...v)=>piece('cyl',...v),S=(...v)=>piece('ball',...v);
 const face=(x,y,z,w,h,id,yaw=0,pitch=0)=>piece('panel',x,y,z,w,h,1,'#fff',yaw,pitch,0,id);
 const pane=(x,y,z,w,h,ang=0)=>piece('panel',x,y,z,w,h,1,'#fff',ang,0,0,null,glass);
 function rod(x,y,z,X,Y,Z,d,col){rodBetween(C,x,y,z,X,Y,Z,d,col);}
 function tag(x,y,z,w,h,id=key){B(x,y,z,w+.035,h+.035,.045,steel);face(x,y,z+.024,w,h,id);}
 function bench(x,z,w){for(const dx of [-.35,.35]){B(x+dx*w,.25,z,.09,.50,.49,iron);B(x+dx*w,.60,z-.24,.08,.70,.07,iron);}
  benchSlats(B,x,z,w,civicBenchSlats,[wood]);}
 function plant(x,z,w,h,j){
  C(x,.13,z,w*.58,.25,w*.58,'#9a765e');
  for(let n=0;n<5;n++){const a=n*2.40+j,X=x+Math.cos(a)*w*.24,Z=z+Math.sin(a)*w*.24;
   rod(x,.21,z,X,h*.74,Z,.027,'#687d55');S(X,h*.68,Z,w*.35,h*.43,w*.30,n%2?'#688c63':'#91a573',a,0,.30*Math.sin(a));}}
 function wheel(x,y,z,d,right=true){C(x,y,z,d,.10,d,ink,right?0:Math.PI/2,Math.PI/2);C(x,y,z+(right?.053:0),d*.56,.112,d*.56,steel,right?0:Math.PI/2,Math.PI/2);}
 function rack(x,y,z,w,h){for(const s of [-1,1])B(x+s*w*.48,y+h/2,z,.065,h,.42,steel);for(let j=0;j<3;j++)B(x,y+j*h*.39,z,w,.055,.47,wood);}
 if(key==='shelter'){
  B(0,.064,0,4.76,.12,1.68,stone);for(const x of [-2.12,-.66,1.99])B(x,1.28,-.62,.084,2.48,.11,steel);
  B(0,2.57,0,4.85,.11,1.82,color,0,-.053);B(0,2.45,.84,4.85,.16,.09,cream);
  pane(-.21,1.37,-.61,3.66,1.73);B(0,.64,-.61,4.2,.074,.072,steel);
  bench(-.75,-.25,2.45);tag(1.38,1.32,-.51,.88,1.20,'map');tag(1.38,2.05,-.51,.90,.24);tag(-1.22,1.83,-.53,.67,.40,'route');
 }else if(key==='press'){
  B(0,.13,0,2.66,.22,1.72,iron);B(0,.69,0,2.60,1.03,1.59,'#527b72');B(0,1.72,-.74,2.60,1.04,.065,cream);
  for(const x of [-1.23,1.23])B(x,1.69,0,.09,1.08,1.55,steel);
  B(0,2.34,0,2.85,.17,2.01,color);tag(0,2.23,.84,1.80,.31);
  B(0,1.22,.60,2.73,.09,.71,wood);
  for(let j=0;j<5;j++){const x=-1.03+j*.51;B(x,1.30,.61,.47,.10,.46,cream);face(x,1.357,.61,.45,.42,'paper'+j%3,0,-Math.PI/2);}
  for(let j=0;j<4;j++){const x=-.94+j*.62;face(x,1.70,-.68,.52,.64,'paper'+j%3);}
  for(let j=0;j<3;j++)face(-.80+j*.80,.73,.804,.64,.64,'paper'+j%3);
 }else if(key==='vending'){
  B(0,.11,0,1.20,.18,.84,iron);B(0,1.04,0,1.18,1.78,.80,variation?'#a65447':'#488980');
  B(-.15,1.17,.409,.72,1.07,.038,'#b6c7be');for(let j=0;j<3;j++)for(let i=0;i<4;i++){const x=-.42+i*.172,y=.78+j*.306;
   C(x,y+.10,.452,.104,.211,.104,goods[(i+j)%6]);C(x,y+.225,.451,.055,.045,.056,cream);B(x,y-.025,.449,.15,.026,.09,steel);}
  pane(-.16,1.20,.498,.74,1.03);B(.393,1.18,.42,.17,.31,.055,ink);face(.393,1.18,.453,.141,.25,'panel');
  tag(0,1.78,.405,.97,.21);B(-.09,.424,.409,.71,.255,.036,ink);B(-.09,.295,.443,.74,.035,.10,steel);
 }else if(key==='post'){
  B(0,.105,0,.70,.18,.66,stone);C(0,.55,0,.43,.82,.43,'#3a6254');B(0,1.03,0,.70,.74,.59,'#42755f');
  B(0,1.43,.012,.80,.10,.68,'#375b4e',0,-.05);B(0,1.22,.30,.52,.072,.02,ink);face(0,.96,.303,.54,.34,'postal');C(.20,.75,.306,.036,.018,.036,steel,0,Math.PI/2);
 }else if(key==='charge'){
  B(0,.10,0,1.50,.16,.94,stone);B(0,.96,-.12,.70,1.62,.40,'#dde1d6');B(0,1.74,-.12,.72,.11,.43,color);
  tag(0,1.35,.095,.47,.37,'panel');B(.29,.86,.105,.10,.24,.10,ink);
  for(const s of [-1,1]){const x=s*.43;rod(x,1.28,0,x+s*.17,.53,.10,.046,ink);rod(x+s*.17,.53,.10,x+s*.13,.36,.19,.046,ink);rod(x+s*.13,.36,.19,x,.78,.17,.045,ink);}
  for(const x of [-.62,.62]){C(x,.31,.31,.095,.47,.095,'#bf9d48');C(x,.36,.31,.099,.082,.099,ink);}
 }else if(key==='fitness'){
  for(const x of [-1.12,.21,1.14]){C(x,.78,0,.12,1.46,.12,'#3c8b88');C(x,1.53,0,.15,.085,.15,'#dfad5d');}
  for(const x of [-.83,-.32,.57,.92]){rod(x,1.36,.03,x-.073,.33,.24,.065,'#c49750');B(x-.084,.31,.24,.33,.075,.34,iron);}
  rod(-1.12,1.35,.04,1.14,1.35,.04,.078,steel);rod(.21,1.02,.02,1.15,1.02,.02,.075,steel);
 }else if(key==='pingpong'){
  B(0,.78,0,1.52,.075,2.74,'#3a7885');for(const s of [-1,1]){B(s*.742,.822,0,.018,.011,2.72,cream);B(0,.822,s*1.35,1.50,.011,.02,cream);}
  B(0,.821,0,.018,.011,2.70,cream);for(const x of [-.60,.60])for(const z of [-1.03,1.03])B(x,.39,z,.095,.74,.09,iron);
  for(const x of [-.79,.79])C(x,.91,0,.04,.23,.04,iron);B(0,1.003,0,1.62,.022,.023,cream);
  for(let j=0;j<8;j++)B(0,.84+j*.02,0,1.59,.007,.009,'#647071');for(let j=0;j<40;j++)B(-.76+j*.039,.917,0,.008,.16,.009,'#536461');
 }else if(key==='repair'){
  B(0,.08,0,2.23,.12,.95,stone);B(-.36,.82,-.03,.18,1.44,.22,color);B(-.28,1.51,0,.66,.10,.39,iron);
  for(let j=0;j<4;j++){const x=-.51+j*.114;rod(x,1.35,.11,x-.034,.72+j*.07,.18,.022,ink);B(x-.034,.68+j*.07,.18,.072,.16,.065,goods[j]);}
  C(.68,.40,.08,.16,.66,.16,steel);rod(.68,.7,.08,.68,1.09,.08,.042,steel);B(.68,1.10,.08,.40,.074,.072,ink);
  rod(.74,.65,.10,.89,.18,.16,.033,ink);tag(-.48,1.13,-.05,.68,.33);
 }else if(key==='laundry'){
  for(const x of [-1.30,1.30]){B(x,.10,0,.42,.16,.84,stone);rod(x,.12,0,x,1.90,0,.078,steel);}
  rod(-1.42,1.90,0,1.42,1.90,0,.053,steel);
  for(let j=0;j<4;j++){const x=-.97+j*.62;rod(x-.21,1.69,0,x,1.84,0,.018,iron);rod(x,1.84,0,x+.21,1.69,0,.018,iron);
   const c=goods[(j+variation)%6];B(x,1.29,0,.42,.81,.05,c,0,0,.028*Math.sin(j));B(x,.90,.018,.42,.04,.06,cream);
   if(j%2===0)for(const s of [-1,1])B(x+s*.255,1.58,0,.16,.23,.051,c,0,0,s*.40);}
 }else if(key==='flowers'||key==='nursery'){
  const raised=key==='nursery';B(0,raised?.68:.24,0,3.1,raised?.12:.42,1.34,raised?wood:'#adac97');B(0,raised?.78:.47,0,2.96,.08,1.20,'#655946');
  if(raised)for(const x of [-1.32,1.32])for(const z of [-.49,.49])B(x,.34,z,.09,.68,.09,iron);
  const floor=raised?.82:.53;
  for(let j=0;j<3;j++)for(let i=0;i<7;i++){const x=-1.23+i*.41,z=-.42+j*.39,h=.16+.08*Math.sin(i+j);
   if(raised)C(x,floor+.09,z,.26,.17,.25,'#a07559');
   for(let q=0;q<3;q++){const a=q*2.3+i;S(x+.064*Math.cos(a),floor+h+.08,z+.074*Math.sin(a),.18,.28,.16,q%2?'#819552':'#5f835b',a,.3);}
   if((i+j)%3!==1)for(let q=0;q<3;q++)S(x+.058*Math.cos(q*2),floor+h+.22,z+.069*Math.sin(q*2),.094,.064,.089,['#cc8777','#dfbf78','#b59bb0'][(i+j+variation)%3]);}
 }else if(key==='freight'){
  for(const x of [-.81,.18]){for(let j=0;j<5;j++)B(x,.18,-.56+j*.23,.91,.065,.18,wood);
   for(const z of [-.49,.28])B(x,.08,z,.87,.12,.14,wood);
   for(let j=0;j<3;j++){B(x,.36+j*.29,-.13,.78-j*.08,.27,.76,'#b5966d');B(x,.36+j*.29,.26,.078,.27,.015,'#ded1aa');}}
  for(const z of [.17,.58])B(.98,.13,z,1.03,.11,.10,'#cc9c46');
  rod(1.42,.12,.39,1.58,1.02,.39,.065,iron);B(1.56,1.06,.39,.13,.06,.41,iron);wheel(1.40,.13,.51,.23);
 }else if(key==='sweep'){
  B(.79,.60,-.12,.83,.72,.80,'#799284');B(.79,.99,-.12,.92,.09,.88,'#557365');B(.79,.78,.29,.52,.20,.025,'#d1ceae');
  for(const x of [.47,1.12])wheel(x,.23,-.05,.41);rod(1.16,.9,-.17,1.42,1.21,-.17,.061,steel);B(1.42,1.21,-.17,.06,.06,.50,iron);
  C(.19,.24,-.26,.31,.44,.31,'#c69659');rod(.15,.19,-.25,.26,1.34,-.28,.035,wood);
  for(let j=0;j<12;j++)B(-1.29+.19*(j%5),.026,.24+.15*Math.sin(j*2),.091,.022,.044,goods[(j%3)*2],j*.47);
 }else if(key==='scope'){
  B(0,.09,0,1.3,.15,1.08,stone);C(0,.67,0,.17,1.12,.17,'#536b6b');C(0,.40,0,.28,.11,.28,steel);
  for(const s of [-1,1]){B(s*.16,1.29,0,.065,.40,.09,steel);C(s*.077,1.48,.02,.135,.57,.135,'#44636b',0,1.48);C(s*.077,1.51,.32,.13,.075,.13,ink,0,1.48);}
 }else if(key==='wash'){
  B(0,.51,-.03,1.92,.91,.65,'#b8b3a0');B(0,.99,0,2.07,.12,.93,'#d8d6c2');B(0,1.20,-.43,2.05,.37,.093,'#a5b8ae');
  for(const x of [-.49,.49]){S(x,1.046,.06,.60,.04,.37,'#536e72');rod(x,1.03,-.30,x,1.31,-.30,.045,steel);rod(x,1.30,-.30,x,1.30,-.09,.045,steel);}
  tag(.65,1.60,-.44,.60,.38,'water');
 }else if(key==='books'){
  for(const x of [-.59,.59])B(x,.41,0,.12,.8,.17,wood);
  B(0,1.13,-.35,1.45,1.08,.06,wood);rack(0,.68,-.10,1.47,1.05);B(0,1.83,-.05,1.67,.10,.96,color,0,-.08);
  for(let j=0;j<2;j++)for(let i=0;i<9;i++)B(-.56+i*.14,.87+j*.39,-.08,.11,.25+(i%3)*.035,.27,goods[(i+j+variation)%6],0,0,i%4===0?.075:0);
  tag(0,1.67,.13,1.34,.21);B(0,.65,.31,1.51,.07,.43,wood);
 }else if(key==='van'){
  B(0,.52,0,4.33,.30,1.67,iron);B(-.67,1.44,0,2.93,1.49,1.68,variation?'#c1ccbf':'#ced2c6');
  B(1.48,.98,0,1.26,.69,1.65,color);B(1.38,1.57,0,1.04,.56,1.58,'#5e7578');B(1.39,1.90,0,1.20,.11,1.72,color);
  for(const z of [-.818,.818]){B(1.33,1.58,z,.07,.57,.04,color);B(-.66,1.26,z*1.034,2.79,.13,.016,color);}
  for(const x of [-1.47,1.40])for(const z of [-.82,.82])wheel(x,.42,z,.71);for(const z of [-.55,.55])B(2.12,.92,z,.065,.13,.34,cream);
  tag(-.59,1.69,.849,1.20,.47);B(-2.15,1.39,0,.045,1.43,.045,steel);
 }else if(key==='pergola'){
  for(const x of [-1.69,1.69])for(const z of [-.92,.92])B(x,1.35,z,.135,2.66,.15,wood);
  for(const z of [-.95,.95])B(0,2.60,z,3.98,.19,.17,wood);
  for(let j=0;j<11;j++)B(-1.84+j*.369,2.73,0,.15,.13,2.46,wood);
  for(let j=0;j<13;j++)S(-1.72+j*.27,2.81+.04*Math.sin(j),.84*Math.sin(.63*j),.46,.15,.51,j%2?'#75905e':'#91a573');
  bench(0,-.65,2.7);
 }else if(key==='slide'){
  for(const x of [-1.27,-.64])for(const z of [-.46,.46])B(x,.86,z,.066,1.69,.066,'#7e8678');
  B(-.96,1.20,0,.95,.15,1.07,wood);B(-.96,2.27,0,1.3,.15,1.35,'#b76b54',0,0,.09);
  for(const z of [-.42,.42]){rod(-.58,1.42,z,1.31,.39,z,.11,'#ca8658');rod(-1.75,.07,z,-1.26,1.19,z,.06,color);}
  for(let j=0;j<5;j++)B(-1.67+j*.084,.20+j*.20,0,.14,.065,.83,wood);
  B(.33,.74,0,2.14,.075,.80,'#b9c6bd',0,0,-.51);B(1.45,.24,0,.50,.065,.80,'#b9c6bd');
 }else if(key==='clock'){
  B(0,.12,0,.75,.19,.65,stone);C(0,1.37,0,.17,2.58,.17,'#536b62');
  C(0,2.88,0,1.13,.22,1.13,'#495a53',0,Math.PI/2);face(0,2.88,.122,1.08,1.08,'dial');face(0,2.88,-.122,1.08,1.08,'dial',Math.PI);
  // Keep the old dial and pole; reuse solid cylinders for the clock's ornamental foot and collars.
  C(0,.25,0,.35,.07,.35,'#495a53');C(0,.34,0,.31,.11,.31,steel);
  C(0,.79,0,.24,.79,.24,'#536b62');C(0,1.205,0,.30,.04,.30,'#495a53');
  C(0,2.155,0,.27,.08,.27,steel);C(0,2.245,0,.35,.10,.35,'#495a53');
 }else if(key==='recycle'){
  for(const x of [-1.43,1.43])B(x,1.06,-.45,.073,2.07,.074,steel);
  B(0,2.04,0,3.31,.12,1.25,color,0,-.07);
  for(let j=0;j<4;j++){const x=(j-1.5)*.72,c=recyclePaints[j];
   binBodyAndLid(B,x,0,recycleBinProfile,c,c);
   B(x,.92,.347,.44,.11,.03,ink);B(x,.59,.347,.23,.13,.022,cream);}
  tag(0,1.61,-.46,1.88,.38);
 }else if(key==='umbrellas'){
  B(0,.34,0,1.18,.57,.70,color);B(0,.88,-.32,1.17,.52,.065,steel);tag(0,1.43,-.32,1.21,.38);
  for(let j=0;j<6;j++){const x=-.45+j*.18;C(x,.77,.02,.13,.66,.13,goods[(j+variation)%6]);rod(x,.94,.02,x,1.19,.02,.031,iron);rod(x,1.19,.02,x+.055,1.22,.02,.032,iron);}
 }else if(key==='sports'){
  rack(0,.19,0,2.28,1.19);for(let i=0;i<5;i++)for(let j=0;j<2;j++){const x=-.89+i*.44,y=.37+j*.48;S(x,y,.09,.29,.29,.29,['#bb8051','#c4b891','#879d88'][(i+j)%3]);B(x,y,.24,.020,.22,.012,ink);}
  for(const x of [-1.0,1.0])wheel(x,.13,.10,.21);tag(0,1.39,0,1.34,.23);
 }else if(key==='railbox'){
  B(-.46,.12,0,1.51,.22,1.00,stone);
  B(-.46,.95,-.015,1.32,1.48,.72,variation?'#829289':'#89969b');B(-.46,1.73,-.02,1.42,.095,.82,steel);
  for(const x of [-.78,-.14]){B(x,.95,.356,.61,1.36,.027,'#a1ada3');B(x+.18,1.04,.392,.031,.16,.049,iron);
   for(let i=0;i<7;i++)B(x,1.35+i*.032,.378,.40,.012,.02,'#677771');}
  B(.97,.09,-.24,.38,.17,.40,stone);B(.97,1.03,-.24,.07,1.93,.07,steel);tag(.97,1.76,-.22,.68,.53);
  for(let j=0;j<5;j++)B(-.88+j*.46,.076,.49,.42,.12,.17,'#a9a598');
  face(-.72,.81,.384,.36,.18,'railcode');face(-.14,.81,.384,.26,.20,'bolt');
 }else{
  C(-.57,.33,0,.24,.60,.24,'#a14c42');C(-.57,.62,0,.39,.16,.39,'#ad5144');S(-.57,.74,0,.35,.21,.35,'#a55346');
  for(const sign of [-1,1])C(-.57+sign*.17,.52,0,.18,.17,.18,cream,Math.PI/2,Math.PI/2);
  C(.48,.028,.04,.75,.025,.75,iron);for(let j=-2;j<=2;j++)B(.48,.047,.04+j*.087,.53-.05*Math.abs(j),.009,.016,'#8e9487');
 }
 function geometry(bag){
  if(!bag.p.length)return null;const g=new T.BufferGeometry();for(const [key,data,size] of [['position',bag.p,3],['normal',bag.n,3],['color',bag.c,3],['uv',bag.u,2]])g.setAttribute(key,new T.Float32BufferAttribute(data,size));if(indexed)g.setIndex(bag.i);g.computeBoundingSphere();return g;
 }
 return [geometry(solid),geometry(glass)];
}
