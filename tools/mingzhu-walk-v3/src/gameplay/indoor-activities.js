import {characterReach} from '../characters/characters.js';
import {actor,model,shoppingCart,visitAt,walk} from './daily-life.js';

const cream='#ede5cd', ink='#244452', dark='#35464a', steel='#9ba9a9', blue='#235673';

// Reuse the existing plinth. Three transparent hoods share one instanced
// batch; the two opaque rails at the far corners leave the front sightline open.
function exhibitHood(d,x,z){
  const rail='#c38e51';
  d.finishBox('glass',x,1.463,z,1.56,.548,.96,'#d6efed');
  for(const side of [-1,1]){
    d.finishBox('steel',x,1.16,z+side*.482,1.614,.058,.043,rail);
    d.finishBox('steel',x+side*.785,1.16,z,.044,.058,.921,rail);
    d.finishBox('steel',x+side*.759,1.446,z-.458,.027,.53,.026,rail);
    d.finishBox('steel',x,1.703,z+side*.461,1.55,.029,.021,rail);
    d.box(x+side*.779,1.732,z,.012,.012,.964,'#769c98');
  }
  d.box(x,1.732,z+.48,1.56,.012,.012,'#77a39d');
}

export function atriumExhibit(d,ctx,block){
  const x=-8.55,z=-55.1;
  const stones=[
    {name:'玄武岩',english:'BASALT',detail:'岩浆冷却以后形成的深色岩石，有的会留下气孔。',stone:'#4f5350',base:'#597876'},
    {name:'砂岩',english:'SANDSTONE',detail:'沙粒被压实并胶结成岩，薄层记录了沉积的顺序。',stone:'#c08862',base:'#b56f4b'},
    {name:'紫水晶',english:'AMETHYST',detail:'紫色的石英晶体，在岩石空隙里逐渐生长。',stone:'#a081b3',base:'#725978'},
  ].map((item,i)=>({...item,x:x+(i-1)*2.66}));

  d.shadow(x,z,10.1,4.15);
  d.finishBox('wood',x,.16,z,9.55,.32,3.65,'#87654a');
  d.finishBox('laminate',x,.317,z,9.53,.041,3.61,'#a89577');
  d.finishBox('lamp',x,.241,z+1.828,9.35,.027,.016,'#ffdba0');
  block(0,x,z,9.55,3.65);
  // Folded, pale display panels inspired by the 2023 atrium event. The
  // mineral specimens and their labels belong to this game's exhibit.
  const panel='#c1dfe1';
  d.finishBox('powderCoat',x,1.57,z-1.61,5.88,2.48,.18,panel);
  d.box(x,2.865,z-1.54,5.89,.13,.25,'#b87f50');
  d.finishBox('lamp',x,2.773,z-1.421,5.79,.028,.033,'#ffdfac');
  d.print(x,2.16,z-1.513,5.60,1.03,0,'wideLabel','合肥自然观察','ROCKS AND THE CITY','中庭小展  /  身边的岩石与晶体',ink);
  for(const side of [-1,1]){
    const yaw=-side*.22,c=Math.cos(yaw),s=Math.sin(yaw);
    const bx=x+side*(2.94+.75*c),bz=z-1.61-side*.75*s;
    d.finishBox('powderCoat',bx,1.57,bz,1.50,2.48,.18,panel,yaw);
    d.box(bx+.07*s,2.865,bz+.07*c,1.50,.13,.25,'#b87f50',yaw);
    for(const [i,tint]of ['#427e6c','#7dad75','#b0bd6d'].entries())
      d.box(bx+.10*s,.58+i*.19,bz+.10*c,1.46,.19,.012,tint,yaw);
  }
  for(const [index,stone] of stones.entries()){
    const px=stone.x;
    d.finishBox('powderCoat',px,.72,z+.51,1.58,.76,.98,panel);
    exhibitHood(d,px,z+.51);
    d.finishBox('stone',px,1.12,z+.51,1.62,.084,1.01,cream);
    d.finishBox('lamp',px,1.09,z+1.023,1.38,.020,.012,'#ffe3ac');
    d.print(px,.82,z+1.003,1.43,.42,0,'label',stone.name,stone.english,'岩石标本',stone.base);
    if(index===1){
      for(let i=0;i<7;i++)d.finishBox('stone',px+.025*Math.cos(i),1.185+i*.046,z+.50,.47-i*.028,.051,.31-i*.015,
        i%2?stone.stone:'#ae774f',-.21,.13,.16);
    }else{
      for(let i=0;i<7;i++){
        const angle=i*2.4,r=.14+.045*(i%3);
        d.finishBox('stone',px+r*Math.cos(angle),1.30+i%3*.055,z+.50+r*Math.sin(angle),.23,index===0?.19+i%2*.11:.24+i%3*.075,
          .21,i%2?stone.stone:index===0?'#777872':'#baa1cb',angle,.26*(i%3-1),.33);
      }
    }
  }

  const guests=[
    {name:'正大广场 · 看展的家长',style:2,shift:2,route:[[0,-16.3,-47],[5,-13.1,-50.4],[9,-11.52,-51.27,Math.PI,'看展'],[20,-11.52,-51.27],
      [24,-9.16,-51.24,Math.PI,'看展'],[34,-9.16,-51.24],[42,-14.9,-47.1],[46,-16.3,-47]]},
    {name:'正大广场 · 看展的孩子',style:1,child:true,shift:2,route:[[0,-16.9,-46.6],[5,-13.7,-50],[9,-12.33,-51.05,Math.PI,'看展'],[20,-12.33,-51.05],
      [24,-9.98,-51.01,Math.PI,'看展'],[34,-9.98,-51.01],[42,-15.5,-46.7],[46,-16.9,-46.6]]},
    // Walk behind the slide enclosure (back rail at z=-49.25).
    {name:'正大广场 · 拍照的访客',style:3,shift:4,route:[[0,1.9,-50.26],[7,-5.67,-50.76,Math.PI,'拍照'],[17,-5.67,-50.76],
      [23,-1.03,-50.28],[26,1.9,-50.26],[43,1.9,-50.26]]},
  ].map(({name,style,child,shift,route})=>{
    const person=actor(ctx,d.root,style,child);
    person.group.name=name;
    if(child)person.group.scale.setScalar(.78);
    return {person,shift,route};
  });
  const phone=model(ctx,d.root,'展览访客 · 手机',k=>{
    k.box(0,0,0,.14,.084,.013,'#34424b');
    k.box(0,0,.008,.124,.070,.003,'#a4c7c2');
  });
  const aim=characterReach(ctx.T),hand=new ctx.T.Vector3();
  return {
    inspect(px,pz){
      return stones.find(stone=>Math.abs(stone.x-px)<1.06&&Math.abs(pz-(z+2.84))<.88);
    },
    update(camera,time,visible){
      const near=visible&&Math.hypot(camera.position.x-x,camera.position.z-z)<28;
      phone.visible=false;
      for(const {person,shift,route} of guests){
        person.group.visible=near;
        if(!near)continue;
        const {x,z,yaw,moving,activity}=visitAt(route,(time+shift)%route.at(-1)[0]);
        walk(person,time,x,.02,z,yaw,moving?.76:0);
        person.group.userData.activity=activity??'步行';
        if(activity){
          person.rig.head.rotation.x=activity==='拍照'?-.10:-.16;
          person.rig.forearmR.rotation.x=-1.18;
          if(activity==='拍照'){
            phone.visible=true;
            phone.position.set(x+.39*Math.sin(yaw),1.39,z+.39*Math.cos(yaw));
            phone.rotation.y=yaw+Math.PI;
            for(const [side,px] of [['L',.066],['R',-.066]]){
              phone.localToWorld(hand.set(px,-.026,0));
              aim(person.rig,side,hand);
            }
          }
        }
      }
    },
  };
}

