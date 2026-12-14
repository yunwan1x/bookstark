// Fictional Luogang T2, not the old terminal. Public spatial cues from Beijing Daxing:
// https://www.beijing.gov.cn/ywdt/gqrd/202409/t20240911_3864508.html
// Keep this import-free leaf in the terminal scene bundle. A local shuttle only, only the remote platform connects to the street.
const b1={key:'B1',y:-7,floor:-1,stage:'transfer',label:'公共换乘厅',
 detail:'航站楼电梯  ·  中央站台电梯通往 B2',bounds:[-78,-145,78,-48]};
const b2={key:'B2',y:-13,floor:-2,stage:'platform',label:'游戏短驳月台',
 detail:'右侧乘游戏短驳  ·  乘电梯返回 B1',bounds:[2,-141,20,-68]};
const level=y=>y===b1.y?b1:y===b2.y?b2:null;
const platformLift=[11,-77],pi=Math.PI;
const grid=(xs,zs)=>xs.flatMap(x=>zs.map(z=>[x,z]));
const columns=grid([-55,-21,36,56],[-111,-77]),pylons=grid([5,17],[-100,-126]);
const hallSeats=grid([-44,43],[-119,-72]),platformSeats=grid([5.75,16.25],[-111]);
function fixtures(lifts,hall){
 const items=[];
 function add(rows,kind,w,d){
  for(const at of rows)items.push({at,kind,w,d});
 }
 if(hall)add(lifts,'lift',5.4,4.61);
 add([platformLift],'platform',5.4,4.61);
 add(hall?columns:pylons,'column',1,1);
 add(hall?hallSeats:platformSeats,'seat',4.22,.83);
 return items;
}

export function createTerminalTransfer(v,lifts,kit){
 const ride=kit?.ride;
 const hall=fixtures(lifts,true),platform=fixtures(lifts,false);
 const items=f=>f===b1?hall:platform;
 function free(x,z,y){
  const f=level(y);
  if(!f)return null;
  if(f===b2&&ride?.remote)return ride.free(x,z);
  const [l,n,r,s]=f.bounds;
  if(x<l+.72||x>r-.72||z<n+.55||z>s-.55)return null;
  for(const {at:[a,b],w,d} of items(f))if(Math.abs(x-a)<w/2+.24&&Math.abs(z-b)<d/2+.24)return null;
  return y;
 }
 function here(p){
  if(p.y===b2.y&&ride){
   const action=ride.hint(p);
   if(action||ride.aboard||ride.remote)return action?[action,'shuttle']:undefined;
  }
  if(free(p.x,p.z,p.y)===null)return;
  const near=([x,z])=>Math.hypot(x-p.x,z-3.35-p.z)<2.75;
  if(near(platformLift))return [p.y===b1.y?'乘电梯 · B2 短驳站台':'乘电梯 · 返回 B1','platformLift'];
  if(p.y===b1.y){
   const shaft=lifts.find(near);
   if(shaft)return ['乘电梯 · 返回航站楼','lift',shaft];
  }
 }
 function landing(shaft){
  if(lifts.includes(shaft))return [shaft[0],shaft[1]-4.21,0,0,b1.y];
 }
 function use(walker,chooseLift,toast,chime){
  const p=walker.p;
  if(!(p.y<0))return false;
  if(p.y===b2.y&&ride?.use(walker,toast))return true;
  const [,kind,shaft]=here(p)??[];
  if(kind==='lift')chooseLift(shaft);
  if(kind==='platformLift'){
   const target=p.y===b1.y?b2:b1;
   walker.place(platformLift[0],platformLift[1]-4.21,pi,0,target.y);
   chime();toast(target.key+'  '+target.label,target.detail);
  }
  // An unhandled F falls through to the generic "leave building" action.
  return true;
 }
 function drawMap(g,p){
  const f=level(p.y);
  if(!f)return;
  if(f===b2&&ride?.drawMap(g,p,kit.venueMap))return;
  const marks=items(f).map(({at,kind})=>[...at,kind==='platform'?'#ffd477':kind==='lift'?'#adf4ea':'#476170']);
  if(f===b2&&ride)marks.push([19,-105,'#f2985e']);
  kit.venueMap(g,p,[[...f.bounds,'#356375','']],f.bounds,'T2  '+f.key+'  '+f.label,marks);
 }
 // Only allocate a deck when visited. venueScene owns the kits, signs and disposal.
 let current=null;
 const built=new Map();
 function show(y){
  const f=level(y);
  if(current===f)return !!f;
  if(current)built.get(current).visible=false;
  if(f&&!built.has(f)){
   built.set(f,drawDeck(v,kit,f,items(f)));
   v.finish();
  }
  v.root.visible=!f;
  if(f)built.get(f).visible=true;
  current=f;return !!f;
 }
 return {b1,b2,level,landing,free,here,use,drawMap,show};
}

