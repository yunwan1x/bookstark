import {climate,quarter,heldPlot,roll,precinct} from '../world/district-mods.js';
import {binBodyAndLid} from '../landmarks/landmark-kit.js';

const streetBinProfile={body:{y:.60,w:.49,h:.88,d:.52},lid:{y:1.065,w:.52,h:.065,d:.58}};
const sortedWasteProfile={body:{y:.57,w:.45,h:.85,d:.48},lid:{y:1.015,w:.48,h:.09,d:.50}};
// One cross section for a whole street. Canopies, porch crowns and shelters
// use the same joints at different spans. Work above the existing lintel.
export function canopy(k,at,yaw,w,base,depth,style,seed,detail=true){
 const {form,ink,trim,stone}=style,n=Math.min(13,Math.ceil(w/.46)),variant=roll(seed,'joinery',3);
 const piece=(u,y,v,W,H,D,col,b=0,p=0)=>k.box(...at(u,base+y,v),W,H,D,col,yaw,p,b);
 const span=(x,y,X,Y,z,h,d,c)=>piece((x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y)+.008,h,d,c,Math.atan2(Y-y,X-x));
 const face=depth/2,r=w/2;
 if(form==='frame'||form==='steps'){
  if(form==='frame'){
   piece(0,.257,0,w,.139,depth,ink);
   piece(0,.165,face,w,.066,.048,trim);
   for(let j=0;j<n;j++)piece((j+.5)*w/n-r,.094,0,.066,.195,depth*.95,j%2?stone:ink);
  }else{
   for(let j=0;j<3;j++){
    piece(0,.058+j*.109,0,w*(1-j*.217),.111,depth*(1-j*.14),j===1?trim:ink);
    if(detail)piece(0,.087+j*.109,face*(1-j*.14),w*(1-j*.217),.024,.044,stone);
   }
  }
 }else if(form==='tile'){
  for(const side of [-1,1]){
   piece(0,.18,side*depth*.25,w,.086,depth*.57,ink,0,side*.41);
   piece(0,.084,side*face,w,.075,.071,trim);
   if(detail){
    const u=side*(r-.224);
    piece(u,.024,face*.63,.077,.199,.074,ink);
    k.ball(...at(u,base-.102,face*.63),.191,.228,.18,style.id===0?'#dc462b':'#ebad61',yaw);
    piece(u,-.224,face*.63,.068,.061,.061,trim);
   }
  }
  piece(0,.319,0,w,.095,.088,ink);
  if(detail)for(let j=0;j<n;j++)piece((j+.5)*w/n-r,.231,depth*.25,.034,.032,depth*.54,stone,0,.41);
 }else if(form==='wave'||form==='arch'||form==='wing'||form==='saw'||form==='gable'||form==='cove'){
  const cuts=form==='wing'||form==='gable'?2:form==='saw'?6:form==='cove'?12:10;
  function Y(t){
   switch(form){
    case 'gable':return .045+.29*(1-Math.abs(2*t-1));
    case 'cove':return .045+.219*Math.abs(Math.sin(t*2*Math.PI));
    case 'wing':return .045+.291*Math.abs(2*t-1);
    case 'saw':return .045+Math.round(t*cuts)%2*.245;
    case 'wave':return .045+.148*(1-Math.cos(t*2*Math.PI));
    default:return .045+.322*Math.sqrt(Math.max(0,1-(2*t-1)**2));
   }
  }
  for(let j=0;j<cuts;j++){
   const a=j/cuts,b=(j+1)/cuts;
   span(w*a-r,Y(a),w*b-r,Y(b),0,.09,depth,form==='wing'||form==='wave'?stone:ink);
   if(detail)span(w*a-r,Y(a),w*b-r,Y(b),face,.076,.044,form==='arch'?stone:trim);
  }
  if(detail)for(const a of [-1,1]){
   const u=a*w*.35;
   piece(u,Y(.85)*.5,0,.065,Y(.85),depth*.85,ink);
  }
 }else if(form==='truss'){
  piece(0,.26,0,w,.094,depth,ink);
  piece(0,.018,face,w,.048,.051,trim);
  for(let j=0;j<n;j++)span(j*w/n-r,j%2?.24:0,(j+1)*w/n-r,j%2?0:.24,face,.055,.061,variant===1?stone:trim);
 }else if(form==='pergola'||form==='fin'){
  piece(0,.085,-face*.61,w,.154,.14,ink);
  piece(0,.086,face*.81,w,.119,.12,ink);
  for(let j=0;j<n;j++){
   const u=(j+.5)*w/n-r;
   piece(u,.207,0,form==='fin'?.078:.119,form==='fin'?.251:.14,depth,trim,form==='fin'?.31:0);
   if(detail&&form==='pergola'&&j%3===variant)k.leaves(...at(u,base+.328,.21),.559,.366,yaw+j);
  }
 }else if(form==='arcade'){
  const count=2*Math.floor(n/2)+1;
  for(let j=0;j<count;j++){
   const u=(j+.5)*w/count-r,col=j%2?stone:ink;
   piece(u,.129,0,w/count,.068,depth*1.04,col,0,.236);
   piece(u,-.019,face,w/count,.129,.059,col);
   if(detail)k.ball(...at(u,base-.074,face),w/count,.146,.052,col,yaw);
  }
 }else{
  piece(0,.075,0,w,.131,depth,ink);
  piece(0,.173,-.083,w*.94,.077,depth*.75,trim);
  piece(0,.023,face,w*.934,.037,.022,'#fff4cf');
  if(detail)for(const a of [-1,1])for(let j=0;j<2+variant;j++)
   piece(a*(r-.154-j*.156),.205,0,.061,.195,depth*.94,stone);
 }
}

