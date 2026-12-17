import {landmarkKit} from '../landmarks/landmark-kit.js';
import {toys} from './toy-catalog.js';

// The same pieces appear on the shelf, in the catalogue and in apartment 201.
export function toyParts(item,alt=false){
  const parts=[],c=item.color,black='#213042',milk='#fff3d6',blue='#55f1db',gray='#52637a';
  const box=(...v)=>parts.push(['box',...v]);
  const oval=(...v)=>parts.push(['ball',...v]);
  if(item.kind==='mech'&&!alt){
    for(const i of [-1,1]){
      box(i*.16,.082,.036,.26,.16,.34,black);box(i*.16,.16,.03,.23,.14,.25,c);
      box(i*.15,.32,0,.16,.22,.18,gray);box(i*.15,.305,.095,.13,.12,.04,milk);
      box(i*.35,.625,0,.21,.215,.29,c);box(i*.357,.45,0,.14,.18,.18,gray);
      box(i*.36,.366,.02,.14,.11,.16,black);box(i*.183,.91,0,.044,.2,.064,c);
      box(i*.36,.65,.15,.12,.038,.02,milk);
    }
    box(0,.52,0,.4,.28,.234,black);box(0,.63,0,.49,.207,.284,c);
    box(0,.62,.149,.30,.086,.02,blue);
    box(0,.823,0,.31,.207,.244,milk);box(0,.835,.126,.288,.099,.056,black);
    for(const i of [-1,1])box(i*.073,.84,.163,.084,.03,.018,blue);
    box(0,.94,0,.102,.082,.238,c);
  }else if(item.kind==='van'||alt){
    box(0,.252,0,.88,.27,.42,c);box(0,.47,0,.77,.21,.39,milk);
    for(let j=-1;j<=1;j++)box(j*.24,.465,.202,.205,.144,.02,black);
    for(const i of [-1,1]){
      for(const j of [-1,1]){oval(i*.27,.136,j*.192,.243,.243,.11,black);oval(i*.27,.136,j*.246,.117,.117,.025,milk);}
      box(i*.34,.315,.213,.105,.055,.03,blue);
    }
    box(0,.59,0,.29,.05,.24,c);
  }else if(item.kind==='rocket'){
    oval(0,.48,0,.39,.84,.39,milk);oval(0,.776,0,.34,.353,.34,c);
    oval(0,.539,.184,.235,.235,.06,black);oval(0,.539,.217,.167,.167,.036,blue);
    for(const i of [-1,1])oval(i*.203,.179,0,.17,.367,.212,c);
    box(0,.118,0,.311,.102,.30,gray);
  }else{
    const bear=item.kind==='panda',fur=bear?black:c;
    oval(0,.296,0,.555,.514,.46,c);oval(0,.333,.16,.35,.39,.24,milk);
    for(const i of [-1,1]){
      oval(i*.203,.758,0,.216,bear?.227:.48,.159,fur);
      if(!bear)oval(i*.203,.818,.044,.107,.28,.115,milk);
      oval(i*.25,.353,0,.205,.247,.22,fur);oval(i*.144,.105,.106,.237,.20,.263,fur);
    }
    oval(0,.595,0,.651,.467,.53,bear?milk:c);
    for(const i of [-1,1]){
      if(bear)oval(i*.125,.61,.206,.17,.186,.091,black);
      oval(i*.119,.615,.256,.052,.066,.044,bear?milk:black);
      if(!bear)oval(i*.18,.54,.206,.099,.049,.05,'#f55d73');
    }
    oval(0,.511,.25,.22,.144,.054,milk);oval(0,.542,.28,.078,.049,.034,black);
  }
  return parts;
}
export function toyObject(T,m,root,item,x,y,z,scale,yaw=0,alt=false){
  const group=new T.Group();group.name=item.name;group.position.set(x,y,z);group.scale.setScalar(scale);group.rotation.y=yaw;root.add(group);
  const p=landmarkKit(T,m,group,()=>0);
  for(const [shape,...args] of toyParts(item,alt))p[shape](...args);
  p.finish();return group;
}
export function toyShop(T,m,parent,block){
  const root=new T.Group();parent.add(root);root.name='绿光派对 · 正大广场 1F';
  const x=11.6,z=-20.45;
  root.position.set(x,0,z);
  const p=landmarkKit(T,m,root,()=>0),green='#196354',pale='#c6f195',oak='#efbb72';
  function unit(a,y,b,w,h,d,c){
    p.box(a,y,b,w,h,d,c);
    if(y<2)block(0,x+a,z+b,w,d);
  }
  unit(0,1.58,-1.17,6.18,3.16,.19,green);
  for(const side of [-1,1]){
    unit(side*3,1.59,.49,.166,3.18,3.39,green);
    unit(side*2.93,1.56,2.13,.24,3.12,.23,pale);
    for(const y of [.44,1.22,2])p.box(side*2.72,y,.46,.47,.081,2.82,oak);
    block(0,x+side*2.72,z+.46,.47,2.82);
    for(let j=0;j<4;j++)for(let row=0;row<3;row++)toyObject(T,m,root,toys[(j+row*3+(side>0?2:0))%6],side*2.69,.49+.78*row,-.51+j*.66,.445,-side*Math.PI/2,row===2);
  }
  p.box(0,3.11,2.13,6.32,.82,.28,green);
  p.box(0,2.682,2.13,6.32,.048,.29,pale);
  p.box(0,3.08,.44,6.22,.12,3.23,'#ffe7b7');
  p.face(0,3.11,2.279,5.9,.765,(g,w,h)=>{
    g.fillStyle=green;g.fillRect(0,0,w,h);g.fillStyle=pale;g.textAlign='center';g.textBaseline='middle';
    g.font='900 '+h*.66+'px sans-serif';g.fillText('绿 光 派 对',w*.5,h*.50);
    g.font='bold '+h*.24+'px sans-serif';g.fillText('✦  TOYS',w*.127,h*.50);g.fillText('1F  ✦',w*.87,h*.50);
  },0,true,1024);
  for(let j=0;j<6;j++){
    const a=(j-2.5)*.89;
    p.box(a,1.52,-1.04,.826,2.46,.115,j%2?'#ffd4a0':pale);
    for(let row=0;row<3;row++){
      p.box(a,.41+row*.815,-.777,.88,.075,.55,oak);
      toyObject(T,m,root,toys[j],a,.455+row*.815,-.767,.68,0,row===1);
    }
  }
  block(0,x,z-.785,5.5,.66);
  unit(0,.47,1.43,2.57,.94,.685,green);
  p.box(0,.97,1.43,2.68,.094,.755,oak);
  p.face(0,.518,1.79,2.27,.63,(g,w,h)=>{
    g.fillStyle=green;g.fillRect(0,0,w,h);g.fillStyle='#f6fae7';g.textAlign='center';g.font='bold '+h*.40+'px sans-serif';
    g.fillText('绿光玩具商店',w/2,h*.56);g.fillStyle=pale;g.font='bold '+h*.208+'px sans-serif';g.fillText('变形机甲  ·  毛绒伙伴  ·  模型',w/2,h*.877);
  },0,true,512);
  for(const [i,id] of [0,2,1].entries())toyObject(T,m,root,toys[id],(i-1)*.78,1.024,1.43,.62,i===0?.16:i===2?-.16:0);
  p.finish();
  return (px,pz)=>Math.abs(px-x)<2.91&&pz>z-1&&pz<z+3.51;
}
