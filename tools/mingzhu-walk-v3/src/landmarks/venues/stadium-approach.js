import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../../transit/transit-frontage.js';

// The west crossing follows the surveyed Xiyou/Qianshan zebra. The other arms follow the OSM carriageways.
export const stadiumJunction=[
 [462.65,-2152.72,-1.548,27.13,9.75,5.96,0,'习友路',3],
 [537.60,-2156.32,1.202,27.84,9.75,6.01,0,'习友路',3],
 [493.61,-2192.20,-3.098,25.55,9.75,5.88,1,'潜山路',3],
 [512.80,-2123.37,.048,29.63,9.75,6.14,1,'潜山路',3],
];

function wayfindingRoute(places,layout,crossing,arrival){
 const ways=new Map(layout.features.filter(f=>f[0]==='road').map(f=>[f[1],f[5]]));
 const west=crossing?.arms[0],edge=west&&(west.inbound-west.width)/2;
 const crossingEnds=west?[west.at(edge-west.width/2-3.95,-3.14),west.at(edge+west.width/2+3.65,-3.14)]:[[465.8,-2181.5],[466.7,-2143.7]];
 const parkPath=ways.get('408995185').flatMap(point=>point[1]===-2840.3?[point,[44.25,-2815.2],[44.25,-2801.4]]:[point]);
 const park=[places.swanC.slice(0,2),[-54.15,-3229.58],[-54.15,-3223.3],[-49.55,-3218.62],[4.9,-3153.8],
   ...ways.get('408995189').slice(1),[46,-3000],...parkPath,...ways.get('408995183').slice(4,-1)];
 const mall=[[151.9,-2324.45],[159.7,-2327.1],[172.3,-2330.33],[173.8,-2270.4],[176.42,-2226.8],
   [176.52,-2194.7],[180.3,-2179.7],[184.6,-2175.55],[197.8,-2175.59],[245.3,-2178.73],[340.7,-2181.66],
   [411.3,-2184.61],[452.8,-2186.71],crossingEnds[0]];
 const campus=[crossingEnds[1],[464.38,-2129.8],[448,-2113.0],[419.2,-2111.5],[351.5,-2112.62],
   [269,-2113.5],[241.2,-2117.53],[209,-2117.80],[110.1,-2114.5],[75.4,-2116.7],[59.7,-2117],
   [17.59,-2100.2],[-15.27,-2073.9],[-21.8,-2043.6],arrival.slice(0,2)];
 return {park,mall,campus,crossing:crossingEnds,route:park.concat(mall,campus)};
}

