import {actor,seatActor} from '../gameplay/daily-life.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';

const seatsZ=[-3.43,-2.34,-1.24,-.15,.94];
const throughSeats=[[-.76,-2.34],[.76,-.15],[-.76,.94]];
const used=(x,z)=>throughSeats.some(([px,pz])=>px===x&&pz===z)||(x>0&&z===-1.24);
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

export function busCabin(T,materials,root,makePerson,name,scale,start,driverCab=false){
  const k=landmarkKit(T,materials,root,()=>0);
  const floor='#5f706a',gold='#cdb57e';
  k.box(0,.971,.05,.85,.036,6.98,floor);
  for(let i=0;i<23;i++){
    const z=-3.37+i*.303;
    k.box(0,.994,z,.84,.012,.017,i%4?'#71827a':'#87908a');
  }
  for(const z of [2.65,-3.06]){
    k.box(-.80,.976,z,.67,.05,.82,'#777b6e');
    for(const edge of [-1,1])k.box(-.83,1.005,z+edge*.361,.65,.023,.06,gold);
  }
  for(const x of [-.87,.87])for(const z of [-1.62,-.37,1.72]){
    k.rod(x,1.03,z,x,2.75,z,.036,'#c5af77');
    k.rod(x,1.25,z-.064,x,1.82,z-.064,.042,'#d6bb86');
  }
  for(const side of [-1,1]){
    k.rod(side*.60,2.66,-3.92,side*.60,2.66,2.76,.039,'#d3b77a');
    for(const z of [-2.17,-.91,.37,1.47]){
      k.rod(side*.60,2.67,z,side*.60,2.48,z,.030,'#c4a36e');
      k.box(side*.60,2.43,z,.134,.075,.037,'#dbc38e');
    }
    k.box(side*.56,2.764,-.50,.125,.043,5.92,'#efead1');
  }
  const displayY=driverCab?2.66:2.52,displayZ=driverCab?2.86:3.68,displayH=driverCab?.215:.365;
  k.box(.17,displayY,displayZ,1.67,displayH,.126,'#34474b');
  const repaint=k.face(.17,displayY,displayZ-.070,1.57,displayH-.068,(g,w,h)=>g.fillRect(0,0,w,h),Math.PI,true,512);
  k.box(-.96,1.61,2.19,.295,.395,.164,'#4e6866');
  k.face(-.96,1.66,2.101,.254,.143,(g,w,h)=>{
    g.fillStyle='#234a3c';g.fillRect(0,0,w,h);g.fillStyle='#dce6bd';g.textAlign='center';
    g.font='bold '+Math.round(h*.34)+'px sans-serif';g.fillText('乘车码',w/2,h*.68,w*.86);
  },Math.PI,true,128);
  for(const x of [-.87,.87])k.box(x,1.27,-.80,.08,.05,.34,'#ba735b');
  k.finish();

  const riders=throughSeats.map(([x,z],i)=>{
    const person=actor({seated:makePerson},root,i+1);person.group.name=name+' · 车内乘客';
    return {person,x,z};
  });
  const choices=seatsZ.flatMap(z=>[-.76,.76].flatMap(x=>used(x,z)?[]:[{x,z}]));
  const p={x:-.14,z:start??2.18,seat:null};
  let eye=2.46,last='';

  function nearby(){
    let nearest=null,range=.81;
    for(const seat of choices){
      const d=Math.hypot((seat.x-p.x)*.50,seat.z-p.z);
      if(d<range){range=d;nearest=seat;}
    }
    return nearest;
  }
  function leaveSeat(){
    p.x=Math.sign(p.seat.x)*.22;p.z=p.seat.z;p.seat=null;
  }
  function sit(){
    if(p.seat){leaveSeat();return true;}
    const seat=nearby();if(!seat)return false;
    p.seat=seat;p.x=seat.x;p.z=seat.z;
    return true;
  }
  function walkCabin(keys,offset,dt){
    const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
    const s=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    if(p.seat&&(f||s))leaveSeat();
    if(!p.seat&&(f||s)){
      const stride=dt*1.77/Math.max(1,Math.hypot(f,s));
      p.x=clamp(p.x+(Math.sin(offset)*f-Math.cos(offset)*s)*stride,-.33,.33);
      p.z=clamp(p.z+(Math.cos(offset)*f+Math.sin(offset)*s)*stride,-3.70,2.91);
    }
    eye+=((p.seat?1.84:2.46)-eye)*(1-Math.exp(-dt*11));
  }
  function reset(hitch=false){
    p.x=-.14;p.z=hitch?.70:(start??2.18);p.seat=null;eye=hitch?1.91:2.46;
  }
  function update(t,stops,stop,next,ambientRiders=true){
    if(!root.visible)return;
    const message=(stop>=0?'已到 ':'下一站 ')+stops[stop>=0?stop:next].name;
    if(last!==message){
      last=message;repaint((g,w,h)=>{
        g.fillStyle='#293639';g.fillRect(0,0,w,h);g.fillStyle='#ffd68c';
        g.font='bold '+Math.round(h*.56)+'px sans-serif';g.textAlign='center';g.textBaseline='middle';
        g.fillText(message,w/2,h*.51,w*.92);
      });
    }
    for(const {person,x,z} of riders){
      person.group.visible=ambientRiders;
      if(ambientRiders)seatActor(person,t,x,z,0,1.143-person.rig.thighL.position.y);
    }
  }
  function view(camera,offset,pitch,bus){
    const c=Math.cos(bus.heading),n=Math.sin(bus.heading);
    const x=bus.x+(p.x*c+p.z*n)*scale,z=bus.z+(-p.x*n+p.z*c)*scale,y=bus.y+.09+eye*scale;
    const yaw=bus.heading+offset;
    camera.position.set(x,y,z);
    camera.lookAt(x+9*Math.sin(yaw),y+Math.tan(pitch)*9,z+9*Math.cos(yaw));
  }
  return {reset,walkCabin,sit,view,update,get seated(){return !!p.seat;},get canSit(){return !!nearby();},
    get position(){return [p.x,p.z,eye];}};
}
