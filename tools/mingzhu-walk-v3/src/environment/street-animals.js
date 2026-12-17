import {landmarkKit} from '../landmarks/landmark-kit.js';

export function streetAnimal(T,m,kind,variant){
 const cat=kind==='cat',small=!cat&&variant===1;
 const coat=(cat?['#b18250','#70787a','#c9b99f']:['#be8952','#efe2c8','#805f48'])[variant%3];
 const pale=cat?'#d5c6ad':small?'#e5d4bc':'#e4ccb1',tip='#423932';
 const root=new T.Group();root.name=cat?'街猫':small?'小卷毛犬':'小区家犬';
 const zero=()=>0,body=new T.Group();root.add(body);
 const kit=g=>landmarkKit(T,m,g,zero),b=kit(body);
 const tall=cat?.32:small?.34:.45,wide=cat?.204:small?.265:.326,long=cat?.49:small?.51:.69;
 b.ball(0,tall,0,wide,.65*tall,long,coat);
 b.ball(0,tall*.90,long*.185,wide*.86,.64*tall,long*.43,pale);
 if(small)for(let i=0;i<8;i++)b.ball(.081*Math.sin(i*2.52),tall+.073,.184*Math.cos(i*.80),.14,.115,.134,i%3?coat:pale);
 b.finish();
 const head=new T.Group();head.position.set(0,tall*1.18,long*.41);body.add(head);
 const h=kit(head),diam=cat?.238:small?.273:.29;
 h.ball(0,.014,.019,diam,diam*.88,diam*.87,coat);
 h.ball(0,-.026,diam*.40,diam*.63,diam*.44,diam*(cat?.38:.73),pale);
 h.ball(0,-.002,diam*(cat?.56:.69),diam*.23,diam*.14,diam*.14,tip);
 for(const i of [-1,1]){
  h.ball(i*diam*.257,.048,diam*.387,diam*.121,diam*.13,diam*.081,tip);
  h.ball(i*diam*.257+.001,.054,diam*.425,.009,.009,.007,'#e3dcc8');
  if(cat||!small&&variant%3===0){
   h.ball(i*diam*.36,diam*.409,-.013,diam*.32,diam*.59,diam*.28,coat,0,0,-i*.20);
   h.ball(i*diam*.36,diam*.423,.013,diam*.18,diam*.31,diam*.104,'#b08878',0,0,-i*.2);
  }else h.ball(i*diam*.46,-.002,-.018,diam*.32,diam*.83,diam*.44,small?coat:'#644a3b',0,0,i*.12);
  if(cat)for(let j=0;j<2;j++)h.rod(i*.060,-.028,.129,i*.154,-.022+j*.021,.141,.006,'#dfd0ac');
 }
 if(!cat){h.cyl(0,-.078,-.023,diam*.80,.038,diam*.73,variant%2?'#618a81':'#aa5f49');
  h.ball(0,-.107,.067,.034,.037,.013,'#d2b16c');}
 h.finish();
 const legs=[];
 for(const z of [-1,1])for(const x of [-1,1]){
  const g=new T.Group();body.add(g);g.position.set(x*wide*.28,tall*.81,z*long*.30);
  const k=kit(g);k.ball(0,-tall*.29,0,wide*.30,tall*.67,wide*.38,coat);k.ball(0,-tall*.57,.013,wide*.24,tall*.42,wide*.30,pale);
  k.ball(0,-tall*.748,.034,wide*.32,tall*.14,wide*.52,pale);k.finish();legs.push(g);
 }
 const tail=new T.Group();body.add(tail);tail.position.set(0,tall+.027,-long*.40);
 const k=kit(tail);
 if(cat){k.rod(0,0,0,.026,.13,-.12,.045,coat);k.rod(.026,.13,-.12,.065,.29,-.146,.037,coat);k.ball(.073,.296,-.139,.050,.077,.055,tip);}
 else{k.ball(0,.051,-.10,wide*.33,wide*.31,small?.20:.29,coat,0,.62);k.ball(.012,.13,-.19,wide*.22,wide*.24,.125,pale,0,.83);}
 k.finish();
 root.scale.setScalar(cat?.94:variant%3===2?1.12:1);
 return {root,head,animate(time,moving,id){
  const t=time*(cat?6.0:8.15)+id;
  body.position.y=moving?.012*Math.abs(Math.cos(t)):0;
  legs.forEach((leg,i)=>leg.rotation.x=moving?Math.sin(t+(i===0||i===3?0:Math.PI))*.42:0);
  head.rotation.x=moving?.08+.05*Math.sin(t):cat?.12+.31*Math.max(0,Math.sin(time*1.16)):.29+.16*Math.sin(time*1.2+id);
  head.rotation.y=moving?.08*Math.cos(t*.38):.29*Math.sin(time*.8+id);
  tail.rotation.y=(cat?.29:.58)*Math.sin(time*(moving?5.3:2.8)+id);tail.rotation.x=cat?.11*Math.sin(time*.91):.10*Math.cos(t);
 }};
}
