import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';

// Pause at opposite ends of the same continuous circuit. Clock is the traffic manager's yielding clock.
export function courierShift(period,offset,sample){
 const half=period/2,first=4.8,second=5.6,duration=period+first+second;
 return time=>{
  const t=((time+offset)%duration+duration)%duration;
  if(t<first)return {...sample(0),speed:0,order:'核对取餐',loaded:t>first*.55};
  if(t<first+half)return {...sample(t-first),order:'送餐途中',loaded:true};
  if(t<first+half+second)return {...sample(half),speed:0,order:'确认送达',loaded:t<first+half+second*.55};
  return {...sample(t-first-second),order:'返回取餐',loaded:false};
 };
}
export function mealBag(T,m){
 const bag=new T.Group(),kit=landmarkKit(T,m,bag,()=>0);
 kit.box(0,.117,0,.195,.234,.147,'#c2996b');kit.box(0,.237,0,.192,.018,.135,'#ac825b');
 for(const x of [-.053,.053])kit.rod(x,.23,0,x*.78,.304,0,.010,'#785b43');
 kit.box(0,.306,0,.086,.010,.011,'#785b43');
 kit.box(.034,.141,.076,.084,.128,.007,'#ede4cd');
 for(let j=0;j<3;j++)kit.box(.034,.175-j*.024,.082,.057-j*.005,.004,.004,'#666154');
 kit.finish();return bag;
}
export function courierBox(T,root,m,blue=false){
 const col=blue?'#3988af':'#dba438',trim='#37484c',stripe='#efe2bc';
 const k=landmarkKit(T,m,root,()=>0);
 k.box(0,.79,-.62,.49,.085,.42,trim);
 for(const x of [-.19,.19])k.rod(x,.58,-.43,x,.79,-.69,.037,trim);
 k.box(0,1.013,-.666,.54,.40,.458,col);k.box(0,1.232,-.666,.564,.071,.478,trim);
 k.box(0,1.274,-.664,.558,.035,.470,col);
 for(const z of [-.902,-.432])k.box(0,1.04,z,.54,.044,.012,stripe);
 for(const x of [-.274,.274]){k.box(x,1.04,-.667,.013,.044,.46,stripe);k.box(x,.965,-.665,.014,.09,.041,trim);}
 k.face(0,1.111,-.900,.45,.161,printBoard({tag:'明珠街区',title:blue?'即时送':'街坊外卖',color:blue?'#387b98':'#a97623'}),Math.PI,true);
 k.finish();
}
export function dressCourier(T,root,rig,m,type){
 const blue=type===5,col=blue?'#3988af':'#dba438',stripe='#efe2bc';
 courierBox(T,root,m,blue);
 const torso=landmarkKit(T,m,rig.torso,()=>0);
 torso.ball(0,.33,.005,.41,.47,.276,col);
 for(const z of [-.131,.143]){
  torso.box(0,.26,z,.33,.038,.021,stripe);
  for(const x of [-.10,.10])torso.box(x,.39,z,.033,.20,.022,stripe);
 }torso.finish();
 const phone=new T.Group();phone.name='骑手手机';rig.forearmL.add(phone);
 const kit=landmarkKit(T,m,phone,()=>0);
 kit.box(0,0,0,.088,.157,.018,'#27333c');kit.box(0,0,.011,.075,.133,.009,'#a7d2c7');
 for(let i=0;i<3;i++)kit.box(0,.037-i*.028,.018,.048-i*.006,.009,.003,'#527b7c');
 kit.finish();phone.position.set(0,-.248,.043);phone.rotation.x=-.54;phone.visible=false;
 const parcel=mealBag(T,m);parcel.name='配送中的餐袋';parcel.position.set(.02,.515,.205);root.add(parcel);
 return {phone,parcel};
}
