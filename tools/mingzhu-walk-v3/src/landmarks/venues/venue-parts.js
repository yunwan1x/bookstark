import {prop} from '../../world/city-props.js';
import {printBoard} from '../landmark-kit.js';

export function venueChairProfile(B,u,z,shade,black='#222c32'){
 B(u,.27,z,.16,.52,.26,black);B(u,.51,z,.69,.14,.66,shade);
 B(u,.87,z+.31,.68,.76,.14,shade,0,.1);
 for(const d of [-1,1])B(u+d*.354,.67,z,.065,.14,.57,black);
}

// Fixtures have a local origin. Furniture, signage and the floor plan are
// generated from the same extents so the centre aisle is always clear.
export function venueParts(v,k,style,plan,state){
 const {T,root}=v,{W,D,H,block}=plan,{type:t,metal,tone,wood,theme,dark,mirror:s}=style;
 const {box:B,cyl:C,ball:O,rod:R}=k,pi=Math.PI;
 const black='#222c32',ivory='#f4ebd6',gold='#ebbe76',red='#b34335',blue='#387e9e';
 const wall=-D+.19,mid=-(D+2.75)/2;
 const lit=v.material({color:0xffebbf},true);
 const lamp=(...a)=>k.finishBox(lit,...a);
 const animated=[];
 function group(){const g=new T.Group();root.add(g);return [g,v.kit(g)];}
 function chairs(x,z,n,shade=tone){
  for(let i=0;i<n;i++){
   const u=x+(i-(n-1)/2)*.82;
   venueChairProfile(B,u,z,shade,black);
  }
 }
 function casework(x,z,w,books,produce=false){
  B(x,1,z-.34,w,2,.06,wood);
  for(const i of [-1,1])B(x+i*w/2,1,z,.07,2,.76,wood);
  for(let j=0;j<5;j++){
   const y=.14+j*.45;B(x,y,z,w,.065,.74,wood);
   if(j===4)continue;
   const n=Math.floor(w/(books?.12:.24));
   for(let i=0;i<n;i++){
    const X=x+((i+.5)/n-.5)*w,h=.25+.068*((i*7+j)%3);
    const col=[ivory,blue,'#ad5440','#71965f','#e6ac4c',tone][(i+3*j)%6];
    if(produce)O(X,y+.167,z,.21,.22,.24,[red,'#eeb550','#89a34d'][j%3]);
    else if(books){B(X,y+.04+h*.5,z+.09,.102,h,.34,col);B(X,y+.107,z+.266,.075,.021,.013,gold);}
    else {C(X,y+.176,z,.176,.27,.176,col);C(X,y+.329,z,.083,.047,.083,ivory);}
   }
  }
 }
 function kiosk(x,z,game){
  B(x,.47,z,1.09,.94,.86,black);B(x,.55,z+.438,.82,.56,.035,tone);
  B(x,1.36,z-.13,1.09,.84,.6,black);
  B(x,1.36,z+.18,.93,.69,.026,'#17435c');
  for(let i=0;i<5;i++)B(x,1.58-.109*i,z+.202,.65-.07*(i%3),.038,.018,i%2?ivory:gold);
  for(const i of [-1,0,1])C(x+i*.18,.99,z+.31,.118,.08,.118,i?red:gold);
  if(game){C(x-.39,1.11,z+.26,.06,.31,.06,black);O(x-.39,1.26,z+.26,.17,.17,.17,red);}
  lamp(x,1.86,z,1.14,.13,.71,gold);
 }
 // The two side bays change with the programme.
 const service=t.layout==='service',shelf=['study','shop'].includes(t.layout);
 for(const side of [-1,1]){
  const x=side*(W-1.57);
  if(style.facility?.type==='mall'){
   // Twin flights rise to the open mezzanine. Interact at the actual foot.
   const dir=side<0?1:-1;
   for(let j=0;j<19;j++)B(x,.085+j*.178,.96-j*.267,1.62,.19,.279,j%2?metal:black);
   for(const sign of [-1,1]){
    const X=x+sign*.83;
    R(X,1.05,1.24,X,4.41,-4.08,.124,black);
    R(X,.31,1.24,X,3.67,-4.08,.103,metal);
    for(let j=0;j<15;j++)B(X,.72+j*.222,1.14-j*.35,.073,.83,.32,'#769fa5');
   }
   B(x,.117,1.11,1.53,.055,.049,gold);
   v.board(k,x,3.51,1.05,2.11,.8,dir===1?'上行  2F':'餐饮楼层','扶梯入口','中庭',tone);
   block(x,-1.51,1.83,5.52);
  }else if(shelf)casework(x,.32,2.48,t.layout==='study',t.id==='market');
  else if(t.id==='arcade'||t.id==='bank'||service&&side===s)kiosk(x,.32,t.id==='arcade');
  else if(t.id==='kids'||t.layout==='gallery'){
   B(x,.39,.32,1.44,.78,1.32,ivory);
   for(let j=0;j<5;j++)B(x,.88+.19*j,.32,1.05-.12*j,.19,.71,j%2?gold:tone,j*.28);
  }else {k.bench(x,.24,2.34);B(x,.021,.24,2.86,.028,1.35,tone);}
  block(x,.32,2.84,1.34);
 }
 const stage=t.layout==='stage',rail=['rail','coach','air'].includes(t.layout);
 if(stage){
  B(0,.19,wall+1.42,W*2-.08,.38,2.75,wood);
  for(const side of [-1,1]){
   for(let i=0;i<9;i++)B(side*(W-.24-i*.259),H*.46,wall+.57+.12*(i%2),.31,H*.91,.39,i%2?tone:'#612839');
   for(let j=0;j<3;j++)chairs(side*2.67,-3.23-1.13*j,4,t.id==='ktv'?'#6d557f':tone);
   block(side*2.67,-4.36,3.32,3.12);
  }
  if(t.id==='ktv'){R(0,.4,wall+2.54,0,1.62,wall+2.54,.041,metal);O(0,1.66,wall+2.54,.14,.18,.14,black);}
 }else if(rail){
  for(const side of [-1,1]){
   chairs(side*3.4,-3.51,4,blue);block(side*3.4,-3.51,3.3,.74);
   B(side*1.11,.54,-3.7,.32,1.08,1.48,metal);B(side*1.11,1.1,-3.16,.26,.08,.38,'#2fd699');
   block(side*1.11,-3.7,.32,1.48);
  }
  if(t.id==='airport'){
   B(0,.86,mid,.49,.58,4.4,ivory);O(0,.85,mid+2.08,.48,.56,1,ivory);
   for(const side of [-1,1]){
    B(side*1.67,.93,mid,3.21,.13,.87,ivory,-side*.31);
    C(side*.87,.68,mid+.37,.45,.97,.45,blue,0,pi/2);
   }
   B(0,1.33,mid-1.92,.09,1.11,.81,blue,0,-.28);
  }else{
   const bus=t.layout==='coach';
   B(0,1.24,mid-.68,10.6,1.92,1.7,bus?tone:ivory);
   B(0,1.48,mid+.2,10.7,1.044,.095,black);
   for(let j=-5;j<=5;j++)B(j*.91,1.49,mid+.259,.796,.79,.043,'#476271');
   for(let i of [-1,1]){
    C(i*3.62,.42,mid+.13,.78,.34,.78,black,0,pi/2);
    C(i*3.62,.42,mid+.32,.42,.04,.42,metal,0,pi/2);
    B(i*2.14,1.19,mid+.29,1.15,1.97,.12,metal);
    for(let d of [-1,1])B(i*2.14+d*.27,1.49,mid+.36,.44,.82,.06,black);
   }
   B(0,2.23,mid-.68,10.6,.12,1.71,metal);B(0,.81,mid+.2,10.54,.14,.09,red);
  }
 }else if(t.layout==='garage'){
  const [car,g]=group(),fire=t.id==='fire';
  car.position.set(0,0,mid);car.rotation.y=-.31;
  const paint=v.material({color:fire?red:blue,metalness:.35,roughness:.39});
  C(0,.077,mid,6.15,.15,6.15,metal);
  g.finishBox(paint,0,.91,0,4.6,.79,1.94,'#ffffff');
  g.box(0,1.52,0,fire?4.4:2.48,fire?1.13:.63,1.8,black);
  g.finishBox(paint,0,fire?2.11:1.84,0,fire?4.4:2.54,.10,1.82,'#ffffff');
  for(const i of [-1,1]){
   for(const j of [-1,1]){
    g.cyl(i*1.42,.55,j*.95,.78,.31,.78,black,0,pi/2);
    g.cyl(i*1.42,.55,j*1.116,.43,.05,.43,metal,0,pi/2);
    g.box(i*2.31,1,j*.63,.06,.21,.49,i<0?red:ivory);
    g.box(i*.575,1.53,j*.91,.96,.48,.05,'#486476');
   }
   if(fire)for(let j=0;j<7;j++)g.box(-1.01,1.1+j*.135,i*.99,2.28,.117,.07,metal);
  }
  if(fire)g.finishBox(paint,1.43,2.26,0,.36,.18,1.38,'#ffffff');
  animated.push(time=>paint.color.set(fire?(state.on&&Math.sin(time*12)>0?'#fc9a54':red):[blue,red,'#d4c69f','#87b3ac','#4c515e'][state.index%5]));
 }else if(t.id==='pool'){
  B(0,.11,mid,W*1.67,.21,5.18,'#3eacc4');
  for(let i=-2;i<=2;i++)for(let j=-14;j<=14;j++)C(j*.376,.244,mid+i*1.24,.091,.36,.091,j%2?red:ivory,pi/2,pi/2);
  for(const sign of [-1,1])for(let j=-2;j<2;j++)B(sign*W*.8,.38,mid+(j+.5)*1.24,.6,.43,.55,ivory);
 }else if(t.id==='stadium'){
  B(0,.04,mid,8,.07,5.38,'#bf8554');B(0,1.77,mid-1.8,.155,3.54,.15,metal);
  B(0,3.08,mid-1.68,2.25,1.34,.12,ivory);B(0,3.03,mid-1.58,.77,.59,.03,red);
  for(let j=0;j<16;j++){
   const a=j*pi/8;O(Math.sin(a)*.36,2.76,mid-1.06+Math.cos(a)*.36,.16,.051,.16,red);
   R(Math.sin(a)*.36,2.74,mid-1.06+Math.cos(a)*.36,Math.sin(a)*.22,2.3,mid-1.06+Math.cos(a)*.22,.019,ivory);
  }
  const [ball,g]=group();g.ball(0,0,0,.32,.32,.32,'#e58138');
  animated.push(()=>{const f=Math.min(1,state.elapsed/1.35);ball.position.set(0,1.12+7.45*f*(1-f)+.25*f,-1.86+(mid+.8)*f);});
 }else if(t.id==='gym'){
  for(const x of [-3,0,3]){
   B(x,.19,mid,1.67,.37,3.44,black);
   for(const s of [-1,1])R(x+s*.67,.23,mid-1.36,x+s*.67,1.46,mid-.82,.1,metal);
   B(x,1.49,mid-.82,1.52,.43,.36,tone,0,-.41);
   for(let j=0;j<6;j++)B(x,.386,mid-1.3+j*.5,1.36,.018,.065,metal);
  }
 }else if(t.id==='science'||t.id==='park'){
  const [turn,g]=group();turn.position.set(0,0,mid);
  C(0,.17,mid,5.6,.34,5.6,tone);g.cyl(0,1.55,0,.21,2.66,.21,gold);
  const ride=t.id==='park';
  if(ride)g.cyl(0,2.9,0,5.16,.21,5.16,red);
  else g.ball(0,1.62,0,1.19,1.19,1.19,gold);
  for(let i=0;i<8;i++){
   const a=i*pi/4,x=Math.sin(a)*(ride?1.92:1.2+i*.19),z=Math.cos(a)*(ride?1.92:1.2+i*.19);
   if(ride){
    g.cyl(x,1.59,z,.08,2.53,.08,gold);g.ball(x,1.01,z,.52,.58,.91,i%2?ivory:blue,a);
    g.ball(x+.31*Math.cos(a),1.39,z-.31*Math.sin(a),.34,.47,.37,ivory);
   }else{
    g.rod(0,1.62,0,x,1.62+.4*Math.sin(i),z,.028,metal);
    g.ball(x,1.62+.4*Math.sin(i),z,.38,.38,.38,[red,ivory,blue][i%3]);
   }
  }
  animated.push(time=>turn.rotation.y=state.on?state.elapsed*.89:0);
 }else if(t.id==='aquarium'){
  B(0,1.83,mid-1.91,W*1.72,3.64,.18,'#12445a');B(0,.19,mid,W*1.72,.37,4,black);
  for(let i=0;i<29;i++)O(Math.sin(i*143)*5,.45,mid+Math.cos(i),.52,.36+i%6*.12,.65,i%2?'#6b9387':'#508d87');
  for(let i=0;i<17;i++){
   const [fish,g]=group(),a=.21+i%5*.031;
   g.ball(0,0,0,a*2.4,a,a*.63,[gold,'#f4d091','#c4dbe2'][i%3]);g.box(-a*1.3,0,0,a*.62,a,.07,red,0,0,.6);
   g.ball(a*.7,.04,a*.25,.047,.047,.047,black);
   animated.push(time=>{const u=time*.26+i*11;fish.position.set(Math.sin(u)*4.82,1.18+(i%5)*.4+.16*Math.sin(time+i),mid+.8*Math.cos(i));fish.rotation.y=Math.cos(u)>0?0:pi;});
  }
 }else if(t.id==='kids'){
  const [stack,g]=group();stack.position.z=mid;
  for(let i=0;i<6;i++)for(let j=0;j<6-i;j++)g.box((j-(5-i)/2)*.86,.31+i*.59,0,.84,.56,.86,[red,blue,gold][(i+j)%3]);
  animated.push(()=>stack.scale.y=.16+.14*(state.index%7));
 }else if(t.id==='museum'){
  for(let i=-1;i<=1;i++){
   const x=i*3.14,col=i?'#b8704c':'#437063';
   B(x,.52,mid,1.84,1.04,1.84,ivory);
   for(let j=0;j<=17;j++){
    const w=.59+Math.sin(j/17*pi)*.72;
    C(x,1.53+j*.064,mid,w,.074,w,j%6===0?metal:col);
   }
   for(const d of [-1,1])C(x+d*.25,1.32,mid,.135,.53,.135,col);
   C(x,2.67,mid,.92,.085,.92,gold);
  }
 }else if(t.id==='hospital'&&style.facility){
  for(const i of [-1,1]){
   const X=i*3.44;
   B(X,.55,mid,4.32,1.11,.93,'#e7efe9');B(X,.58,mid+.472,4.11,.81,.04,tone);
   B(X,1.14,mid,4.49,.119,1,metal);
   for(const j of [-1,1]){
    B(X+j*2.08,1.98,mid,.084,1.69,.086,metal);
    B(X+j,1.48,mid,.78,.55,.12,black);
   }
   casework(X,wall+1,3.78,false);
   v.board(k,X,2.54,mid,4.14,.76,i<0?'门诊  •  报到':'药房  •  取号','具体科室请乘电梯','门诊大厅',tone);
  }
  B(0,2.09,wall+.33,1.23,.4,.12,tone);B(0,2.09,wall+.33,.4,1.23,.12,tone);
  prop(k,'wheelchair_01',0,0,mid+.31,.83,1.26,1.12);
 }else if(t.id==='hospital'){
  for(const x of [-3.2,3.2]){
   B(x,.7,mid,2.02,.42,3.12,ivory);B(x,.96,mid-.8,1.54,.22,.78,'#90ced4');
   B(x,.91,mid+.59,2.05,.17,1.74,'#80b9b7');prop(k,'wheelchair_01',x-1.7,0,mid+1.05,1.06,1.16,1.18);
  }
 }else if(t.layout==='study'){
  for(let i=0;i<3;i++)for(let j=-2;j<=2;j++){
   const x=j*2.16,z=mid-1.85+i*1.65;
   B(x,.77,z,1.72,.1,.74,wood);
   for(const f of [-1,1])B(x+.68*f,.38,z,.09,.76,.53,metal);
   prop(k,'SchoolChair_01',x,0,z+.63,.52,.86,.56,pi);
   B(x,.837,z,.43,.043,.28,ivory,.15);
  }
 }else if(t.id==='mall'&&style.facility){
  const deck=-4.17;
  B(0,3.29,(deck-D)/2,2*W,.29,D+deck,wood);
  B(0,3.432,deck,2*W,.094,.16,metal);
  for(const i of [-1,1]){
   B(i*W*.49,4.34,deck-.13,W*.82,.067,.136,metal);
   for(let j=0;j<9;j++)B(i*(j+.7)*W/9.51,3.94,deck-.13,.059,.95,.055,metal);
   casework(i*2.39,mid,3.4,false);
   v.board(k,i*3.2,5.99,mid,3.48,1.12,i<0?'LIFESTYLE':'DINING',i<0?'生活方式':'城市餐厅','中庭',tone);
  }
  lamp(0,H-.32,0,W*.89,.076,D*.84,'#d4edfa');
  for(let i=-4;i<=4;i++)B(.82*i,H-.38,0,.068,.12,D*.87,metal);
  for(let i=-3;i<=3;i++)B(0,H-.39,i*1.37,W*.94,.13,.071,metal);
  for(let i=0;i<24;i++){
   const a=i*pi/12;
   R(3.37*Math.sin(a),7.07,3.37*Math.cos(a),3.37*Math.sin(a+pi/12),7.07,3.37*Math.cos(a+pi/12),.16,gold);
   if(!(i%3))R(3.37*Math.sin(a),7.07,3.37*Math.cos(a),2.12*Math.sin(a),H-.4,2.12*Math.cos(a),.061,metal);
  }
 }else if(t.layout==='shop'){
  for(const x of [-3.92,-1.31,1.31,3.92])casework(x,mid,2.22,false,t.id==='market');
 }else if(t.id==='arcade'){
  for(let x=-4;x<=4;x+=2)kiosk(x,mid,true);
 }else if(t.layout==='hotel'){
  if(style.facility){
   for(let i=0;i<12;i++){
    const a=pi*i/6,X=1.63*Math.cos(a),Z=mid+1.63*Math.sin(a);
    C(X,4.31,Z,.024,1.66,.024,gold);lamp(X,3.53,Z,.19,.47,.19,ivory);
   }
   B(-5.53,.19,mid,1.13,.14,.85,gold);
   for(const s of [-1,1])B(-5.53+s*.5,1.07,mid,.056,1.78,.056,gold);
   B(-5.53,1.94,mid,1.02,.07,.063,gold);B(-5.54,.716,mid,.78,.91,.59,tone);
  }
  for(const x of [-3,3]){
   prop(k,'sofa_02',x,0,mid,3.37,1.15,1.15);prop(k,'modern_coffee_table_01',x,0,mid+1.46,1.98,.46,.92);
  }
 }else if(service){
  for(const x of [-3.84,0,3.84]){
   kiosk(x,mid,false);
   if(t.id==='post')for(let i=0;i<3;i++)prop(k,'cardboard_box_01',x+1,0,mid+i*.72,.64,.58,.62);
  }
 }
 const digital=stage||t.id==='art'||t.id==='school'||t.id==='arcade';
 if(digital){
  B(0,2.39,wall+.15,8.2,4.06,.11,black);
  const draw=k.face(0,2.39,wall+.23,7.92,3.83,()=>{},0,true,768);
  let last='';
  animated.push(time=>{
   const frame=state.index+':'+state.on+':'+(state.on?Math.floor(time*12):0);
   if(last===frame)return;
   last=frame;draw((g,w,h)=>project(g,w,h,state,t,theme));
  });
 }else{
  // Side signage stays visible on approach without overlaying the aisle sign.
  for(const side of [-1,1]){
   const x=side*W*.61;
   B(x,2.5,wall-.006,W*.61,4.88,.12,tone);
   for(let j=-2;j<=2;j++)B(x+j*.67,2.43,wall+.08,.07,4.81,.11,metal);
   v.board(k,x,3.27,wall+.18,3.7,.98,theme,t.zone,t.label,tone);
  }
 }
 return time=>{for(const fn of animated)fn(time);};
}

