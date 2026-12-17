import {actor,model,seatActor,visitAt,walk} from '../../gameplay/daily-life.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {inRect,venueContactShadow} from './venue-walk.js';

const oak='#927351',ink='#304c4c',cream='#ded1ac',gold='#c59c62';
const coffee={x:7.02,z:36.44,prompt:'查看江豚咖啡菜单',title:'江豚咖啡',
  detail:'吧台供应美式、拿铁和柠檬茶。沿窗边的座位可以坐下等开场。'};
const chair={x:4.66,z:38.42,yaw:0,stand:[4.05,38.49],
  prompt:'在咖啡区坐下',title:'剧院 · 咖啡等候区',detail:'休息区和三个演出厅相通。按 F 起身。'};
const displays=[
  {z:15.40,title:'徽剧 · 头面',sub:'盔帽和珠串帮助观众辨认舞台上的角色。',detail:'珠串、绒球与金色轮廓在舞台侧光下格外醒目。',color:'#a05745'},
  {z:18.65,title:'黄梅戏 · 水袖',sub:'长袖的抛、收和回旋把身段动作延伸到袖端。',detail:'水袖宜轻软，演员可以用袖端的方向与节奏表现人物情绪。',color:'#5c7971'},
  {z:21.9,title:'庐剧 · 板鼓',sub:'鼓板用来指挥节奏，跟随唱腔和人物动作变化。',detail:'锣鼓的轻重疏密随场次变化，也给演员提示入唱和转身的时机。',color:'#af8553'},
];
function paperCup(k,x,y,z,color=cream){
  k.cyl(x,y+.057,z,.095,.114,.095,color);
  k.cyl(x,y+.117,z,.103,.018,.103,'#f3e8c9');
  k.cyl(x,y+.066,z,.098,.040,.098,'#a07e58');
}

