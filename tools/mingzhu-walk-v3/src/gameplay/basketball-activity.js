import {characterReach} from '../characters/characters.js';
import {actor,visitAt,walk} from './daily-life.js';
import {printMarquee} from '../landmarks/landmark-kit.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';

const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.max(0,Math.min(1,t));
const ballMaterials=new WeakMap();

export function basketball(T,root){
  let shared=ballMaterials.get(T);
  if(!shared){
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=96;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#b7753d';ctx.fillRect(0,0,192,96);
    for(let i=0;i<1400;i++){
      const x=(i*73+i*i*3)%192,y=(i*37+i*i)%96;
      ctx.fillStyle=i%2?'#e9aa693a':'#673b252e';ctx.fillRect(x,y,1,1);
    }
    ctx.strokeStyle='#533929';ctx.lineWidth=2.1;
    for(const x of [0,48,96,144,192]){
      ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+28,28,x-28,68,x,96);ctx.stroke();
    }
    ctx.fillStyle='#513727';ctx.fillRect(0,47,192,2);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    shared=[new T.SphereGeometry(.12,16,10),new T.MeshStandardMaterial({map,roughness:.81})];
    ballMaterials.set(T,shared);
  }
  const ball=new T.Mesh(...shared);root.add(ball);return ball;
}

// A closed drill runs through the same dribble, pass, catch and shot on every view of this court.
export function basketballDrill(ctx,parent,{name,hoop,runout=5.5,offset=0}){
  const {T,floor}=ctx,root=new T.Group();root.name=name;parent.add(root);
  const ball=basketball(T,root);ball.name=name+' · 篮球';
  const [left,right]=[1,3].map((style,i)=>{
    const player=actor(ctx,root,style,false,'athlete');
    player.group.name=name+(i?' · 接球队员':' · 运球队员');
    return player;
  });
  const y=(x,z)=>floor(x,z),back=hoop-runout;
  const paths=[
    [[0,-3.05,back],[3.9,-1.94,back+2.24,1.04],[6.1,-1.94,back+2.24],[8.6,-1.25,back+3.36],
     [11.7,-3.05,back],[14,-3.05,back]],
    [[0,2.53,back-.2],[4.58,1.86,back+2.68,-1.48],[5.20,1.86,back+2.68,0],[6.2,1.86,back+2.68,0],
     [8.2,.43,hoop+.31],[9.9,1.42,back+1.07],[12.2,2.53,back-.2,-1.60],[14,2.53,back-.2]],
  ];
  const reach=characterReach(T),target=new T.Vector3();
  const hand=(p,height=.99)=>[p.x+.31*Math.cos(p.yaw)+.37*Math.sin(p.yaw),height,
    p.z-.31*Math.sin(p.yaw)+.37*Math.cos(p.yaw)];
  function fly(a,b,f,lift){return [mix(a[0],b[0],f),mix(a[1],b[1],f)+Math.sin(Math.PI*f)*lift,mix(a[2],b[2],f)];}
  let bounce=-1;
  return {
    root,
    update(time,visible,audible=false){
      root.visible=visible;
      if(!visible)return;
      const t=(time+offset)%14,poses=paths.map(path=>visitAt(path,t));
      [left,right].forEach((person,i)=>{
        const {x,z,yaw,moving}=poses[i];
        walk(person,time,x,y(x,z),z,yaw,moving?.90:0);
      });
      const beginPass=hand(visitAt(paths[0],3.9),1.23),catchPass=hand(visitAt(paths[1],4.58),1.28);
      const release=hand(visitAt(paths[1],6.2),1.76),rim=[0,3.05,hoop];
      const recover=hand(visitAt(paths[1],8.2),.65),sendBack=hand(visitAt(paths[1],12.2),1.03);
      let point,phase;
      if(t<3.9||t>=13.18){
        const dribble=.13+.91*Math.abs(Math.cos(t*Math.PI*2));
        const height=t<3.9?mix(dribble,1.23,clamp((t-3.56)/.34)):mix(1.04,dribble,clamp((t-13.18)/.24));
        point=hand(poses[0],height);
        phase='运球';
      }else if(t<4.58){
        point=fly(beginPass,catchPass,(t-3.9)/.68,.21);phase='传球';
      }else if(t<6.2){
        point=hand(poses[1],mix(1.28,1.76,clamp((t-4.58)/1.62)));phase='接球';
      }else if(t<7.13){
        point=fly(release,rim,(t-6.2)/.93,1.48);phase='投篮';
      }else if(t<8.2){
        const f=(t-7.13)/1.07;
        point=[mix(0,recover[0],f),f<.66?mix(3.05,.13,(f/.66)**1.7):mix(.13,recover[1],(f-.66)/.34),mix(hoop,recover[2],f)];
        phase='捡球';
      }else if(t<12.2){
        const f=clamp((t-8.2)/.42),height=.13+.90*Math.abs(Math.cos((t-12.2)*Math.PI*2.15));
        point=hand(poses[1],mix(.65,height,f));phase='回位';
      }else{
        point=fly(sendBack,hand(visitAt(paths[0],13.18),1.04),(t-12.2)/.98,.28);phase='回传';
      }
      const [x,h,z]=point;
      ball.position.set(x,y(x,z)+h,z);ball.rotation.set(time*3.6,0,time*2.2);
      ball.userData.phase=phase;
      if(t<3.9||t>=13.18||phase==='接球'||phase==='回位'){
        const person=t<3.9||t>=13.18?left:right;
        root.localToWorld(target.copy(ball.position));
        reach(person.rig,'R',target);
      }else if(phase==='投篮'&&t<6.52){
        right.rig.armR.rotation.x=-1.97+(t-6.2)*2.0;
        right.rig.forearmR.rotation.x=-.59;
      }
      const impact=Math.floor((time+offset)/14)*32+Math.round(t*4.3);
      if(audible&&h<.185&&impact!==bounce){ctx.audio?.playBallContact('bounce');bounce=impact;}
    },
  };
}