// All street pieces share the existing unit meshes. No per-prop texture requests.
export function fixture(k,p,ground,lamp,near,signs){
 const {x,z,yaw,seed,kind}=p,c=Math.cos(yaw),s=Math.sin(yaw),y=ground(x,z);
 const point=(u,h,v)=>[x+c*u+s*v,y+h,z-s*u+c*v];
 const box=(u,h,v,w,H,d,col,angle=0)=>k.box(...point(u,h,v),w,H,d,col,yaw+angle);
 const cyl=(u,h,v,w,H,d,col)=>k.cyl(...point(u,h,v),w,H,d,col,yaw);
 const light=(u,h,v,w,H,d,col)=>k.finishBox(lamp,...point(u,h,v),w,H,d,col,yaw);
 const q=quarter(x,z,p.zone);
 const style=p.width&&!heldPlot(x-2,z-2,x+2,z+2)?precinct(x,z):null;
 const part=style?roll(seed,'furniture/'+style.id,3):0;
 const steel=style?.ink??'#485863',chalk='#dddcd0',edge=style?.trim??'#99a8a4',teal=style?.ink??['#326e73','#336580','#835b46','#49665b'][seed%4];
 if(!p.width){
  if(!near)return;
  if(kind==='cover'){
   for(const [r,h,color] of [[.74,.147,'#414949'],[.65,.153,'#7b827e'],[.59,.159,'#505b5c']])cyl(0,h,0,r,.009,r,color);
   for(let i=-2;i<=2;i++)box(.092*i,.164,0,.024,.008,.51-.065*Math.abs(i),'#717775');
  }else if(kind==='drain'){
   box(0,.15,0,.39,.012,.74,steel);
   for(let i=-3;i<=3;i++)box(0,.161,i*.092,.34,.008,.032,edge);
  }else if(kind==='repair'){
   box(0,.14,0,.96,.007,1.9,'#585c5e',.05);
   box(-.1,.145,-.44,1.02,.007,.77,'#5b6061',-.08);
   for(const side of [-1,1])box(side*.44,.151,0,.026,.009,1.86,'#474b49',.05);
  }else for(let i=-1;i<=1;i++)light(0,.156,i*2.9,.10,.029,.15,'#f6d990');
  return;
 }
 if(kind==='forecourt'){
  // A low-key grey/blue exterior, with original fictional signage.
  const petrol='#293d44',offwhite='#d4dbd8',rubber='#3b4142',accent='#b1473a';
  box(0,.091,0,18,.084,12,'#a3a6a1');
  for(let j=-2;j<=2;j++)box(j*3.2,.139,0,.023,.009,11.65,'#777c78');
  for(const u of [-7.15,6.65]){
   // Separate, grade-following apron segments run to the road shoulder.
   // Keep their top lower than existing painted or raised walkways.
   for(let j=0;j<4;j++){
    const v=7.1+j*2.36,[a,,b]=point(u,0,v-1.18),[c,,d]=point(u,0,v+1.18);
    const [gx,,gz]=point(u,0,v),lo=ground(a,b),hi=ground(c,d);
    k.box(gx,(lo+hi)*.5+.084,gz,3.12,.067,Math.hypot(2.36,hi-lo)+.02,
      j%2?'#929793':'#9c9e97',yaw,-Math.atan2(hi-lo,2.36));
   }
   if(near)for(let j=0;j<3;j++)box(u,.143,4.25+j*.43,.12,.008,.24,'#c4c6bc');
  }
  box(0,4.82,-.1,14.7,.49,6.4,offwhite);
  box(0,4.82,3.13,14.72,.48,.095,petrol);
  box(0,4.64,3.19,14.72,.09,.067,accent);
  box(0,4.53,-.1,14.3,.083,6.02,'#aab7b3');
  signs(k,'fuelCanopy',0,point(0,4.86,3.198),4.43,.30,yaw,'庐州路边服务站');
  for(const u of [-4.75,0,4.75]){
   box(u,.247,0,.72,.225,2.36,'#aeb6aa');
   box(u,2.52,0,.31,4.52,.31,offwhite);
   box(u,.44,0,.37,.62,.37,'#736f55');
   box(u,.84,.65,.53,1.18,.54,'#bfc8c4');
   box(u,1.08,.934,.37,.49,.022,petrol);
   box(u,1.16,.948,.226,.112,.013,'#94aea2');
   box(u,.55,.942,.48,.075,.024,accent);
   if(near){
    box(u-.245,.86,.91,.03,.64,.029,rubber);
    box(u-.245,.56,1.01,.035,.025,.196,rubber);
    for(const t of [-1.02,1.03])cyl(u,.53,t,.09,.67,.09,'#bd952e');
   }
   light(u,4.47,1.31,1.42,.038,.11,'#f4f0e2');
  }
  box(-3.7,1.33,-4.75,7.3,2.53,2.1,'#bbb7ab');
  box(-3.70,2.66,-4.75,7.55,.19,2.34,petrol);
  box(-4.11,1.27,-3.665,4.37,1.53,.04,'#536768');
  if(near)for(const u of [-6.32,-5.2,-4.1,-3,-1.94])box(u,1.27,-3.607,.041,1.57,.076,'#9a9c93');
  signs(k,'fuelShop',0,point(-3.7,2.33,-3.59),4.2,.27,yaw,'便民服务 · 便利店');
  box(7.5,.235,4.0,.62,.29,.64,'#a3a6a0');
  box(8.55,1.71,4.0,.59,2.74,.31,petrol);
  signs(k,'fuelPrice',0,point(8.55,1.74,4.163),.55,2.42,yaw,'油品');
  if(near)for(let i=0;i<5;i++)box(-.61+i*.22,.140,3.88,.117,.009,.59,'#e5daba');
  return;
 }
 if(['sortedWaste','marketCrates','utility','cycleMarker'].includes(kind)){
  box(0,.085,0,p.width+.15,.109,p.length+.13,'#999e97');
  if(kind==='sortedWaste'){
   for(const [n,col] of ['#365a50','#40576a','#574f49'].entries()){
    const u=(n-1)*.51;
    binBodyAndLid(box,u,.01,sortedWasteProfile,col,'#2d3433');
    box(u,.83,.254,.22,.065,.016,'#252d2f');box(u,.445,.254,.09,.07,.017,'#cecec0');
   }
   signs(k,'waste',0,point(0,1.075,.234),1.50,.13,yaw,'生活垃圾分类投放点');
  }else if(kind==='marketCrates'){
   box(0,.53,-.095,1.43,.065,.44,'#737972');
   for(const u of [-.61,.61])box(u,.315,-.10,.052,.44,.38,'#5d6660');
   for(const [n,col] of ['#86593d','#4d6760','#796940'].entries()){
    const u=(n-1)*.445;
    box(u,.623,-.09,.40,.14,.38,col);
    if(near)for(let j=0;j<5;j++){
     box(u-.16+j*.075,.62,.103,.035,.09,.018,'#b0aa92');
     cyl(u-.14+j*.066,.715,-.089,.045,.055,.054,j%2?'#9b7258':'#80915c');
    }
   }
   signs(k,'stallDetail',0,point(0,.48,.145),1.08,.13,yaw,'早市 · 时令菜蔬');
  }else if(kind==='utility'){
   box(0,.83,0,1.14,1.42,.54,'#858f85');
   box(0,1.56,0,1.173,.066,.567,'#a2a8a1');
   for(const u of [-.277,.277]){
    box(u,.844,.279,.528,1.304,.018,'#a1a99c');
    if(near)for(let j=0;j<6;j++)box(u,.493+j*.047,.295,.369,.019,.014,'#616f6c');
    box(u+.182,.917,.295,.018,.13,.025,'#777b75');
   }
   signs(k,'utility',0,point(.278,1.204,.297),.27,.16,yaw,'配电设施');
  }else{
   cyl(0,.176,0,.26,.087,.258,'#737975');
   cyl(0,.72,0,.061,1.18,.061,'#929e98');
   box(0,1.28,0,.386,.221,.027,'#314955');
   signs(k,'cycleMarker',0,point(0,1.281,.018),.36,.19,yaw,'非机动车停放');
  }
  return;
 }
 // Narrow apron behind the through-path, with graded concrete edging.
 box(0,.083,0,p.width+.41,.129,p.length+.36,style?.stone??q.stone);
 if(style&&near)box(0,.15,p.length*.5+.075,p.width+.22,.013,.056,edge);
 if(near&&roll(seed,'wear',100)<q.wear&&!heldPlot(x-2,z-2,x+2,z+2)){
  for(let i=-1;i<=1;i++)box(p.width*i*.28,.15,p.length*.51,.115+roll(seed+i,'chip',16)*.009,.006,.079,steel,i*.08);
 }
 if(kind==='bench'){
  if(!part)k.bench(x,z,2.02,yaw,y);
  else{
   for(const u of [-.79,.79]){
    box(u,.344,0,.164,.38,.52,steel);
    if(part===1)box(u,.635,0,.056,.43,.39,edge);
   }
   for(let j=-1;j<=1;j++)box(0,.532,j*.167,2.01,.092,.15,'#aa7851');
   if(part===1)for(const h of [.745,.949])box(0,h,-.218,1.68,.142,.087,'#a77857');
   else{
    for(const u of [-.84,.84]){
     cyl(u,.613,0,.349,.356,.349,steel);
     k.leaves(...point(u,.962,0),.42,.542,yaw);
    }
   }
  }
 }
 const sign=(h,v,w,H)=>{if(near)signs(k,kind,seed,point(0,h,v),w,H,yaw,'',style);};
 // A fixed plinth and a changeable programme keep a street market, a repair
 // table and a pop-up stage out of the through path, even after a time jump.
 if(kind==='board'||kind==='stop'||kind==='guard'||kind==='rack'||kind==='square'){
  const half=p.width*.5,stall=kind==='square'&&p.program?.title,guard=kind==='guard';
  for(const side of [-1,1])box((half-.086)*side,1.30,-p.length*.38,.103,2.32,.098,steel);
  if(style){
   box(0,2.472,0,p.width,.066,p.length,steel);
   canopy(k,point,yaw,p.width+.096,2.473,p.length+.147,style,seed,near);
   if(near)for(const side of [-1,1]){
    box((half-.086)*side,.362,-p.length*.38,.151,.43,.156,edge);
    box((half-.086)*side,2.36,-p.length*.38,.151,.14,.147,edge);
   }
  }else box(0,2.50,0,p.width+.09,.103,p.length+.19,stall?teal:steel);
  light(0,2.43,.13,p.width-.22,.034,.14,stall?'#ffd18a':'#eae4d1');
  if(kind==='rack'){
   for(let i=-2;i<=2;i++){
    if(!part)box(i*.47,.51,0,.046,.72,.51,steel);
    else{
     for(const a of [-1,1])cyl(i*.47,.492,a*.242,.048,.715,.048,steel);
     if(part===2&&i%2===0){
      box(i*.47,1.33,-.24,.162,.961,.109,steel);
      box(i*.47,1.62,-.17,.255,.311,.097,chalk);
      light(i*.47,1.70,-.117,.152,.041,.016,'#70ecbf');
     }
    }
    if(near)box(i*.47,.844,0,.057,.089,.53,teal);
   }
  }else if(kind==='square'&&!stall||kind==='stop'){
   box(0,.51,0,p.width-.15,.12,.57,'#9a7758');
   for(const side of [-1,1])box((half-.37)*side,.318,0,.12,.346,.46,steel);
   box(0,1.04,-.294,p.width-.11,.43,.079,teal);
   if(kind==='stop'&&near)signs(k,'stop',seed,point(0,1.92,-.19),p.width-.22,.62,yaw,'',style);
  }else if(stall){
   const e=p.program.kind;
   if(e==='repair'||e==='move'){
    for(let j=-1;j<2;j++){
     const u=j*.73,H=e==='move'?.41+(j+1)*.212:.41;
     box(u,.16+H/2,0,.66,H,.55,e==='move'?'#ba8856':'#e49637');
     box(u,.17+H,0,.099,.033,.57,chalk);
    }
    if(e==='repair')for(let i=-5;i<=5;i++)box(i*.229,.99,.369,.225,.226,.056,i%2?chalk:'#dc7334');
   }else if(e==='evening'){
    box(0,.27,0,p.width,.24,.83,teal);
    for(const u of [-.89,.89]){
     box(u,.815,0,.50,.87,.56,steel);
     for(const h of [.647,1.025])cyl(u,h,.30,.246,.175,.05,edge);
    }
    for(let j=-3;j<=3;j++)light(j*.314,2.285,.27,.084,.112,.10,j%2?chalk:'#ff8860');
   }else{
    box(0,.6,0,p.width-.22,.88,.78,teal);box(0,1.1,0,p.width,.103,.87,'#c6a478');
    const gift=climate.look.flower;
    const baskets=/市场|市集|早市|农产/.test(stall),books=/社团|交换|写生/.test(stall);
    for(let j=-2;j<=2;j++){
     const u=j*.425;
     if(e==='rain'){
      cyl(u,1.286,0,.225,.253,.225,edge);
      for(const s of [-1,1])box(u+s*.043,1.541,0,.084,.356,.111,s===1?teal:gift,.1);
     }else if(baskets){
      box(u,1.217,0,.411,.14,.544,'#b48244');
      for(const v of [-.151,0,.151])for(const a of [-1,1])
       k.ball(...point(u+a*.086,1.337,v),.158,.168,.162,['#eb984b','#82ad44','#d96b46'][(j+3)%3]);
     }else if(books){
      for(let l=0;l<3+(j+2)%3;l++)box(u,1.196+l*.063,0,.343,.058,.446,l%2?chalk:teal,j*.06+l*.04);
     }else{
      const h=j%2?.285:.168;
      box(u,1.147+h/2,0,.294,h,.331,j%2?steel:chalk);
      box(u,1.147+h*.59,.17,.249,h*.50,.02,j%2?gift:teal);
      cyl(u,1.223+h,0,.151,.163,.158,j%2?chalk:teal);
     }
    }
    light(0,.805,.398,2.21,.067,.025,gift);
    if(near)for(let j=-5;j<=5;j++)box(j*.186,.505,.401,.138,.314,.025,j%2?teal:q.stone);
    if(near)box(0,.947,.416,1.98,.085,.047,q.stone);
   }
   if(near)signs(k,'programme',seed,point(0,2.214,.46),p.width-.13,.402,yaw,stall);
  }else{
   box(0,1.56,-.09,p.width-.16,1.30,.152,teal);
   if(guard){
    box(0,.687,0,p.width,1.09,p.length,teal);
    box(0,1.706,0,p.width-.22,.925,p.length-.08,'#5a7984');
    box(0,1.712,p.length/2,.065,.978,.076,steel);
    if(style&&near){
     box(0,1.204,p.length/2,p.width,.097,.171,edge);
     for(const a of [-1,1]){
      box((half-.084)*a,1.706,.515,.081,1.04,.083,steel);
      box(a*.414,.466,.604,.69,.43,.027,part===2?edge:chalk);
     }
     if(part===1){box(.535,1.41,.573,.372,.306,.093,steel);box(.535,1.41,.629,.314,.248,.029,'#91bbaa');}
     else if(part===2)for(let j=0;j<4;j++)box(0,.823+j*.069,.608,1.54,.029,.025,edge);
    }
   }
   if(near)signs(k,kind,seed,point(0,guard?2.237:1.57,guard?p.length*.51:.01),p.width-.21,guard?.324:1.095,yaw,'',style);
  }
 }else if(kind==='charge'||kind==='water'){
  const ev=kind==='charge';
  box(0,.861,0,.57,1.43,.42,ev?'#e3e9e0':steel);
  box(0,1.17,.22,.4,.396,.05,'#21363d');
  light(0,1.21,.248,.319,.174,.01,ev?'#64ecac':'#82cdea');
  if(ev){
   k.rod(...point(.27,1.19,.05),...point(.38,.48,.05),.059,steel);
   k.rod(...point(.38,.48,.05),...point(.26,.244,.05),.059,steel);
   box(0,1.59,0,.618,.113,.471,teal);
  }else{
   cyl(0,.904,.151,.55,.122,.44,edge);
   box(0,1.09,.268,.068,.095,.156,edge);
  }
 }else if(kind==='bed'){
  if(part===1)for(let j=-1;j<=1;j++)cyl(j*.694,.371,0,.713,.453,.698,edge);
  else box(0,.372,0,p.width,.445,p.length,style?.stone??q.stone);
  if(part===2){
   for(let j=-4;j<=4;j++)box(j*.238,.404,.412,.198,.391,.046,'#9e744b');
   for(const u of [-.918,.918])box(u,.889,-.367,.072,1.466,.066,steel);
   for(let i=0;i<3;i++)box(0,1.078+.228*i,-.37,1.909,.062,.067,edge);
  }
  for(let j=-3;j<=3;j++){
   const u=j*.274,H=.74+.096*Math.cos(j*2+seed);
   k.leaves(...point(u,H,0),.54,.46,seed*.003+j);
   if(near)for(const side of [-1,1])k.ball(...point(u+.063*side,H+.182,side*.103),.112,.095,.123,climate.look.flower);
  }
 }
 if(kind==='locker'){
  sign(2.18,.34,1.97,.22);
  box(0,1.12,0,1.92,1.97,.53,teal);
  box(0,2.16,0,2.04,.12,.66,steel);
  for(let i=-2;i<=2;i++){
   const n=part&&i?(part===2?6:Math.abs(i)===2?3:4):5,step=1.86/n;
   for(let j=0;j<n;j++){
    const screen=i===0&&j===2,h=.162+(j+.5)*step;
    box(i*.375,h,.274,.35,step-.021,.032,screen?steel:j%2?chalk:style?.trim??'#efb653');
    if(near)box(i*.375+.12,h,.298,.032,.065,.016,steel);
   }
  }
  light(0,1.12,.296,.24,.2,.022,'#91eeee');
  if(near){
   // Tape and paper labels stay inside the existing locker plinth.
   for(let j=0;j<1+seed%3;j++){
    const u=(j-1)*.34;
    box(u,.32,.32,.31,.32,.15,j===0?'#ab8157':'#c79c74');
    box(u,.32,.399,.036,.321,.006,'#f3cb88');box(u+.067,.36,.401,.074,.06,.005,chalk);
   }
  }
 }
 if(kind==='cabinet'){
  box(0,.91,0,1.1,1.48,.56,'#7f948b');box(0,1.67,0,1.19,.08,.65,steel);
  for(const a of [-.27,.27]){
   box(a,.91,.284,.51,1.41,.026,edge);
   if(near)for(let j=0;j<5;j++)box(a,.34+j*.05,.305,.38,.019,.018,steel);
   box(a,1.05,.305,.13,.15,.015,'#eec457');
  }
 }
 if(kind==='hydrant'){
  for(const [r,h,H,col] of [[.39,.21,.14,steel],[.22,.58,.72,'#bb4738'],[.31,.94,.10,'#a13931'],[.17,1.02,.09,chalk]])
   cyl(0,h,0,r,H,r,col);
  k.rod(...point(-.22,.64,0),...point(.22,.64,0),.16,'#c64433');
  for(const side of [-1,1])box(side*.23,.64,0,.065,.18,.18,steel);
 }
 if(kind==='bollards')for(const u of [-1.13,0,1.13]){
  cyl(u,.59,0,.14,.93,.14,steel);cyl(u,.91,0,.15,.15,.15,'#ecd778');
 }
 if(kind==='bin')for(const a of [-.26,.26]){
  binBodyAndLid(box,a,0,streetBinProfile,a>0?'#476c7b':'#49705d',steel);
  box(a,.87,.264,.34,.126,.01,'#253137');
  box(a,.61,.264,.145,.13,.013,chalk);
 }
 if(kind==='fitness'&&part){
  if(part===1){
   cyl(0,.924,0,.093,1.566,.093,steel);
   box(0,1.274,0,1.45,.074,.08,edge);
   for(let i=-1;i<=1;i++){
    cyl(.57*i,.221,.198,.355,.153,.355,steel);
    cyl(.57*i,.343,.198,.419,.092,.419,edge);
   }
  }else{
   for(const u of [-.47,.47]){
    cyl(u,.876,0,.1,1.462,.1,steel);
    for(let i=0;i<12;i++){
     const a=Math.PI*i/6,b=a+Math.PI/6;
     k.rod(...point(u+.336*Math.cos(a),1.24+.336*Math.sin(a),.16),...point(u+.336*Math.cos(b),1.24+.336*Math.sin(b),.16),.051,edge);
     if(i%3===0)k.rod(...point(u,1.24,0),...point(u+.336*Math.cos(a),1.24+.336*Math.sin(a),.16),.039,steel);
    }
    cyl(u+.22,1.49,.227,.074,.166,.074,chalk);
   }
  }
 }else if(kind==='fitness'){
  for(const u of [-.7,.7]){
   cyl(u,.89,0,.088,1.47,.088,'#427b9f');
   k.rod(...point(u,1.47,-.26),...point(u,1.47,.26),.062,'#efb348');
   const a=u*.38;
   k.rod(...point(u,1.27,0),...point(a,.4,.11),.06,'#e0a743');
   box(a,.35,.11,.27,.082,.42,'#4891ae');
  }
  box(0,1.35,-.25,1.48,.06,.07,'#ecb149');
 }
 if(kind==='site'){
  for(const a of [-1.09,1.09]){
   box(a,.54,0,.084,.83,.08,steel);box(a,.22,0,.32,.15,.65,steel);
   light(a,1.1,0,.12,.16,.12,'#ffa549');
  }
  for(let i=-5;i<=5;i++)box(i*.236,.79,0,.235,.38,.115,i%2?'#df7932':chalk);
 }
 if(kind==='advert'||kind==='kiosk'){
  const shop=kind==='kiosk';
  if(shop){
   sign(.72,.43,1.86,.68);
   box(0,.64,0,2.13,1,.83,teal);box(0,1.21,.035,2.24,.13,.98,'#ba916e');
   for(const u of [-1,1])box(u,1.88,-.29,.074,1.53,.075,steel);
   if(style&&style.form!=='arcade')canopy(k,point,yaw,p.width,2.518,1,style,seed,near);
   else for(let i=-4;i<=4;i++)box(i*.256,2.55,.03,.256,.19,1.17,i%2?chalk:teal);
   const colors=['#d1874b','#b0c697','#d29f49','#b74332','#f3ce91','#eee7cf'];
   for(let i=-3;i<=3;i++){
    const v=(seed>>>((i+3)*3))%6,h=[.21,.24,.31,.28,.26,.202][v];
    if(i>0&&v===3)continue;
    cyl(i*.239,1.275+h/2,.13,.15,h,.15,colors[v]);
    cyl(i*.239,1.284+h,.13,.167,.025,.167,chalk);
    if(near){
     cyl(i*.239,1.275+h*.45,.13,.155,h*.36,.155,colors[(v+3)%6]);
     if(v<2)cyl(i*.239,1.39+h,.13,.012,.23,.012,teal);
    }
   }
   if(near){
    box(.86,1.438,-.08,.21,.32,.051,steel,-.12);
    box(.86,1.438,-.046,.177,.287,.015,'#86bfac',-.12);
    for(const j of [-1,0,1])box(.86,1.438+j*.056,-.029,.124,.016,.009,chalk,-.12);
    box(0,2.30,-.29,1.8,.055,.089,steel);
    for(const u of [-.68,-.22,.22,.68])cyl(u,2.24,-.29,.089,.14,.091,'#bb9a69');
   }
   light(0,2.42,-.21,1.8,.04,.06,'#ffdb9c');
  }else{
   sign(1.34,.22,1.08,2.05);
   box(0,1.32,0,1.24,2.26,.22,steel);light(0,1.36,.124,1.105,2.04,.04,teal);
   box(0,1.55,.16,.87,.86,.045,'#a5ccc1');
   box(-.1,1.36,.19,.67,.48,.025,teal,.02);
   for(let i=0;i<3;i++)light(-.09,.97-i*.136,.164,.8-i*.16,.044,.041,chalk);
   box(0,2.53,0,1.31,.16,.32,steel);
  }
 }
}
export function facadeDetails(d,piece,span){
 if(!d.zone||d.spec||d.levels<2||span<4)return;
 const old=d.zone==='old',residential=d.kind===0;
 if(!residential&&!old&&d.kind!==1&&d.kind!==2)return;
 // Local mounting only on the generic frontage. Never alter the actual door or roof.
 const dx=(d.seed%2?1:-1)*(span*.5-.64);
 const r=span/2,clear=!heldPlot(d.x-r,d.z-r,d.x+r,d.z+r);
 const q=quarter(d.x,d.z,d.zone),age=roll(d.seed,'age',100),roof=Math.min(18,(d.height??d.levels*3.15)-.5);
 if(clear&&roof>4){
  const style=precinct(d.x,d.z),facing=roll(d.seed,'upper-floor',4);
  if(roof>7.3&&span>=5.9){
   const t=Math.min(roof-1.44,10.42),sign=Math.sign(dx);
   for(const a of [-1,1]){
    const u=(r-1.01)*a;
    if(facing===1){
     for(let j=-2;j<=2;j++)piece(u+j*.103,t,.289,.051,1.73,.397,j%2?style.trim:style.ink);
    }else if(facing===2&&residential){
     piece(u,t-.36,.338,1.105,.189,.622,style.stone);
     for(const b of [-1,1]){
      piece(u+b*.377,t+.002,.543,.063,.593,.054,style.ink);
      piece(u+b*.377,t+.295,.344,.063,.052,.522,style.ink);
     }
     for(let j=-1;j<=1;j++)piece(u+j*.24,t+.023,.614,.225,.499,.034,j===sign?'#7e9795':j?'#c58865':'#eadbb8');
     piece(u,t+.291,.596,.87,.051,.049,style.ink);
    }else if(facing===3){
     for(const h of [-.38,.38])piece(u,t+h,.332,1.159,.093,.659,style.ink);
     for(let j=-2;j<=2;j++)piece(u+j*.237,t,.601,.045,.74,.044,style.trim);
    }
   }
  }
  const pipe=Math.sign(dx)*(r-.082);
  if(old||age<q.wear+13){
   piece(pipe,roof/2+.21,.19,.083,roof-.42,.107,old?'#908373':'#a8b4b0');
   for(let h=1.48;h<roof;h+=3.14)piece(pipe,h,.19,.145,.072,.14,'#666960');
  }
  if(age<q.wear){
   for(let n=0;n<4;n++){
    const H=.17+.075*roll(d.seed+n,'stain',8);
    piece(-pipe+Math.sign(dx)*n*.103,H/2+.16,.127,.103,H,.025,n%2?'#827d73':'#918a7f');
   }
  }
  if(roll(d.seed,'shade',5)===0&&roof>6){
   piece(0,roof-.72,.33,2.76,.97,.18,'#364b5f');
   for(let j=-3;j<=3;j++)piece(j*.414,roof-.72,.434,.022,.98,.035,'#9ea8aa');
   for(let j=-1;j<=1;j++)piece(0,roof-.72+.428*j,.445,2.814,.035,.015,'#bac0bb');
   piece(0,roof-.14,.29,2.83,.16,.35,q.stone);
  }
 }
 for(let floor=1;floor<=Math.min(3,d.levels-1);floor++){
  if(!old&&(d.seed+floor)%3===0)continue;
  const y=3.14*floor+.86;
  if(y+.48>d.height)break;
  piece(dx,y,.17,.88,.54,.43,'#cbcfc4');
  for(let j=-2;j<=2;j++)piece(dx,y+j*.079,.395,.69,.027,.026,'#727e7d');
  for(const a of [-.33,.33])piece(dx+a,y-.32,.18,.05,.071,.46,'#5e6665');
  if(clear&&residential&&!old&&d.seed%3&&roll(d.seed+floor,'balcony',3)===0){
   piece(-dx,y-.12,.24,1.19,.24,.44,q.ink);
   for(let j=-2;j<=2;j++){
    piece(-dx+j*.219,y+.107,.25,.207,.164+.06*Math.sin(j*4),.245,'#546e3a');
    if(j%2)piece(-dx+j*.219,y+.213,.337,.108,.062,.11,'#e79985');
   }
  }
  if(residential&&(old||d.seed%3===0)){
   piece(-dx,y+.83,.32,1.35,.048,.69,'#788e93');
   for(let j=-2;j<=2;j++)piece(-dx+j*.28,y+.26,.23,.028,1.04,.03,'#66797d');
   piece(-dx,y-.23,.23,1.29,.045,.04,'#66797d');
   if(d.seed%2===1)for(let j=-1;j<=1;j++)piece(-dx+j*.36,y+.37,.45,.33,.49,.029,['#bca28f','#cad7c3','#7d98ae'][j+1]);
  }
 }
}

