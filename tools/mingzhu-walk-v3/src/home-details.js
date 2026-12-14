// Everything here is in local metres. The patterns and documents are drawn from
// scratch, so no household photos, faces or printed information enter the package.
const cream='#f4efe5',white='#fafaf6',oak='#ab805a',wood='#d5b48c',ink='#282d32',silver='#abaeae',brass='#c69357';
const half=Math.PI/2;
export function homeDetails({T,m,root,k,b,solid,owned,rounded,texture,entry}){
 let seed=201;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const soft=(...args)=>k.part(rounded,m.shape,...args);
 function finish(size,draw,options={}){
  const mat=new T.MeshStandardMaterial({map:texture(size,draw),roughness:.78,...options});
  mat.defines={MZ_INTERIOR_FINISH:1};owned.push(mat);return mat;
 }
 // Static reflections keep both mirrors cheap on phones, including in the hall.
 const mirror=finish(256,(g,n)=>{
  const tint=g.createLinearGradient(0,0,n,n);
  for(const [stop,c] of [[0,'#9b9489'],[.36,'#e4dfd2'],[.37,'#f9f8ef'],[.49,'#d1e4e6'],[.5,'#a1b0b5'],[1,'#d6c0a3']])tint.addColorStop(stop,c);
  g.fillStyle=tint;g.fillRect(0,0,n,n);g.fillStyle='#52443b55';g.fillRect(14,54,83,202);
  g.fillStyle='#fff8eb88';g.fillRect(102,9,6,247);g.fillRect(212,0,27,256);
  g.fillStyle='#84664a66';for(let j=0;j<3;j++)g.fillRect(180,128+33*j,76,5);
 },{roughness:.14});
 const light=new T.MeshBasicMaterial({color:0xfffdef,toneMapped:false});
 owned.push(light);
 function bottle(x,y,z,d,h,color,pump=false){
  k.cyl(x,y+h*.39,z,d,h*.78,d,color);k.ball(x,y+h*.77,z,d,h*.17,d,color);
  k.cyl(x,y+h*.897,z,d*.53,h*.165,d*.53,pump?white:brass);
  k.cyl(x,y+h*.414,z,d+.001,h*.241,d+.001,'#eee6d5');
  if(pump)b(x-d*.19,y+h,z,d*.86,.009,d*.25,white);
 }
 entryCase({k,b,soft,entry,solid,mirror,m,bottle});
 bathroom({T,root,k,b,soft,solid,mirror,m,light,bottle,rand,finish,owned});
 study({k,b,soft,solid,rand,m,finish,light});
}
function entryCase({k,b,soft,entry,solid,mirror,m,bottle}){
 const {z}=entry;
 b(.077,1.37,4.28,.054,2.74,1.28,wood);
 b(.112,1.106,z,.054,2.212,.857,'#5c392d');
 for(const s of [-1,1])b(.117,1.128,z+s*.447,.095,2.256,.045,'#704831');
 b(.117,2.235,z,.095,.062,.923,'#704831');
 soft(.159,1.03,z+.319,.038,.354,.075,ink);b(.195,1.005,z+.256,.042,.035,.164,ink);
 k.ball(.187,.929,z+.32,.032,.036,.036,brass);
 // Suspended drawers, recessed landing shelf and separate full-height hanging bay.
 solid(.683,3.812,1.22,.334);
 b(.683,1.46,3.664,1.217,2.56,.03,oak);
 for(const x of [.114,.548,1.28])b(x,1.46,3.812,.032,2.56,.34,x===1.28?cream:wood);
 for(const y of [.187,1.46,1.804,2.144,2.712])b(.33,y,3.817,.427,.027,.322,wood);
 for(const [y,h] of [[.564,.742],[2.079,1.306]])b(.908,y,3.81,.703,h,.25,oak);
 for(const x of [.734,1.086])b(x,2.086,3.966,.346,1.294,.037,cream);

 for(const [y,h] of [[.445,.502],[.819,.219]])b(.916,y,3.965,.695,h,.04,cream);
 b(.917,.953,3.824,.71,.03,.342,wood);b(.906,1.231,3.684,.705,.433,.008,'#865f43');
 // Set the recess back far enough to see the parcels from the doorway.
 b(1.099,1.249,3.697,.163,.092,.015,cream);
 b(.87,.993,3.871,.291,.048,.148,'#dfd2ba',.05);
 b(.88,1.036,3.872,.25,.034,.125,'#954b39',-.08);
 bottle(1.154,.969,3.816,.079,.188,'#817361');bottle(.646,.969,3.867,.044,.116,'#643e34');
 // Open door with mirror and edge hardware beside the front door.
 b(.14,1.451,4.121,.034,2.524,.351,cream);
 b(.163,1.148,4.127,.02,1.431,.292,'#756e65');
 k.part(m.panel,mirror,.176,1.148,4.127,.272,1.411,1,white,half);
 for(const y of [.34,1.657,2.512])k.cyl(.17,y,3.966,.024,.092,.024,ink);
 b(.16,2.456,4.194,.01,.488,.013,brass);
 for(const [y,c] of [[1.51,'#70899c'],[1.604,white],[1.696,'#d4ae5a']])soft(.34,y,3.841,.32,.086,.262,c);
 for(const [y,c] of [[1.889,'#dcad98'],[2.23,'#b32f23']]){
  k.ball(.317,y,3.828,.278,.152,.215,c);soft(.317,y-.047,3.931,.19,.027,.126,c);
 }
 k.rod(.155,1.398,3.842,.523,1.398,3.842,.016,silver);
 for(const s of [-1,1]){
  k.rod(.341,1.38,3.85,.341+s*.174,1.26,3.85,.01,silver);
  soft(.343+s*.139,1.008,3.89,.093,.514,.111,'#aab5bb',0,0,s*.148);
 }
 soft(.341,1.053,3.876,.221,.432,.137,'#8999a2');
 for(let j=0;j<9;j++)b(.341,.884+j*.042,3.946,.21,.006,.005,'#c2cbd1');
 b(.341,1.056,3.95,.009,.416,.006,cream);
 function shoe(x,z,c,yaw,slide){
  soft(x,.043,z,.105,.037,.231,slide?c:'#e1ded5',yaw);
  k.ball(x,.077,z,.108,.075,.196,c,yaw);
  k.ball(x-.055*Math.sin(yaw),.109,z-.055*Math.cos(yaw),.074,.018,.074,'#574743',yaw);
  if(slide)soft(x+.026*Math.sin(yaw),.102,z+.026*Math.cos(yaw),.108,.055,.084,c,yaw);
  else for(let j=0;j<3;j++)b(x+j*.017*Math.sin(yaw),.116,z+j*.017*Math.cos(yaw),.068,.006,.007,white,yaw);
 }
 for(const [x,Z,c,a,slide] of [[.398,4.07,'#cfaaa1',-.48],[.534,4.059,'#cfaaa1',-.24],[.736,4.18,'#b42c25',1.35,1],[.863,4.067,'#b42c25',.32,1],[1.046,3.998,'#a1998a',.11],[1.166,4.023,'#a1998a',.23]])shoe(x,Z,c,a,slide);
}

