import {actor,model,rollingCase,seatActor,visitAt,walk} from '../gameplay/daily-life.js';
import {interiorContact,interiorFinish,interiorLight} from './interior-finishes.js';
import {inRect,venueMap,venueScene,venueWalker} from '../landmarks/venues/venue-walk.js';

const pi=Math.PI,brass='#ab8b54',cream='#e4d8b9';
const hotels={
  'visit-mingzhuSwissFront':{
    feature:'garden',name:'明珠瑞士酒店',dimensions:[10.8,13.4,6.8],desk:[-5.5,-6.4,5.5],
    palette:['#bca9a4','#eee3d1','#614b62','#9f7061','#433f53'],
    description:'一楼向花园开放，大堂吧可观赏感温火焰。翡翠轩中餐厅在三楼。',
    lift:'1F 大堂吧 · 3F 翡翠轩',
  },
  'visit-manxinHotel':{
    feature:'bar',name:'欧风街漫心酒店',dimensions:[7.4,11.2,4.15],desk:[-3.8,-5.5,3.72],
    palette:['#c9c6c0','#d9d0be','#193d54','#2a5c72','#b28743'],
    description:'右侧是大堂吧。前台旁可自助办理入住，酒店另设自助洗衣房。',
    lift:'客房与自助洗衣',
  },
  'visit-fengdaPodium':{
    feature:'chandelier',name:'丰大国际大酒店',dimensions:[12.7,16.0,8.2],desk:[-1.85,-11.64,8.2],
    palette:['#d4c8ad','#e6d9c0','#645845','#ab7964','#7c6754'],
    description:'大堂设礼宾服务和行李寄存。可在接待台了解会议和宴会场地。',
    lift:'会议与宴会导向',
  },
  'visit-fillmoreDoor':{
    feature:'shelves',name:'明珠富茂国际酒店',dimensions:[9.6,12.8,5.05],desk:[-4.96,-4.81,4.73],
    palette:['#c7bfae','#ddd1bc','#66483b','#888288','#b39a73'],
    description:'公共大堂设宾客接待与休息区。可向前台询问客房与管家服务。',
    lift:'客房电梯 · 宾客服务',
  },
};

function frame(v,k,style){
  const {T}=v,[w,d,h]=style.dimensions,[floor,wall,trim]=style.palette;
  const stone=interiorFinish(T,'polishedLobbyStone'),plaster=interiorFinish(T,'limePlaster');
  const shell=(...part)=>k.finishBox(plaster,...part),light=interiorLight(T);
  k.finishBox(stone,0,-.087,0,w*2,.175,d*2,floor);
  shell(0,h/2,-d,w*2,h,.27,wall);shell(-w,h/2,0,.30,h,d*2,wall);
  shell(0,h+.08,0,w*2,.16,d*2,'#e6dbca');
  for(const side of [-1,1]){
    shell(side*(w+1.55)/2,h/2,d,w-1.55,h,.24,wall);
    k.finishBox(stone,side*1.56,1.38,d-.13,.12,2.74,.28,trim);
    k.box(side*(w-.88),h-.31,0,.88,.36,d*2-.26,wall);
    k.finishBox(light,side*(w-1.32),h-.23,0,.034,.025,d*2-.28,'#ffe0ad');
    k.finishBox(stone,side*2.96,.012,0,.052,.021,d*2-.25,trim);
    if(style.feature==='chandelier')for(const z of [-10,-3,4,11]){
      k.finishBox(stone,side*(w-1.16),h/2,z,.74,h,.76,wall);
      k.finishBox(stone,side*(w-1.16),.155,z,.92,.31,.94,trim);
      k.box(side*(w-1.16),h-.67,z,1.08,.24,1.11,cream);
    }
  }
  k.box(0,3.05,d-.03,3.12,.64,.30,wall);
  v.board(k,0,3.04,d-.195,2.40,.39,'出口','返回街道','', '#386655',pi);
  k.finishBox(interiorFinish(T,'conveyorRubber'),0,.009,d-.88,3.13,.021,1.37,'#56514e');
  if(style.feature!=='garden')shell(w,h/2,0,.26,h,d*2,wall);
  else{
    const glass=v.material({color:0xb8d8dc,transparent:true,opacity:.14,roughness:.20,depthWrite:false});
    const sky=v.material({color:0xb7cfcb,toneMapped:false},true);
    shell(w,h-.47,0,.34,.94,d*2,wall);shell(w,.23,0,.34,.46,d*2,wall);
    k.plant(glass,w-.044,h*.48,0,d*2,h-.94,1,'#d4eef5',-pi/2);
    k.plant(sky,w+5,h*.58,0,d*2.6,h*1.59,1,'#fff',-pi/2);
    k.box(w+2.40,-.105,0,4.9,.21,d*2,'#748265');
    for(let z=-d+.30;z<d;z+=3.26){
      k.box(w-.091,h*.47,z,.12,h-.78,.084,trim);
      k.rod(w+2.08,0,z,w+2.36,3.08,z-.22,.18,'#6e654b');
      for(let i=0;i<3;i++)k.leaves(w+2.28+i*.26,2.43+i*.63,z,2.39,2.89,i+z);
    }
  }
  for(let z=-d+2.3;z<d;z+=4.2)for(const x of [-w*.59,w*.59])
    k.finishBox(light,x,h-.092,z,.34,.022,1.73,'#fff2d5');
}

