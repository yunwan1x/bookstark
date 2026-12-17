// Mount all detailing within the back of the sofa and above the skirting.
// The same dimensions apply to left/right living rooms and compact studios.
const paper='#f6f0e1',light='#fff2ce';
function localPrint(d,seed){
 return (g,w,h)=>{
  g.fillStyle=paper;g.fillRect(0,0,w,h);
  g.translate(w*.04,h*.066);g.scale(w*.92,h*.868);
  g.beginPath();g.rect(0,0,1,1);g.clip();
  const oval=(x,y,a,b,c,t=0)=>{
   g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,t,0,Math.PI*2);g.fill();
  };
  const line=(x,y,u,v,c,size=.005)=>{
   g.strokeStyle=c;g.lineWidth=size;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  };
  if(d.print==='bloom'||d.print==='leaf'){
   for(let i=-2;i<=2;i++){
    const x=.51+.18*i,y=.1+Math.abs(i)*.083+(seed%3)*.026;
    line(.5,.91,x,y,'#4d593c');
    for(let j=1;j<6;j++){
     const k=j%2?1:-1;
     oval(x+(.5-x)*j*.137+.052*k,y+(.91-y)*j*.137-.053,.084,.027,
      ['#486355',d.color,'#98a174'][j%3],-k*.58);
    }
    if(d.print==='bloom')for(let m=0;m<7;m++){
     const t=m*Math.PI/3.5;
     oval(x+.043*Math.cos(t),y+.043*Math.sin(t),.058,.038,['#ab5841','#d29453','#ddac7b'][Math.abs(i)],t);
     oval(x,y,.018,.028,'#7f5839');
    }
   }
   oval(.5,.911,.121,.134,d.wood);g.fillStyle=d.wood;g.fillRect(.43,.757,.14,.127);
  }else if(d.print==='form'){
   g.fillStyle=d.color;g.fillRect(.04,.25,.42,.69);
   oval(.25,.25,.21,.221,d.color);oval(.69,.32,.242,.308,'#c3794e');
   for(let j=0;j<10;j++)line(.51,.52+j*.046,.92,.52+j*.046,d.wood,.014);
   oval(.25,.6,.104,.142,paper);
  }else{
   const sea=d.print==='sea';
   oval(.71,.28,.116*h/w,.116,'#cb7948');
   for(let n=0;n<4;n++){
    g.fillStyle=[d.trim,d.cloth,d.color,'#263f43'][n];g.beginPath();g.moveTo(0,1);
    for(let i=0;i<=w;i++){
     const q=i/w+n*.3+(seed%29)/10;
     g.lineTo(i/w,.47+n*.117+(sea?.12:1)*(.115*Math.sin(12*q)+.043*Math.cos(38*q)+.009*Math.sin(123*q)));
    }
    g.lineTo(1,1);g.fill();
   }
   if(sea)for(const x of [.21,.53]){
    line(x,.19,x,.665,d.wood,.008);g.fillStyle=paper;g.beginPath();
    g.moveTo(x,.2);g.lineTo(x+.113,.59);g.lineTo(x+.012,.59);g.fill();
    line(x-.065,.638,x+.124,.638,d.wood,.04);
   }
  }
 };
}