function bathroom({T,root,k,b,soft,solid,mirror,m,light,bottle,rand,finish,owned}){
 const graphite='#3b4145',tile='#ede9df',porcelain='#fffef8';
 const chips=finish(512,(g,n)=>{
  g.fillStyle='#eeeae3';g.fillRect(0,0,n,n);
  for(let i=0;i<1460;i++){
   const x=rand()*n,y=rand()*n,r=.7+rand()*2.75;
   g.fillStyle=['#8b5035','#4e4842','#b5aaa1','#dba94e','#a65432','#b0ada7','#c6beb3'][i%7];
   g.beginPath();for(let j=0;j<5;j++){const a=j*1.257,l=r*(.5+rand()*.76);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);}g.fill();
  }
  g.fillStyle='#aaa69d';for(let i=1;i<6;i++)g.fillRect(i*n/6,0,1,n);
  for(let j=1;j<5;j++)g.fillRect(0,j*n/5,n,1);
 });
 k.part(m.flat,chips,8.29,.021,4.55,2.22,1,1.90,white);
 for(const z of [3.663,5.437])for(let i=0;i<4;i++)for(let j=0;j<5;j++)
  b(7.498+i*.528,.275+j*.55,z,.526,.548,.037,tile);
 // A frosted sash behind the shower and a botanical backsplash behind the basin.
 const frosted=finish(192,(g,n)=>{
  const sky=g.createLinearGradient(0,0,0,n);sky.addColorStop(0,'#d2e8ec');sky.addColorStop(.25,'#a3bbc1');sky.addColorStop(1,'#7d9197');
  g.fillStyle=sky;g.fillRect(0,0,n,n);
  for(let i=0;i<3400;i++){g.fillStyle=i%2?'#f8fbff24':'#606e7820';g.fillRect(rand()*n,rand()*n,1,2);}
 },{emissive:0x343d42});
 k.part(m.panel,frosted,9.318,1.702,4.108,.797,1.69,1,white,-half);
 b(9.319,.423,4.108,.061,.846,.83,tile);
 for(const y of [.859,2.304,2.55])b(9.285,y,4.108,.071,.053,.851,ink);
 for(const z of [3.705,4.502])b(9.285,1.704,z,.071,1.724,.043,ink);
 b(9.224,1.57,4.465,.08,.043,.033,silver);b(9.19,1.52,4.465,.028,.128,.024,silver);
 const flowers=finish(512,(g,n)=>{
  g.fillStyle='#f2e9d3';g.fillRect(0,0,n,n);g.lineWidth=1.06;
  for(let i=0;i<14;i++){
   const x=rand()*n,y=rand()*n;
   g.strokeStyle='#827a62';g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+17,y+37,x-38,y+115);g.stroke();
   for(let j=0;j<3;j++){
    g.beginPath();g.ellipse(x+(j%2?19:-14),y+36+j*22,19,5,j%2?-.58:.7,0,7);g.fillStyle='#a4aa86';g.fill();g.stroke();
   }
   for(let j=0;j<15;j++){
    const a=j*2.4,r=18-j*.92;g.beginPath();g.ellipse(x+Math.cos(a)*r,y+Math.sin(a)*r,r*.75+3,r*.6+2,a+.7,0,7);
    g.fillStyle=i%3?'#f4ebdf':'#e9d293';g.fill();g.stroke();
   }
  }
 });
 for(const y of [.689,2.06])k.part(m.panel,flowers,9.332,y,4.981,.926,1.375,1,white,-half);
 // Open doorway, with the glass door folded against the right wall.
 for(const z of [3.987,5.203])b(7.181,1.109,z,.143,2.218,.049,cream);
 b(7.18,2.476,4.595,.104,.554,1.23,cream);
 b(7.83,1.107,5.29,1.162,2.19,.033,'#d2dfde');solid(7.83,5.29,1.162,.033);
 b(8.309,1.02,5.234,.043,.069,.079,cream);b(8.253,1.03,5.186,.152,.023,.026,cream);
 // Wall-mounted shower tower, hand shower, looped hose and corner baskets.
 k.rod(8.396,.81,3.776,8.396,2.373,3.776,.029,graphite);
 k.rod(8.396,2.373,3.776,8.396,2.373,4.048,.03,graphite);
 k.cyl(8.396,2.325,4.048,.296,.059,.296,graphite);
 for(let r=1;r<=4;r++)for(let j=0;j<r*7;j++){
  const a=j*Math.PI*2/(r*7);k.ball(8.396+.029*r*Math.cos(a),2.294,4.048+.029*r*Math.sin(a),.007,.006,.007,silver);
 }
 for(const y of [.939,1.762])k.rod(8.396,y,3.675,8.396,y,3.787,.049,ink);
 k.rod(8.26,.935,3.786,8.552,.935,3.786,.062,graphite);
 k.rod(8.425,1.094,3.814,8.524,1.347,3.871,.036,graphite);
 k.cyl(8.524,1.359,3.866,.122,.038,.122,ink,0,1.1);
 let prev=[8.31,.927,3.791];
 for(let i=1;i<=20;i++){
  const t=Math.PI*i/20,pt=[8.37-.137*Math.cos(t),.927+.143*i/20-.611*Math.sin(t),3.801+.117*Math.sin(t)];
  k.rod(...prev,...pt,.014,graphite);prev=pt;
 }
 for(const y of [1.059,1.427]){
  soft(9.069,y,3.821,.344,.044,.238,'#747b79');
  for(let i=0;i<3;i++)bottle(8.965+i*.104,y+.024,3.839,.073,.249-.043*i,[y>1.1?white:'#b82b36','#8c643e','#62a09a'][i],true);
 }
 b(8.979,.024,3.79,.13,.005,.13,graphite);
 for(let j=0;j<6;j++)b(8.928+j*.02,.028,3.79,.006,.003,.116,silver);
 const glass=new T.MeshStandardMaterial({color:0xd2eaea,transparent:true,opacity:.31,side:T.DoubleSide,depthWrite:false,roughness:.26});
 owned.push(glass);k.part(m.panel,glass,8.779,1.255,4.526,1.119,2.47,1,white);
 for(const y of [.039,2.506])b(8.779,y,4.526,1.128,.038,.039,cream);
 b(8.22,1.277,4.526,.027,2.5,.038,cream);solid(8.779,4.526,1.12,.032);
 // Toilet on the left, facing the washroom door's right jamb.
 const wc=7.638;
 solid(wc,4.011,.401,.655);
 soft(wc,.507,3.781,.39,.714,.176,porcelain);soft(wc,.872,3.781,.404,.041,.186,white);
 k.cyl(wc,.899,3.79,.064,.009,.064,silver);k.ball(wc,.236,4.042,.35,.446,.464,porcelain);
 k.ball(wc,.345,4.081,.417,.176,.517,white);k.ball(wc,.421,4.081,.299,.048,.387,'#91a8ac');
 const ring=new T.TorusGeometry(.5,.082,8,32);owned.push(ring);
 k.part(ring,m.shape,wc,.433,4.081,.356,.433,.301,porcelain,0,half);
 soft(wc,.65,3.886,.374,.42,.042,porcelain,0,-.11);
 // Floating vanity and basin, framed LED and open shelves.
 solid(9.058,4.982,.539,.862);
 b(9.066,.585,4.982,.489,.494,.848,'#92765b');
 for(const [z,d] of [[4.82,.515],[5.243,.316]])b(8.809,.574,z,.034,.458,d,'#dcd4c5');
 soft(9.046,.865,4.982,.559,.093,.868,white);
 soft(9.014,.911,4.982,.35,.009,.626,'#cdd5d0');k.ball(9.028,.919,4.982,.037,.009,.037,graphite);
 k.cyl(9.211,.989,4.982,.045,.172,.045,silver);soft(9.139,1.064,4.982,.18,.04,.044,silver);
 b(9.257,1.609,4.982,.129,.858,.863,'#c5b7a4');
 k.part(m.panel,mirror,9.164,1.608,4.828,.556,.833,1,white,-half);
 for(const y of [1.193,1.43,1.734,2.033])b(9.211,y,5.252,.134,.016,.296,cream);
 for(let j=0;j<3;j++)for(let i=0;i<3;i++)bottle(9.204,[1.203,1.439,1.744][j],5.169+i*.083,.054,.109+.111*rand(),['#748980','#e3b264','#648bb1',white][(i+j)%4]);
 for(const [i,c] of [white,'#9ab8b1','#b9beac',white,'#72978d'].entries())bottle(9.253,.913,4.622+.081*i,.063,.126+rand()*.114,c,true);
 k.finishBox(light,9.146,2.05,4.982,.044,.034,.89,white);
 const led=new T.PointLight(0xfff7e7,1.23,2.65,2);led.position.set(8.828,2.051,4.913);root.add(led);
 k.cyl(9.05,.172,4.976,.324,.291,.324,'#9b6239');k.cyl(9.05,.321,4.976,.344,.03,.344,oak);
 // Small mint elephant stool with a curved trunk.
 const jade='#639d8b';
 soft(8.509,.198,5.038,.238,.193,.351,jade);
 for(const x of [8.44,8.58])for(const z of [4.926,5.137])k.cyl(x,.074,z,.053,.108,.053,oak);
 k.ball(8.509,.226,5.207,.223,.157,.19,jade);
 for(const s of [-1,1]){
  k.ball(8.509+s*.098,.246,5.183,.051,.101,.086,'#508675');
  k.ball(8.509+s*.088,.241,5.252,.016,.016,.016,ink);
 }
 for(let j=0;j<9;j++)k.ball(8.509,.208-.048*Math.sin(j*.374),5.272+.017*j,.068-j*.004,.06-j*.003,.055,jade);
}