function project(g,w,h,state,t,theme){
 const motif=state.index%3,dt=state.elapsed;
 if(t.id==='school'||t.id==='arcade'||t.id==='ktv'){
  printBoard({tag:t.zone,title:state.message||theme,sub:state.on?'体验中 · F 互动':'请靠近地面标记',color:t.tone})(g,w,h);
  if(state.on)for(let j=0;j<27;j++){
   g.fillStyle=j%2?'#fff3c1':'#9debcb';
   g.fillRect(34+j*26,h*.69,15,-(12+37*Math.cos(dt*4+j*.72)));
  }
  return;
 }
 const sky=g.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,['#132548','#285986','#1c3455'][motif]);sky.addColorStop(.75,['#fca56a','#f9dca1','#d799aa'][motif]);sky.addColorStop(1,'#21486a');
 g.fillStyle=sky;g.fillRect(0,0,w,h);g.fillStyle='#ffe9c5';g.beginPath();g.arc(w*.68,h*(.42+.1*Math.cos(dt*.38)),52,0,7);g.fill();
 for(let layer=0;layer<3;layer++){
  g.fillStyle=['#916871','#564661','#212f4b'][layer];
  for(let i=-1;i<40;i++){
   const x=i*24-(dt*6*(layer+1))%24,top=h*(.48+layer*.093)+Math.sin(i*11+layer)*34;
   g.fillRect(x,top,25,h-top);g.fillStyle='#ffce78';
   for(let j=0;j<3;j++)g.fillRect(x+5+j*5,top+8,2,3);
   g.fillStyle=['#916871','#564661','#212f4b'][layer];
  }
 }
 if(state.on){
  const x=(dt*123)%(w+470)-440;
  for(let i=0;i<4;i++){
   g.fillStyle='#eee3ce';g.fillRect(x+110*i,h-79,107,44);g.fillStyle='#2f5671';
   for(let j=0;j<5;j++)g.fillRect(x+110*i+7+j*20,h-71,15,16);
  }
 }else{
  g.font='bold 44px sans-serif';g.fillStyle=ivoryText;g.fillText(t.id==='art'?t.themes[motif]:theme,36,h-34);
 }
}
const ivoryText='#fff5d9';