function reception(v,k,style){
  const {T}=v,[x,z,w]=style.desk,[,,trim]=style.palette;
  const top=interiorFinish(T,'quartz'),wood=interiorFinish(T,'laminate'),metal=interiorFinish(T,'steel');
  k.finishBox(wood,x,.52,z,w,1.04,1.02,trim);
  k.finishBox(top,x,1.074,z,w+.12,.073,1.11,cream);
  k.finishBox(metal,x,.161,z+.52,w+.045,.16,.038,brass);
  k.finishBox(interiorLight(T),x,.938,z+.531,w-.14,.021,.033,'#f0c998');
  for(const s of [-.29,.29]){
    const X=x+w*s;
    k.box(X,1.275,z-.138,.43,.31,.086,'#344247',0,-.19);
    k.box(X,1.145,z-.13,.100,.086,.073,'#424d4d');
    k.box(X+.12,1.123,z+.21,.128,.028,.187,'#b3a28c');
    k.cyl(X-.47,1.157,z+.204,.127,.124,.127,brass);
  }
  k.solid(x,z,w/2+.08,.55);
  v.board(k,x,1.78,z+.15,w*.62,.41,style.feature==='chandelier'?'宾客接待 · 会务咨询':'宾客接待',
    '入住问询　·　行李服务','RECEPTION',trim);
  return {x,z:z+1.24};
}

function chair(v,k,x,z,yaw,color){
  const weave=interiorFinish(v.T,'seatWeave'),c=Math.cos(yaw),s=Math.sin(yaw);
  const seat=(a,h,b,w,y,d,tone)=>k.finishBox(weave,x+c*a+s*b,h,z-s*a+c*b,w,y,d,tone,yaw);
  seat(0,.42,0,.87,.30,.76,color);seat(0,.68,-.29,.92,.50,.205,color);
  for(const a of [-.39,.39])seat(a,.58,0,.14,.18,.72,color);
  for(const a of [-.31,.31])for(const b of [-.27,.27])k.cyl(x+c*a+s*b,.123,z-s*a+c*b,.062,.24,.063,brass);
  k.solid(x,z,.47,.47);
}

