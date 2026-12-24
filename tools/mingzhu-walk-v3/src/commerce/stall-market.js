import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {stalls,stallSquares} from '../roads/street-locations.js';
import {hoursText,servicePhase,shift,streetGoods,trading} from './city-commerce.js';

import {interiorFinish} from '../buildings/interior-finishes.js';
import {seedOf} from '../core/city-simulation.js';

// Keep the counter and seller on the same side for all three chassis.
function cart(T,materials,kind,form,fixedPaints){
 const group=new T.Group(),k=landmarkKit(T,materials,group,()=>0),b=k.box,c=k.cyl,ball=k.ball;
 const {vendor,name,price,color,hours}=streetGoods[kind],cost='¥'+price;
 const cream='#e8d9bc',steel='#717b78',metal=interiorFinish(T,'steel'),coat=interiorFinish(T,'powderCoat');
 k.finishBox(form===0?interiorFinish(T,'wood'):coat,0,.56,0,2.05,.56,.85,color);
 k.finishBox(metal,0,.89,0,2.16,.12,.94,'#cad0bd');
 const wheels=form===1?[[-.69,-.393],[-.69,.393],[.89,0]]:form===0?[[-.39,-.42],[-.39,.42]]:[[-.82,-.36],[.82,-.36],[-.82,.36],[.82,.36]];
 const r=[.279,.224,.096][form];
 for(const [x,z] of wheels){
  const y=r-.066;
  c(x,y,z,r*2,.071,r*2,'#313a3d',0,Math.PI/2);
  for(const s of [-1,1])c(x,y,z+s*.041,1.46*r,.022,1.46*r,'#989fa3',0,Math.PI/2);
  c(x,y,z,r*.61,.109,r*.61,'#4e5759',0,Math.PI/2);
  b(x,.25,z,.048,.39,.052,steel);
 }
 if(form===0){
  for(const s of [-1,1]){
   k.rod(.71,.38,s*.31,.91,-.076,s*.31,.046,steel);
   k.rod(.98,.55,s*.33,1.16,.83,s*.33,.038,steel);
  }
  b(1.16,.82,0,.05,.059,.69,'#64473c');
 }else if(form===1){
  b(.76,1.03,-.29,.052,.38,.053,'#414c4e');
  b(.76,1.22,-.31,.54,.043,.064,steel);
  for(const s of [-1,1])b(.76+.22*s,1.22,-.31,.155,.061,.08,'#293337');
  k.finishBox(metal,0,1.824,-.377,1.94,.37,.071,color);
  for(let i=0;i<9;i++)b(-.71+.17*i,1.81,-.328,.09,.222,.024,cream);
 }else{
  k.finishBox(coat,0,2.172,0,2.38,.26,1.31,color);
  for(const s of [-1,1])k.finishBox(metal,s*.59,.55,-.43,.81,.45,.033,'#868f86');
  for(let i=0;i<6;i++)b(-1.029,.43+i*.05,0,.016,.021,.62,'#414d49');
 }
 for(const x of [-.92,.92])for(const z of [-.35,.35])b(x,1.46,z,.055,1.55,.055,steel);
 if(form===0){
  c(0,2.34,0,2.95,.13,2.2,color);c(0,2.45,0,1.54,.14,1.19,cream);c(0,2.54,0,.23,.12,.21,color);
 }else if(form===1){
  for(let j=0;j<9;j++){const x=(j-4)*.27;k.finishBox(interiorFinish(T,'fabric'),x,2.26,0,.275,.10,1.46,j%2?cream:color,-0,.09);
   b(x,2.12,.72,.275,.24,.05,j%2?cream:color);}
 }
 k.matchingStaticFace(fixedPaints,['front',kind,'街头市集',vendor,name+'　'+cost,color],0,.59,.44,1.78,.41,printBoard({tag:'街头市集',title:vendor,sub:name+'　'+cost,color}),0,true);
 k.matchingStaticFace(fixedPaints,['price',kind,'今日供应',name,cost,color],.72,1.19,.15,.43,.54,(g,w,h)=>{
  g.fillStyle='#fff0cd';g.fillRect(0,0,w,h);g.fillStyle=color;g.fillRect(0,0,w,h*.24);
  g.fillStyle='#fff5dc';g.textAlign='center';g.font='bold '+Math.round(h*.12)+'px sans-serif';g.fillText('今日供应',w/2,h*.17,w*.91);
  g.fillStyle='#413b32';g.font='bold '+Math.round(h*.13)+'px sans-serif';g.fillText(name,w/2,h*.51,w*.90);
  g.fillStyle=color;g.font='bold '+Math.round(h*.26)+'px sans-serif';g.fillText(cost,w/2,h*.85,w*.86);
 },-.15,true);
 group.children.at(-1).name='摊头价牌';
 for(const [i,x] of [[0,.31],[1,.47]]){c(x,1.085,-.28,.085,.27,.085,i?'#ba9c60':'#9d5040');c(x,1.24,-.28,.053,.044,.053,'#ded5bb');}
 b(.45,1.02,.19,.20,.13,.15,'#d1b38c');
 const dark='#4b4841';if(kind===0||kind===6){b(-.32,1.02,0,.93,.14,.68,dark);
  if(kind===0){c(-.35,1.12,0,.60,.038,.60,'#d6ad6a');c(-.32,1.15,.05,.16,.04,.16,'#e9c661');}
  else for(let j=0;j<6;j++){const x=-.67+j*.13;b(x,1.12,.03,.023,.03,.61,'#c9b189');
   for(let i=0;i<3;i++)ball(x,1.15,-.16+i*.12,.09,.082,.10,j%2?'#a26342':'#9c9b59');}}
 else if(kind===1){for(const x of [-.59,-.06]){for(let j=0;j<3;j++)c(x,1.01+j*.09,0,.46,.08,.46,'#b99564');
  for(let i=0;i<4;i++)ball(x+.12*Math.cos(i*1.57),1.26,.12*Math.sin(i*1.57),.15,.13,.15,'#e9d7b5');}}
 else if(kind===2||kind===5){for(let j=0;j<3;j++)b(-.71+j*.51,1.0,0,.45,.12,.60,'#a47c51');
  for(let i=0;i<24;i++){const x=-.84+i%8*.16,z=-.19+Math.floor(i/8)*.19;if(kind===5)c(x,1.20,z,.029,.39,.029,'#6b8356');
   ball(x,kind===5?1.42:1.13,z,.15,.14,.15,(kind===5?['#dfacb1','#bea6be','#e1c381']:['#b47746','#9ca357','#c6ae63'])[i%3]);}}
 else if(kind===7){for(let j=0;j<5;j++)for(let i=0;i<3;i++)b(-.77+j*.26,1.00+i*.04,0,.25,.04,.46,['#b19f6f','#7a9092','#8f6d5c'][(j+i)%3]);}
 else if(kind===8){
  c(-.41,1.015,.03,.74,.065,.68,'#e0d5b7');
  for(let i=0;i<4;i++){
   const x=-.73+i*.31,h=1.29+(i%2)*.11;
   k.rod(x,1,-.22,x,h+.12,-.22,.021,'#c1a371');
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4,b=(j+1)*Math.PI/4;
    k.rod(x+.11*Math.sin(a),h+.10*Math.cos(a),-.218,x+.11*Math.sin(b),h+.10*Math.cos(b),-.218,.022,'#b06e25');
   }
  }
 }else if(kind===9){
  b(-.34,1.07,.013,1.02,.20,.65,'#77756b');b(-.34,1.177,.013,.96,.021,.60,'#533d30');
  for(let i=0;i<19;i++){
   const x=-.76+(i%7)*.141,z=-.201+Math.floor(i/7)*.177,color=i%3?'#a94a32':'#c2673e';
   ball(x,1.216,z,.132,.063,.116,color);ball(x-.04,1.248,z+.033,.055,.043,.043,'#c87342');
   for(const s of [-1,1])k.rod(x,1.251,z-.015,x+.066,1.241,z+s*.06,.016,color);
  }
 }
 else{b(-.56,1.24,-.07,.58,.54,.39,kind===4?steel:'#93a99c');for(const x of [-.09,.12,.33]){c(x,1.07,.01,.15,.23,.15,cream);c(x,1.19,.01,.14,.018,.14,'#8c6b4e');}}
 const hood=new T.Group();hood.name='摊车罩布';group.add(hood);
 const cloth=landmarkKit(T,materials,hood,()=>0),fabric=kind%2?'#626c64':'#72695c';
 cloth.box(0,1.14,.005,2.25,.39,1.02,fabric);
 cloth.box(0,.97,.52,2.24,.71,.092,fabric);
 cloth.box(0,.97,-.51,2.24,.71,.09,fabric);
 for(const side of [-1,1])cloth.box(side*1.107,.98,0,.055,.70,1.01,fabric);
 for(const x of [-.83,.82])cloth.rod(x,.63,.577,x+.11,1.30,.561,.017,'#948474');
 cloth.matchingStaticFace(fixedPaints,['closed',kind,vendor,'已收摊','游戏营业 '+hoursText(hours),'#51483c'],0,.99,.574,1.13,.36,printBoard({tag:vendor,title:'已收摊',sub:'游戏营业 '+hoursText(hours),color:'#51483c'}),0,false,256);
 cloth.finish();
 k.box(-.63,2.031,.17,.24,.074,.23,'#665949');
 const bulb=new T.Mesh(materials.ball,new T.MeshBasicMaterial({color:'#ffe9b5',toneMapped:false}));
 bulb.position.set(-.63,1.99,.17);bulb.scale.set(.13,.09,.13);bulb.name='摊位暖灯';group.add(bulb);
 k.finish();group.name=vendor;return group;
}
export function streetMarket(T,scene,ground,materials,register,makePerson,minute,additionalStalls=[]){
 const rows=stalls.concat(additionalStalls).map(([x,z,yaw,kind],id)=>({x,z,yaw,kind,id,form:seedOf('stall/'+x+'/'+z)%3,hours:streetGoods[kind].hours})),types=new Map(),fixedPaints=new Map(),groups=new Map(),people=[];
 for(const r of rows)register(r.x,r.z,1.04,.45,1.09,0,r.yaw);
 const views=stallSquares.map(([id,name])=>({site:rows[id],name,key:'marketCart'+id}));
 const onDuty=stage=>trading(stage)||stage===shift.last;
 const lightSites=rows.map(p=>({
  x:p.x-.63*Math.cos(p.yaw)+.17*Math.sin(p.yaw),z:p.z+.63*Math.sin(p.yaw)+.17*Math.cos(p.yaw),
  y:ground(p.x,p.z)+2.075,kind:'stall',active:()=>onDuty(servicePhase(p.hours,minute())),
 }));
 let attendants=[],near=[],lastX=Infinity,lastZ=Infinity,oldMap=null;
 let lastMinute=-Infinity,lastMarketTime=-Infinity,offer=null,takeaway,carryUntil=0;
 function update(x,z,map,time,dt,dark){
  let rebuild=false;
  if(oldMap!==map||Math.hypot(lastX-x,lastZ-z)>3){lastX=x;lastZ=z;oldMap=map;
   rebuild=true;
   near=map?[]:rows.filter(p=>(x-p.x)**2+(z-p.z)**2<88**2).sort((a,b)=>(x-a.x)**2+(z-a.z)**2-(x-b.x)**2-(z-b.z)**2);
   const wanted=new Set(near.map(p=>p.id));
   for(const [id,{group}] of groups)if(!wanted.has(id)){scene.remove(group);group.traverse(o=>{if(o.isInstancedMesh)o.dispose();});groups.delete(id);}
   for(const p of near)if(!groups.has(p.id)){
    const key=p.kind*3+p.form;
    if(!types.has(key))types.set(key,cart(T,materials,p.kind,p.form,fixedPaints));
    const group=types.get(key).clone();group.rotation.y=p.yaw;group.position.set(p.x,ground(p.x,p.z)+.085,p.z);scene.add(group);
    groups.set(p.id,{group,hood:group.getObjectByName('摊车罩布'),bulb:group.getObjectByName('摊位暖灯'),
     prices:group.getObjectByName('摊头价牌'),cover:null});}
  }
  const now=Math.floor(minute()),jump=Math.abs((now-lastMinute+2160)%1440-720)>10||time-lastMarketTime>.65;
  if(rebuild||now!==lastMinute){
   attendants=near.filter(p=>servicePhase(p.hours,now)!==shift.closed&&(x-p.x)**2+(z-p.z)**2<48**2).slice(0,10);
   lastMinute=now;
  }
  lastMarketTime=time;
  if(offer&&(map||time>=offer.until||Math.hypot(x-offer.row.x,z-offer.row.z)>3.3))offer=null;
  for(const p of near){
   const state=groups.get(p.id),{hood,bulb,prices}=state,phase=servicePhase(p.hours,now);
   const target=phase===shift.closed?1:phase===shift.setup?.64:0;
   state.cover=jump||state.cover===null?target:state.cover+(target-state.cover)*(1-Math.exp(-dt*2.1));
   hood.visible=state.cover>.025;hood.scale.y=state.cover;hood.position.y=(1-state.cover)*1.37;
   bulb.visible=onDuty(phase)&&dark>.29;
   prices.visible=onDuty(phase)&&state.cover<.3;
  }
  let assigned=0;
  for(const p of attendants){
   const s=Math.sin(p.yaw),c=Math.cos(p.yaw),phase=servicePhase(p.hours,now);
   const busy=now>=1020||now<540&&p.kind<=1;
   const count=trading(phase)?(busy?3:2):1;
   for(let i=0;i<count;i++){
    if(assigned===people.length){const person=makePerson(assigned%4);scene.add(person.group);people.push(person);}
    const a=people[assigned++],move=(time*.42+p.id+i*.68)%10;
    a.group.visible=true;a.group.name=i?'排队买东西的行人':'看摊摊主';
    const approach=i?Math.max(0,Math.abs(move-5)-2.6)*.34:0;
    const f=i?1.12+approach+(i-1)*.91:-.82,side=i?.23+approach*.32+(i-1)*.14:-.21;
    const px=p.x+s*f+c*side,pz=p.z+c*f-s*side;a.group.position.set(px,ground(px,pz)+.09,pz);a.group.rotation.y=p.yaw+(i?Math.PI:0);
    a.pose({time,walk:i&&approach>.02?.44:0,stride:time*.87});if(!i){a.rig.armR.rotation.x=-.56+.27*Math.sin(time*2.3+p.id);a.rig.forearmR.rotation.x=-.78;}}
  }
  for(let i=assigned;i<people.length;i++)people[i].group.visible=false;
 }
 function closest(x,z){return near.find(p=>Math.hypot(p.x-x,p.z-z)<2.55&&(x-p.x)*Math.sin(p.yaw)+(z-p.z)*Math.cos(p.yaw)>.35);}
 function prompt(row,time){
  const product=streetGoods[row.kind],phase=servicePhase(row.hours,minute());
  if(!trading(phase))return '看摊　'+product.vendor+' · '+(phase===shift.last?'收摊中':'查看时间');
  if(offer?.row===row&&time<offer.until)return '购买'+product.name+' · ¥'+product.price;
  return '看摊　'+product.vendor;
 }
 function receiptBag(product,rig,time){
  if(!takeaway){
   takeaway=new T.Group();takeaway.name='玩家带走的摊位纸袋';
   const bag=landmarkKit(T,materials,takeaway,()=>0);
   bag.box(0,-.108,0,.227,.26,.17,'#c49c64');
   for(const side of [-1,1])bag.rod(side*.088,.016,0,side*.042,.091,0,.019,'#9e723f');
   bag.finish();
   const tag=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:'#ca854a',roughness:.91}));
   tag.name='纸袋封签';tag.position.set(0,-.135,.087);tag.scale.set(.11,.062,.006);takeaway.add(tag);
   takeaway.position.set(0,-.29,.051);
  }
  takeaway.getObjectByName('纸袋封签').material.color.set(product.color);
  rig?.forearmL.add(takeaway);takeaway.visible=!!rig;carryUntil=time+17;
 }
 function use(row,time,cash,buy,toast,rig){
  const product=streetGoods[row.kind],phase=servicePhase(row.hours,minute());
  if(!trading(phase)){
   offer=null;toast(product.vendor+' · '+(phase===shift.last?'正在收摊':'尚未营业'),'游戏营业时间 '+hoursText(row.hours));return;
  }
  if(offer?.row!==row||time>=offer.until){
   offer={row,until:time+8};
   toast(product.name+' · ¥'+product.price,'余额 ¥'+cash+'。再按互动键确认购买。');return;
  }
  offer=null;
  const payment=buy(row.kind);
  if(!payment){toast('未购买',cash<product.price?'余额不足，可完成街区委托赚取游戏币。':'余额已更新，请重新确认。');return;}
  receiptBag(product,rig,time);
  toast('已购买'+product.name,'已付 ¥'+product.price+'　·　余额 ¥'+payment.cash+'　·　街市小票 '+payment.count+'/'+streetGoods.length);
 }
 return {update,closest,views,rows,lightSites,prompt,use,
  pack(color,rig,time){receiptBag({color},rig,time);},
  carry(rig,time,visible){
   if(!takeaway)return;
   if(visible&&rig&&time<carryUntil){if(takeaway.parent!==rig.forearmL)rig.forearmL.add(takeaway);takeaway.visible=true;}
   else takeaway.visible=false;
  }};
}
