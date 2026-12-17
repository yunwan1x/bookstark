import {actor,seatActor,visitAt,walk} from '../../gameplay/daily-life.js';

const burgundy='#563c44', brass='#b29768', steel='#8e9188', ink='#293435', cream='#f0e1c6';
const ticketDesk={x:-5.8,z:-22.2}, admission={x:0,z:-28.65}, aisleSeat={x:1.08,z:-43.53};
const within=(x,z,p,r)=>Math.hypot(x-p.x,z-p.z)<r;

function serviceDesk(d,block){
  const {x,z}=ticketDesk;
  d.finishBox('wood',x,.51,z,4.34,1.02,1.22,burgundy);
  d.finishBox('stone',x,1.04,z,4.51,.082,1.34,'#a7947e');
  d.finishBox('steel',x,.16,z+.627,4.28,.06,.038,brass);
  d.print(x,.65,z+.628,2.66,.38,0,'wideLabel','影城票务','TICKETS','取票  /  查询场次',burgundy);
  for(const off of [-.91,.91]){
    d.box(x+off,1.134,z,.31,.12,.24,ink);
    d.box(x+off,1.358,z,.612,.39,.071,ink);
    d.print(x+off,1.358,z+.039,.549,.331,0,'screen','体验场次','城市短片','1 号厅', '#685045');
  }
  d.box(x-.21,1.159,z+.33,.29,.18,.248,steel);
  d.box(x-.21,1.213,z+.461,.162,.019,.010,ink);
  d.box(x-.21,1.204,z+.473,.133,.011,.064,cream);
  block(x,z,4.51,1.35);
  d.shadow(x,z,5.1,1.95);
  d.finishBox('fabric',x,.022,z+2.08,3.84,.021,1.37,'#754b4a');
  d.box(x,3.3,z+.032,5.01,.472,.096,burgundy);
  d.print(x,3.30,z+.084,4.72,.41,0,'wideLabel','票务服务','TICKET DESK','1 号厅《明珠夜色》体验场','#514246');
  for(const side of [-1,1]){
    d.round(x+side*2.15,4.37,z,.035,1.76,.035,steel);
    d.finishBox('lamp',x+side*1.14,3.039,z+.065,1.76,.024,.048,'#ffdb9c');
  }
}

function checkIn(d,T,block){
  const z=admission.z;
  for(const side of [-1,1]){
    const x=side*2.55;
    d.finishBox('steel',x,.056,z,.39,.108,.45,brass);
    d.finishBox('powderCoat',x,.54,z,.242,.961,.264,burgundy);
    d.box(x,.997,z,.29,.128,.29,ink);
    d.finishBox('steel',x,2.07,z,.043,2.06,.043,brass);
    block(x,z,.39,.45);
  }
  d.box(0,3.25,z,5.80,.74,.142,burgundy);
  d.print(0,3.25,z+.078,5.55,.65,0,'wideLabel','1 号厅 · 检票入口','AUDITORIUM ONE','票务在左侧  /  屋顶露台在身后','#60464e');
  d.print(0,3.25,z-.078,5.55,.65,Math.PI,'wideLabel','出口 · 返回影厅大厅','LOBBY','观光电梯在前方','#60464e');
  d.finishBox('lamp',0,2.862,z,5.22,.024,.113,'#e6c18b');
  d.finishBox('fabric',0,.023,z+.03,4.48,.022,2.30,'#784c55');
  for(const x of [-1.85,1.85])d.box(x,.041,z+.46,.063,.013,1.78,'#c8a875');
  const scanner=new T.Mesh(new T.BoxGeometry(.162,.034,.043),new T.MeshBasicMaterial({color:'#d8ad65'}));
  scanner.name='影城 · 检票灯';scanner.position.set(2.55,1.037,z+.153);d.root.add(scanner);
  return scanner;
}

const ticketRoute=[[0,-8.6,-17.6],[4,-5.84,-20.84,Math.PI,'取票'],[11,-5.84,-20.84],
  [14,-2.70,-20.84],[17,-2.46,-24.6],[21,.61,-27.3,Math.PI,'等候检票'],[24,.61,-27.3,Math.PI,'出示电影票'],[28,.61,-27.3],
  [34,.57,-34.15],[39,.57,-39.14,Math.PI,'寻找坐席'],[45,.57,-39.14],
  [53,-.73,-33.9],[62,-.70,-26.5],[67,-2.70,-20.84],[73,-8.6,-17.6]];
const snacksRoute=[[0,7.60,-14.94],[5,8.44,-19.96],[9,14.62,-20.70,Math.PI,'取爆米花'],[17,14.62,-20.70],
  [22,8.53,-19.60],[28,7.60,-14.94],[33,7.60,-14.94]];