export function cartVisitor(ctx,parent,name,style,loaded=true){
  const person=actor(ctx,parent,style,false,'pedestrian');
  person.group.name=name;
  const cart=model(ctx,parent,name+' · 购物车',k=>{
    shoppingCart(k);
    if(loaded){
      const packageColor=['#b39266','#a5b3a4','#e6d8a9','#91aebf'][style];
      k.box(.051,.621,.135,.38,.28,.33,packageColor);
      k.box(.052,.638,.303,.27,.141,.012,cream);
      k.box(.051,.767,.135,.049,.012,.32,'#cebd92');
      k.box(-.14,.593,-.181,.23,.224,.24,'#a57755');
      for(let i=0;i<6;i++)k.box(-.025+i*.014,.635,.312,.006,.072,.008,blue);
    }
  });
  const reach=characterReach(ctx.T),target=new ctx.T.Vector3();
  return (camera,time,center,route,shift)=>{
    const near=Math.hypot(camera.position.x-center[0],camera.position.z-center[1])<27;
    person.group.visible=cart.visible=near;
    if(!near)return null;
    const pose=visitAt(route,(time+shift)%route.at(-1)[0]);
    const {x,z,yaw,moving,activity}=pose;
    walk(person,time,x,.014,z,yaw,moving?.66:0);
    person.group.userData.activity=activity??'推车';
    cart.position.set(x+.83*Math.sin(yaw),.012,z+.83*Math.cos(yaw));
    cart.rotation.y=yaw;
    for(const [side,handX] of [['L',-.21],['R',.21]]){
      if(side==='R'&&activity==='自助扫码')parent.localToWorld(target.set(x+.51,1.14,z+.23));
      else if(side==='R'&&activity==='取小票')parent.localToWorld(target.set(x+.64,1.11,z+.41));
      else cart.localToWorld(target.set(handX,1.01,-.482));
      reach(person.rig,side,target);
    }
    if(activity)person.rig.head.rotation.y=activity==='看冷柜'?-.64:.47;
    return pose;
  };
}