// Bold vector silhouettes stay readable at street scale. Reuse one texture
// for each subject in an art direction across the whole map.
function districtPrint(g,d,n,circle,text){
 const {ink,trim,stone,form}=d,ivory='#fff3d8';
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
 const shape=(pts,c)=>{g.beginPath();for(const [u,v] of pts)g.lineTo(u,v);g.closePath();g.fillStyle=c;g.fill();};
 const grad=g.createLinearGradient(0,50,0,422);
 grad.addColorStop(0,ivory);grad.addColorStop(1,n?trim:stone);
 rect(0,0,256,480,grad);
 circle(n?64:185,n?245:186,58,n?ivory:trim);
 if(form==='wave'||form==='wing'||form==='cove'){
  for(let i=0;i<4;i++){
   const pts=[[0,426],[0,297+i*28]];
   for(let x=0;x<=256;x+=4)pts.push([x,312+i*28+16*Math.sin(.023*x+1.6*i)]);
   shape([...pts,[256,426]],i%2?ink:trim);
  }
  if(form==='wing')shape([[24,236],[230,156],[112,288],[99,247],[170,201],[83,239]],ink);
  else{
   shape([[59,288],[218,288],[189,312],[81,312]],ink);
   shape([[138,139],[65,277],[138,277]],ink);
   shape([[149,185],[207,277],[149,277]],ivory);
  }
 }else if(form==='truss'||form==='saw'||form==='frame'){
  for(let i=0;i<3;i++){
   const u=i*88-4;
   shape([[u,281],[u+88,222],[u+88,401],[u,401]],ink);
   for(let j=0;j<3;j++)rect(u+11+j*24,292,14,38,(j+i)%3?stone:trim);
  }
  if(form==='truss'){
   rect(12,346,224,36,ivory);
   for(let i=0;i<9;i++)rect(19+i*24,351,18,18,trim);
   rect(0,387,256,5,trim);
  }else for(let j=0;j<2;j++){
   rect(29+j*31,170+j*35,21,121-j*35,ink);rect(29+j*31,185+j*35,21,10,trim);
  }
 }else if(form==='tile'||form==='arch'){
  for(let i=0;i<3;i++){
   const x=42+86*i,y=i===1?230:277;
   rect(x-41,y,84,430-y,ink);
   if(form==='tile')shape([[x-60,y-11],[x-30,y-8],[x,y-46],[x+31,y-8],[x+60,y-11],[x+42,y+6],[x-42,y+6]],ink);
   else circle(x,y,42,ink);
   circle(x,y+58,29,stone);rect(x-29,y+58,58,124,stone);
   rect(x-45,y+6,90,5,trim);
   if(n)circle(x,y+66,14,trim);
  }
 }else if(form==='fin'||form==='blade'||form==='steps'){
  for(let j=0;j<7;j++){
   const h=57+(j*73+101*n)%156,x=39*j-4;
   rect(x,392-h,37,h+9,j%2?trim:ink);
   for(let i=0;i<h-32;i+=19)rect(x+5,406-h+i,26,5,stone);
  }
  if(n)for(let j=0;j<9;j++)circle(17+j*26,142+28*Math.sin(j*3),3,ink);
 }else if(form==='pergola'||form==='gable'){
  for(let j=0;j<5;j++){
   const x=49*j+27,y=203+47*Math.cos(j*2+n);
   rect(x-5,y,10,401-y,ink);
   for(let i=0;i<3;i++)shape([[x,y-56+i*43],[x-49,y+49+i*43],[x+49,y+49+i*43]],j%2?trim:ink);
  }
 }else{
  for(let j=0;j<5;j++){
   const x=50*j+28;
   rect(x-23,176,46,79,j%2?ink:trim);circle(x,257,23,j%2?ink:trim);
   rect(x-21,294,42,95,ink);
   circle(x,325,14,ivory);
  }
 }
 rect(0,396,256,84,ink);
 text('合肥   /   HEFEI',17,42,20,ink);
 text(d.posters[n],15,107,54,ink);text(d.name,17,449,34,ivory);
 rect(197,428,39,6,trim);rect(210,441,26,6,trim);
}

