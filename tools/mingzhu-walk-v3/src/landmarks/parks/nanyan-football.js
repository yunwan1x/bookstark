import {actor,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';

const key='mingzhu.nanyan.penalties';
const rounds=5,goalHalf=3.66,goalHigh=2.44,ballRadius=.11;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const noise=n=>{const v=Math.sin(n*11.917+2.8)*12378.541;return v-Math.floor(v);};

function makePitch(k,w,l){
  for(let i=0;i<12;i++)k.box(0,.02,(i-5.5)*l/12,w,.06,l/12,i%2?'#4e805d':'#538961');
  const paint='#e5e8cf',bar=-l/2+.55;
  for(const side of [-1,1]){
    const z=bar*-side;
    k.box(side*(w/2-.48),.061,0,.073,.016,l-1.08,paint);
    k.box(0,.062,z,w-.94,.016,.073,paint);
    for(const [d,half] of [[5.5,9.16],[16.5,20.16]]){
      k.box(0,.066,z-side*d,half*2,.016,.077,paint);
      for(const edge of [-1,1])k.box(edge*half,.067,z-side*d*.5,.074,.016,d,paint);
    }
    k.cyl(0,.066,z-side*11,.22,.017,.22,paint);
    for(const end of [-1,1]){
      k.cyl(end*goalHalf,goalHigh/2,z,.104,goalHigh,.104,paint);
      k.rod(end*goalHalf,goalHigh,z,end*goalHalf,.15,z+side*1.75,.051,'#9aaea3');
      k.rod(end*goalHalf,.11,z,end*goalHalf,.11,z+side*1.78,.055,'#9aaea3');
    }
    k.box(0,goalHigh,z,goalHalf*2+.07,.102,.095,paint);
    for(let i=-13;i<=13;i++){
      const x=i*goalHalf/13;
      k.rod(x,goalHigh-.067,z,x,.12,z+side*1.72,.018,'#c8d5c7');
    }
    for(let i=1;i<8;i++){
      const f=i/8,zz=z+side*1.72*f;
      k.box(0,goalHigh*(1-f)+.064,zz,goalHalf*2,.017,.015,'#c8d5c7');
    }
  }
  k.box(0,.071,0,w-1,.014,.077,paint);
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,b=(i+1)*Math.PI/20;
    k.rod(9.15*Math.cos(a),.072,9.15*Math.sin(a),9.15*Math.cos(b),.072,9.15*Math.sin(b),.063,paint);
  }
  for(const u of [-1,1]){
    for(let z=-l/2;z<=l/2;z+=6)k.cyl(u*(w/2+.26),1.55,z,.079,3.0,.079,'#748b82');
    for(const y of [.55,1.6,2.85])k.box(u*(w/2+.26),y,0,.036,.038,l,'#7e9588');
  }
}

