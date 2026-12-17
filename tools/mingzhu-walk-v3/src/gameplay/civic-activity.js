const reading=[
 ['街巷手记','翻到记着早市叫卖声的那一页。'],['合肥鸟历','这一页画着水边常见的白鹭和翠鸟。'],['四季花事','书签夹在香樟抽新叶的月份。']
];
const headlines=['街坊故事 · 清晨第一班公交','周末版 · 水岸步道观鸟记','体育版 · 社区乒乓球友谊赛'];
export const actions={press:'翻阅报刊',vending:'取一瓶水',post:'盖街区邮戳',wash:'洗手',books:'翻阅共享图书',clock:'查看合肥时间'};
function minutesInHefei(){return (Date.now()/60000+480)%1440;}
export function civicActivity(T,scene,shapes,art,makePerson){
 const materials=new Map(),actors=[],clocks=[],effects=[];
 let game=null,sweep=null,until=0,focus=null,actionCount=0;
 const palm=new T.Vector3(),tip=new T.Vector3(),shaft=new T.Vector3(),up=new T.Vector3(0,1,0);
 function mesh(shape,color){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.62}));
  const m=new T.Mesh(shapes[shape],materials.get(color));m.castShadow=true;return m;
 }
 function part(parent,shape,color,x,y,z,w,h,d){
  const m=mesh(shape,color);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
 }
 function root(){const r=new T.Group();scene.add(r);return r;}
 function put(node,site,x=0,z=0){node.position.set(site.x+site.cos*x+site.sin*z,site.y,site.z-site.sin*x+site.cos*z);node.rotation.y=site.yaw;}
 function person(i){
  if(!actors[i]){const a=makePerson([0,3,2,1][i%4]);scene.add(a.group);actors[i]=a;}
  actors[i].group.visible=true;return actors[i];
 }
 function clock(index,p,minutes){
  let r=clocks[index];
  if(!r){r=root();r.hands=[];for(const sign of [1,-1]){const face=new T.Group();face.rotation.y=sign>0?0:Math.PI;face.position.set(0,2.88,sign*.134);r.add(face);
    for(const [len,width,col,depth] of [[.252,.048,'#283e39',0],[.419,.032,'#334a41',.01],[.448,.014,'#af5349',.018]]){
     const joint=new T.Group();joint.position.z=depth;face.add(joint);part(joint,'box',col,0,len*.5,0,width,len,.014);r.hands.push(joint);
    }part(face,'ball','#a16f53',0,0,.035,.077,.077,.034);
   }clocks[index]=r;}
  put(r,p);r.visible=true;
  const angles=[minutes/720,minutes/60,minutes%1];r.hands.forEach((hand,i)=>hand.rotation.z=-Math.PI*2*angles[i%3]);
 }
 function ping(site,time){
  if(!game){game=root();game.ball=part(game,'ball','#fff2cd',0,1,0,.069,.069,.069);}
  put(game,site);game.visible=true;const phase=time*2.8+site.id,along=Math.sin(phase);
  game.ball.position.set(.24*Math.sin(phase+.58),.847+.42*Math.abs(Math.cos(phase*2+.6)),1.56*along);
  for(let i=0;i<2;i++){
   const a=person(i),side=i?1:-1;
   if(!a.paddle){const palm=a.rig.forearmR,g=new T.Group();palm.add(g);g.position.set(0,-.225,.013);g.rotation.x=-.36;
    part(g,'box','#a78361',0,-.047,0,.043,.14,.033);part(g,'ball',i?'#485251':'#b25e50',0,-.177,0,.167,.189,.040);a.paddle=g;}
   const beat=.5+.5*side*along;put(a.group,site,.18*Math.sin(phase+.7*side),side*1.84);a.group.rotation.y+=i?Math.PI:0;
   a.pose({time,walk:0,stride:time});a.rig.armR.rotation.x=-.56-.63*beat;a.rig.armR.rotation.z=.21*side-.25*Math.cos(phase);a.rig.forearmR.rotation.x=-.58-.53*beat;
  }
 }
 function sweeping(p,time){
  if(!sweep){sweep=root();sweep.pivot=new T.Group();sweep.add(sweep.pivot);
   sweep.handle=part(sweep.pivot,'cyl','#92653b',0,.68,0,.047,1,.047);
   sweep.brush=new T.Group();sweep.pivot.add(sweep.brush);part(sweep.brush,'box','#816646',0,.111,0,.38,.11,.09);
   for(let j=0;j<10;j++)part(sweep.brush,'box',j%2?'#b29a60':'#ab9364',-.162+j*.036,.054,0,.035,.109,.087);
  }
  put(sweep,p);sweep.visible=true;const beat=Math.sin(time*2.15+p.id);
  const a=person(2);put(a.group,p,-.82,-.13);a.pose({time,walk:0,stride:time});
  if(!a.vest){
   a.vest=part(a.rig.torso,'ball','#da7f37',0,.31,.002,.39,.49,.266);
   for(const dx of [-.085,.085])part(a.rig.torso,'box','#d7d6b4',dx,.35,.127,.04,.24,.017);
   part(a.rig.torso,'box','#d7d6b4',0,.215,.119,.325,.037,.025);
   part(a.rig.torso,'box','#d7d6b4',0,.215,-.121,.325,.037,.025);
  }
  a.rig.torso.rotation.x=.15;a.rig.torso.rotation.y=.13*beat;
  a.rig.armR.rotation.x=-.91+.22*beat;a.rig.armR.rotation.z=.16+.12*beat;
  a.rig.forearmR.rotation.x=-.37;a.rig.armL.rotation.x=-.46-.18*beat;
  tip.set(-.83+.44*beat,.018,.55);
  palm.set(0,-.245,.01);a.rig.forearmR.localToWorld(palm);sweep.worldToLocal(palm);
  shaft.subVectors(palm,tip);const length=shaft.length()+.29;shaft.normalize();
  sweep.handle.scale.y=length;sweep.handle.position.copy(tip).addScaledVector(shaft,length*.5);
  sweep.handle.quaternion.setFromUnitVectors(up,shaft);sweep.brush.position.copy(tip);sweep.brush.rotation.y=.25*beat;
 }
 function interactionModel(key){
  const r=root();
  if(key==='vending'){
   part(r,'cyl','#78a7b0',-.12,0,.487,.11,.179,.11);part(r,'cyl','#e2d7b6',-.12,.02,.487,.114,.065,.114);part(r,'cyl','#467988',-.12,.101,.487,.062,.035,.062);
  }else if(key==='wash')part(r,'cyl','#92cccd',-.49,1.175,-.09,.022,.24,.022);
  else if(key==='books'||key==='press'){
   const geo=shapes.panel.clone(),coords=geo.attributes.uv,[l,b,h,t]=art.uv[key==='books'?'bookmark':'paper1'];
   for(let j=0;j<coords.count;j++)coords.setXY(j,l+(h-l)*coords.getX(j),b+(t-b)*coords.getY(j));
   const leaf=new T.Mesh(geo,new T.MeshStandardMaterial({map:art.material.map,roughness:.85,side:T.DoubleSide}));
   leaf.rotation.x=-.83;leaf.position.set(0,key==='books'?.81:1.41,key==='books'?.43:.80);leaf.scale.set(.64,.38,1);r.add(leaf);
  }
  return r;
 }
 function interact(p,time,toast){
  if(!actions[p.key])return false;focus=p;until=time+3.5;const turn=p.uses??0;p.uses=turn+1;actionCount++;
  if(p.key==='vending')toast('取到一瓶水','瓶子落进了下方取物槽。');
  if(p.key==='press')toast('今日报刊',headlines[turn%headlines.length]);
  if(p.key==='books'){const [title,description]=reading[turn%reading.length];toast('《'+title+'》',description);}
  if(p.key==='wash')toast('公共洗手台','水龙头打开了。');
  if(p.key==='post')toast('街区邮戳','明珠街区 · '+new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai'}).format(new Date()));
  if(p.key==='clock'){const m=Math.floor(minutesInHefei()),pad=n=>String(n).padStart(2,'0');toast('广场报时钟','合肥时间 '+pad(Math.floor(m/60))+':'+pad(m%60));}
  return true;
 }
 function update(near,x,z,time){
  const distance=p=>(p.x-x)**2+(p.z-z)**2;let table,clean,clockCount=0;
  for(const p of near){
   const d=distance(p);
   if(p.key==='clock'&&d<65**2)clock(clockCount++,p,minutesInHefei());
   if(!table&&p.key==='pingpong'&&d<56**2)table=p;
   if(!clean&&p.key==='sweep'&&d<48**2)clean=p;
  }
  for(let i=clockCount;i<clocks.length;i++)clocks[i].visible=false;
  if(table)ping(table,time);else{if(game)game.visible=false;for(let i=0;i<2;i++)if(actors[i])actors[i].group.visible=false;}
  if(clean)sweeping(clean,time);else{if(sweep)sweep.visible=false;if(actors[2])actors[2].group.visible=false;}
  const visible=focus&&near.includes(focus)&&time<until&&distance(focus)<35**2;
  for(const r of effects)r.visible=false;
  if(visible&&['wash','books','press','vending'].includes(focus.key)){
   let r=effects.find(o=>o.name===focus.key);if(!r){r=interactionModel(focus.key);r.name=focus.key;effects.push(r);}
   put(r,focus);r.visible=true;
   if(focus.key==='vending')r.position.y+=.403+.108*Math.max(0,1-(time-(until-3.5))/.28);
  }
 }
 return {update,interact,get actionCount(){return actionCount;},get table(){return game;},get broom(){return sweep;},clocks,effects};
}