// A small, lazy shared set of illustrated faces, independent of the tile count.
export function signLibrary(T,m){
 const materials=new Map();
 return function sign(k,kind,seed,position,w,h,yaw,title='',style=null){
  const local=style&&['advert','board','stop','guard'].includes(kind)?style:null;
  const variant=kind==='advert'?roll(seed,'poster',local?2:10):local||kind==='programme'?0:(seed>>6)&1;
  const key=kind+'/'+(local?.id??'city')+'/'+variant+'/'+title;
  let mat=materials.get(key);
  if(!mat){
   const canvas=document.createElement('canvas'),ad=kind==='advert',store=kind==='kiosk';
   const W=canvas.width=ad?256:512,H=canvas.height=ad?480:kind==='board'?256:store?188:kind==='locker'?64:112;
   const g=canvas.getContext('2d'),mint='#16564d',ink='#142e37',paper='#fff3d8',yellow='#f0ba50';
   function circle(x,y,r,c){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill();
   }
   function text(s,x,y,size,c){
    g.font='700 '+size+'px "Noto Sans CJK SC", sans-serif';g.fillStyle=c;g.fillText(s,x,y);
   }
   if(local){
    canvas.width=Math.round(W*.6875);canvas.height=Math.round(H*.6875);
    g.scale(canvas.width/W,canvas.height/H);
   }
   g.fillStyle=local?.ink??(variant?mint:ink);g.fillRect(0,0,W,H);
   if(ad&&local)districtPrint(g,local,variant,circle,text);
   else if(ad){
    const grad=g.createLinearGradient(0,0,0,H);
    grad.addColorStop(0,['#cc7255','#6fb7b6','#8fb08d','#dfb377','#c0848d','#83a3cc','#b799cb','#95b7c7','#d39276','#95b99e'][variant]);grad.addColorStop(.76,paper);
    g.fillStyle=grad;g.fillRect(0,0,W,H);circle(173,170,47,paper);
    for(let i=0;i<3;i++){
     g.fillStyle=['#789994','#406f71','#194850'][i];g.beginPath();g.moveTo(0,H);
     for(let x=0;x<=W;x+=2)g.lineTo(x,233+i*35+31*Math.sin(x*.019+i*2+variant)+7*Math.sin(x*.047-i));
     g.lineTo(W,H);g.fill();
    }
    g.fillStyle='#619493';g.fillRect(0,342,W,47);
    for(let i=0;i<6;i++)g.fillRect(133+i%3*8,344+i*7,70-i*7,2);
    text('合肥  /  HEFEI',19,42,21,ink);
    const [name,sub]=[['落日之约','骆岗 · 城市公园'],['湖岸漫游','天鹅湖 · 环湖慢行'],['春风骑游','滨湖 · 自行车道'],['街巷寻味','庐州 · 风味早市'],['梅园来信','植物园 · 花季'],['科技之夜','科学岛 · 星空'],['周末剧场','合肥 · 城市舞台'],['岸边观鸟','巢湖 · 湿地'],['秋日书展','合肥 · 旧书集'],['林间慢跑','大蜀山 · 晨练']][variant];
    text(name,16,99,51,ink);text(sub,17,445,25,paper);
   }else if(kind==='board'){
    text(local?local.name+' · 邻里公告':variant?'社区活动室':'邻里公告栏',22,56,41,paper);
    for(let j=0;j<3;j++){
     const x=20+162*j;g.fillStyle=paper;g.fillRect(x,80,148,154);
     text((local?[local.posters[0].slice(-2),'便民',local.posters[1].slice(-2)]:variant?['舞蹈','棋社','亲子']:['便民','阅读','绿化'])[j],x+12,124,32,ink);
     for(let i=0;i<4;i++){g.fillStyle=mint;g.fillRect(x+12,147+i*19,117-(i%2)*21,5);}
    }
   }else if(local){
    text(local.name,20,75,53,paper);
    g.fillStyle=local.trim;g.fillRect(259,23,6,67);
    text(kind==='guard'?'门卫值班室':'候车亭',290,73,38,paper);
   }else if(kind==='fuelPrice'){
    canvas.width=128;canvas.height=512;
    const g=canvas.getContext('2d');
    g.fillStyle='#34494d';g.fillRect(0,0,128,512);
    g.fillStyle='#d5ddd2';g.fillRect(5,7,118,68);
    g.fillStyle='#283939';g.font='bold 29px sans-serif';g.textAlign='center';g.fillText('油品',64,54);
    for(const [j,title] of ['92','95','98','0 柴油'].entries()){
     const top=92+j*90;g.fillStyle='#bfcac2';g.fillRect(7,top,114,69);
     g.fillStyle='#313d3e';g.font='bold 30px sans-serif';g.fillText(title,64,top+43);
    }
    g.fillStyle='#c8d4ca';g.font='26px sans-serif';g.fillText('进站 →',64,492);
   }else if(['fuelCanopy','fuelShop','waste','stallDetail','utility','cycleMarker'].includes(kind)){
    const commercial=kind==='fuelCanopy'||kind==='fuelShop';
    g.fillStyle=commercial?'#25383b':kind==='utility'?'#c6a34f':'#4a675b';g.fillRect(0,0,W,H);
    g.strokeStyle='rgba(224,228,216,.55)';g.lineWidth=4;g.strokeRect(7,7,W-14,H-14);
    g.fillStyle=kind==='utility'?'#30322d':'#e2e6d9';g.font='700 51px "Noto Sans CJK SC", sans-serif';
    g.textAlign='center';g.textBaseline='middle';g.fillText(title,W/2,H/2,W-26);
    // Baked powder-coat grain: constant-cost sampled texture, not a layer per prop.
    for(let i=0;i<180;i++){
     const x=(i*103+71)%W,y=(i*53+19)%H;
     g.fillStyle=i%2?'rgba(240,234,216,.10)':'rgba(8,19,14,.12)';g.fillRect(x,y,i%9===0?5:1,1);
    }
   }else if(title||kind==='guard'||kind==='stop'){
    text(title||(kind==='guard'?(variant?'门卫值班室':'访客登记处'):(variant?'社区候车亭':'园区接驳点')),25,76,52,paper);
    g.fillStyle=yellow;g.fillRect(W-66,23,29,67);
   }else if(store){
    circle(95,94,79,variant?yellow:'#dfa16d');
    circle(95,94,63,paper);circle(95,94,57,variant?'#ea993a':'#a0bf50');
    for(let i=0;i<8;i++){
     g.save();g.translate(95,94);g.rotate(i*Math.PI/4);g.fillStyle=paper;g.fillRect(-2,0,4,58);g.restore();
    }
    text(variant?'时令水果':'冰粉凉饮',201,92,66,paper);text(variant?'鲜切果盒   ¥ 12':'红糖冰粉   ¥ 8',204,153,39,yellow);
   }else{
    g.fillStyle=yellow;g.fillRect(11,12,43,40);g.fillStyle=ink;g.fillRect(29,12,6,17);
    text(variant?'邻里驿站':'安心取件',75,47,43,paper);text('24H   自助服务',298,44,28,yellow);
   }
   const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=2;
   mat=new T.MeshBasicMaterial({map:texture,toneMapped:false});materials.set(key,mat);
  }
  k.part(m.panel,mat,...position,w,h,1,'#ffffff',yaw);
 };
}