function lounge(v,k,style){
  const [w,,]=style.dimensions,[,,,fabric,accent]=style.palette;
  const x=w*.59,z=style.feature==='bar'?6.50:style.feature==='chandelier'?6.25:4.64;
  const textile=interiorFinish(v.T,'terminalCarpet');
  k.finishBox(textile,x,.011,z,3.94,.018,3.14,accent);
  k.finishBox(interiorFinish(v.T,'stone'),x,.455,z-.51,.86,.066,.53,cream);
  k.cyl(x,.23,z-.51,.105,.43,.105,brass);
  k.cyl(x+.17,.54,z-.42,.133,.093,.133,'#f5f0df');
  k.box(x-.20,.50,z-.63,.24,.025,.172,'#677b77',.32);
  k.solid(x,z-.51,.43,.27);
  chair(v,k,x-1.03,z-.51,pi/2,fabric);chair(v,k,x+1.03,z-.51,-pi/2,fabric);
  k.plant(interiorContact(v.T),x,.007,z,3.14,2.37,1,'#fff',0,-pi/2);
  return {x:x-1.03,z:z-.51,stand:[x-1.15,z+.52],yaw:pi/2,guest:[x+1.03,z-.51]};
}

function flame(v,k){
  const {T}=v,x=0,z=-2.16;
  k.cyl(x,.32,z,1.85,.64,1.85,'#3d3942');k.cyl(x,.649,z,1.78,.045,1.78,'#8d7361');
  k.solid(x,z,.91,.91);
  const core=v.material({color:0xe7b17b,emissive:0xe37c3a,emissiveIntensity:.85,roughness:.23});
  const glow=v.material({color:0xd89d68,emissive:0xc06551,emissiveIntensity:.49,transparent:true,opacity:.84,roughness:.28});
  for(let i=0;i<8;i++){
    const shift=(i-3.5)*.141,h=.48+(4-Math.abs(i-3.5))*.27;
    k.part(v.materials.ball,i%2?core:glow,x+shift,.66+h*.44,z+Math.sin(i*3.2)*.17,.278,h,.231,'#fff8f0',i*.79,0,.2-shift*.50);
  }
  v.board(k,x,1.16,z+.945,.98,.303,'感温火焰','大堂吧 · 装置','', '#695151');
  return {x,z:z+1.48,update(time,near){
    const warmth=.47+.25*Math.sin(time*.84)+(near?.19:0);
    core.emissive.setHSL(.022+warmth*.056,.76,.56);
    glow.emissive.setHSL(.01+warmth*.052,.71,.42);
  }};
}

function blueBar(v,k,w){
  const {T}=v,x=w*.61,z=-2.91,blue='#18445e',metal=interiorFinish(T,'steel'),glaze=interiorFinish(T,'ribbedMetal');
  const light=interiorLight(T),counter=interiorFinish(T,'quartz');
  k.finishBox(glaze,x,.54,z,1.49,1.08,5.26,blue);k.finishBox(counter,x,1.10,z,1.58,.062,5.26,cream);
  k.box(x-.754,.132,z,.034,.046,5.24,brass);
  k.finishBox(light,x-.765,.071,z,.031,.024,5.28,'#ffd28e');
  for(const s of [-1,1]){
    k.cyl(x,.54,z+s*2.63,1.49,1.08,1.49,blue);
    k.cyl(x,1.10,z+s*2.63,1.58,.061,1.58,cream);
  }
  k.finishBox(glaze,x,2.95,z,1.45,.57,6.44,'#4c7181');
  for(const h of [2.67,3.17])k.finishBox(metal,x,h,z,1.52,.059,6.49,brass);
  for(let i=0;i<8;i++){
    const p=z+(i-3.5)*.73;
    k.part(v.materials.ball,light,x-.71,2.53,p,.21,.21,.21,'#fff0d0');
    k.cyl(x+.53,2.37,p,.082,.237,.083,i%2?'#448fa0':'#c7a455');
  }
  for(let i=0;i<4;i++){
    const p=z+(i-1.5)*1.26;
    k.finishBox(interiorFinish(T,'seatWeave'),x-1.23,.76,p,.47,.116,.47,i%2?blue:'#b8883c');
    for(const s of [-.168,.168])for(const d of [-.17,.17])k.rod(x-1.23+s,.71,p+d,x-1.23+s*1.34,.022,p+d*1.28,.035,brass);
    k.solid(x-1.23,p,.25,.24);
  }
  k.solid(x,z,.78,3.39);
  return {x:x-2.08,z};
}

