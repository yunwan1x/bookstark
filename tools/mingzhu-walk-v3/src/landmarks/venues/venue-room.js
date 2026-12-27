import {roomClear} from "../../roads/road-clearance.js";
import {city} from '../../core/city-kit.js';
import {counter} from '../../commerce/shop-counter.js';
import {streetTenant} from '../../commerce/tenants.js';
import {counterMenu,restaurantMenu} from '../../commerce/food-menu.js';
import {foodSite} from '../../commerce/food-orders.js';
import {mealBurger,mealService,mealTray} from '../../commerce/meal-service.js';
import {seatActor,walk} from '../../gameplay/daily-life.js';
import {pathLine} from '../parks/feicui-lake.js';
import {campaignForShop,adUV} from '../../rendering/ad-art.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {interiorContact,interiorFinish,interiorLight,shopFloorFinish} from '../../buildings/interior-finishes.js';
import {entryFixtures,entryFrame,entryLayout,packageDisplay} from '../../commerce/shop-layout.js';
import {venueScene,venueWalker,venueMap} from './venue-walk.js';
import {venueChairProfile} from './venue-parts.js';

// Public entrances in the game's street network. Interiors are playable interpretations of each venue.
export const venues=[
 ['shushanMuseum','安徽博物院蜀山馆','heritage','江淮器物展','青铜与陶器'],
 ['geologyMuseum','安徽省地质博物馆','geology','晶体与岩石','矿物标本厅'],
 ['huiyuanJadeMuseum','安徽玉石博物馆','geology','玉石工艺','原石与雕件'],
 ['zhonghuanArtArcade','中环艺术馆','art','光与色','当代版画展'],
 ['hechaiNorthHallWalk','合柴1972','factory','工业记忆','传动与机械'],
 ['hechaiAppliances','合肥家电故事馆','hechai','家电与生活','显像管电视、维修铺与无线电厂'],
 ['hechaiArt','合肥当代美术馆','hechai','厂房新生','大穹顶、光影装置与城市版画'],
 ['aquarium','合肥海洋世界','aquarium','海底隧道','珊瑚礁鱼群与水母展缸'],
 ['campusLibrary','合工大翡翠湖校区图书馆','reading','阅览大厅','工程书架、自助借还与馆藏检索'],
 ['publishingLibraryArcade','新闻出版学院图书馆','library','出版阅览室','书籍与设计'],
 ['museumDFrontage','新华书店','library','城市书房','文学与艺术'],
 ['poolSouthAccess','合肥体育中心游泳馆','pool','竞赛池与训练馆','观众看台 · 跳水区 · 训练池'],
 ['stadiumGate','奥体中心主体育场','stadium','田径场看台','沿跑道边漫步'],
 ['stadiumGateNW','奥体中心主体育场西北入口','stadium','西北检票口','场边与看台'],
 ['eastCampusGym','翡翠湖初中东校区体育馆','gym','校园运动场','羽毛球训练'],
 ['swanCampusHall','天鹅湖校区体育馆','gym','校园球馆','羽毛球场地'],
 ['chapelNorth','欧风街婚礼堂','chapel','花窗礼堂','中央步廊'],
 ['expoEast','徽园·OKK盒子','okk','徽园·OKK盒子','原安徽国际会展中心 · 方案模拟',true],
 ['mixcEastDoor','合肥万象城','arcade','商业中庭','精品与休闲'],
 ['mingzhuSwissFront','明珠瑞士酒店','hotel','酒店大堂','前台与会客区'],
 ['manxinHotel','欧风街漫心酒店','hotel','会客厅','街区休息室'],
 ['fengdaPodium','丰大国际大酒店','hotel','接待大堂','访客休息区'],
 ['fillmoreDoor','明珠富茂国际酒店','hotel','宾客大厅','接待与休憩'],
 ['huijinSouth','置地汇金中心 A 座','office','办公楼大堂','访客接待区'],
 ['mingzhuFormerOfficeDoor','明珠广场原办公楼','office','公共接待厅','街区展示廊'],
 ['artCampusLink','安徽艺术职业学院','art','校园作品展','学生版画'],
  ['swanTV','安徽广电新中心','office','广电展示廊','接待与制作故事展板'],
  ['swanTheatre','合肥大剧院','art','湖畔剧院前厅','今日演出与观众休息区'],
  ['cultureHistory','安徽博物院','museum','蜀山馆','安徽文明史、徽州古建筑和文房四宝'],
  ['cultureGeology','安徽省地质博物馆','museum','恐龙厅','恐龙骨架与巢湖龙化石'],
  ['qingyuanWendiange','安徽大学图书馆 · 文典阁','reading','东厅服务台','开架阅览 · 馆藏查询'],
  ['qingyuanGym','安徽大学磬苑体育馆','gym','训练大厅','球场与运动器材'],
  ['nanyanLibrary','南艳湖悦书房','reading','湖畔阅览室','文学馆、绘本馆与亲子共读'],
  ['nanyanPool','李宁体育园游泳馆','pool','标准池与戏水池','50 米泳道 · 家庭等候区'],
  ['luogangTerminalDoor','骆岗旧航站楼','airport','城市建设馆','航空科普展陈 · 模拟乘机与驾驶'],
  ['southRailNorthDoor','合肥南站北进站口','rail','铁路站房','候车厅、站台、地铁换乘'],
  ['southRailSouthDoor','合肥南站南进站口','rail','铁路站房','候车厅、站台、地铁换乘'],
  ['oldTownLi','李鸿章故居','oldTownVisit','江淮民居展','前厅、福寿堂、走马楼与东院展陈'],
  ['oldTownMingjiao','明教寺','oldTownVisit','古教弩台','屋上井、听松阁与寺院梁柱'],
  ['oldTownSanguo','三国合肥历史文化馆','oldTownVisit','古城与渡口','环形投影、地形沙盘与老城展陈'],
 ['lianhuaMarketCourt','莲花农贸市场','market','室内集市','生鲜与粮油'],
 ['huiyuan','徽园','heritage','园区展厅','徽州生活器物']
];
const visitWayfinding=new Map([
 ['visit-publishingLibraryArcade','沿中间过道往入口走，可走近看两侧书架；靠入口一侧，阅览桌在书架内侧。']
]);
const palettes={
 heritage:['#61483c','#ddc8a8','#938066'],geology:['#495a62','#d7d3c2','#647b7d'],art:['#914e42','#e4dfcf','#afa696'],factory:['#566460','#c9ab86','#888777'],
 library:['#596b4f','#ddcbb0','#aa9276'],stadium:['#315c59','#c0c9b9','#848f83'],
 chapel:['#88585a','#efe0c3','#b99e86'],hotel:['#745b47','#e5d3b7','#ad9580'],office:['#465f6e','#cdd4d1','#a2a8a6'],gym:['#43725f','#e3d7b2','#b49c77'],
 expo:['#a05e3e','#e0d6be','#999587'],okk:['#285975','#ece4d7','#c9c2b4'],arcade:['#94664d','#e4d9c8','#b9aa96'],market:['#5f7659','#dfd9b6','#a19c85']
};
const stock=['#a5604d','#71988b','#d6b37c','#62748b','#ad8e73','#c7bf9d'];
const smallKinds={dining:'dining',food:'dining',cafe:'cafe',grocery:'grocery',pharmacy:'pharmacy',flowers:'flowers',books:'books',service:'service',salon:'salon'};
export function shopVisit(shop){
 return {key:shop.publicRoom??'shop-'+shop.id,name:shop.theme.name,kind:shop.publicRoom==='runyuanStudy'?'study':smallKinds[shop.theme.category],title:shop.theme.name,subtitle:shop.theme.caption,
  seed:shop.seed,theme:shop.theme,shop};
}
function wallArt(index){
 return (g,w,h)=>{const bg=['#ddc99d','#9eafab','#e6cab5'][index%3];g.fillStyle=bg;g.fillRect(0,0,w,h);
  for(let j=0;j<6;j++){g.fillStyle=stock[(j+index)%6];g.beginPath();
   g.moveTo(0,h*(.38+.11*j));g.bezierCurveTo(w*.34,h*(.15+.09*j),w*.58,h*(.75+.055*j),w,h*(.31+.10*j));
   g.lineTo(w,h);g.lineTo(0,h);g.fill();}g.fillStyle='#f0d6a2';g.beginPath();g.arc(w*(.28+.12*(index%4)),h*.23,h*.10,0,2*Math.PI);g.fill();};
}
// AICO's published design-process image shows an exposed high-bay truss,
// hanging canopies, stepped shop fronts and planted public seating.
// Build an original, traversable sample bay, not a floor-plan or an image decal.
function okkPublicBay({T,root,k,board,solid,wood,stone,glass,light,cloth,wide,deep,high,geometry}){
 const {box:b,rod}=k,frame='#d4d2c7',beam='#dcd9cf',bronze='#b99670';
 const top=high-.86,net=high-1.62;
 for(let z=-deep+2;z<deep-1;z+=4.15){
  rod(-wide+.17,top,z,wide-.17,top,z,.105,beam);
  rod(-wide+.17,net,z,wide-.17,net,z,.082,frame);
  for(let j=0;j<12;j++){
   const x=-wide+.21+j*(wide*2-.42)/12,x2=-wide+.21+(j+1)*(wide*2-.42)/12;
   rod(x,j%2?top:net,z,x2,j%2?net:top,z,.049,frame);
  }
  for(const x of [-wide+1.21,-wide*.61,0,wide*.61,wide-1.21])
   b(x,top+.132,z,1.25,.055,3.69,'#f7f5e9');
 }
 for(const x of [-wide+.44,-wide*.64,-wide*.28,wide*.28,wide*.64,wide-.44]){
  b(x,top+.19,0,.078,.09,deep*2-.45,beam);
  if(Math.abs(x)<wide*.45)k.finishBox(light,x,net-.10,0,.046,.042,deep*1.83,'#faf7e8');
 }
 // One fabric strip is a small mesh, not a packaged texture. Each fold is a
 // sampled profile with a nearly horizontal leading edge over a shop window.
 function canopy(side,z,w,depth,offset=0){
  const vertices=[],faces=[];
  for(let i=0;i<=18;i++){
   const t=i/18,x=side*(wide-.41-depth*t);
   for(let j=0;j<=6;j++){
    const across=j/6,y=7.55+offset-2.51*Math.sin(t*Math.PI*.5)+.088*Math.cos(across*Math.PI*6)*Math.sin(Math.PI*t);
    vertices.push(x,y,z+w*(across-.5));
    if(i&&j){const a=i*7+j;faces.push(a-8,a-7,a,a-8,a,a-1);}
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(faces);g.computeVertexNormals();geometry.push(g);root.add(new T.Mesh(g,cloth));
 }
 for(const side of [-1,1]){
  for(const [i,z] of [-13,-5.4,2.2,9.8,16.4].entries()){
   const x=side*(wide-1.29), edge=x-side*.96, warm=i%2?'#e0c5a4':'#f2dfc3';
   k.finishBox(wood,x+side*.93,2.74,z,.17,5.48,6.76,warm);
   k.finishBox(wood,x,4.65,z,2.45,1.59,6.76,warm);
   for(const off of [-3.13,3.13])k.finishBox(wood,x,2.05,z+off,2.25,4.10,.47,warm);
   for(const off of [-1.91,.56,1.87]){
    k.finishBox(wood,x+side*.33,.51,z+off,.78,1.02,.71,'#b48c66');
    b(x+side*.35,1.07,z+off,.84,.08,.77,'#dcc6a3');
   }
   // Stepped display/window edge, not a necessary walking path or a claimed
   // real accessibility feature. The entire main aisle stays at grade.
   for(let step=0;step<3;step++){
    k.finishBox(stone,edge-side*(.43-step*.35),.062+step*.072,z,.36,.124+step*.144,6.10,'#c9bdac');
   }
   k.finishBox(glass,edge-side*.012,1.73,z,.037,2.93,5.39,'#d7bb95');
   b(edge-side*.043,3.36,z,.10,.125,5.57,bronze);
   for(const off of [-2.7,-.91,.92,2.7]){
    b(edge-side*.044,1.77,z+off,.092,3.13,.06,bronze);
    b(edge+side*.40,2.88,z+off*.76,.55,.06,.07,'#f8e4bb');
   }
   k.finishBox(light,edge-side*.073,3.67,z,.055,.052,5.25,'#fff1d1');
   const label=['城市展演','文化体验','沿街餐饮','创意零售','社群活动'][side===1?i:(i+2)%5];
   if(i!==4)board(edge-side*.084,4.01,z,2.45,.57,printBoard({tag:'方案业态',title:label,color:i%2?'#356756':'#294b66'}),-side*Math.PI/2);
   if(side===1||i%2===0)canopy(side,z,6.17,3.70,i%2?.17:0);
   solid(x-side*.24,z,3.18,6.78);
  }
 }
 // Preserve the long, column-free sightline with planting and seating at its
 // sides. The abstract graphic is drawn for the game; no source art is loaded.
 for(const [i,x,z] of [[0,-4.25,-13],[1,4.35,-10],[2,-4.4,-3],[3,4.38,2.5],[4,-4.27,9.1],[5,4.4,14.4]]){
  k.planter(x,z,2.24,1.37,413+i);
  for(const dx of [-.64,.51]){
   b(x+dx,.98,z,.060,1.17,.060,'#847064');
   k.leaves(x+dx,1.58,z,1.14,1.04,i*.37+dx);
  }
  k.bench(x,z+1.36,2.15);
 }
 const mural=(g,w,h)=>{
  g.fillStyle='#dfd1bd';g.fillRect(0,0,w,h);
  for(let i=0;i<5;i++){
   const x=w*(.13+i*.18),y=h*(.43+.11*Math.sin(i*7));
   g.fillStyle=['#bfd451','#3da5d4','#ded9c5','#689c89','#cca682'][i];g.strokeStyle='#695e50';g.lineWidth=w*.009;
   g.beginPath();g.moveTo(x-w*.062,y);g.lineTo(x,y-h*.18);g.lineTo(x+w*.062,y);g.lineTo(x+w*.019,y+h*.134);g.lineTo(x-w*.019,y+h*.134);g.closePath();g.fill();g.stroke();
  }
 };
 board(0,5.03,-deep+.27,16.9,2.78,mural);
 board(0,2.83,-deep+.28,7.80,1.31,printBoard({tag:'原安徽国际会展中心 · 公开改造方案',title:'徽园·OKK盒子',sub:'高跨公共厅 · 示意布局，非开放或竣工指引',color:'#164666',accent:'#b6d448'}));
}

// The two fitted European Street shop types are game tenants, not surveyed interiors.
// Keep stock and millwork deterministic by storefront. Everything sits on the existing
// counter, over a table or flush with the wall; the street, tills and aisle never move.
function dressCafe(k,shop,{wall,wood,steel,lamp,illustrate,glass}){
 const {box,cyl,ball,finishBox:panel}=k,bakery=shop.themeId===10;
 const pick=(slot,choices)=>city.pick(shop.seed,'cafe/'+slot,choices);
 const oak=pick('oak',bakery?['#c69460','#cf9f72']:['#8d6549','#a27451','#956d54']);
 const trim=pick('trim',bakery?['#975336','#8d433a']:['#43504c','#354450','#443938']);
 const brass='#ba915c',ivory='#f4e6cf',iron='#393932',light=bakery?'#ffdfa1':'#fff0c8';
 const flip=pick('counter-side',[-1,1]);
 for(const s of [-1,1]){
  panel(wall,s*3.887,2.20,0,.028,2.35,11.16,bakery?'#f0e5d6':'#c0bbb1');
  const rack=s===flip?-1.08:2.15,poster=s===flip?2.15:-1.08;
  panel(wood,s*3.846,1.92,poster,.049,1.16,1.50,oak);
  box(s*3.815,1.92,poster,.021,1.07,1.41,ivory);
  illustrate(campaignForShop(shop),s*3.800,1.92,poster,1.25,.91,-s*Math.PI/2);
  // Recessed retail display. Each shelf is a seeded group of labelled bags or tins.
  panel(wood,s*3.856,1.86,rack,.04,1.47,1.86,oak);
  for(const edge of [-1,1])panel(steel,s*3.797,1.86,rack+edge*.901,.15,1.46,.035,trim);
  for(let row=0;row<3;row++){
   const y=1.18+row*.45;
   panel(wood,s*3.796,y,rack,.155,.045,1.79,oak);
   panel(lamp,s*3.753,y+.408,rack,.024,.014,1.68,light);
   const n=pick(s+'stock'+row,[4,5,6]);
   for(let i=0;i<n;i++){
    const z=rack+(i-(n-1)/2)*.255,h=pick(s+'/'+row+'/'+i,[.209,.268,.29]),tint=[trim,ivory,'#b47750'][(row+i+shop.seed)%3];
    if(bakery||row===1){
     box(s*3.789,y+.023+h/2,z,.082,h,.168,tint);
     box(s*3.792,y+.023+h,z,.064,.022,.172,brass);
     box(s*3.745,y+.015+h/2,z,.012,.088,.099,tint===ivory?trim:ivory);
    }else{
     cyl(s*3.783,y+.023+h/2,z,.121,h,.121,tint);
     cyl(s*3.783,y+.029+h,z,.126,.024,.126,brass);
    }
   }
  }
  panel(steel,s*3.798,2.537,rack,.165,.085,1.87,trim);
  for(const z of [-1.08,2.15]){
   const x=s*2.62;
   // Shaded task pendants use the same emissive batch as the ceiling diffusers.
   cyl(x,2.931,z,.023,.946,.023,iron);
   cyl(x,2.52,z,.155,.144,.155,brass);
   cyl(x,2.376,z,.388,.177,.388,trim);
   cyl(x,2.296,z,.435,.036,.435,brass);
   panel(lamp,x,2.271,z,.267,.017,.267,light);
   panel(wood,x+s*.43,.885,z-.21,.27,.029,.216,oak);
   box(x+s*.43,.992,z-.21,.109,.133,.057,ivory,.21);
   cyl(x-s*.50,.984,z+.16,.119,.023,.119,bakery?'#e5c692':'#58311f');
  }
 }
 // Leave both hand-off areas and the reusable tray clear.
 panel(wood,0,1.115,-4.32,1.83,.044,.60,oak);
 if(bakery){
  // Simulated bakery: a bent glass front, rolled lips and folded tray edges.
  // Share the entrance glazing batch, but never use its opaque fallback over food.
  const satin='#c9bfae',rear=-4.575;
  for(const s of [-1,1])panel(steel,s*.877,1.41,rear,.033,.544,.037,trim);
  let y0=1.162,z0=-4.042;
  for(let i=0;i<=9;i++){
   const a=i*Math.PI/24,y=1.401+.30*Math.sin(a),z=-4.342+.30*Math.cos(a);
   const mid=(y+y0)/2,front=(z+z0)/2,len=Math.hypot(y-y0,z-z0),pitch=Math.atan2(z-z0,y-y0);
   if(glass)panel(glass,0,mid,front,1.732,len,.0034,'#cedfdc',0,pitch);
   for(const s of [-1,1]){
    if(glass)panel(glass,s*.878,mid,(front+rear)/2,.004,y-y0,front-rear,'#acc7c6');
    panel(steel,s*.878,mid,front,.035,len+.003,.041,satin,0,pitch);
    box(s*.856,mid,front,.01,len+.001,.009,iron,0,pitch);
   }
   y0=y;z0=z;
  }
  for(const [y,z] of [[1.154,-4.042],[1.697,z0]])k.rod(-.904,y,z,.904,y,z,.038,satin);
  panel(steel,0,1.698,(z0+rear)/2,1.802,.042,z0-rear,trim);
  for(const y of [1.15,1.432]){
   const lip=y<1.4?-4.072:-4.139;
   for(const x of [-.564,0,.564]){
    panel(steel,x,y,(lip+rear)/2,.557,.025,lip-rear,'#a79680');
    panel(steel,x,y+.015,lip,.557,.035,.018,satin,0,-.21);
    // Each pair rests on its own tray. Overlapping rolls form the folds;
    // the toast's pale cut face keys into the crust, never into the glass.
    for(const side of [-1,1]){
     const cx=x+side*.13,base=y+.0125,slot='bake/'+y+'/'+cx;
     const z=(y<1.4?-4.36:-4.334)+pick(slot,[-.012,0,.012]);
     const gold=pick(slot+'/crust',['#c27b32','#d58a3d','#cb7131']);
     if(y<1.4){
      ball(cx,base+.062,z,.136,.124,.195,gold);
      for(const s of [-1,1]){
       cyl(cx+s*.059,base+.050,z+.024,.100,.056,.155,'#ab5929',-s*.42,0,Math.PI/2);
       ball(cx+s*.088,base+.032,z+.095,.064,.064,.132,gold,-s*.43);
      }
     }else{
      box(cx,base+.048,z,.172,.096,.232,'#995022');
      cyl(cx,base+.096,z,.172,.234,.132,gold,0,Math.PI/2);
      box(cx,base+.053,z+.119,.146,.086,.006,'#ffda98');
      cyl(cx,base+.096,z+.118,.146,.004,.108,'#ffda98',0,Math.PI/2);
     }
    }
   }
   panel(lamp,0,y<1.4?1.412:1.669,y<1.4?-4.176:-4.283,1.61,.015,.045,light);
  }
 }else{
  for(const x of [-.60,-.18,.24]){
   panel(steel,x,1.16,-4.32,.301,.045,.303,iron);
   cyl(x,1.32,-4.44,.025,.319,.025,brass);
   panel(steel,x,1.465,-4.329,.174,.024,.273,brass);
   cyl(x,1.255,-4.268,.153,.137,.153,ivory);
   cyl(x,1.343,-4.268,.13,.042,.13,iron);
   for(let i=0;i<3;i++)cyl(x,1.462+.031*i,-4.268,.085+i*.046,.035,.085+i*.046,ivory);
   cyl(x,1.544,-4.268,.14,.012,.14,'#563928');
  }
  cyl(.638,1.303,-4.35,.264,.33,.264,trim);
  cyl(.638,1.49,-4.35,.278,.048,.278,brass);
  cyl(.638,1.536,-4.35,.071,.05,.071,iron);
  k.rod(.755,1.207,-4.35,.858,1.413,-4.35,.041,brass);
 }
}

// Independent game sample, not a surveyed entrance, store or floor plan.
// The outdoor visit does not change the existing Times Street exterior.
function timesStreetSampleRoom(T,materials,entry){
 const v=venueScene(T,materials,entry,0xadb9bd),k=v.kit(),B=k.box;
 const shades={wall:'#e0d8c9',warm:'#aa7656',dark:'#303d40',accent:'#486b61',trim:'#9b7e59',light:'#fff2db'};
 const finishes={
  floor:interiorFinish(T,'terrazzo'),wood:interiorFinish(T,'cabinetOak'),
  lamp:interiorLight(T)
 };
 const zones=[
  [-3.4,1.7,3.4,6.3,'#82655a','门厅'],
  [-2.05,-6,2.05,1.7,'#596e68','休息廊'],
  [2.05,-6,7,-1.6,'#8a7460','样板小店']
 ];
 const solids=[],wallHeight=3.18,thickness=.16,body=.42;
 const volume=(x,y,z,w,h,d,color,material=null)=>{
  (material?(...a)=>k.finishBox(material,...a):B)(x,y,z,w,h,d,color);
  solids.push([x-w/2,z-d/2,x+w/2,z+d/2]);
 };
 const wall=(x0,z0,x1,z1)=>volume((x0+x1)/2,wallHeight/2,(z0+z1)/2,Math.abs(x0-x1)||thickness,wallHeight,Math.abs(z0-z1)||thickness,shades.wall);
 // The same dimensions define the visible walls and blockers; the two door
 // gaps are openings, not F targets. Thick door jambs are outside those gaps.
 for(const [x,z,X,Z] of [
  [-3.4,1.7,-3.4,6.3],[3.4,1.7,3.4,6.3],[-3.4,6.3,3.4,6.3],
  [-3.4,1.7,-1,1.7],[1,1.7,3.4,1.7],[-2.05,-6,-2.05,1.7],
  [-2.05,-6,7,-6],[2.05,-6,2.05,-4.85],[2.05,-2.90,2.05,1.7],
  [2.05,-1.6,7,-1.6],[7,-6,7,-1.6]
 ])wall(x,z,X,Z);
 for(const [x,z,X,Z] of zones){
  k.finishBox(finishes.floor,(x+X)/2,-.101,(z+Z)/2,X-x,.20,Z-z,'#c8c1b4');
  B((x+X)/2,wallHeight+.105,(z+Z)/2,X-x,.22,Z-z,'#e8dfcf');
 }
 // Thin trim and light: all batched with the common meshes and atlas.
 for(const x of [-1.02,1.02])B(x,1.5,1.7,.07,3,.21,shades.trim);
 B(0,2.98,1.7,2.12,.17,.21,shades.trim);
 for(const z of [-4.88,-2.87])B(2.05,1.5,z,.21,3,.06,shades.trim);
 B(2.05,2.98,-3.875,.21,.17,2.08,shades.trim);
 for(const z of [5.1,2.35,.60,-2.25,-4.94]){
  const w=z>1.7?3.22:2.07;
  B(0,3.097,z,w+.10,.13,.13,'#767670');
  k.finishBox(finishes.lamp,0,3.024,z,w,.032,.07,shades.light);
 }
 for(const x of [3.25,4.82,6.40])k.finishBox(finishes.lamp,x,3.065,-3.8,.066,.052,3.4,shades.light);
 // Door panels represent this sample's return only, not a façade aperture.
 for(const x of [-.515,.515]){
  B(x,1.15,6.21,1.01,2.30,.065,shades.dark);
  B(x,1.40,6.167,.82,1.47,.026,'#9cb5b6');
  B(x,1.02,6.144,.48,.046,.038,shades.trim);
 }
 B(0,2.35,6.20,2.25,.095,.13,shades.trim);
 // Slatted warm joinery, seats and low shelf stock, with clear walking lanes.
 volume(-2.57,.43,3.88,1.23,.86,.68,shades.warm,finishes.wood);
 B(-2.57,.886,3.88,1.27,.052,.72,'#ded0b9');
 k.bench(-1.62,-2.65,1.63,Math.PI/2);
 solids.push([-1.94,-3.49,-1.28,-1.81]);
 B(.01,.011,-1.16,.094,.017,4.46,shades.accent);
 volume(6.45,.52,-2.48,.64,1.04,1.34,'#ac7f60',finishes.wood);
 B(6.45,1.065,-2.48,.70,.06,1.39,'#e2d2b5');
 volume(4.54,1.15,-5.68,3.63,2.30,.48,'#bd946e',finishes.wood);
 for(const y of [.65,1.15,1.65,2.16]){
  B(4.54,y,-5.40,3.65,.061,.31,'#c39b73');
  if(y===2.16)continue;
  for(const [i,x] of [3.19,3.65,4.1,4.56,5.0,5.48,5.92].entries()){
   const h=[.21,.16,.25,.18][(i+Math.round(y*10))%4];
   B(x,y+.031+h/2,-5.386,.24,h,.20,['#c09a68','#78938c','#d2c4ac','#8c5d51'][i%4]);
  }
 }
 solids.push([2.71,-5.56,6.37,-5.24]);
 v.board(k,0,2.72,6.198,2.39,.57,'返回南侧前场','从进入时的位置返回','游戏模拟 · 出口',shades.dark,Math.PI);
 v.board(k,0,2.75,1.812,1.81,.44,'前方休息廊','沿廊直行 · 右侧是样板小店','模拟室内',shades.accent);
 v.board(k,1.921,2.72,-3.88,1.84,.42,'样板小店','此处不对应现实商户','模拟室内',shades.dark,-Math.PI/2);
 v.board(k,4.57,2.64,-5.896,2.5,.54,'生活选物','虚构陈列 · 不对应实店','游戏模拟',shades.dark);
 v.finish();
 const contains=(x,z,r)=>x>=r[0]&&x<=r[2]&&z>=r[1]&&z<=r[3];
 const floorAt=(x,z)=>{
  for(const dx of [-body,body])for(const dz of [-body,body])
   if(!zones.some(r=>contains(x+dx,z+dz,r)))return null;
  return solids.some(([a,b,c,d])=>x>a-body&&x<c+body&&z>b-body&&z<d+body)?null:0;
 };
 const walker=venueWalker(v,[0,4.78,Math.PI,0,-.043],floorAt);
 const exit=()=>Math.abs(walker.p.x)<.85&&walker.p.z>5.26;
 const sample=()=>Math.hypot(walker.p.x-4.55,walker.p.z+4.51)<.87;
 let offered=false;
 const zoneLabel=()=>zones.find(r=>contains(walker.p.x,walker.p.z,r))?.[5];
 return {
  visit:entry, soundRoom:'hall',
  get mode(){return '时代天街 · 模拟室内 · '+(zoneLabel()??'连通步廊');},
  get locationLabel(){return '游戏模拟 · '+(zoneLabel()??'室内');},
  get detail(){return '场景为游戏模拟 · 回门厅，从原位置返回南侧前场';},
  get position(){return walker.position;},
  get prompt(){return exit()?(offered?'从入口旁安全返回':'返回南侧前场'):sample()?'查看模拟样品':'';},
  orbit(...args){walker.orbit(...args);},
  use(toast){
   if(exit()){
    const result=entry.tryExit(offered);
    offered=result==='offer';
    if(result==='exact')return false;
    if(result==='nearby'){toast('已从入口旁返回','原落点被挡，仍在同一处南前场铺地。');return true;}
    if(offered)toast('原返回点被挡住','再按一次返回键，可从同一入口旁的安全铺地返回。');
    else toast('前场暂无安全落点','可在门厅等待，也可从地点菜单重新选择南侧前场。');
    return true;
   }
   if(sample())toast('生活选物 · 模拟样品','室内和货品为虚构，不对应真实店铺。');
   return true;
  },
  frame(renderer,aspect,keys,dt){walker.step(keys,dt);if(offered&&!exit())offered=false;walker.look(renderer,aspect,dt);},
  drawMap(g){venueMap(g,walker.p,zones,[-3.4,-6,7,6.3],'模拟室内 · 三个空间',[[0,5.74,'#ffcf7e']]);},
  dispose(){v.dispose();}
 };
}

// Generic convenience and milk shop set dressing only; never a stock or price change.
function genericGroceryDisplay(bay,kind){
 return kind==='grocery'&&bay?.type==='infill'&&bay.surveyedBay===true&&!bay.district&&
   bay.surveyedTheme==null&&!bay.publicRoom&&bay.theme?.category==='grocery'&&
   (bay.themeId===15||bay.themeId===18||bay.themeId===35);
}
function groceryDisplayProfile(k,packages,accent){
 let offset=0;
 const emit=(u,y,z,...args)=>k.box(u,y+offset,z,...args);
 const label=(u,y,z,w,h,paint)=>emit(u,y,z,w,h,.006,paint);
 for(const [u,boardY,z,size,h,tone] of packages){
  // Existing rigid profile with barely embedded base, not a floating package.
  offset=boardY+.037-.59-.0001;
  packageDisplay(emit,label,u,z,size,h,.127,tone,false,accent);
 }
}

// Only the existing generated generic salon's three decorative chairs.
function genericSalonChairs(bay,kind){
 return kind==='salon'&&bay?.type==='infill'&&bay.surveyedBay===true&&!bay.district&&
   bay.surveyedTheme==null&&!bay.publicRoom&&bay.theme?.category==='salon'&&(bay.themeId===25||bay.themeId===26);
}
function salonChairProfile(k,x,z,shade){
 let part=0;
 venueChairProfile((u,y,v,w,h,d,paint,yaw=0,pitch=0)=>{
  const index=part++,localY=index===0?-.01:index>=3?-.024:0,baseY=index===0?-.0101:0;
  // The original solid remains: contact the existing floor and join the seat.
  k.box(x+.88*v,(y+localY)*.84+baseY,z-.88*u,w*.88,h*.84,d*.88,paint,Math.PI/2+yaw,pitch);
 },0,0,shade);
}

const spines=['#a05043','#91955d','#d2b77b','#577789','#dfd6c4','#715c4b','#496a5a','#a9969b'];
export {spines as bookSpinePalette};
export function bookSpineRow(k,x,z,w,step,row,index,y,alignLabel=false){
  let at=x-w/2+.15;
  for(let j=0;j<38&&at<x+w/2-.23;j++){
    const code=(j*11+row*13+index*17)%37,wide=.053+.008*(code%21),height=step*(.53+.020*(code%17));
    const depth=.19+.01*(code%8),mid=at+wide/2,yaw=(code%7===0?.11:0);
    if(j%9===7){at+=.16;continue;}
    k.box(mid,y+.038+height/2,z+.045,wide,height,depth,spines[code%spines.length],yaw);
    if(alignLabel&&yaw){
      const offset=.003+depth*.509;
      k.box(mid+Math.sin(yaw)*offset,y+.069,z+.045+Math.cos(yaw)*offset,wide*.83,.024,.003,'#e1dccc',yaw);
    }else k.box(mid,y+.069,z+.048+depth*.509,wide*.83,.024,.003,'#e1dccc',yaw);
    at+=wide+.014;
  }
}

// Only generated, generic bookshop displays; not stock, price or a new store layout.
function genericBookDisplay(bay,kind){
 return kind==='books'&&bay?.type==='infill'&&bay.surveyedBay===true&&!bay.district&&
   bay.surveyedTheme==null&&!bay.publicRoom&&bay.theme?.category==='books';
}
function bookcaseExtension(k,textured,wood,x,z,w,index){
 // Keep the existing outer support faces and lower three rows as emitted.
 textured(wood,x,1.04,z-.335,w-.184,2.03,.09,'#c3a780');
 textured(wood,x,2.018,z,w-.182,.073,.80,'#c3a780');
 textured(wood,x,1.64,z,w-.182,.074,.80,'#c3a780');
 bookSpineRow(k,x,z,w-.18,.35,3,index,1.64,true);
}

// Existing display profile, wholly inside its old cabinet footprint.
function genericReturnCabinet(bay,kind,kitchen,grillFit){
 return !!kitchen&&!grillFit&&(kind==='dining'||kind==='cafe')&&bay?.type==='infill'&&
   bay.surveyedBay===true&&!bay.district&&bay.surveyedTheme==null&&!bay.publicRoom;
}
function returnCabinetProfile(textured,cyl,wood,lamp,shelfX,seed,grillWood){
 // Dress within the existing cabinet's collision footprint. Keep the
 // table positions, staff route and floor clearance intact.
 textured(wood,shelfX+.294,1.55,3.56,.046,1.35,1.26,grillWood);
 for(const side of [-1,1])
  textured(wood,shelfX,1.55,3.56+side*.616,.62,1.35,.045,grillWood);
 for(const y of [.93,1.34,1.75,2.19])
  textured(wood,shelfX,y,3.56,.62,.045,1.26,grillWood);
 for(let row=0;row<3;row++){
  const y=.953+row*.41;
  textured(lamp,shelfX-.248,y+.347,3.56,.039,.015,1.15,'#ffe1af');
  for(let i=0;i<4;i++){
   const z=3.56+(i-1.5)*.258,h=city.pick(seed,'grill/cups/'+row+'/'+i,[.085,.115,.14]);
   const bowl=(row+i)%2===0,ink=['#ddc6a5','#666765','#ede4d4'][(seed+i+row)%3];
   cyl(shelfX+.035,y+h*.50,z,bowl?.196:.139,h,bowl?.196:.139,ink);
   cyl(shelfX+.035,y+h+.008,z,bowl?.205:.145,.016,bowl?.205:.145,ink);
   cyl(shelfX+.035,y+h+.016,z,bowl?.169:.108,.005,bowl?.169:.108,'#635951');
  }
 }
}

export function visitRoom(T,materials,entry,actors,media,foodAccess,streetView){
 if(entry.kind==='timesStreetSample')return timesStreetSampleRoom(T,materials,entry);
 const {kind,name,title,subtitle,theme}=entry,shop=!!entry.shop,okk=kind==='okk';
 const seed=entry.seed||0,menu=entry.shop?.themeId;
 const kitchen=foodAccess&&restaurantMenu(menu)?mealService({
  wallet:foodAccess.wallet,key:foodSite(entry.shop),menu,name,serving:foodAccess.serving,
 }):null;
 const store=shop&&!kitchen&&foodAccess?.dispatch?streetTenant(entry.shop):null;
 const cafeFit=kitchen&&entry.shop?.type==='european'&&!entry.shop.publicRoom&&entry.shop.surveyedTheme==null&&(menu===10||menu===12);
 // Existing fictitious Huijin-area retail bay; never a researched door or plan.
 const bay=entry.shop;
 const groceryPackages=genericGroceryDisplay(bay,kind)?[]:null;
 const bookcaseProfiles=genericBookDisplay(bay,kind)?[]:null;
 const grillFit=!!kitchen&&kind==='dining'&&menu===36&&bay?.type==='infill'&&bay.surveyedBay===true&&
   !bay.publicRoom&&bay.surveyedTheme==null&&bay.seed===3694228599&&
   Math.abs(bay.x-442.82)<.012&&Math.abs(bay.z+515.27)<.012;
 const grillWood=grillFit?city.pick(seed,'grill/walnut',['#906549','#9b6c4e','#845b43']):null;
 const grillSeat=grillFit?city.pick(seed,'grill/seat',['#44423f','#474241','#3e4140']):null;
 const returnFit=grillFit||genericReturnCabinet(bay,kind,kitchen,grillFit);
 const chairs=[],trays=new Map();
 let pickup,screen,utensils,chopsticks,cupGrip,burgerGrip,breadGrip;
 let streetPhoto,shopGlass;
 function tray(kind){
  if(!trays.has(kind)){
   const group=new T.Group(),kit=landmarkKit(T,materials,group,()=>0);
   group.name='玩家的餐盘';mealTray(kit,kind);kit.finish();root.add(group);trays.set(kind,group);
  }
  return trays.get(kind);
 }
 const [accent,wall,tile]=palettes[kind]??[theme?.board??'#756451','#e0d4bc','#ad9d88'];
 const wide=okk?12:shop?4.0:9.2,deep=okk?21:shop?5.7:13,high=okk?10.4:shop?3.45:6.1;
 const scene=new T.Scene();scene.background=new T.Color(wall);
 const camera=new T.PerspectiveCamera(66,1,.055,130),root=new T.Group();scene.add(root);
 const sky=new T.HemisphereLight(0xfff1df,0x887d71,1.75);
 const sun=new T.DirectionalLight(0xfff1d4,1.75);sun.position.set(-5,10,6);scene.add(sky,sun);
 const blocks=[],ownMaterials=new Set(),k=landmarkKit(T,materials,root,()=>0,(x,z,hw,hd)=>blocks.push([x,z,hw,hd]));
 const b=k.box,ball=k.ball,cyl=k.cyl;
 const wood=shop||okk?interiorFinish(T,'laminate'):null;
 const fabric=shop?interiorFinish(T,kind==='dining'?'seatVinyl':'seatWeave'):null;
 const wallTile=shop?interiorFinish(T,'wallTile'):null;
 const kitchenTile=kitchen?interiorFinish(T,'glazedCeramic'):wallTile;
 const acoustic=shop?interiorFinish(T,'acoustic'):null;
 const steel=shop?interiorFinish(T,'steel'):null;
 const lamp=shop?interiorLight(T):null;
 const textured=(finish,...args)=>finish?k.finishBox(finish,...args):b(...args);
 const shade=shop?interiorContact(T):null;
 if(shop){
  sky.intensity=1.38;
  sun.intensity=1.30;
  for(const [side,z] of [[-1,-4.15],[1,2.85]]){
   const fixture=new T.PointLight(kind==='cafe'?0xffd8af:0xffe8d0,6.5,8,.95);
   fixture.position.set(side*wide*.47,high-.57,z);scene.add(fixture);
  }
 }
 function shadow(x,z,w,d){if(shade)k.plant(shade,x,.009,z,w,d,1,'#ffffff',0,-Math.PI/2);}
 function solid(x,z,w,d){blocks.push([x,z,w*.5,d*.5]);}
 function plinth(x,z,w,d,h,col){b(x,h*.5,z,w,h,d,col);solid(x,z,w,d);shadow(x,z,1.21*w,1.38*d);}
 function board(x,y,z,w,h,paint,yaw=0){
  const repaint=k.face(x,y,z,w,h,paint,yaw,true);ownMaterials.add(root.children.at(-1).material);return repaint;
 }
 function table(x,z,w,d,color=accent){textured(wood,x,.82,z,w,.10,d,color);for(const a of [-1,1])for(const c of [-1,1])b(x+a*w*.39,.40,z+c*d*.34,.07,.77,.07,'#5d5850');solid(x,z,w,d);shadow(x,z,w*1.17,d*1.42);}
 function shelf(x,z,w,category,rows=4){
  solid(x,z,w,.84);shadow(x,z,w*1.16,1.19);
  for(const side of [-1,1])b(x+side*(w-.09)/2,1.04,z,.09,2.03,.76,accent);
  const n=Math.max(3,Math.floor(w/.21));
  for(let y=0;y<rows;y++){const h=.32+y*.44;
   const laminated=category==='books'||category==='flowers';
   textured(laminated?wood:steel,x,h,z,w,.074,.80,shop?(laminated?'#c3a780':'#aeb8b6'):'#a78b69');
   for(let j=0;j<n;j++){const px=x+(j+.5-n/2)*((w-.19)/n),tone=stock[(j+y*3+seed%6)%6];
    if(category==='grocery'){
     if(groceryPackages&&rows===3&&y>0)
      groceryPackages.push([px,h,z+.08,((w-.19)/n)*.82,.105+(j%3)*.052,tone]);
     else ball(px,h+.16,z+.08,.20,.21,.21,tone);
    }
    else if(category==='flowers'){cyl(px,h+.11,z+.07,.13,.16,.13,'#976b50');ball(px,h+.27,z+.07,.18,.18,.16,j%2?'#a8b77c':'#dfab9c');}
    else b(px,h+.18,z+.085,category==='books'?.13:.16,.25+(j%3)*.04,.25,tone);
   }
  }
  if(bookcaseProfiles&&category==='books'&&rows===3)bookcaseProfiles.push([x,z,w]);
 }
 const dark='#454e4c',metal='#7c8682';
 const floorKind=shopFloorFinish(kind);
 const floor=okk?interiorFinish(T,'terminalTerrazzo'):shop?interiorFinish(T,floorKind):null;
 const floorColor=floorKind==='ceramics'?'#c4bfb3':floorKind==='warehouseResin'?'#bdc6bf':tile;
 textured(floor,0,-.12,0,wide*2+.18,.22,deep*2+.2,shop?floorColor:tile);
 if(!shop&&!okk){
  const step=2.25;
  for(let n=-Math.floor(wide/step);n<=wide/step;n++)b(n*step,.001,0,.014,.009,deep*2,'#8e8e82');
  for(let n=-Math.floor(deep/step);n<=deep/step;n++)b(0,.001,n*step,wide*2,.009,.014,'#8e8e82');
 }
 const entrance=shop&&!entry.shop.legacy?entryLayout(entry.shop):null;
 const doorW=entrance?entrance.door*2:shop?1.60:2.50;
 for(const s of [-1,1]){
  b(s*wide,high/2,0,.20,high+.15,deep*2,wall);
  const front=entrance?.half??doorW*.5;
  b(s*(wide+front)*.5,high/2,deep,wide-front,high,.19,wall);
  if(!entrance)b(s*(doorW*.5+.065),1.18,deep-.10,.14,2.37,.24,dark);
  if(shop){
   b(s*(wide-.116),.067,0,.032,.135,deep*2,'#6b6257');
   textured(kitchen?wallTile:wood,s*(wide-.111),.56,0,.030,.86,deep*2,kitchen?'#dad4c5':'#b29a7e');
   textured(wood,s*(wide-.125),1.006,0,.061,.041,deep*2,'#a99175');
  }else b(s*wide*.994,.23,0,.12,.45,deep*2,'#8c8676');
 }
 b(0,high/2,-deep,wide*2,high,.18,wall);
 if(kitchen){
  textured(kitchenTile,0,.95,-deep+.104,wide*2-.22,1.90,.027,kind==='cafe'?'#e4cfae':'#e3e7dc');
  const brick=kind==='dining'?interiorFinish(T,'brick'):wood;
  textured(brick,0,2.64,-deep+.108,wide*2-.18,1.48,.031,kind==='dining'?'#ece1d2':'#cbbb9e');
  textured(steel,0,1.914,-deep+.125,wide*2-.20,.025,.043,'#948a7b');
 }
 if(entrance){
  const {door,half,height,display}=entrance,glassWidth=half-door;
  const edge=entryFrame(entry.shop);
  const granite=interiorFinish(T,'outdoorPavers'),ribbed=interiorFinish(T,'ribbedMetal');
  const glass=new T.MeshStandardMaterial({roughness:.29,metalness:.11,emissive:0x3b6059,emissiveIntensity:.42,
   transparent:Boolean(streetView),opacity:streetView?.19:1,depthWrite:!streetView});
  ownMaterials.add(glass);
  if(streetView){
   shopGlass=glass;
   const {picture,fov}=streetView,run=7;
   const slabHeight=2*run*Math.tan(fov*Math.PI/360);
   streetPhoto=new T.MeshBasicMaterial({map:picture.texture});
   const outlook=new T.Mesh(materials.panel,streetPhoto);
   outlook.name='门窗外 · 街景';
   outlook.position.set(0,1.60,deep+run);outlook.rotation.y=Math.PI;
   outlook.scale.set(slabHeight*picture.width/picture.height,slabHeight,1);
   root.add(outlook);
  }
  b(0,(high+height)*.5,deep,half*2,high-height,.19,wall);
  b(0,height+.01,deep-.083,half*2+.065,.077,.14,edge);
  textured(ribbed,0,-.016,deep-.037,doorW+.065,.057,.16,'#92918a');
  for(const s of [-1,1]){
   const paneX=s*(door+half)*.5;
   textured(granite,paneX,.105,deep-.07,glassWidth,.30,.156,'#8d8a80');
   textured(glass,paneX,(height+.26)*.5,deep-.023,glassWidth-.062,height-.26,.032,'#a9bdba');
   textured(glass,s*door*.5,height*.5,deep-.022,door-.052,height-.087,.041,'#a5bcb6');
   for(const jamb of [door,half])b(s*jamb,height*.5,deep-.075,.068,height,.097,edge);
   b(s*.028,height*.5,deep-.066,.041,height,.063,edge);
   b(s*door*.5,1.016,deep-.047,door-.054,.046,.013,'#d9d5c8');
   b(s*.111,1.10,deep-.122,.033,.263,.059,'#a7a59a');
   b(paneX,height*.81,deep-.053,glassWidth,.043,.091,edge);
  }
  entryFixtures(entry.shop,
   (x,y,z,w,h,d,col,finish)=>textured(finish?interiorFinish(T,finish):null,x,y,deep+z,w,h,d,col),
   (x,y,z,...part)=>cyl(x,y,deep+z,...part),
   (x,y,z,...part)=>ball(x,y,deep+z,...part));
  if(display)solid(display.x,deep+display.z,display.w,display.d);
  board(0,Math.min(high-.26,height+.21),deep-.148,.58,.20,
   printBoard({tag:'EXIT',title:'出口',color:'#326653'}),Math.PI);
 }else{
  b(0,2.33,deep-.095,doorW+.30,.17,.23,dark);b(0,1.10,deep+.015,doorW,2.19,.10,'#7e9694');
  board(0,2.67,deep-.18,1.40,.38,printBoard({tag:'EXIT',title:'出口',sub:'返回街道',color:'#326653'}),Math.PI);
 }
 {
  textured(acoustic,0,high+.05,0,wide*2,.19,deep*2,'#dedbd0');
  if(!okk)for(let j=-deep+1.55;j<deep;j+=shop?3.5:4.4){
   b(0,high-.11,j,wide*2,.19,.20,kind==='factory'||kind==='chapel'?accent:'#a4a59a');
   for(const s of [-1,1])textured(lamp,s*wide*.47,high-.24,j,wide*.55,.07,.20,'#fff3db');
  }
 }
 const panelW=shop?4.55:8.3,panelH=shop?.92:1.63;
 if(!kitchen&&!okk)board(0,shop?2.46:high-1.15,-deep+.13,panelW,panelH,printBoard({tag:shop?'街区门店':'明珠街区　·　参观导览',title,sub:subtitle,color:accent,accent:'#f0dbaf'}));
 const localGeometry=[];
 function illustrate(ad,x,y,z,w,h,yaw=0){
  const [l,b,r,t]=adUV(ad,h>w);
  const geo=new T.PlaneGeometry(w,h);const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,l+(r-l)*uv.getX(i),b+(t-b)*uv.getY(i));
  geo.setAttribute('adCycle',new T.Float32BufferAttribute(Array.from({length:4},()=>[0,0,.70,0]).flat(),4));
  const m=new T.Mesh(geo,media.art.material);m.position.set(x,y,z);m.rotation.y=yaw;root.add(m);localGeometry.push(geo);
 }
 if(!shop&&!okk){
  for(const side of [-1,1])for(const z of [-.69,0,.68]){
   const x=side*(wide-.13),cz=z*deep,wz=Math.min(4.25,deep*.31),h=1.17,cy=high-1.63;
   b(x,cy,cz,.10,h+.13,wz+.14,'#6e7d7c');b(x-side*.064,cy,cz,.035,h,wz,'#9eb8b9');
   for(const at of [-.33,0,.33])b(x-side*.10,cy,cz+at*wz,.046,h,.048,'#647475');
   b(x-side*.12,cy-.60,cz,.20,.09,wz+.17,'#9d998a');
  }
 }
 if(cafeFit)dressCafe(k,entry.shop,{wall:interiorFinish(T,menu===10?'whitewashedBrick':'concrete'),wood,steel,lamp,illustrate,glass:shopGlass});
 else if(shop){const image=campaignForShop(entry.shop);illustrate(image,-wide*.59,1.86,-deep+.18,1.25,.91);illustrate(image,wide*.62,1.86,-deep+.18,1.25,.91);}
 let feature='展廊导览';
 if(okk){
  feature='设计方案说明';root.name='徽园·OKK盒子 · 高跨公共厅';
  const glass=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.19,metalness:.20,transparent:true,opacity:.47});
  const cloth=new T.MeshStandardMaterial({color:'#f2e5d0',side:T.DoubleSide,roughness:.76});
  ownMaterials.add(glass);ownMaterials.add(cloth);
  okkPublicBay({T,root,k,board,solid,wood,stone:interiorFinish(T,'terminalTerrazzo'),glass,
   light:interiorLight(T),cloth,wide,deep,high,geometry:localGeometry});
 }else if(kind==='chapel'){
  feature='花窗与中殿';for(let j=0;j<6;j++)for(const sign of [-1,1]){const x=sign*4.2,z=7-j*2.3;k.bench(x,z,4.1);}
  for(let i=0;i<5;i++)for(const sign of [-1,1]){let z=-9+i*4.5;
   k.rod(sign*8.7,.0,z,sign*8.7,4.9,z,.28,'#bca58b');k.rod(sign*8.7,4.9,z,0,6.02,z,.22,'#cfb291');}
  for(let i=-3;i<=3;i++)b(i*.57,2.25,-deep+.17,.45,2.65,.11,stock[(i+4)%6]);
  plinth(0,-deep+2.8,4.4,1.10,.93,'#c5b99b');
 }else if(['heritage','geology','art','factory','expo'].includes(kind)){
  feature=kind==='factory'?'机器铭牌':kind==='art'?'作品说明':'展品说明';
  for(const s of [-1,1])for(let j=0;j<3;j++){
   const x=s*4.5,z=-7+j*6;plinth(x,z,2.65,1.64,.78,'#aa9d87');
   const names={heritage:['双耳陶罐','江淮青铜器','陶制盛器'],geology:['晶簇标本','矿脉与岩层','原石剖面'],factory:['传动组件','旧式机床','动力装置'],art:['叠山','暮色','江岸'],expo:['城市交通','居家设计','创意工艺']};
   b(x,.87,z+.68,1.1,.25,.09,'#6b6558');board(x,.87,z+.735,1.05,.21,printBoard({tag:'展品',title:names[kind][j],sub:subtitle,color:'#4f594e'}));
   if(kind==='geology'){for(let i=0;i<6;i++){const h=.6+((i+j)%4)*.28;const tone=['#81a499','#887f9e','#ae9c78'][(j+(s>0))%3];
    cyl(x+(i%3-1)*.34,.78+h/2,z+(i%2-.5)*.44,.39,h,.41,tone,.24*i,.14*i);ball(x+(i%3-1)*.34,.78+h,z+(i%2-.5)*.44,.37,.36,.38,tone);}}
   else if(kind==='heritage'){cyl(x,.98,z,.5,.38,.5,'#5c7161');ball(x,1.55,z,1.24,1.18,1.0,j%2?'#927051':'#658876');cyl(x,2.04,z,.63,.18,.60,'#8e8568');
    for(const a of [-1,1])k.rod(x+a*.42,1.45,z,x+a*.69,1.98,z,.10,'#756e53');}
   else if(kind==='factory'){b(x,1.15,z,1.95,.60,.95,'#466660');for(let i=0;i<3;i++)cyl(x+(i-1)*.50,1.68,z,.59,.68,.59,'#7b8b85');b(x,2.08,z,1.72,.15,.66,'#4c6964');}
   else if(kind==='art'){b(x,1.76,z,2.35,1.93,.14,dark);board(x,1.77,z+.08,2.16,1.75,wallArt(j+(s>0?3:0)));}
   else{b(x,2.03,z-.60,2.52,2.45,.13,stock[(j+2)%6]);k.rod(x-.8,.85,z,x-.44,1.53,z,.10,metal);ball(x+.26,1.22,z,.80,.66,.64,stock[j]);}
  }
 }else if(kind==='library'||kind==='books'){
  feature='书架索引';const scale=shop?.43:1;
  if(!shop){for(const side of [-1,1]){const x=side*wide*.42,z=deep*.41;table(x,z,2.35,1.10,'#a48662');
   b(x,.91,z,.51,.075,.32,'#65817f');b(x+.33,.93,z+.12,.38,.06,.24,'#ae8c62');
   cyl(x-.70,1.08,z,.046,.40,.046,metal);b(x-.70,1.30,z,.46,.08,.25,'#a0a885');}}
  for(const side of [-1,1])for(const f of [-.45,.12,.65])shelf(side*wide*.62,deep*f,4.3*scale,'books',shop?3:4);
 }else if(kind==='gym'){
  feature='训练场地';b(0,.027,0,10.4,.05,18,'#5a8e7a');
  for(const x of [-4.7,0,4.7])b(x,.058,0,.055,.01,16.5,'#e9e1bd');for(const z of [-8,-3,3,8])b(0,.058,z,9.4,.01,.055,'#e9e1bd');
  for(const x of [-5.05,5.05])cyl(x,.80,0,.10,1.6,.10,accent);
  for(let j=0;j<7;j++)b(0,.93+j*.11,0,10.1,.020,.02,'#d6cfb4');
  for(let j=-24;j<=24;j++)b(j*.20,1.26,0,.017,.72,.02,'#d6cfb4');solid(0,0,10.2,.15);
 }else if(['hotel','office','arcade'].includes(kind)){
  feature=kind==='hotel'?'前台问询':kind==='office'?'楼层索引':'中庭导览';
  plinth(-wide*.42,-deep*.61,wide*.78,1.57,1.02,accent);b(-wide*.42,1.09,-deep*.61,wide*.81,.13,1.64,'#d7c9af');
  for(let i=0;i<3;i++)b(-wide*.67+i*1.3,1.35,-deep*.61,.53,.36,.11,dark);
  for(const z of [-3,4,8]){k.bench(wide*.54,z,3.0);if(kind==='arcade')shelf(-wide*.56,z,3.6,'service',3);}
  for(const s of [-1,1]){k.planter(s*wide*.76,-deep*.74,1.46,1.52,Math.abs(s+seed));for(let j=0;j<3;j++)cyl(s*wide*.83,high/2,-6+j*6,.44,high,.44,'#aa9681');}
 }else if(kind==='dining'||kind==='cafe'){
  feature='查看餐牌';
  plinth(0,-deep+1.27,wide*1.62,.92,1.01,accent);
  const quartz=shop?interiorFinish(T,'quartz'):null;
  textured(quartz,0,1.045,-deep+1.27,wide*1.65,.096,.98,kind==='cafe'?'#e9dacf':'#e9ece7');
  textured(kitchenTile,-1.81,.63,-deep+1.746,2.44,.51,.048,kind==='cafe'?'#c5af9b':'#d4dacf');
  textured(kitchenTile,1.81,.63,-deep+1.746,2.44,.51,.048,kind==='cafe'?'#c5af9b':'#d4dacf');
  textured(steel,0,.081,-deep+1.751,wide*1.60,.152,.058,'#777978');
  for(const x of [-3.12,-.57,.57,3.12])textured(wood,x,.576,-deep+1.77,.088,.689,.037,'#ba9a77');
  b(-1.56,1.174,-deep+1.20,.34,.21,.071,'#343d3c');
  b(-1.56,1.18,-deep+1.244,.273,.145,.026,'#92aaa1');
  b(-1.30,1.111,-deep+1.49,.127,.082,.17,'#42554d');
  for(const x of [-2.6,2.6])for(const y of [.48,.92,1.35]){
   b(x,y,-deep+.30,.97,.045,.42,'#b3a185');
   for(let j=0;j<4;j++)cyl(x-.30+j*.20,y+.11,-deep+.22,.128,.175,.129,j%2===0?'#dad3ba':'#aaa994');
  }
  const serveX=1.46,serveZ=-deep+2.32;
  if(kitchen){
   board(-1.44,2.39,-deep+.192,3.29,1.13,counterMenu(menu,title,accent));
   screen=board(1.63,2.39,-deep+.190,2.56,.91,(g,w,h)=>g.fillRect(0,0,w,h));
   pickup={x:serveX,z:serveZ};
   for(const [x,label] of [[-1.48,'点餐'],[1.55,'取餐']]){
    b(x,1.25,-deep+1.12,.61,.21,.103,'#4a5550');
    board(x,1.25,-deep+1.177,.56,.18,printBoard({tag:'',title:label,color:'#3c554b'}));
   }
   b(2.46,1.14,-deep+1.28,.48,.08,.35,'#b79975');
   for(let i=0;i<4;i++)b(2.46,1.18+.023*i,-deep+1.28,.454,.016,.319,'#ded6bc');
   if(kind==='cafe'){
    b(-2.60,1.32,-deep+1.23,.65,.43,.46,'#576765');
    b(-2.60,1.47,-deep+1.47,.631,.113,.058,'#b6bfb8');
    for(const x of [-2.78,-2.48]){
     cyl(x,1.22,-deep+1.43,.114,.09,.115,'#7e8985');
     cyl(x,1.645,-deep+1.34,.154,.172,.158,'#ded4bd');
    }
   }else for(let i=0;i<3;i++){
    const x=-2.87+.195*i;
    cyl(x,1.229,-deep+1.27,.11,.25,.11,['#a96648','#baa075','#667a55'][i]);
    cyl(x,1.368,-deep+1.27,.102,.054,.10,'#d4bd9b');
   }
   utensils=new T.Group();utensils.name='用餐动作';root.add(utensils);
   const hand=landmarkKit(T,materials,utensils,()=>0);
   hand.rod(0,-.018,-.294,-.02,.005,-.055,.101,'#697a71');
   hand.ball(-.03,.018,-.024,.091,.065,.122,'#bc997d');
   hand.finish();utensils.visible=false;
   chopsticks=new T.Group();cupGrip=new T.Group();burgerGrip=new T.Group();breadGrip=new T.Group();
   utensils.add(chopsticks,cupGrip,burgerGrip,breadGrip);
   const sticks=landmarkKit(T,materials,chopsticks,()=>0);
   for(const u of [0,.036])sticks.rod(-.052+u,.05,-.022,-.081+u*.43,.058,.216,.013,'#a78461');
   sticks.ball(-.071,.079,.178,.068,.051,.078,'#daac66');sticks.finish();
   const cup=landmarkKit(T,materials,cupGrip,()=>0);
   cup.cyl(-.069,.085,.020,.139,.141,.139,'#bead91');
   cup.cyl(-.069,.163,.020,.148,.023,.148,'#dbd2bc');cup.finish();
   const burger=landmarkKit(T,materials,burgerGrip,()=>0);
   mealBurger(burger,-.071,.049,.012);burger.finish();
   const bread=landmarkKit(T,materials,breadGrip,()=>0);
   bread.ball(-.070,.105,.011,.173,.107,.125,'#c89962',.4);bread.finish();
  }
  for(const side of [-1,1])for(const z of [-1.08,2.15]){
   const x=side*wide*.655;
   table(x,z,1.60,.88,grillWood??(kind==='cafe'?'#a98764':'#c4aa84'));
   const cz=z-.87;
   textured(fabric,x,.56,cz,1.35,.115,.433,grillSeat??(kind==='cafe'?'#8a7767':accent));
   textured(fabric,x,.783,cz-.207,1.35,.408,.103,grillSeat??(kind==='cafe'?'#978570':accent));
   shadow(x,cz,1.61,.82);
   for(const dx of [-.52,.52])b(x+dx,.257,cz,.083,.514,.39,'#6d756c');
   solid(x,cz,1.38,.53);
   chairs.push({x,z:z-.83,table:z,walk:side*1.33,occupied:side===-1&&z<0});
   b(x+.43*side,.901,z-.21,.147,.064,.128,'#bd9d7d',.21);
   cyl(x-.50*side,.924,z+.16,.145,.104,.149,'#d7d2bf');
   if(kitchen&&side===-1&&z<0)mealTray(k,restaurantMenu(menu)[0].kind,x-.25,.876,z-.14);
  }
  const shelfX=wide-.45;
  plinth(shelfX,3.56,.64,1.31,.89,grillWood??'#66746a');
  if(returnFit){
   returnCabinetProfile(textured,cyl,wood,lamp,shelfX,seed,grillWood??'#66746a');
  }else for(const z of [3.22,3.51,3.79]){
   cyl(shelfX,.99,z,.171,.193,.172,'#d4c9ad');cyl(shelfX,1.09,z,.177,.026,.18,'#b7aa8e');
  }
  const returnInk='#446453',returnBoard=printBoard({tag:'',title:'杯具回收',color:returnInk});
  if(returnFit){
   // Reuse the one panel and its canvas; crop printBoard's empty margins so
   // the smaller plinth label is still readable at the ordinary entrance.
   board(shelfX-.322,.735,3.56,.48,.18,(g,w,h)=>{
    g.fillStyle=returnInk;g.fillRect(0,0,w,h);
    g.save();g.translate(w*.032,-h*.52);g.scale(1.88,2.1);
    returnBoard(g,w,h);g.restore();
   },-Math.PI/2);
   const plaque=root.children.at(-1).material;
   plaque.polygonOffset=true;plaque.polygonOffsetFactor=-1;plaque.polygonOffsetUnits=-2;
  }else board(shelfX-.344,1.42,3.55,.72,.28,returnBoard,-Math.PI/2);
 }else if(kind==='salon'){
  feature='服务项目';const dress=genericSalonChairs(bay,kind);
  for(let j=-1;j<=1;j++){
   const z=j*2.8;b(-wide+.15,1.68,z,.08,1.21,1.77,'#9bb3ae');
   if(dress){
    const x=-wide+1.12;
    salonChairProfile(k,x,z,accent);solid(x,z,.82,.85);shadow(x,z,1.21*.82,1.38*.85);
   }else{plinth(-wide+1.12,z,.82,.85,.52,accent);b(-wide+1.55,.81,z,.13,.55,.83,accent);}
  }
  k.bench(wide-1.5,1.2,1.9);
 }else{
  feature=kind==='market'?'摊位导览':'店内服务';for(const s of [-1,1])for(const z of [-.47,.16,.66])shelf(s*wide*.64,deep*z,wide*.51,kind==='market'?'grocery':kind,3);
 }
 // Keep a central aisle and a deliberately identifiable information point at the far end.
 const info={x:0,z:-deep+.98},exit={x:0,z:deep-1.10};
 if(kitchen){info.x=-1.46;info.z=-deep+2.32;}
 else if(shop&&['dining','cafe'].includes(kind))info.z=-deep+2.28;
 if(!shop){
  b(1.6,.71,info.z, .085,1.42,.085,metal);b(1.6,1.42,info.z,1.05,.54,.065,accent);
  board(1.6,1.42,info.z+.039,.99,.49,printBoard({tag:'参观指南',title:feature,sub:subtitle,color:accent}));
 }
 const actorSpots=[[-wide*.38,deep*.75],[wide*.33,-deep*.76],[-wide*.34,1.3]];
 function clear(x,z,radius=.30){
  return Math.abs(x)<=wide-.12-radius&&Math.abs(z)<=deep-.16-radius&&roomClear(blocks,x,z,radius);
 }
 const guests=[];
 for(const [i,[px,pz]] of actorSpots.entries()){
  const actor=actors[i];actor.group.visible=true;
  if(kitchen){root.add(actor.group);guests.push({actor,px,pz,i});continue;}
  let z=pz;if(!clear(px,z))z=deep-1.80;if(!clear(px,z))continue;
  actor.group.position.set(px,.02,z);root.add(actor.group);guests.push({actor,px,z,i});
 }
 const diner=kitchen?chairs.find(seat=>seat.occupied):null;
 const queue=kitchen?pathLine([[0,deep-.51],[.04,2.36],[.12,-2.24],[-.92,-2.95]]):null;
 const counterPath=kitchen?pathLine([[-.92,-2.95],[.16,-2.58],[1.13,-2.92]]):null;
 const leaving=kitchen?pathLine([[1.13,-2.92],[.07,-2.26],[0,deep-.51]]):null;
 if(bookcaseProfiles?.length===6)for(const [index,[x,z,w]] of bookcaseProfiles.entries())
  bookcaseExtension(k,textured,wood,x,z,w,index);
 if(groceryPackages)groceryDisplayProfile(k,groceryPackages,bay.theme.accent);
 k.finish();
 let x=0,z=deep-1.38,yaw=Math.PI,pitch=.015,eye=1.62,chair=null;
 const near=(p,r=2.15)=>!!p&&Math.hypot(x-p.x,z-p.z)<r;
 const openSeat=()=>chairs.find(seat=>!seat.occupied&&near({x:seat.walk,z:seat.z},.72));
 function stand(){
  x=chair.walk;z=chair.z;chair=null;kitchen.stopEating();
 }
 function diningPeople(t){
  const [clerk,guest,visitor]=guests.map(row=>row.actor);
  clerk.group.name='门店店员';
  guest.group.name='堂食顾客';
  visitor.group.name='进店顾客';
  const pause=4,length=queue.length+counterPath.length+leaving.length;
  const how=(t*.86+(seed%5))%(length+pause*2.55);
  walk(clerk,t,-1.37,0,-deep+.59,0,0);
  clerk.rig.armR.rotation.x=-.61-.24*Math.sin(t*2.2);
  clerk.rig.forearmR.rotation.x=-.72;
  seatActor(guest,t,diner.x-.23,diner.z,0,-.30);
  guest.rig.armR.rotation.x=-.83-.19*Math.sin(t*1.57);
  guest.rig.forearmR.rotation.x=-1.1+.24*Math.cos(t*1.57);
  visitor.group.visible=how<length+pause*1.8;
  if(!visitor.group.visible)return;
  let route=queue,along=how;
  if(how>queue.length+pause){route=counterPath;along=how-queue.length-pause;}
  if(how>queue.length+counterPath.length+1.8*pause){route=leaving;along=how-queue.length-counterPath.length-1.8*pause;}
  const [X,Z,Y]=route.at(Math.min(along,route.length));
  walk(visitor,t,X,0,Z,along>=route.length&&route===counterPath?Math.PI:Y,along<route.length?.52:0);
 }
 function frame(renderer,aspect,keys,dt,t,toast){
  const fw=+keys.has('KeyW')||+keys.has('ArrowUp'),back=+keys.has('KeyS')||+keys.has('ArrowDown');
  const f=fw-back,side=+keys.has('KeyD')-+keys.has('KeyA');
  if(chair){
   if(f||side)stand();
  }else if(!kitchen?.active){
   yaw+=dt*1.8*(+(keys.has('KeyQ')||keys.has('ArrowLeft'))-+(keys.has('KeyE')||keys.has('ArrowRight')));
   const stride=(keys.has('ShiftLeft')?4.8:2.95)*dt/Math.max(1,Math.hypot(f,side));
   const nx=x+(Math.sin(yaw)*f-Math.cos(yaw)*side)*stride,nz=z+(Math.cos(yaw)*f+Math.sin(yaw)*side)*stride;
   if(clear(nx,z))x=nx;if(clear(x,nz))z=nz;
  }
  if(kitchen){
   kitchen.update(toast,screen);diningPeople(t);
   for(const group of trays.values())group.visible=false;
   utensils.visible=!!chair&&kitchen.eating;
   if(kitchen.ready){
    const group=tray(kitchen.item.kind);
    group.visible=true;group.position.set(pickup.x,1.094,-deep+1.31);
   }
   if(chair&&kitchen.current?.served){
    const kind=kitchen.item.kind,drinking=['coffee','drink','jelly'].includes(kind);
    const handheld=drinking||kind==='burger'||kind==='bread';
    const group=tray(kitchen.eating&&handheld?'empty':kind);
    group.visible=true;group.position.set(chair.x,.877,chair.table-.21);
    if(utensils.visible){
     const lift=.5-.5*Math.cos(t*4.8);
     utensils.position.set(chair.x+.22-.05*lift,.945+.16*lift,chair.table-.24-.17*lift);
     cupGrip.visible=drinking;burgerGrip.visible=kind==='burger';breadGrip.visible=kind==='bread';chopsticks.visible=!handheld;
     utensils.rotation.x=.13-.42*lift;
    }
   }
  }else for(const {actor,px,z:base,i} of guests){
   const off=Math.sin(t*.38+i)*.83,walking=clear(px,base+off)&&clear(px,base+off*.5);actor.group.position.z=walking?base+off:base;
   actor.group.rotation.y=Math.cos(t*.38+i)>0?0:Math.PI;actor.pose({time:t,walk:walking?.38:0,stride:t*.75});
  }
  eye+=((chair?1.23:1.62)-eye)*(1-Math.exp(-dt*12));
  camera.userData.tightStride=!clear(x,z,.62);
  camera.userData.eyeHeight=eye;camera.userData.seated=!!chair;
    camera.position.set(x,eye,z);camera.lookAt(x+Math.sin(yaw)*9,eye+Math.tan(pitch)*9,z+Math.cos(yaw)*9);
  if(aspect!==camera.aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}renderer.render(scene,camera);
 }
 function drawMap(g){const scale=Math.min(83/wide,83/deep);
  g.fillStyle='#223b3e';g.fillRect(0,0,196,196);g.fillStyle=tile;g.fillRect(98-wide*scale,98-deep*scale,wide*2*scale,deep*2*scale);
  g.fillStyle=accent;for(const [px,pz,w,h] of blocks)g.fillRect(98+(px-w)*scale,98+(pz-h)*scale,2*w*scale,2*h*scale);
  g.fillStyle='#176454';g.fillRect(94,94+exit.z*scale,8,8);g.fillStyle='#ffdd74';g.beginPath();g.arc(98+x*scale,98+z*scale,4,0,Math.PI*2);g.fill();}
 return {visit:entry,mode:grillFit?name+' · 模拟布局（非真实门店）':cafeFit?name+' · 模拟店内':okk?name+' · 方案模拟':entry.simulated?name+' · 模拟展厅':undefined,frame,drawMap,clear,get position(){return [x,z,yaw];},get exits(){return {exit,info,pickup,chairs};},
  get shopping(){return !!kitchen?.active;},
  get dining(){return kitchen?{sitting:!!chair,eating:kitchen.eating,order:kitchen.current}:null;},
  get detail(){return kitchen?(chair?(kitchen.current?.served?'F 用餐 · W 起身':'W 起身。') : kitchen.detail):'';},
  get prompt(){
   if(chair)return kitchen.eating?'用餐中':kitchen.current?.served?'用餐':'起身';
   if(near(exit,1.63))return '出门';
   if(kitchen){if(near(pickup,1.10)&&kitchen.pickup)return kitchen.pickup;if(openSeat())return '入座';}
   return near(info,kitchen?1.45:2.15)?kitchen?.prompt??(store?'选购 · '+name:feature):'';
  },
  use(toast){
   if(chair){
    if(!kitchen.eating&&!kitchen.eat(toast))stand();
    return true;
   }
   if(near(exit,1.63))return false;
   if(kitchen){
    if(near(pickup,1.10)&&kitchen.collect(toast))return true;
    const next=openSeat();
    if(next){chair=next;x=chair.x;z=chair.z;yaw=0;pitch=.015;return true;}
    if(near(info,1.45))kitchen.ask(toast);
   }else if(store&&near(info))counter(store,foodAccess.dispatch);
   else if(near(info))toast(feature,visitWayfinding.get(entry.key)??title+'　·　'+subtitle);
   return true;},
  orbit(dx,dy,center){yaw-=dx*.005;pitch=center?0:Math.max(-1.48353,Math.min(1.48353,pitch-dy*.003));},
  dispose(){kitchen?.dispose();streetPhoto?.dispose();streetView?.picture.dispose();for(const {actor} of guests)root.remove(actor.group);
   root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});for(const g of localGeometry)g.dispose();for(const m of ownMaterials){m.map?.dispose();m.dispose();}scene.clear();}
 };
}