function drawCafe(v,root,k,finish){
  const {T}=v;
  const blocks=[[7.73,32.1,8.72,40.68],[9.78,32.35,10.74,40.81]];
  finish('oakFloor',7.62,.008,36.51,5.82,.02,9.44,'#bfa681');
  finish('wood',8.19,.552,36.38,.96,1.09,8.48,oak);
  finish('quartz',8.18,1.115,36.38,1.18,.11,8.66,'#e4d5b7');
  k.box(7.701,.164,36.38,.029,.147,8.54,'#505d52');
  for(let i=0;i<43;i++)k.box(7.691,.575,32.31+i*.197,.048,.84,.119,i%5===0?'#a17f5f':oak);
  finish('powderCoat',10.55,1.91,36.45,.24,3.81,8.44,'#597773');
  finish('glazedCeramic',10.396,1.62,36.37,.046,1.08,7.92,'#8da89b');
  finish('quartz',10.10,.925,36.40,.66,.10,7.5,'#bdc5ad');
  for(const y of [2.27,2.67])for(const [z,width] of [[35.05,4.56],[39.28,1.55]]){
    finish('wood',10.09,y,z,.70,.065,width,'#b69a76');
    for(let i=0;i<Math.floor(width/.40);i++)if(i%4!==1)
      paperCup(k,9.97,y+.045,z-width/2+.24+i*.40,i%3===0?'#8ca89c':'#dbd0b4');
  }
  k.box(9.68,3.70,36.72,.13,.754,5.12,'#414e47');
  v.board(k,9.604,3.70,36.72,4.98,.68,'江豚咖啡','咖啡　·　剧院等候区','JIANGTUN COFFEE',ink,-Math.PI/2);
  k.box(7.95,1.35,33.38,.117,.383,.55,'#526362',-.14);
  k.box(7.885,1.36,33.38,.031,.292,.45,'#839b8e',-.14);
  k.box(7.92,1.295,33.97,.22,.19,.27,'#5b655e');
  finish('steel',8.52,1.41,35.57,.55,.52,1.21,'#b8b0a0');
  k.box(8.223,1.54,35.57,.08,.27,1.14,'#3e4c4b');
  for(const z of [35.32,35.82]){
    k.cyl(8.14,1.34,z,.134,.081,.134,'#a8a996');
    k.rod(8.16,1.356,z,7.963,1.351,z,.033,'#535e54');
    k.cyl(8.11,1.211,z,.154,.105,.154,'#e3dfcc');
  }
  for(const z of [34.5,36.7]){
    k.cyl(8.46,1.398,z,.213,.47,.18,'#596762');
    k.cyl(8.46,1.64,z,.224,.018,.21,'#b29e7a');
  }
  for(let i=0;i<6;i++)paperCup(k,8.26-(i%2)*.14,1.174,37.10+.17*i);
  v.board(k,7.548,1.26,36.52,1.49,.61,'取餐台','领杯后从前厅通行','PICK UP',ink,-Math.PI/2);
  const pastry=v.material({color:0xa9ccc0,transparent:true,opacity:.29,depthWrite:false,roughness:.14});
  const cover=v.mesh(root,v.materials.unit,pastry,'咖啡区 · 玻璃点心柜');
  cover.position.set(8.10,1.445,39.18);cover.scale.set(.68,.53,1.42);
  for(const z of [38.51,39.85])for(const x of [7.75,8.45])k.box(x,1.44,z,.028,.551,.028,ink);
  for(const y of [1.19,1.43]){
    k.box(8.10,y,39.18,.66,.032,1.39,'#8d9c8c');
    for(let j=0;j<7;j++)k.ball(7.97+.20*(j%2),y+.078,38.70+j*.145,.14,.098,.205,j%3?'#ba8a57':'#e2be85',j*.40);
  }
  const lamp=v.material({color:0xffdd9e,toneMapped:false},true);
  for(const z of [33.35,39.95]){
    k.rod(8.10,2.91,z,8.10,9.42,z,.028,'#64665b');
    k.cyl(8.10,2.89,z,.45,.32,.37,'#5a6361');
    k.finishBox(lamp,8.10,2.719,z,.286,.027,.292,'#fff5db');
  }
  const spots=[{x:4.66,z:39.16},{x:5.05,z:34.04}];
  for(const [i,{x,z}] of spots.entries()){
    const shade=v.mesh(root,v.materials.panel,venueContactShadow(v));
    shade.position.set(x,.013,z);shade.rotation.x=-Math.PI/2;shade.scale.set(1.72,2.63,1);
    k.cyl(x,.372,z,.086,.72,.086,ink);k.cyl(x,.052,z,.417,.078,.417,ink);
    k.finishBox(interiorFinish(T,'quartz'),x,.737,z,.84,.075,.83,'#ccbfa3');
    paperCup(k,x+.19,.781,z+.29,i?'#aebba3':'#dbc69f');
    k.box(x-.095,.792,z-.14,.285,.022,.185,i?'#9b594a':'#87a59a',i*.57+.24);
    blocks.push([x-.425,z-.425,x+.42,z+.42]);
    for(const side of [-1,1]){
      const Z=z+side*.74;
      k.finishBox(interiorFinish(T,'seatWeave'),x,.431,Z,.525,.071,.51,i?'#93846e':'#789688');
      for(const dx of [-.226,.226])for(const dz of [-.208,.208])
        k.box(x+dx,.212,Z+dz,.027,.433,.033,ink);
      k.box(x,.723,Z+side*.199,.535,.224,.069,oak);
      for(const dx of [-.225,.225])k.box(x+dx,.613,Z+side*.203,.029,.374,.038,ink);
      blocks.push([x-.28,Z-.26,x+.28,Z+.26]);
    }
  }
  return blocks;
}