export function memberEntrance(d,ctx,block,entry){
  const x=entry-.15,z=-7.48;
  for(const side of [-1,1]){
    const post=x+side*1.84;
    d.finishBox('steel',post,.07,z,.48,.13,.46,steel);
    d.finishBox('powderCoat',post,.64,z,.33,1.23,.35,blue);
    d.box(post,1.272,z,.34,.13,.38,dark);
    d.finishBox('lamp',post,1.318,z+.199,.19,.032,.013,'#8ae0ba');
    d.finishBox('conveyorRubber',post,.014,z+1.5,.058,.02,2.05,'#e4c366');
    block(post,z,.48,.47);
  }
  d.box(x,3.13,z,.04,1.83,.04,steel);
  d.box(x,2.41,z,3.98,.69,.16,blue);
  d.print(x,2.41,z+.09,3.8,.60,0,'wideLabel','会员入口','MEMBER ENTRANCE','请沿通道前行',blue);
  d.print(x,2.41,z-.09,3.8,.60,Math.PI,'wideLabel','南门出口','SOUTH EXIT','取车区  /  停车场',blue);
  const checker=actor(ctx,d.root,2,false,'staff');
  checker.group.name='山姆 · 入口引导';
  const push=cartVisitor(ctx,d.root,'山姆 · 取车进场',0,false);
  const route=[[0,entry-2.10,-4.0],[3,entry-.76,-5.68],[5,entry-.71,-6.02,Math.PI,'出示会员码'],[9,entry-.71,-6.02],
    [16,entry-.70,-13.01],[21,entry+2.75,-13.01],[28,entry+2.75,-4.37],[34,entry-2.10,-4.0]];
  return (camera,time)=>{
    const pose=push(camera,time,[x,z],route,3);
    checker.group.visible=Boolean(pose);
    if(!pose)return;
    walk(checker,time,x+2.45,.022,z+.58,-1.82);
    checker.rig.forearmR.rotation.x=pose.activity==='出示会员码'?-1.09:-.34;
    checker.rig.head.rotation.y=-.25*Math.sin(time*.6);
  };
}