function chandelier(v,k,height){
  const light=interiorLight(v.T);
  k.cyl(0,height-.17,-1.4,7.25,.34,7.25,'#b69b65');
  k.cyl(0,height-.35,-1.4,5.82,.10,5.82,'#a48247');
  for(let row=0;row<5;row++){
    const y=height-.63-row*.37,r=2.50-row*.51,n=24-row*3;
    k.cyl(0,y+.11,-1.4,r*2,.056,r*2,'#c5a576');
    for(let i=0;i<n;i++){
      const a=i*2*pi/n,x=r*Math.cos(a),z=-1.4+r*Math.sin(a);
      k.cyl(x,y-.066,z,.038,.29,.038,'#cbb791');
      k.part(v.materials.ball,light,x,y-.205,z,.085,.147,.085,i%3?'#ffe9c0':'#fff4df');
    }
  }
}

function bookcase(v,k,w){
  const x=w-.46,wood=interiorFinish(v.T,'laminate');
  k.finishBox(wood,x,1.55,-3.86,.32,2.98,5.02,'#755643');
  for(const z of [-6.26,-5.05,-3.84,-2.63,-1.44])k.box(x-.23,1.55,z,.46,2.86,.054,'#ad9070');
  for(const y of [.51,1.23,1.97,2.69]){
    k.finishBox(wood,x-.26,y,-3.86,.57,.083,5.01,'#967255');
    for(let i=0;i<7;i++)k.cyl(x-.31,y+.195,-6.09+i*.716,.164,.31,.15,i%2?'#779088':'#c0a67a',.15);
  }
  k.solid(x,-3.86,.55,2.55);
}