export function nanyanFootball(ctx,scene,ground,ring,{toast,audio,aimView}){
  const {T,materials}=ctx,[a,b,,c,d]=ring;
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]),width=Math.hypot(d[0]-a[0],d[1]-a[1]);
  const centre=[(a[0]+c[0])/2,(a[1]+c[1])/2],yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
  const sy=Math.sin(yaw),cy=Math.cos(yaw),heading=wrap(yaw+Math.PI);
  const world=(x,z)=>[centre[0]+x*cy+z*sy,centre[1]-x*sy+z*cy];
  const goal=-length/2+.55,penalty=goal+11,origin=world(0,penalty),stance=world(0,penalty+2.65);
  const root=new T.Group();root.name='李宁体育园 · 绿茵与点球';
  root.position.set(centre[0],ground(...centre)+.105,centre[1]);root.rotation.y=yaw;scene.add(root);
  const kit=landmarkKit(T,materials,root,()=>0);
  makePitch(kit,width,length);
  const boardX=-width/2-1.25,boardZ=penalty+4.8;
  kit.box(boardX,1.43,boardZ,2.86,1.31,.14,'#53675b');
  kit.face(boardX,1.43,boardZ+.079,2.74,1.21,printBoard({tag:'李宁体育园',title:'点球练习',sub:'靠近点球点 · 五次射门',color:'#416459'}),0,false,384);
  for(const x of [boardX-1.21,boardX+1.21])kit.cyl(x,.78,boardZ,.115,1.57,.115,'#5f6f64');
  kit.finish();
  const ball=new T.Group(),skin=new T.MeshStandardMaterial({color:0xf2ebd9,roughness:.61});
  const shell=new T.Mesh(new T.SphereGeometry(ballRadius,20,12),skin);shell.castShadow=true;ball.add(shell);root.add(ball);
  const panels=landmarkKit(T,materials,ball,()=>0);
  for(let i=0;i<14;i++){
    const y=(i+.5)/7-1,a=i*2.399963,side=Math.sqrt(1-y*y);
    panels.ball(ballRadius*side*Math.sin(a),ballRadius*y,ballRadius*side*Math.cos(a),.033,.033,.033,'#343e3b');
  }
  panels.finish();
  const marker=new T.Mesh(new T.TorusGeometry(.31,.019,8,24).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xf3d691,depthWrite:false}));
  marker.position.set(0,.068,penalty);root.add(marker);
  const goalie=actor(ctx,root,3),partner=actor(ctx,root,1);
  const box=document.getElementById('nanyan-kicks'),label=document.getElementById('nanyan-kicks-label');
  const meter=document.getElementById('nanyan-power'),fill=document.getElementById('nanyan-power-fill');
  let state=null,best=0,sign='';
  try{const stored=Number(localStorage.getItem(key));if(Number.isInteger(stored))best=clamp(stored,0,rounds);}catch{}
  const power=t=>{
    const phase=((t-state.since)/1.9)%1;
    return .32+.68*(1-Math.abs(2*phase-1));
  };
  const ready=p=>p.outside&&!p.driving&&!p.cycling&&!p.overview;
  const close=(p,r)=>Math.hypot(p.x-origin[0],p.z-origin[1])<r;
  const canUse=p=>ready(p)&&close(p,state?5.2:3.4);
  function reset(){state=null;box.hidden=true;sign='';}
  function begin(p){
    state={phase:'aim',since:p.t,shots:0,goals:0,message:'拖动视角瞄准 · 绿区射门'};
    aimView(...stance,heading);
  }
  function fire(p){
    const strength=power(p.t),angle=clamp(wrap(p.cameraYaw-heading),-.52,.52);
    const rise=clamp(p.pitch,-.22,.25);
    const speed=13.0+strength*10.4,travel=11/(speed*Math.cos(angle));
    const endY=clamp(.44+rise*8.9+Math.max(0,strength-.77)*5.7,.17,3.7);
    const x=-Math.tan(angle)*11.0,side=noise(state.shots+1.09+Math.floor(state.since))>.5?1:-1;
    const keeper=side*(.57+strength*1.30),reach=.63,reaching=1.62+Math.max(0,strength-.7)*.54;
    const guarded=Math.abs(x-keeper)<reach&&endY<reaching||Math.abs(x)<.50&&endY<1.0;
    const post=Math.abs(Math.abs(x)-goalHalf)<.12&&endY<goalHigh+.1||
      Math.abs(endY-goalHigh)<.13&&Math.abs(x)<goalHalf;
    const result=post?'击中门框':Math.abs(x)>goalHalf-ballRadius||endY>goalHigh-ballRadius?'射偏':
      guarded?'门将扑出':'进球';
    state.shot={x,vy:(endY-.11+4.9*travel*travel)/travel,travel,result,keeper};
    state.phase='flight';state.since=p.t;state.shots++;state.message='射门';
    audio.playBallContact('kick');
  }
  function use(p){
    if(!canUse(p))return false;
    if(!state||state.phase==='end'){begin(p);return true;}
    if(state.phase==='aim')fire(p);
    else if(state.phase==='review'){state.phase='aim';state.since=p.t;state.message='拖动视角瞄准 · 绿区射门';}
    return true;
  }
  function update(p){
    root.visible=(!p.overview&&Math.hypot(p.x-centre[0],p.z-centre[1])<370)||p.overview;
    if(state&&(!ready(p)||!close(p,8)))reset();
    if(!root.visible)return;
    ball.visible=marker.visible=!p.overview;goalie.group.visible=partner.group.visible=!p.overview;
    let keeperX=Math.sin(p.t*1.2)*.30,roll=0;
    let x=0,y=.125,z=penalty,spin=0;
    if(state?.phase==='flight'){
      const shot=state.shot,age=p.t-state.since,progress=clamp(age/shot.travel,0,1);
      const tick=Math.min(age,shot.travel+(shot.result==='进球'?.10:0));
      x=shot.x*tick/shot.travel;z=penalty-11*tick/shot.travel;
      y=Math.max(.124,.11+shot.vy*tick-4.9*tick*tick);spin=tick*19;
      const dive=clamp((progress-.17)/.83,0,1);
      keeperX=shot.keeper*Math.sin(dive*Math.PI*.5);roll=keeperX*.51*dive;
      if(age>=shot.travel&&!shot.audible){
        shot.audible=true;
        audio.playBallContact(shot.result==='击中门框'?'post':'land');
        if(shot.result==='进球')audio.cheer(.50);
      }
      if(age>shot.travel+.55){
        if(shot.result==='进球')state.goals++;
        state.message=shot.result;state.phase=state.shots===rounds?'end':'review';
        if(state.phase==='end'){
          best=Math.max(best,state.goals);
          try{localStorage.setItem(key,String(best));}catch{}
          toast('五球练习完成',state.goals+' / '+rounds+'　最好 '+best+' / '+rounds);
        }
      }
    }
    ball.position.set(x,y,z);ball.rotation.set(spin,0,spin*.33);
    marker.visible=!p.overview&&state?.phase!=='flight';
    if(goalie.group.visible){
      walk(goalie,p.t,keeperX,.054,goal+.72,0,.18);
      goalie.group.rotation.z=roll;
      goalie.rig.armL.rotation.z=-.7-Math.abs(roll)*.49;
      goalie.rig.armR.rotation.z=.7+Math.abs(roll)*.49;
      walk(partner,p.t,8.3,.055,penalty+2.1,-1.30,0);
    }
    box.hidden=!state;
    if(state){
      const text=state.goals+' / '+rounds+'　·　'+state.message;
      if(text!==sign){label.textContent=text;sign=text;}
      meter.hidden=state.phase!=='aim';
      if(!meter.hidden)fill.style.width=Math.round(power(p.t)*100)+'%';
    }
  }
  return {use,reset,update,origin,heading,stance,get state(){return state;},get best(){return best;},
    cancel(){if(!state)return false;reset();return true;},
    prompt(p){if(!canUse(p))return '';return state?.phase==='aim'?'射门':state?.phase==='review'?'下一球':state?.phase==='end'?'再练一组':'';},
    nearby(p){return ready(p)&&close(p,3.4)&&!state?'开始五球点球练习':'';}};
}