export function selfCheckout(d,ctx,block,lanes){
  const {T}=ctx;
  const statusShape=new T.BoxGeometry(.27,.045,.027);
  const receiptShape=new T.BoxGeometry(.059,.097,.007);
  const paper=new T.MeshBasicMaterial({color:'#fbf2d6'});
  const statuses=['#70cbaa','#9bcee8','#ebc070'].map(color=>new T.MeshBasicMaterial({color,toneMapped:false}));
  const stations=lanes.map((x,index)=>{
    const z=-8.13,px=x+.67;
    d.finishBox('powderCoat',px,.49,z,.58,.97,.73,blue);
    d.finishBox('steel',px,1.005,z,.66,.09,.81,steel);
    d.finishBox('steel',px+.42,.72,z+.41,.72,.071,.68,steel);
    d.box(px,.787,z+.43,.055,.156,.57,dark);
    d.box(px,1.196,z+.17,.084,.32,.10,dark);
    d.box(px,1.409,z+.105,.53,.417,.097,dark);
    d.print(px,1.42,z+.051,.48,.35,Math.PI,'screen','自助结账','SELF CHECKOUT','扫描商品条码',blue);
    d.finishBox('steel',px+.26,1.67,z+.27,.038,1.2,.038,steel);
    d.box(px,2.22,z+.24,.72,.38,.069,blue);
    d.print(px,2.22,z+.201,.67,.34,Math.PI,'label','自助收银','SELF CHECKOUT','扫码  /  打印小票',blue);
    d.box(px-.12,1.062,z-.20,.215,.025,.20,'#283d46');
    d.finishBox('lamp',px-.12,1.079,z-.20,.14,.012,.045,'#d57861');
    d.box(px-.23,1.11,z-.04,.11,.16,.12,cream);
    d.finishBox('steel',px+.39,.316,z+.41,.075,.67,.074,steel);
    d.finishBox('steel',px+.74,.316,z+.41,.075,.67,.074,steel);
    d.shadow(px,z,1.8,1.62);
    block(px+.20,z+.11,1.16,1.20);
    for(const side of [-1,1])d.box(x-.28+side*.47,.021,-10.79,.046,.017,3.14,'#ddc171');
    d.box(x-.28,.020,-12.38,.95,.016,.055,'#ddc171');
    const led=new T.Mesh(statusShape,statuses[0]);
    led.name='自助机状态灯 '+(index+1);
    led.position.set(px,1.641,z+.045);d.root.add(led);
    const receipt=new T.Mesh(receiptShape,paper);
    receipt.name='自助机小票 '+(index+1);
    receipt.position.set(px-.23,1.066,z-.109);
    receipt.rotation.x=-.32;receipt.visible=false;d.root.add(receipt);
    const push=cartVisitor(ctx,d.root,'山姆 · 自助结账顾客 '+(index+1),(index+1)%4);
    return {x,z,led,receipt,push,route:[
      [0,x+2.10,-13.72],[3.3,x-.29,-13.40],[5.2,x-.29,-11.35,0,'排队'],[12,x-.29,-11.35],
      [15,x-.29,-8.81,0,'自助扫码'],[23,x-.29,-8.81,0,'取小票'],[27,x-.29,-8.81],
      [31,x-.29,-5.45],[36,x+2.10,-4.44],[45,x+2.10,-13.72,-Math.PI/2],[47,x+2.10,-13.72],
    ]};
  });
  const x=lanes[1]+.70,z=-11.95;
  d.box(x,4.13,z,3.75,.87,.14,blue);
  for(const off of [-1.56,1.56])d.box(x+off,6.73,z,.034,4.35,.035,steel);
  for(const dir of [-1,1])d.print(x,4.13,z+dir*.078,3.55,.76,dir<0?Math.PI:0,'wideLabel','自助收银','SELF CHECKOUT','请在黄线外等候',blue);
  return (camera,time)=>{
    for(const [i,{x,z,led,receipt,push,route}] of stations.entries()){
      const pose=push(camera,time,[x,z],route,3+i*9);
      const state=pose?.activity==='自助扫码'?1:pose?.activity==='取小票'?2:0;
      led.material=statuses[state];
      led.userData.status=state;
      receipt.visible=state===2;
    }
  };
}

export function freezerAisle(d,ctx){
  const x=21.63,z=-103.06;
  d.finishBox('powderCoat',x-.74,6.32,z,.70,.48,19.34,'#d7e2df');
  for(const off of [.46,.65,.84])d.finishBox('steel',x+off,6.44,z,.087,.087,19.19,'#bfc9c9');
  for(const [i,pz] of [-95.7,-99.4,-103.1,-106.8,-110.5].entries()){
    const mx=x+.24;
    d.round(mx,6.34,pz,.036,1.01,.036,steel);
    d.round(mx,5.91,pz,.36,.23,.36,'#cbd5d6');
    d.finishBox('lampRound',mx,5.775,pz,.31,.052,.31,'#e1f7ff');
    d.finishBox('steel',x-.74,6.05,pz+1.12,.58,.069,.55,steel);
    for(let j=0;j<5;j++)d.box(x-.94+j*.101,6.008,pz+1.12,.036,.012,.41,'#68767a');
    d.box(x,6.65,pz,2.9,.061,.052,'#c9d1cf');
    if(i===0||i===4){
      d.box(x,4.93,pz+.78,2.45,.54,.11,blue);
      d.print(x,4.93,pz+.841,2.32,.45,0,'wideLabel','冷冻食品','FROZEN FOOD','冷柜取货后请关门',blue);
    }
  }
  const a=cartVisitor(ctx,d.root,'山姆 · 冷冻区查看商品',1),b=cartVisitor(ctx,d.root,'山姆 · 冷冻区推车',3);
  const route=[[0,20.76,-91.78],[10,20.76,-98.82,Math.PI,'看冷柜'],[20,20.76,-98.82],
    [30,20.80,-110.19],[34,22.39,-110.66],[51,22.39,-92.04],[54,20.76,-91.78]];
  return (camera,time)=>{
    a(camera,time,[x,z],route,5);
    b(camera,time,[x,z],route,31);
  };
}