function drawDisplays(v,root,k,finish){
  const glass=v.material({color:0xb8d6c8,transparent:true,opacity:.15,depthWrite:false,roughness:.30});
  const goldLamp=v.material({color:0xffdb9a,toneMapped:false},true);
  const x=-8.66,back=-9.50;
  finish('wood',back,1.56,18.65,.175,3.1,9.6,'#886c54');
  v.board(k,back+.115,2.83,18.65,4.06,.49,'江淮戏曲小展','盔帽　·　水袖　·　场面','湖畔前厅','#694d47',Math.PI/2);
  for(const [i,{z,title,sub,color}] of displays.entries()){
    finish('laminate',x,.40,z,1.55,.80,2.47,ink);
    finish('quartz',x,.824,z,1.57,.08,2.51,'#baaa92');
    k.box(x,2.28,z,1.55,.065,2.47,'#5f665b');
    k.finishBox(goldLamp,x+.07,2.234,z,.046,.023,2.22,'#fff1cf');
    const pane=v.mesh(root,v.materials.unit,glass,title+' · 展柜玻璃');
    pane.position.set(x+.769,1.549,z);pane.scale.set(.016,1.43,2.42);
    for(const Z of [z-1.217,z+1.217]){
      const side=v.mesh(root,v.materials.unit,glass);side.position.set(x,1.549,Z);side.scale.set(1.54,1.43,.016);
      k.box(x+.765,1.55,Z,.041,1.44,.041,'#67726a');
    }
    v.board(k,x+.789,.57,z,2.30,.42,title,sub,'江淮舞台',color,Math.PI/2);
    if(i===0){
      k.box(x,1.007,z,.84,.28,1.17,'#746858');k.cyl(x,1.263,z,.604,.267,.789,'#383b3a');
      k.ball(x-.044,1.420,z,.56,.48,.81,'#614535');
      for(let j=0;j<9;j++){
        const Z=z-.330+j*.083,Y=1.515+.16*Math.sin(j/8*Math.PI);
        k.ball(x+.181,Y,Z,.118,.102,.109,j%2?gold:'#d3715a');
        for(let bead=0;bead<4;bead++)k.ball(x+.259,Y-.078-bead*.052,Z,.036,.052,.035,bead%2?'#e3c98d':'#b16851');
      }
      for(const side of [-1,1])k.rod(x-.10,1.56,z+side*.24,x-.19,2.09,z+side*.69,.032,'#a38766');
    }else if(i===1){
      k.rod(x,1.07,z,x,2.04,z,.034,'#6d655a');
      k.rod(x,1.92,z-.401,x,1.92,z+.401,.062,oak);
      k.finishBox(interiorFinish(v.T,'fabric'),x,1.401,z,.13,.994,.72,'#a65951');
      for(let j=0;j<8;j++)k.box(x+.071,1.40,z-.32+j*.091,.013,.974,.043,j%2?'#bd7868':'#af6758');
      for(const s of [-1,1]){
        k.box(x,1.75,z+s*.435,.156,.29,.35,'#79978c',0,s*.21,s*.20);
        for(let j=0;j<5;j++)k.box(x+.02+j*.011,1.42-j*.043,z+s*(.63+j*.056),.108,.46,.085,'#e7dec5',0,s*.39,s*.11);
      }
      k.box(x+.072,1.50,z,.03,.057,.74,gold);k.box(x+.074,1.88,z,.031,.094,.25,cream,0,0,-.31);
    }else{
      for(const d of [-.24,.24])k.rod(x-.24,.9,z+d,x+.19,1.39,z-d,.054,oak);
      k.cyl(x,1.423,z,.65,.180,.65,'#a26654');k.cyl(x,1.527,z,.64,.033,.64,'#ccb18c');
      for(let j=0;j<18;j++){
        const a=j*Math.PI/9;
        k.ball(x+.323*Math.cos(a),1.465,z+.323*Math.sin(a),.034,.039,.034,gold);
      }
      k.rod(x-.18,1.553,z-.16,x+.35,1.56,z+.07,.027,oak);
      k.rod(x-.18,1.553,z+.14,x+.35,1.56,z-.03,.027,oak);
    }
  }
  return [[back-.095,13.85,back+.105,23.45],
    ...displays.map(({z})=>[x-.80,z-1.25,x+.80,z+1.25])];
}