export function featureWall(ctx,a,sz,info){
 const {k,finishSet:f,gallery}=ctx,{box,ball,cyl}=k;
 const {decor:d,wood,color}=info,{backdrop:b,metal,trim}=d;
 const s=a.side,X=a.x+s*a.width/2;
 const part=(z,y,len,h,c,t=.122,width=.026,make=box)=>make(X-s*t,y,sz+z,width,h,len,c);
 const line=(z,y,u,v,diam,c,t=.15)=>k.rod(X-s*t,y,sz+z,X-s*t,v,sz+u,diam,c);
 const inset=(z,y,w,h,c,t)=>{
  for(const sign of [-1,1]){
   part(z+sign*w/2,y,.03,h,c,t);part(z,y+sign*h/2,w+.03,.03,c,t);
  }
 };
 const high=(c,make=f?.wall)=>part(0,1.587,3.52,2.816,c,.085,.031,make);
 const slats=(n,gap,c)=>{for(const sign of [-1,1])for(let i=0;i<n;i++)part(sign*(1.67-i*gap),1.575,gap*.58,2.75,c,.129,.056);};
 const sconce=(p,y)=>{
  part(p,y,.11,.45,metal,.149,.04);
  part(p,y-.14,.042,.028,metal,.22,.16);
  cyl(X-s*.291,y-.09,sz+p,.099,.117,.099,metal);
  ball(X-s*.291,y+.072,sz+p,.196,.217,.196,light);
 };
 if(b==='brick'||b==='loft'){
  high('#ffffff',f?.clad(b==='brick'?'brick':'greyBrick'));
  for(const z of [-1.64,-1.17,1.17,1.64])part(z,1.59,.039,2.82,metal);
  for(const i of [-1,1])for(let j=0;j<4;j++)part(i*1.401,.64+j*.64,.47,.046,metal);
 }else if(b==='salon'||b==='panels'){
  high(d.wall);
  for(const i of [-1,0,1]){
   inset(i*1.41,1.911,i?.52:2.075,1.791,trim,.115);
   inset(i*1.41,1.911,i?.44:1.994,1.71,paper,.131);
   inset(i*1.41,.577,i?.52:2.075,.58,trim,.115);
  }
  part(0,.93,3.54,.073,trim,.12,.07);
 }else if(b==='lattice'||b==='screen'){
  high(d.wall);
  for(const i of [-1,1]){
   part(i*1.381,1.586,.69,2.795,'#eddec1',.106);
   for(let j=0;j<=4;j++)part(i*(1.04+.173*j),1.586,.027,2.793,wood,.132);
   for(let j=1;j<10;j++){
    const y=.189+j*.279;
    part(i*1.385,y,.696,.023,wood,.134);
    if(b==='lattice')part(i*1.385,y+.064,.696,.017,wood,.136);
   }
   part(0,1.586+i*1.37,3.46,.064,wood,.136);
  }
 }else if(b==='fan'||b==='steps'){
  high(color);
  for(const sign of [-1,1])for(let j=0;j<8;j++){
   const off=1.12+j*.082;
   if(b==='fan')line(sign*1.42,.19,sign*off,2.977,.017,metal);
   else{
    part(sign*off,1.51,.022,2.9-j*.17,metal);
    part(sign*(off-.067),2.965-j*.085,.154,.023,metal);
   }
  }
  inset(0,1.65,2.087,2.334,metal,.126);
 }else if(b==='arch'||b==='plaster'){
  high(d.wall);
  for(const sign of [-1,1]){
   const p=sign*1.372,c=b==='arch'?trim:d.cloth;
   part(p,1.26,.603,2.128,c,.116);
   cyl(X-s*.116,2.322,sz+p,.603,.026,.603,c,0,0,Math.PI/2);
  }
 }else if(b==='bead'||b==='coast'){
  high(d.wall);const H=b==='coast'?1.06:.92;
  part(0,H*.5+.084,3.48,H-.19,color,.12);
  for(let j=-13;j<=13;j++)part(j*.127,H*.5+.084,.019,H-.19,trim,.144);
  part(0,H,3.514,.072,trim,.142,.09);
 }else if(b==='line'||b==='stone'||b==='reeds'){
  high(b==='stone'?'#efece4':d.wall,b==='stone'?f?.clad('quartz'):f?.wall);
  slats(b==='line'?4:9,b==='line'?.113:.066,wood);
  for(const i of [-1,1])part(i*1.074,1.616,.026,2.642,light,.131,.02,f?.glow);
 }else if(b==='timber'){
  high(wood,f?.timber);
  for(let i=-3;i<=3;i++)part(i*.511,1.592,.013,2.786,'#563729');
 }else{
  high(b==='garden'?trim:d.wall);
  for(const i of [-1,1]){
   const p=i*1.319;
   f?.shade(X-s*.104,1.351,sz+p,.003,.214,.89,paper);
   part(p,1.408,.607,.058,wood,.191,.218);
   if(b==='shelf'&&i<0){
    for(let j=0;j<5;j++){
     const h=.262+((info.staff>>j)&7)*.018;
     part(p-.184+j*.089,1.439+h/2,.078,h,[color,d.cloth,wood][j%3],.203,.161);
    }
   }else{
    cyl(X-s*.223,1.549,sz+p,.243,.23,.243,b==='garden'?wood:color);
    k.leaves(X-s*.241,1.93,sz+p,.44,.617,.462);
   }
  }
 }
 if(['salon','panels','arch','plaster','timber','coast','bead'].includes(b)){
  for(const sign of [-1,1])sconce(sign*1.39,1.923);
 }
 const vertical=d.picture==='portrait';
 const W=vertical?1.029:d.picture==='wide'?1.816:1.619,H=vertical?1.313:1.151;
 f?.shade(X-s*.146,1.876,sz+.025,.003,H*1.55,W*1.56,paper);
 part(0,1.922,W+.083,H+.083,metal,.16,.051);
 part(0,1.922,W+.021,H+.021,wood,.19,.015);
 const draw=localPrint(d,info.staff);
 const repaint=k.face(X-s*.202,1.922,sz,W,H,(g,w,h)=>{g.save();draw(g,w,h);g.restore();},-s*Math.PI/2,false,vertical?448:640);
 gallery?.register('sofa',vertical,repaint);
}

export function pendant(ctx,x,z,d){
 const {cyl,ball}=ctx.k,{lamp,metal}=d;
 cyl(x,2.886,z,.018,.54,.018,metal);cyl(x,3.073,z,.109,.064,.109,metal);
 cyl(x,2.65,z,.089,.099,.089,metal);
 if(lamp==='paper'||lamp==='globe'){
  ball(x,2.499,z,.349,lamp==='paper'?.361:.32,.349,light);
  if(lamp==='paper')for(let j=-2;j<=2;j++){
   const r=.35*Math.sqrt(1-j*j*.105);
   cyl(x,2.499+j*.058,z,r,.009,r,d.cloth);
  }
 }else if(lamp==='cone'||lamp==='saucer'){
  for(let j=0;j<6;j++){
   const r=(lamp==='cone'?.088:.16)+j*.048;
   cyl(x,2.652-j*(lamp==='cone'?.031:.02),z,r,.035,r,lamp==='cone'?metal:d.color);
  }
  ball(x,2.521,z,.177,.134,.177,light);
 }else if(lamp==='cage'){
  ball(x,2.523,z,.142,.226,.142,light);
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4;
   ctx.k.rod(x,2.672,z,x+.141*Math.sin(a),2.386,z+.141*Math.cos(a),.015,metal);
  }
  cyl(x,2.386,z,.294,.018,.294,metal);
 }else{
  const r=lamp==='bar'?.122:.342;
  cyl(x,2.538,z,r,.235,r,lamp==='bar'?metal:d.cloth);
  cyl(x,2.418,z,r*.949,.02,r*.949,light);
 }
}