function study({k,b,soft,solid,rand,m,finish,light}){
 // Facing the window from the sliding doorway, the bed runs left to right.
 const blue='#304d7e',teal='#416574',aqua='#87bdc2';
 for(const x of [6.85,7.62,8.913])b(x,1.547,.094,.049,1.98,.055,ink);
 for(const y of [.573,2.508])b(7.89,y,.098,2.105,.05,.051,ink);
 b(7.23,1.013,.101,.766,.047,.055,ink);b(7.584,1.532,.143,.021,.155,.036,silver);
 b(8.002,2.56,.132,2.092,.024,.052,cream);
 for(let i=0;i<8;i++)k.leaves(6.83+rand()*3,.29+rand()*2.68,-2.81-rand(),2.18,2.44,i);
 const bedX=8.128,bedZ=.864;
 solid(bedX,bedZ,2.196,1.163);
 b(bedX,.263,bedZ,2.196,.097,1.163,oak);
 for(const x of [7.155,9.132])for(const z of [.384,1.32])soft(x,.133,z,.092,.254,.106,'#704126');
 soft(9.242,.498,bedZ,.081,.521,1.143,oak);
 soft(bedX,.377,bedZ,2.122,.134,1.117,blue);
 soft(8.55,.557,.463,.589,.149,.332,'#d9d6ce',-.12,.74);
 // Small batches of overlapping workbook pages. Each uses synthetic diagrams.
 const stock=['#eef7ff','#fffbeb','#fff','#fbf7e8'].map((base,j)=>finish(192,(g,n)=>{
  g.fillStyle=base;g.fillRect(0,0,n,n);
  g.fillStyle=['#709ab1','#8d9d61','#a56042','#576577'][j];g.fillRect(11,9,146,9);
  g.fillStyle='#737575';for(let i=0;i<21;i++)for(let col=0;col<2;col++)g.fillRect(12+col*86,26+i*7.3,39+rand()*37,1.25);
  g.fillStyle=['#b4d8e5','#d9dba1','#e7ada1','#aec9c9'][j];g.fillRect(9+j*17,52,69,51);
  g.fillStyle='#faf4dc';g.beginPath();g.arc(31+j*17,71,12,0,7);g.fill();
 }));
 function sheet(x,y,z,i,yaw){
  const w=.196+.032*(i%3),d=w*1.33;
  b(x,y,z,w,.002,d,'#dedacc',yaw);
  k.part(m.flat,stock[i%4],x,y+.0013,z,w,1,d,white,yaw);
 }
 for(let i=0;i<33;i++)sheet(7.338+rand()*1.613,.447+i*.0026,.665+rand()*.545,i,rand()*2.783);
 for(let i=0;i<4;i++)sheet(7.213+.118*i,.011+i*.003,1.403,i,i*.39);
 soft(8.165,.506,.923,.394,.043,.177,'#a44539',.28);
 // Woven plastic storage basket under the sill.
 soft(6.724,.128,.33,.409,.232,.331,'#e1ddd2');
 b(6.724,.245,.33,.368,.005,.296,'#b6aea0');
 for(let i=0;i<10;i++)for(let j=0;j<3;j++)b(6.568+i*.034,.114+.03*j,.497,.018,.014,.003,'#aaa397');
 // Stepped white and petrol-blue fronts, with paw-shaped pulls.
 b(8.325,1.387,3.213,1.947,2.676,.429,'#635f52');
 solid(8.325,3.212,1.947,.487);
 function paw(x,y){
  k.cyl(x,y,2.948,.061,.033,.061,ink,0,half);
  k.ball(x,y-.009,2.93,.022,.019,.009,cream);
  for(const a of [-1,0,1])k.ball(x+a*.014,y+.014-.006*Math.abs(a),2.93,.009,.012,.01,white);
 }
 for(let i=0;i<5;i++){
  const x=7.549+i*.388,h=i<2?.48:1.16;
  b(x,(2.722+h)/2,2.986,.381,2.719-h,.042,cream);
  paw(x+(i%2?-.145:.145),1.481);
  if(i<2)continue;
  b(x,.607,2.986,.38,1.096,.042,teal);paw(x+(i%2?-.145:.145),1.094);
 }
 for(const y of [.158,.372]){b(7.744,y,2.986,.768,.209,.042,teal);paw(7.744,y);}
 // Desk, reading lamp and stationery.
 solid(8.972,2.121,.665,1.25);
 soft(8.972,.764,2.121,.665,.064,1.25,white);
 for(const z of [1.59,2.654]){
  b(8.978,.398,z,.103,.71,.078,cream);soft(8.989,.059,z,.574,.075,.102,cream);
 }
 b(8.954,.689,2.121,.589,.086,1.21,'#ded8cc');
 for(let i=0;i<7;i++)sheet(8.851+rand()*.221,.801+.003*i,1.776+rand()*.779,i,rand()*.8-.39);
 k.cyl(9.12,.823,1.688,.211,.041,.211,white);k.cyl(9.13,1.047,1.688,.023,.456,.023,white);
 soft(9.002,1.274,1.688,.329,.029,.048,cream);
 k.finishBox(light,8.993,1.257,1.688,.292,.004,.037,white);
 k.cyl(9.201,.869,2.138,.089,.137,.089,'#7a9995');
 for(let i=0;i<5;i++)k.rod(9.201,.854,2.138,9.158+.02*i,1.004+rand()*.06,2.15,.014,[blue,brass,ink][i%3]);
 k.part(m.panel,stock[0],9.343,1.376,2.284,.225,.299,1,white,-half);
 // Adjustable chair with two back pads, swivel base and five casters.
 const X=8.295,Z=2.022;
 solid(X,Z,.536,.563);
 k.cyl(X,.274,Z,.097,.417,.097,cream);
 for(let i=0;i<5;i++){
  const a=i*1.257,x=X+.282*Math.cos(a),z=Z+.282*Math.sin(a);
  k.rod(X,.14,Z,x,.083,z,.063,cream);k.ball(x,.051,z,.083,.085,.066,'#635e55');
 }
 soft(X,.492,Z,.481,.118,.483,aqua);
 k.rod(X,.296,Z,7.971,.38,Z,.099,white);k.rod(7.971,.38,Z,7.92,.953,Z,.068,white);
 for(const s of [-1,1]){
  const z=Z+s*.126;
  soft(7.998,.824,z,.098,.437,.226,aqua,s*.157,0,.14);
  soft(7.947,.824,z,.036,.327,.158,'#cdcfbc',s*.157,0,.14);
  k.rod(X,.46,Z+s*.213,X,.656,Z+s*.268,.037,cream);soft(X,.678,Z+s*.268,.24,.038,.067,cream);
 }
 soft(7.934,.789,Z,.047,.053,.297,white);
 soft(8.392,.435,2.649,.335,.052,.331,'#d24329');solid(8.392,2.649,.331,.331);
 for(const s of [-1,1])for(const t of [-1,1])k.rod(8.392+s*.111,.432,2.649+t*.114,8.392+s*.153,.026,2.649+t*.156,.052,'#bd3721');
}