function parkPractice(k,ctx,{name,hoop,deck,margin,upper}){
  const {T,root,floor}=ctx,colour='#315d77',steel='#6f898c';
  const drill=basketballDrill({...ctx,floor:(x,z)=>floor(x,z)+deck},root,{name,hoop,runout:upper?8:5.7,offset:upper?0:4.6});
  const x=-margin,z=upper?-8.2:-3.75;
  const concrete=interiorFinish(T,'concrete'),rim=interiorFinish(T,'powderCoat');
  k.finishBox(concrete,x,deck-.018,z,1.12,.16,4.3,'#959991');
  k.bench(x,z-1.05,2.2,Math.PI/2);
  const board=printMarquee({title:upper?'高台球场':'地面半场',tag:'OLY PARK',sub:'球场入口 ↑',color:colour},4.1);
  k.finishBox(rim,x,2.21,z+1.30,1.74,.44,.10,steel,-Math.PI/2);
  k.face(x+.056,2.21,z+1.30,1.66,.40,board,Math.PI/2,true,384);
  k.finishBox(rim,x,1.06,z+1.30,.071,2.12,.073,steel);
  for(const dz of [-.49,.49])for(const dx of [-.26,.26])k.rod(x+dx,.12,z+dz,x+dx,.90,z+dz,.047,steel);
  for(const dz of [-.48,.48])k.rod(x-.26,.54,z+dz,x+.26,.54,z+dz,.042,steel);
  for(const dx of [-.26,.26])for(const sy of [.35,.55,.89])k.rod(x+dx,sy,z-.49,x+dx,sy,z+.49,.035,steel);
  for(let i=0;i<3;i++)k.ball(x,.65,z+(i-1)*.26,.24,.24,.24,'#ad683e');
  k.solid(x,z,.33,.56,.89);
  for(const side of [-1,1]){
    const zz=side*(upper?9.82:5.94);
    k.cyl(x,2.95,zz,.115,5.81,.115,steel);
    k.finishBox(rim,x,5.81,zz,.68,.094,.091,steel);
    for(const dx of [-.31,.31]){
      k.box(x+dx,5.77,zz,.24,.103,.29,'#4c6165',0,.28);
      k.finishBox(interiorLight(T),x+dx,5.704,zz,.201,.017,.24,'#fff2ce',0,.28);
    }
  }
  const waiting=actor(ctx,root,0);
  waiting.group.name=name+' · 场边等候';
  const route=[[0,x+1.14,z-1.8],[4,x+1.24,z-3.45,Math.PI/2,'观球'],[14,x+1.24,z-3.45],[18,x+1.14,z-1.8],[24,x+1.14,z-1.8]];
  return {update(time,_dt,near,_weather,_x,_z,driving){
    drill.update(time,near<65,near<16&&!driving);
    waiting.group.visible=near<48;
    if(!waiting.group.visible)return;
    const p=visitAt(route,time%24);
    walk(waiting,time,p.x,floor(p.x,p.z),p.z,p.yaw,p.moving?.66:0);
    if(p.activity)waiting.rig.forearmR.rotation.x=-.72;
  }};
}

export const parkCourtSites=[
  {key:'olyParkRooftopPractice',name:'OLY PARK · 高台练球',x:242.5,z:-1896,yaw:.20028,level:5,
    spawn:[235.8,-1903.5,.56,5],build:(k,ctx)=>parkPractice(k,ctx,{name:'高台篮球场',hoop:12.09,deck:.17,margin:9.34,upper:true})},
  {key:'olyParkHalfCourt',name:'OLY PARK · 地面半场练球',x:237.787,z:-1981.743,yaw:1.911,
    spawn:[229.5,-1992.2,.72],build:(k,ctx)=>parkPractice(k,ctx,{name:'地面篮球半场',hoop:5.84,deck:.18,margin:8.92})},
];