export function cinemaService(d,hall,ctx,block,levelAt){
  serviceDesk(d,block);
  const scan=checkIn(d,ctx.T,block);
  const people=[
    ['从取票到入厅的观众',2,ticketRoute,13],['购买爆米花的顾客',0,snacksRoute,6],
  ].map(([name,style,route,offset])=>{
    const who=actor(ctx,d.root,style);who.group.name='影城 · '+name;return {who,route,offset};
  });
  const attendants=[
    ['票务员',1,-5.98,-23.44,.02,'出票'],['引座员',2,3.10,-27.68,-1.08,'检票引导'],
    ['卖品吧店员',3,14.96,-24.12,0,'备餐'],
  ].map(([name,style,x,z,yaw,activity])=>{
    const who=actor(ctx,d.root,style,false,'staff');who.group.name='影城 · '+name;
    return {who,x,z,yaw,activity};
  });
  const seats=[[-14.22,-17.18,0,.52,0],[-12.51,-11.20,0,.52,1],[-3.40,-34.955,Math.PI,.57,3],
    [4.52,-37.805,Math.PI,.57,0],[-6.76,-43.505,Math.PI,.57,2],[5.64,-46.355,Math.PI,.57,1],
    [-2.28,-49.205,Math.PI,.57,0],[7.88,-49.205,Math.PI,.57,2],[-4.52,-52.055,Math.PI,.57,1],
  ].map(([x,z,yaw,height,style],i)=>{
    const who=actor(ctx,i<2?d.root:hall,style);
    who.group.name=i<2?'影城 · 等候开场':'影城 · 观众坐席';
    return {who,x,z,yaw,y:levelAt(z)+height-.878*who.stride};
  });
  let ticket=false,checked=false,seated=false,scanUntil=-1;
  function target(x,z){
    if(seated)return {label:'起身离座',action:'stand'};
    if(within(x,z,ticketDesk,1.76)&&z>ticketDesk.z+.93)return {label:ticket?'查看体验票':'领取观影票',action:'ticket'};
    if(within(x,z,admission,1.48)&&!checked)return {label:ticket?'检票入场':'查看入场指引',action:'check'};
    if(within(x,z,aisleSeat,.87))return {label:'坐下观影',action:'sit'};
  }
  return {
    get seated(){return seated;},
    view:[2.28,levelAt(aisleSeat.z)+1.16,aisleSeat.z-.15],
    prompt(x,z){return target(x,z)?.label;},
    use(x,z,time,toast,chime){
      const hit=target(x,z);
      if(!hit)return false;
      switch(hit.action){
        case 'ticket':
          if(!ticket)chime?.();
          ticket=true;toast('1 号厅体验票','《明珠夜色》城市短片。取票后向前走到检票口。');break;
        case 'check':
          if(ticket){
            checked=true;scanUntil=time+2.1;chime?.();
            toast('检票通过','沿中间过道下台阶，可在右侧空位坐下观影。');
          }else toast('1 号厅','左侧票务台可领取免费体验票。');
          break;
        case 'sit':seated=true;break;
        case 'stand':seated=false;break;
      }
      return hit.action;
    },
    reset(){ticket=checked=seated=false;scanUntil=-1;},
    update(camera,time){
      let readingTicket=time<scanUntil;
      const nearby=(x,z)=>Math.hypot(camera.position.x-x,camera.position.z-z)<29;
      for(const {who,route,offset} of people){
        const {x,z,yaw,moving,activity}=visitAt(route,(time+offset)%route.at(-1)[0]);
        who.group.visible=nearby(x,z);
        readingTicket||=activity==='出示电影票';
        if(!who.group.visible)continue;
        walk(who,time,x,levelAt(z)+.014,z,yaw,moving?.77:0);
        who.group.userData.activity=activity??'步行';
        if(activity){who.rig.head.rotation.x=.19;who.rig.forearmR.rotation.x=-.88-.29*Math.sin(time*2.2);}
      }
      for(const {who,x,z,yaw,activity} of attendants){
        who.group.visible=nearby(x,z);
        if(!who.group.visible)continue;
        walk(who,time,x,.015,z,yaw,0);who.group.userData.activity=activity;
        who.rig.head.rotation.y=.21*Math.sin(time*1.4);
        who.rig.forearmR.rotation.x=activity==='检票引导'&&!readingTicket?-.37:-.93-.25*Math.sin(time*2.45);
      }
      for(const {who,x,z,yaw,y} of seats){
        who.group.visible=nearby(x,z);
        if(!who.group.visible)continue;
        seatActor(who,time,x,z,yaw,y);who.rig.head.rotation.x=.045+.065*Math.sin(time*.8+x);
      }
      scan.userData.open=readingTicket;
      scan.material.color.setHex(readingTicket?0x8ee0b9:0xd8ad65);
    },
  };
}