export function hotelLobby(T,materials,entry,seated,audio){
  const style=hotels[entry.key],{feature,name}=style,[w,d,h]=style.dimensions;
  const v=venueScene(T,materials,entry,0xd6cbbb),bounds=[-w,-d,w,d],blocks=[];
  const k=v.kit(v.root,(...block)=>blocks.push(block));
  v.root.name=name+' · 公共大堂';v.sky.intensity=1.97;v.key.position.set(w,10,6);v.key.intensity=1.46;
  frame(v,k,style);
  const desk=reception(v,k,style),rest=lounge(v,k,style);
  let special;
  if(feature==='garden')special={...flame(v,k),label:'观赏感温火焰',note:'灯光会随玩家靠近逐渐变暖。落地窗外是酒店花园。'};
  if(feature==='bar')special={...blueBar(v,k,w),label:'查看大堂吧',note:'蓝色弧形吧台旁有休息座椅，可以坐下看看欧风街。'};
  if(feature==='chandelier')chandelier(v,k,h);
  if(feature==='shelves')bookcase(v,k,w);
  const lift={x:w*.48,z:-d+1.16};
  for(const side of [-1,1]){
    const z=-d+.166,x=lift.x+side*.975;
    k.finishBox(interiorFinish(T,'steel'),x,1.362,z,1.37,2.724,.09,'#9c9892');
    k.box(x,1.37,z+.053,.025,2.68,.019,'#655e58');
    k.box(x,2.872,z+.093,.34,.145,.079,'#544a47');
    k.finishBox(interiorLight(T),x,2.875,z+.137,.160,.029,.013,'#fbd7a5');
  }
  v.board(k,lift.x,3.26,-d+.184,3.57,.40,'客房电梯',style.lift,'',style.palette[2]);
  v.board(k,0,h-.82,-d+.152,6.86,.68,name,'宾客大厅','LOBBY',style.palette[2]);
  for(const side of [-1,1])k.planter(side*(w-.97),d-1.48,1.15,1.04,entry.seed+side);
  v.finish();
  const clear=(x,z)=>inRect(x,z,bounds,.41)&&!blocks.some(([X,Z,a,b])=>Math.abs(x-X)<a+.27&&Math.abs(z-Z)<b+.27);
  const walkable=venueWalker(v,[0,d-1.19,pi,0,.034],(x,z)=>clear(x,z)?0:null),p=walkable.p;
  const ctx={T,materials,seated},porter=actor(ctx,v.root,3,false,'staff'),visitor=actor(ctx,v.root,1),guest=actor(ctx,v.root,2);
  const bag=model(ctx,v.root,'抵达旅客 · 拉杆箱',kit=>rollingCase(kit,'#646a63'));
  porter.group.name='接待台 · 礼宾员';visitor.group.name='办理入住 · 抵达旅客';guest.group.name='休息区 · 等候宾客';
  const path=[[0,-1.76,d-.64],[5,-1.76,d*.39],[12,-1.76,desk.z+.14],[16,desk.x,desk.z+.14,pi,'前台问询'],
    [22,desk.x,desk.z+.14],[26,-1.76,desk.z+.14],[31,-1.76,d*.57],[35,-1.76,d-.64]];
  const at=(spot,r)=>Math.hypot(p.x-spot.x,p.z-spot.z)<r;
  const exit=()=>Math.abs(p.x)<1.6&&p.z>d-2.12;
  let clock=0;
  function leave(){walkable.place(...rest.stand,pi);}
  function nearby(){
    if(at(desk,1.52))return {label:'询问前台',note:style.description};
    if(special&&at(special,1.14))return special;
    if(at(lift,1.24))return {label:'查看楼层导向',note:style.lift};
    return null;
  }
  return {
    visit:entry,clear,soundRoom:'museum',dispose:v.dispose,orbit:walkable.orbit,
    get position(){return walkable.position;},
    get detail(){return '宾客接待 · 大堂休息区';},
    get prompt(){return p.seated?'起身':exit()?'出门':at({x:rest.stand[0],z:rest.stand[1]},.83)?'在大堂入座':nearby()?.label??'';},
    use(toast){
      if(p.seated){leave();return true;}
      if(exit())return false;
      if(at({x:rest.stand[0],z:rest.stand[1]},.83))walkable.place(rest.x,rest.z,rest.yaw,-.12,0,true);
      else if(nearby()){const info=nearby();toast(info.label,info.note);audio.playGateScan?.();}
      return true;
    },
    frame(renderer,aspect,keys,dt){
      clock+=dt;
      if(p.seated&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown'].some(key=>keys.has(key)))leave();
      else walkable.step(keys,dt);
      walk(porter,clock,desk.x,0,style.desk[1]-.89,0);
      porter.rig.forearmR.rotation.x=-.62+.27*Math.sin(clock*1.8);
      const point=visitAt(path,(clock+3)%35);
      walk(visitor,clock,point.x,0,point.z,point.yaw,point.moving?.88:0);
      visitor.rig.armR.rotation.x=.38;visitor.rig.forearmR.rotation.x=-.18;
      bag.position.set(point.x+Math.cos(point.yaw)*.43-Math.sin(point.yaw)*.48,0,
        point.z-Math.sin(point.yaw)*.43-Math.cos(point.yaw)*.48);
      bag.rotation.set(point.moving?-.20:0,point.yaw,0,'YXZ');
      visitor.group.userData.activity=point.activity??(point.moving?'拖箱通行':'停留');
      seatActor(guest,clock,...rest.guest,-pi/2);guest.rig.head.rotation.x=.31+.035*Math.sin(clock*1.10);
      special?.update?.(clock,at(special,2.25));
      walkable.look(renderer,aspect,dt);
    },
    drawMap(g){venueMap(g,p,[[-w,-d,0,2,'#5c5755','接待'],[0,-d,w,2,'#636a61','电梯'],
      [0,2,w,d,'#665b5a','休息区']],bounds,name,[[desk.x,desk.z,'#d4c387'],[0,d-1,'#f0d18c']]);},
  };
}
