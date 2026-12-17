import {landmarkKit} from '../landmarks/landmark-kit.js';

// All surfaces are modelled in room coordinates. Use small, repeatable props and
// procedural cloth, without embedding any of the household reference photos.
export function northRooms({T,m,root,k,b,solid,owned,rounded}){
 const cream='#f6f1e6',wood='#d5b48c',dark='#303337',steel='#a7aaa8',tan='#aa6036',paper='#fdfbf3';
 const soft=landmarkKit(T,{...m,unit:rounded},root,()=>0);
 const rb=soft.box,glazing=new T.MeshStandardMaterial({color:0xa5bebd,transparent:true,opacity:.21,roughness:.19,depthWrite:false,side:T.DoubleSide});
 const lit=new T.MeshBasicMaterial({color:0xfffae9,toneMapped:false});
 owned.push(glazing,lit);
 function pane(x,y,z,w,h){
  const glass=new T.Mesh(m.panel,glazing);glass.position.set(x,y,z);glass.scale.set(w,h,1);root.add(glass);
 }
 function textile(cols,rows,at,name){
  const points=[],colors=[],idx=[],rgb=new T.Color();
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const [x,y,z,tone,ao]=at(i/cols,j/rows);points.push(x,y,z);rgb.set(tone);
   colors.push(rgb.r*ao,rgb.g*ao,rgb.b*ao);
   if(i&&j){const a=j*(cols+1)+i;idx.push(a-cols-2,a-1,a,a-cols-2,a,a-cols-1);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(idx);geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:1});
  const mesh=new T.Mesh(geometry,material);mesh.name=name;root.add(mesh);owned.push(geometry,material);
 }
 textile(72,14,(u,v)=>{
  const fold=52*u+.35*v*Math.sin(8*u),wave=Math.cos(fold);
  return [8.01+.96*u-.055*v,2.55-v*(1.976+.011*wave),.15+.048*wave+.009*Math.sin(fold*2)+.04*v,'#659196',.81+.18*wave];
 },'次卧 · 蓝绿窗帘');
 pane(7.89,1.54,.087,2.08,1.87);
 // Entry bedroom. Low sill, narrow band of daylight and heavy gathered curtains.
 for(const x of [.135,.559,2.45])b(x,1.32,.082,.061,2.27,.059,dark);
 for(const y of [.199,.972,2.427])b(1.30,y,.083,2.4,.058,.056,dark);
 pane(1.30,1.319,.099,2.37,2.202);
 b(1.31,2.482,.164,2.50,.039,.068,steel);
 for(let i=0;i<2;i++)textile(88,12,(u,v)=>{
   const fold=u*Math.PI*(i?21:16)+v*.24*Math.sin(12*u),wave=Math.cos(fold);
   return [(i?1.59:.49)+u*(i?.926:1.105)+v*.035*Math.cos(u*7),2.46-v*(2.321+.013*wave),
    .19+.042*wave+.013*Math.sin(2*fold)+.043*v,'#958278',(.83+.15*wave)*(1-.19*v)];
 },'小卧室 · 褶皱窗帘');
 for(const x of [1.37,2.27])b(x,1.115,3.59,.065,2.23,.143,wood);
 b(1.82,2.498,3.6,.98,.51,.098,'#f0eee8');b(1.82,2.24,3.6,.989,.072,.147,wood);
 b(1.356,1.118,3.106,.051,2.19,.88,'#dabc97');solid(1.356,3.106,.051,.88);
 for(const y of [.29,1.839])k.cyl(1.396,y,3.537,.03,.112,.03,dark);
 k.rod(1.35,1.02,2.757,1.448,1.02,2.757,.035,dark);k.rod(1.448,1.02,2.757,1.448,1.02,2.874,.03,dark);
 const bedX=1.285;
 b(bedX,.278,.977,2.159,.115,1.283,wood);solid(bedX,.977,2.159,1.283);
 for(const x of [.296,2.25])for(const z of [.412,1.537])b(x,.155,z,.081,.31,.081,'#916e50');
 rb(bedX,.447,.977,2.164,.234,1.273,'#733b3b');
 b(2.368,.588,.985,.06,.749,1.25,wood);
 for(const [x,y,z,c,r] of [[2.129,.702,.803,cream,-.34],[2.193,.897,.91,'#aac3b9',-.68],[2.018,.685,1.267,'#93938a',-.35]])
  rb(x,y,z,.512,.226,.667,c,0,.089,r);
 rb(.85,.594,.977,1.292,.095,.927,'#f3d990');
 // The duvet rises at the creases and falls over the foot of the bed.
 textile(62,44,(u,v)=>{
   const a=Math.sin(16*u+5*v),d=Math.cos(v*19+4*u),fold=Math.sin(35*v+6*a);
   const h=.031*a+.033*d+.018*fold+.041*Math.sin(8*u-10*v);
   return [.151+u*(1.36+.053*d),.566+(.145+h)*Math.pow(Math.sin(Math.PI*u)*Math.sin(Math.PI*v),.38)-.193*Math.pow(1-u,33),
    .427+1.103*v+.047*a,v<.34||u<.116||v>.886?'#f5e5c0':'#e8b44f',.87+h];
 },'小卧室 · 随手叠起的被子');
 for(const x of [.562,1.274]){rb(x,.137,1.23,.549,.208,.52,'#5d5754');b(x,.152,1.495,.151,.039,.013,steel);}
 b(.279,.267,1.959,.403,.502,.474,wood);solid(.279,1.959,.403,.474);
 for(const y of [.174,.412])b(.489,y,1.959,.021,.177,.421,'#c8aa86');
 b(.279,.558,1.937,.235,.064,.301,'#90b9aa',.22);b(.077,1.063,1.895,.048,.106,.086,dark);
 k.rod(.096,1.06,1.903,.134,.548,1.951,.009,dark);
 // Storage along the right return, leaving a clear centre aisle.
 b(2.44,.91,2.264,.17,1.79,1.105,wood);
 rb(2.289,.416,2.226,.404,.161,1.061,'#c4b69a');solid(2.314,2.27,.442,1.134);
 for(const z of [1.78,2.649])b(2.18,.197,z,.052,.382,.052,wood);
 rb(2.207,.806,1.963,.268,.623,.39,'#283344',.05,.04,-.102);
 rb(2.087,.674,1.967,.115,.305,.32,'#435066');
 for(const [i,c] of [cream,'#818893','#ac3c30'].entries())b(2.271,.54+i*.092,2.422,.399,.091,.361,c,i*.071);
 for(let j=0;j<3;j++){b(.405+j*.228,.089,2.358,.211,.155,.368,['#dba33a','#c3a480',steel][j]);}
 solid(.628,2.358,.663,.369);
 // A white sliding partition folds to the right. The opening on the left is unobstructed.
 b(4.655,2.574,1.56,2.073,.344,.119,cream);
 for(const y of [.047,2.404])b(4.652,y,1.57,2.078,.057,.155,'#e4ded3');
 for(let j=0;j<3;j++){
  const x=4.866+j*.327,z=1.602-j*.032;
  for(const s of [-1,1])b(x+s*.166,1.226,z,.025,2.326,.035,'#e0dcd0');
  for(const y of [.084,2.369])b(x,y,z,.345,.026,.039,steel);
  pane(x,1.225,z,.316,2.28);
 }
 for(const y of [.954,1.209])b(4.716,y,1.663,.024,.024,.122,cream);
 b(4.716,1.082,1.716,.022,.277,.028,cream);
 // Kitchen counter seen through the glass.
 for(const x of [3.146,4.38,5.73])b(x,1.74,.071,.052,1.36,.069,dark);
 for(const y of [1.08,2.42])b(4.38,y,.073,2.61,.046,.065,dark);
 b(4.465,.965,.403,.229,.192,.175,'#5e544b');for(let i=0;i<4;i++)b(4.4+.041*i,1.083,.394,.023,.205,.021,wood,0,0,.21-i*.12);
 k.ball(4.889,1.009,.483,.313,.15,.238,steel);
 // Tall fridge, lower cupboards, oak open shelving, drawers and a compact mint oven.
 b(5.722,1.345,2.071,.634,2.679,.817,wood);solid(5.712,2.071,.692,.817);
 for(const [y,h,c] of [[.416,.758,'#c6c8c6'],[1.432,1.236,'#bbbfc1'],[2.37,.608,cream]])
   rb(5.392,y,2.071,.081,h,.78,c);
 b(5.349,1.434,2.056,.026,1.192,.012,'#858886');
 for(const [i,c] of ['#469aba',cream,'#d9b743'].entries())b(5.341,1.846-i*.056,2.342,.018,.05,.089,c);
 b(5.769,.453,3.036,.504,.874,1.143,wood);solid(5.732,3.036,.602,1.143);
 b(5.753,.918,3.036,.576,.054,1.169,'#dabc97');
 b(5.497,.476,2.738,.063,.795,.527,cream);
 for(let j=0;j<3;j++)b(5.498,.196+j*.275,3.302,.063,.245,.561,cream);
 b(5.985,1.828,3.027,.08,1.801,1.133,wood);
 for(const z of [2.473,3.59])b(5.805,1.806,z,.403,1.738,.036,wood);
 for(const y of [1.577,1.967,2.222])b(5.798,y,3.038,.414,.036,1.113,wood);
 b(5.797,2.474,3.038,.428,.45,1.104,cream);
 rb(5.718,1.119,3.301,.392,.327,.455,'#80a69c');
 rb(5.509,1.121,3.251,.029,.259,.299,'#293e40');
 b(5.479,1.123,3.393,.022,.22,.029,steel);
 for(const y of [1.059,1.171])k.cyl(5.497,y,3.469,.056,.059,.056,cream,Math.PI/2,Math.PI/2);
 rb(5.742,1.065,2.712,.358,.226,.39,dark);
 for(let j=0;j<15;j++){
  const z=j<3?2.553+.174*j:2.577+((j-3)%6)*.171;
  const y=j<3?1.183:j<9?1.599:1.986,h=.129+.069*(j%3);
  const c=['#b77644','#ddc378','#aac5a3','#c76050','#528998','#f6ead9'][j%6];
  k.cyl(5.74,y+h/2,z,.128,h,.128,c);k.cyl(5.74,y+h*.459,z,.131,.053,.131,cream);
  k.cyl(5.74,y+h,z,.133,.021,.133,dark);
 }
 // Crayon drawing on the end panel.
 k.face(5.79,.551,3.619,.303,.221,(g,w,h)=>{
   g.fillStyle='#fffaf4';g.fillRect(0,0,w,h);g.lineWidth=4;
   for(let j=0;j<14;j++){
     g.strokeStyle=['#cf8c70','#618b99','#95b080','#d8a941'][j%4];g.beginPath();
     g.ellipse(34+j%5*43,33+Math.floor(j/5)*51,12,21,Math.sin(j*3),0,6.1);g.stroke();
   }
 },0,false,192);
 // Wall-mounted calendar, drawings and radiator.
 b(2.72,.503,2.156,.119,.822,.91,cream);solid(2.72,2.156,.119,.91);
 for(let i=0;i<18;i++)b(2.782,.501,1.745+i*.048,.019,.785,.017,'#d6d3ca');
 b(2.681,1.62,2.322,.041,.543,.521,wood);
 k.face(2.708,1.617,2.318,.419,.481,(g,w,h)=>{
   g.fillStyle='#fff9ee';g.fillRect(0,0,w,h);g.fillStyle='#c46a46';g.fillRect(0,0,w,h*.26);
   g.fillStyle='white';g.font='bold 30px sans-serif';g.fillText('12 月',17,47);
   g.font='18px sans-serif';
   for(let j=0;j<31;j++){g.fillStyle=j%7>4?'#b26a48':'#616463';g.fillText(j+1,12+(j%7)*34,118+Math.floor(j/7)*33);}
 },Math.PI/2,false,256);
 for(const [i,z] of [2.785,3.067,3.342].entries()){
   const y=1.258+i%2*.091;
   b(2.659,y,z,.014,.363,.24,paper);b(2.672,y+.176,z,.011,.023,.064,'#dab68d');
   for(let j=0;j<6;j++)b(2.67,y+.106-j*.039,z,.01,.009,.154-.04*(j%2),['#a5b7b3','#bcad9d','#d19c7a'][i]);
 }
 b(2.677,1.532,3.43,.068,.14,.104,cream);b(2.717,1.535,3.43,.016,.098,.085,dark);
 // Dinner table with rounded edges, splayed legs, four curved orange chairs.
 rb(3.493,.788,2.755,1.561,.08,.743,cream);
 solid(3.493,2.755,1.561,.743);
 for(const s of [-1,1])for(const t of [-1,1]){
   k.rod(3.493+s*.594,.755,2.755+t*.231,3.493+s*.697,.016,2.755+t*.316,.069,cream);
   const x=3.509+s*.366,z=2.761+t*.532;
   rb(x,.448,z,.436,.06,.432,tan);solid(x,z,.439,.484);
   for(const dx of [-1,1])for(const dz of [-1,1])k.rod(x+dx*.149,.425,z+dz*.139,x+dx*.196,.021,z+dz*.189,.027,dark);
   textile(20,8,(u,v)=>{
     const theta=(u-.5)*1.77;
     return [x+Math.sin(theta)*(.266+.031*v),.428+v*(.433-.079*Math.pow(2*u-1,4)),
       z+t*(Math.cos(theta)*.285-.082+.069*v),tan,.79+.18*v];
   },'餐椅 · 弧面靠背');
 }
 for(const x of [2.997,3.498,3.999]){
   k.cyl(x,2.373,2.759,.009,.729,.009,'#ada797');
   k.cyl(x,2.045,2.759,.106,.069,.106,'#bc835e');
   k.ball(x,1.996,2.759,.355,.076,.355,cream);
   k.part(m.ball,lit,x,1.962,2.759,.303,.085,.303,paper);
 }
 const glow=new T.PointLight(0xffebcb,2.32,3.54,2);glow.position.set(3.535,1.841,2.757);root.add(glow);
 for(const [x,z] of [[3.089,2.924],[3.782,2.54],[3.129,2.595],[3.874,2.917]]){
  k.ball(x,.882,z,.194,.104,.194,paper);k.cyl(x,.913,z,.211,.029,.211,cream);
  k.cyl(x,.932,z,.171,.009,.171,'#c29a5e');
  for(let j=0;j<6;j++)k.ball(x+.052*Math.cos(j),.944,z+.047*Math.sin(j),.038,.022,.041,j%2?'#7d9953':'#f0d6aa');
  for(const d of [0,.021])k.rod(x-.069,.948,z+.106+d,x+.169,.961,z-.054+d,.009,wood);
 }
 k.cyl(3.498,.852,2.76,.281,.046,.281,cream);
 for(let j=0;j<4;j++)k.ball(3.49+.073*Math.sin(j*1.62),.914,2.75+.07*Math.cos(j*1.62),.111,.093,.109,'#ed8c30');
 rb(4.108,.847,2.987,.095,.016,.174,dark,-.18);
 soft.finish();
}