function drawDeck(v,{interiorFinish,interiorLight,panel,ride},f,items){
 const group=new v.T.Group();group.name='骆岗 T2 · '+f.key+' '+f.label;
 group.position.y=f.y;v.scene.add(group);
 const k=v.kit(group),hall=f===b1;
 const metal=interiorFinish(v.T,'steel'),stone=interiorFinish(v.T,'platformGranite'),light=interiorLight(v.T);
 const steel='#c4ccd0',ink='#1b394c',ice='#f6fbfb',gold='#e1ae55',blue='#175478';
 const [l,n,r,s]=f.bounds,w=r-l,d=s-n,cx=(l+r)/2,cz=(n+s)/2,h=5.5;
 k.finishBox(stone,cx,-.11,cz,w+.2,.22,d+.2,hall?'#deded9':'#bac4c7');
 k.box(cx,h+.1,cz,w+.2,.2,d+.2,'#c3c8ca');
 for(const z of [n,s])k.finishBox(metal,cx,h/2,z,w,h,.28,steel);
 // Leave the boarding bay open through the shell as well as the decorative surface.
 for(const x of [l,r]){
  if(!hall&&x===r){
   for(const [a,b] of [[n,-113],[-97,s]])k.finishBox(metal,x,h/2,(a+b)/2,.28,h,b-a,steel);
  }else k.finishBox(metal,x,h/2,cz,.28,h,d,steel);
 }
 const plates=new Map();
 function sign(x,y,z,width,title,sub,yaw=pi){
  const height=Math.min(1.45,width*.24),front=z+Math.cos(yaw)*.061,key=title+'|'+sub;
  k.box(x,y,z,width+.1,height+.08,.11,ink);
  // venueScene owns the first face; repeated lift signs share its material and canvas.
  if(plates.has(key))k.part(v.materials.panel,plates.get(key),x,y,front,width,height,1,'#ffffff',yaw);
  else{
   k.face(x,y,front,width,height,panel(title,sub,blue),yaw,true,width>5?384:256);
   plates.set(key,group.children.at(-1).material);
  }
 }
 function hanging(x,z,width,title,sub,back){
  for(const side of [-1,1])k.box(x+side*width*.4,4.65,z,.044,1.7,.044,ink);
  sign(x,3.44,z,width,title,sub,0);
  k.face(x,3.44,z-.061,width,1.45,panel(back,'骆岗 T2',blue),pi,true,384);
 }
 for(const {at:[x,z],kind,w:width,d:depth} of items){
  if(kind==='column'){
   k.finishBox(metal,x,h/2,z,width,h,depth,steel);
   k.box(x,.2,z,1.04,.4,1.04,'#647482');
   k.box(x,4.72,z,1.03,.19,1.03,blue);
   k.finishBox(light,x,5.37,z,1.6,.24,1.6,ice);
  }else if(kind==='seat'){
   for(const side of [-1,1])k.finishBox(metal,x+side*1.48,.21,z,.18,.42,.58,steel);
   for(let i=-2;i<=2;i++){
    k.box(x+i*.84,.47,z,.79,.14,.73,'#457482');
    k.box(x+i*.84,.88,z-.31,.79,.72,.105,'#315561',0,-.08);
   }
  }else{
   const front=z-depth/2;
   k.box(x,h/2,z,width,h,depth,ink);
   for(const side of [-1,1])k.finishBox(metal,x+side*.93,1.68,front-.029,1.81,3.36,.05,'#dbe0dc');
   k.box(x+2.25,1.44,front-.037,.31,.66,.07,steel);
   k.finishBox(light,x+2.25,1.51,front-.081,.19,.16,.025,gold);
   sign(x,2.17,front-.07,2.8,kind==='lift'?'⇅ 航站楼电梯':hall?'↓ B2 轨道站台':'↑ B1 公共换乘',
    kind==='lift'?'B1  公共换乘':hall?'游戏短驳 · 站外换乘':'返回换乘厅');
   k.finishBox(light,x,3.32,front-.09,3.74,.061,.061,ice);
  }
 }
 if(hall){
  // A broad transverse plaza; just the waiting side carries the grey/red train motif.
  for(let x=l+3;x<r;x+=6){
   k.finishBox(light,x,h-.074,cz,1.6,.12,d-.6,ice);
   for(const side of [-1,1])k.finishBox(metal,x+side*.94,h-.09,cz,.18,.17,d,steel);
   for(const z of [n+.16,s-.16])k.box(x,h/2,z,.06,h,.04,'#8294a1');
  }
  for(let z=n+6;z<s;z+=9)k.finishBox(metal,cx,h-.18,z,w,.16,.31,steel);
  k.box(51,1.86,n+.21,48,1.08,.04,'#424e57');
  k.box(51,1.13,n+.21,48,.19,.04,'#b33836');
  for(const x of [-45,45])sign(x,3.73,n+.24,11.3,'城际候车方向','B1  公共换乘',0);
  // Keep the central approach clear of the main lift at (11,-132).
  for(const side of [-1,1])k.box(11+side*2.6,.008,-103,.12,.014,42,blue);
  for(const x of [-27,46])k.box(x,.009,-116,65,.016,.12,gold);
  hanging(11,-93,9.6,'航站楼电梯','B1  公共换乘','↑ 轨道站台电梯  B2');
 }else{
  // The recessed bay has a gate but cannot be crossed on foot.
  for(const side of [-1,1]){
   const x=cx+side*(w/2-.23);
   for(const [a,b] of side>0?[[n,-113],[-97,s]]:[[n,s]]){
    k.box(x,1.8,(a+b)/2,.14,3.56,b-a,ink);
    k.box(x,3.47,(a+b)/2,.19,.21,b-a,blue);
   }
   for(let z=n+2;z<s-1;z+=4){
    if(side>0&&Math.abs(z+105)<8)continue;
    k.box(x-side*.095,1.91,z,.062,2.27,3.85,'#315061');
    k.finishBox(metal,x-side*.133,1.86,z,.064,3.02,.08,steel);
    k.finishBox(light,x-side*.142,3.13,z,.03,.07,3.73,ice);
   }
   k.box(x-side*1.18,.008,cz,.18,.014,d-.4,gold);
   k.finishBox(light,cx+side*2.35,h-.095,cz,.49,.14,d-.42,ice);
   for(let z=n+1;z<s;z+=2)k.box(cx+side*5.75,h-.13,z,6.4,.19,.09,'#657784');
  }
  hanging(cx,-95,8.32,'B2  短驳乘车  →','折返月台 · 站外换乘','↑ B1 换乘电梯');
  sign(cx,3.27,n+.25,10.4,'骆岗 T2  ·  游戏短驳','沿原路返回乘车点及电梯',0);
  for(let i=0;i<8;i++)k.box(cx+i,.014,-105,.72,.022,.11,gold);
  ride.draw(v,group,{interiorFinish,interiorLight,panel});
 }
 return group;
}