export function stadiumApproach(ctx,scene,ground,doors,places,layout,signals,clear){
 const {T,materials}=ctx,entrance=doors.gates.find(e=>e.key==='visit-stadiumGateNW');
 if(!entrance)return {update(){},markers:[],route:null};
 const arrival=doors.destinations.get(entrance.key);
 const crossing=signals.junctions.sites.find(s=>s.arms.some(a=>Math.abs(a.x-stadiumJunction[0][0])<.05&&Math.abs(a.z-stadiumJunction[0][1])<.05));
 const route=wayfindingRoute(places,layout,crossing,arrival),markers=[],journeys=[],root=new T.Group();
 root.name='绿轴公园到奥体中心 · 步行导向';scene.add(root);
 const finish=interiorFinish(T,'outdoorPavers'),metal=interiorFinish(T,'powderCoat');
 const color='#315c68',hint='#f1d8a0';

 function visitPoint(key,title,p,q,rows,rest=false){
  const a=Math.atan2(p[0]-q[0],p[1]-q[1]),sin=Math.sin(a),cos=Math.cos(a),[x,z]=p;
  const at=(side,front)=>[x+cos*side+sin*front,z-sin*side+cos*front];
  const side=[-2.66,2.66,-3.28,3.28,-4.35,4.35,-5.18,5.18].find(side=>{
   const xy=at(side,0),approach=at(side*.85,2.40);
   return [xy,approach].every(([x,z])=>clear(x,z,0)&&layout.footEdges.free(x,z,.23));
  });
  if(side===undefined)return;
  const group=new T.Group();group.name=title;root.add(group);
  const k=landmarkKit(T,materials,group,ground),[X,Z]=at(side,0);
  k.finishBox(finish,X,.087,Z,2.56,.048,1.65,'#bebbb0',a);
  transitBoard(k,group,X,Z,a,{title,rows,color,width:1.94,height:1.12});
  if(rest){
   const [U,V]=at(side+Math.sign(side)*1.45,1.88);
   if(clear(U,V,0)&&layout.footEdges.free(U,V,.33)){
    k.bench(U,V,1.68,a+Math.PI/2);
    k.cyl(U-.75,.45,V+.76,.33,.81,.32,'#737c71');
   }
  }
  k.finish();
  const poses=[at(0,2.50),at(-.72,3.85),at(.73,3.91)].find(([x,z])=>clear(x,z,0))??p;
  if(key)places[key]=[...poses,Math.atan2(X-poses[0],Z-poses[1])];
  markers.push({root:group,x:X,z:Z,key,title});
  const look=at(side*.76,1.48),start=at(.36,6.5);
  if([look,start].every(([x,z])=>clear(x,z,0)&&layout.footEdges.free(x,z,.12)))
   journeys.push({name:'绿轴公园 · 步行观众',waitingName:'查看奥体方向的行人',points:[start,at(.32,3.40),look],wait:3.4,facing:a+Math.PI});
 }
 visitPoint(null,'天鹅湖站 C 口',route.park[3],route.park[4],[['↑','绿轴公园'],['↑','万象城 · 奥体中心']]);
 visitPoint('stadiumGreenAxis','绿轴公园',[77.4,-2482.3],[97.7,-2467.5],[['↑','绿洲东路 · 万象城'],['↶','地铁 4 号线 C 口']],true);
 visitPoint(null,'绿洲东路',[178.6,-2183.8],[245.3,-2178.73],[['←','万象城'],['↑','潜山路口过街']]);
 visitPoint('stadiumXiyouCross','潜山路口',[457.1,-2185.12],route.crossing[0],[['↑','习友路过街 · 奥体北门'],['↶','绿轴公园']]);
 visitPoint('stadiumNorthPlaza','奥体中心北广场',[417.2,-2115],[351.5,-2112.62],[['↑','主体育场 · 五环广场'],['←','体育馆 · 游泳跳水馆']],true);
 visitPoint(null,'五环广场',[61.5,-2117],[17.59,-2100.2],[['↗','主体育场西北检票口'],['↶','北门 · 地铁换乘']]);

 const x=entrance.x,z=entrance.z,yaw=entrance.exitYaw,sin=Math.sin(yaw),cos=Math.cos(yaw);
 const at=(u,v)=>[x+cos*u+sin*v,z-sin*u+cos*v];
 const gate=new T.Group();root.add(gate);gate.name='主体育场西北检票口 · 无包与有包通道';
 const k=landmarkKit(T,materials,gate,ground),b=k.box;
 for(const side of [-1,1]){
  for(const v of [-2.75,-.83]){
   const [X,Z]=at(side*3.07,v);
   k.finishBox(metal,X,1.34,Z,.107,2.67,.111,'#637376',yaw);
  }
 }
 function box(u,y,v,...dimensions){const [x,z]=at(u,v);b(x,y,z,...dimensions,yaw);}
 box(0,2.71,-1.80,6.60,.105,2.34,'#526e76');
 const [tx,tz]=at(0,-.558);
 k.face(tx,2.43,tz,5.46,.56,printBoard({tag:'合肥体育中心',title:'主体育场 · 西北检票口',sub:'无包通道　　有包通道',color}),yaw,true,512);
 for(const side of [-1,1]){
  for(const v of [1.35,2.78,4.21,5.64]){
   const [X,Z]=at(side*2.56,v);k.cyl(X,.53,Z,.072,1.05,.072,'#586a6d');k.cyl(X,.078,Z,.26,.055,.26,'#8c9490');
   if(v<5)box(side*2.56,.905,v+.715,.053,.055,1.48,side>0?'#b18e59':'#518284');
  }
  box(side*2.28,.40,.09,.361,.78,.73,'#989f93');box(side*2.28,.831,.15,.27,.11,.21,hint);
  journeys.push({name:side<0?'西北检票口 · 无包通道观众':'西北检票口 · 有包通道观众',waitingName:'西北检票口 · 正在等候验票',
   points:[at(side*1.67,6.34),at(side*1.37,3.36),at(side*1.25,.70)],wait:3.5,pace:.88,facing:yaw+Math.PI,offset:side*2.28});
 }
 tactileStrip(k,[at(.16,4.21),at(.16,1.40)],.112);
 k.finish();markers.push({root:gate,x,z,title:'西北检票口'});
 const people=arrivingPeople(ctx,root,ground,journeys,7);
 return {markers,route,crossing,entrance,journeys,update(x,z,overview,time){
  for(const p of markers)p.root.visible=!overview&&Math.hypot(x-p.x,z-p.z)<134;
  people({x,z,overview},time);
 }};
}