export function theatreFoyer(v,parent,makePerson){
  const root=new v.T.Group();root.name='合肥大剧院 · 咖啡等候与戏曲小展';parent.add(root);
  const kit=v.kit(root);
  const finish=(kind,...args)=>kit.finishBox(interiorFinish(v.T,kind),...args);
  const blocks=[...drawCafe(v,root,kit,finish),...drawDisplays(v,root,kit,finish)];
  const ctx={T:v.T,materials:v.materials,seated:makePerson};
  const actors=[
    {name:'咖啡区 · 咖啡师',role:'shop',route:[[0,9.10,33.60,-Math.PI/2],[3,9.10,34.9,-Math.PI/2,'冲咖啡'],
      [9,9.1,34.9],[12,9.10,36.43,-Math.PI/2,'放饮品'],[17,9.10,36.43],[22,9.10,33.60]]},
    {name:'咖啡区 · 等取杯的观众',route:[[0,3.3,32.05],[4,6.79,33.22,Math.PI/2,'点单'],[8,6.79,33.22],
      [11,6.92,36.55,Math.PI/2,'等候'],[19,6.92,36.55],[23,6.37,37.43,-Math.PI/2,'饮品'],[28,2.8,38.75,Math.PI,'饮品'],
      [35,1.6,29.60],[40,1.9,32.1],[43,3.3,32.05]]},
    {name:'前厅 · 看徽剧展柜的家长',route:[[0,-2.9,25], [6,-6.58,21.72,-Math.PI/2,'看展'],[13,-6.58,21.72],
      [17,-6.63,18.82,-Math.PI/2,'看展'],[25,-6.63,18.82],[30,-6.68,15.60,-Math.PI/2,'看展'],
      [40,-6.68,15.60],[45,-2.95,21.40],[50,-2.9,25]]},
    {name:'前厅 · 看戏曲道具的孩子',child:true,route:[[0,-3.5,25.65],[6,-6.12,22.71,-Math.PI/2,'看展'],[13,-6.12,22.71],
      [17,-6.12,19.77,-Math.PI/2,'看展'],[25,-6.12,19.77],[30,-6.14,16.52,-Math.PI/2,'看展'],
      [40,-6.14,16.52],[45,-3.48,22.1],[50,-3.5,25.65]]},
  ].map(({name,role,route,child=false},i)=>{
    const person=actor(ctx,root,(2*i+Math.floor(i/2))%4,child,role);person.group.name=name;
    return {person,route,child,shift:i<2?5:9};
  });
  const guest=actor(ctx,root,3);guest.group.name='咖啡区 · 等开场的观众';
  const takeaway=model(ctx,root,'咖啡区 · 外带纸杯',k=>paperCup(k,0,-.054,0));
  const hand=new v.T.Vector3();
  function update(p,time,visible){
    const near=visible&&Math.hypot(p.x,p.z-28)<30;
    root.visible=visible||Math.hypot(p.x,p.z-28)<29;
    takeaway.visible=false;guest.group.visible=near;
    if(near)seatActor(guest,time,5.05,33.30,0,.486-.878*guest.stride);
    for(const {person,route,shift,child} of actors){
      person.group.visible=near;if(!near)continue;
      const {x,z,yaw,moving,activity}=visitAt(route,(time+shift)%route.at(-1)[0]);
      walk(person,time,x,.022,z,yaw,moving?.69:0);
      const r=person.rig;
      if(activity==='看展')r.head.rotation.x=child?-.12:.16;
      if(activity==='冲咖啡'||activity==='放饮品'){
        r.armR.rotation.x=-.56+.18*Math.sin(time*4.4);r.forearmR.rotation.x=-.57;
      }
      if(activity==='饮品'){
        r.armR.rotation.x=-.74;r.forearmR.rotation.x=-.59;
        r.forearmR.localToWorld(hand.fromArray(r.palms[1]));root.worldToLocal(hand);
        takeaway.position.copy(hand);takeaway.visible=true;
      }
    }
  }
  const regions=[coffee,chair,...displays.map(({z,title,detail})=>({x:-6.95,z,title,detail,prompt:'查看 '+title}))];
  function fixture(x,z){
    return regions.find(p=>Math.hypot(x-p.x,z-p.z)<(p===chair?.81:1.07));
  }
  return {root,fixture,chair,update,blocked:(x,z)=>blocks.some(bounds=>inRect(x,z,bounds,-.22))};
}
