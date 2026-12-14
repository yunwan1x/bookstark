import {landmarkKit,printBoard,printMarquee} from './landmark-kit.js';
import {interiorFinish,interiorLight} from './interior-finishes.js';
import {arenaAudience,arenaEntry,arenaExitAt,arenaStands,standsFloor,standSeat} from './arena-stands.js';
import {basketball,basketballDrill} from './basketball-activity.js';
import {matchFrame} from './neighborhood-scenes.js';

export function arenaPortal(k,{T,root,materials,enterArena}){
  const frame='#52645f';
  const rubber=interiorFinish(T,'rubberDeck'),metal=interiorFinish(T,'powderCoat');
  for(const x of [-2.03,2.03]){
    k.box(x,1.37,0,.19,2.70,.28,frame);k.solid(x,0,.105,.16,2.72);
    k.box(x*.83,1.20,-.39,.51,2.32,.12,'#819a98');
    k.box(x*.83,.94,-.31,.53,.055,.036,'#d7c99a');
  }
  k.box(0,2.57,0,4.26,.43,.31,frame);k.box(0,2.33,.05,4.22,.06,.43,'#a8ac9f');
  k.face(0,2.58,.167,4.04,.36,printMarquee({tag:'合肥奥体',title:'体育馆 · 观众入口',sub:'看台 A / B',color:'#35515a'},11.22),0,true);
  k.finishBox(interiorLight(T),0,2.299,.075,3.86,.044,.055,'#fae4bb');
  k.finishBox(rubber,0,.153,1.33,3.16,.041,2.19,'#788c88');
  for(const x of [-1.43,1.43])k.finishBox(metal,x,.18,1.41,.051,.020,2.14,'#c8b779');
  k.finishBox(metal,2.16,1.35,.96,.08,2.66,.081,frame);
  k.box(2.16,1.77,.95,.62,.92,.086,'#477176');
  k.face(2.16,1.77,1.002,.56,.85,printBoard({tag:'观众通道',title:'入口',sub:'看台 · 球场',color:'#3c6567'}),0,true,256);
  for(const x of [-1.74,1.74]){k.cyl(x,.67,.85,.13,1.08,.13,'#7d8d85');k.cyl(x,1.05,.85,.14,.07,.14,'#d4ca94');}
  const glass=new T.MeshPhysicalMaterial({color:'#91b9b5',transparent:true,opacity:.39,roughness:.18,depthWrite:false,side:T.DoubleSide});
  const rim=new T.MeshStandardMaterial({color:'#727e76',roughness:.63});
  const slides=[-1,1].map(side=>{
    const leaf=new T.Group();root.add(leaf);
    function part(mat,x,y,z,w,h,d){const m=new T.Mesh(materials.unit,mat);m.position.set(x,y,z);m.scale.set(w,h,d);leaf.add(m);}
    part(glass,0,1.14,0,1.39,2.19,.044);
    for(const x of [-.69,.69])part(rim,x,1.15,0,.046,2.22,.063);
    for(const y of [.11,.91,2.22])part(rim,0,y,0,1.4,.055,.063);
    leaf.position.set(side*.71,0,-.22);return leaf;
  });
  let open=0;
  return {near:(x,z)=>Math.abs(x)<1.72&&z>-.65&&z<2.9,label:()=>'进入体育馆',use:enterArena,
    update(time,dt,near,weather,x,z){const target=Math.abs(x)<2.05&&z>-.88&&z<4.5?1:0;
      open+=Math.max(-dt*1.8,Math.min(dt*1.8,target-open));slides.forEach((leaf,i)=>leaf.position.x=(i?1:-1)*(.71+1.21*open));}};
}
function courtTexture(T){
  const c=document.createElement('canvas');c.width=1024;c.height=1792;const g=c.getContext('2d');
  for(let i=0;i<56;i++){const x=i*19;for(let j=-1;j<22;j++){const y=j*100+(i*37)%99,n=(i*73+(j+2)*29)%26;
    g.fillStyle='rgb('+(187+n)+','+(145+n)+','+(95+n)+')';g.fillRect(x,y,19,100);g.fillStyle='#83633d46';g.fillRect(x,y,1,100);g.fillRect(x,y,19,1);
    for(let f=0;f<7;f++){
      const xx=x+2+(f*7+j*i+1700)%15,yy=y+(i*11+f*9)%33;
      g.strokeStyle=f%2?'#92634125':'#f4cf9e34';g.lineWidth=.6+(f%3)*.21;
      g.beginPath();g.moveTo(xx,yy);g.quadraticCurveTo(xx+.96*Math.sin(f+i),yy+27,xx+.44*Math.cos(i),yy+63);g.stroke();
    }
  }}
  g.save();g.translate(512,896);g.scale(50,50);
  g.strokeStyle='#fff3d4';g.lineWidth=.054;g.strokeRect(-7.5,-14,15,28);
  const arc=(x,z,r,a,b)=>{g.beginPath();g.arc(x,z,r,a,b);g.stroke();};
  g.beginPath();g.moveTo(-7.5,0);g.lineTo(7.5,0);g.stroke();arc(0,0,1.80,0,Math.PI*2);
  for(const end of [-1,1]){g.save();g.scale(1,end);g.fillStyle='#407271';g.fillRect(-2.45,8.2,4.90,5.80);g.strokeRect(-2.45,8.2,4.90,5.80);
    arc(0,8.20,1.80,0,Math.PI*2);arc(0,12.43,1.25,Math.PI,Math.PI*2);
    const a=Math.asin((12.43-11.55)/6.75);
    arc(0,12.43,6.75,Math.PI+a,2*Math.PI-a);
    for(const s of [-1,1]){g.beginPath();g.moveTo(s*6.69,11.55);g.lineTo(s*6.69,14);g.stroke();}g.restore();}
  g.fillStyle='#594d39';g.textAlign='center';g.font='.38px sans-serif';g.fillText('合 肥　·　奥 体',0,.14);g.restore();
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export function olympicHall(T,materials,makePerson,audio,media){
  const scene=new T.Scene();scene.background=new T.Color('#3f4c50');const camera=new T.PerspectiveCamera(65,1,.07,100);
  scene.add(new T.HemisphereLight(0xfff1dc,0xb3a592,1.72));const light=new T.DirectionalLight(0xffe8ce,2);light.position.set(-8,17,5);scene.add(light);
  const root=new T.Group();scene.add(root);const k=landmarkKit(T,materials,root,()=>0);
  const metal='#657679',cream='#d0c5ae',dark='#49595c';
  k.box(0,-.18,0,36,.32,46,'#8b9086');
  const floor=new T.Mesh(materials.panel,new T.MeshStandardMaterial({map:courtTexture(T),roughness:.43,metalness:.05}));
  floor.rotation.x=-Math.PI/2;floor.scale.set(20.48,35.84,1);floor.position.y=.014;root.add(floor);
  for(const side of [-1,1]){
    k.box(side*17.9,5.8,0,.27,12,46,cream);k.box(0,5.8,side*22.9,36,12,.27,cream);
    for(let row=0;row<4;row++){const z=side*(18.2+row*.9),y=.24+row*.61;
      k.box(0,y*.5-.05,z,23,y+.08,.91,'#a39f95');
      for(let i=-12;i<=12;i++){if(Math.abs(i)<2||i%7===0)continue;
        k.box(i*.84,y+.24,z,.56,.13,.48,'#637f80');k.box(i*.84,y+.50,z+side*.22,.56,.45,.09,'#76908c');}}
    for(let j=-2;j<=2;j++){const z=j*8.5;k.box(side*17.43,7.6,z,.19,2.27,6.48,'#9caeb0');
      for(let q=-2;q<=2;q++)k.box(side*17.27,7.63,z+q*1.25,.14,2.45,.062,metal);}
  }
  arenaStands(T,k);
  // Acoustic slats, exit portals and clerestory glazing give each end a human scale.
  for(const side of [-1,1]){
    k.box(0,12.91,side*22.86,35.9,2.10,.16,'#85969a');
    k.box(side*17.9,12.91,0,.16,2.10,45.8,'#85969a');
    for(let j=-13;j<=13;j++){
      const x=j*1.24;k.box(x,12.93,side*22.70,.063,2.18,.10,metal);
      k.box(side*17.70,12.93,j*1.63,.10,2.18,.068,metal);
    }
    for(let j=-1;j<=1;j++){
      const x=j*8.9,z=side*22.55;
      k.box(x,6.72,z,6.1,2.87,.10,'#a58a69');
      for(let n=-12;n<=12;n++)k.box(x+n*.234,6.72,z-side*.072,.087,2.78,.052,'#c4a681');
    }
    for(const cx of [-13.48,13.48]){
      const z=side*19.75;k.box(cx,1.61,z,2.80,3.12,.16,'#405958');
      for(const dx of [-.65,.65]){
        k.box(cx+dx,1.52,z-side*.12,1.23,2.77,.095,'#758d86');
        k.box(cx+dx,1.82,z-side*.184,.75,.72,.05,'#adb9ab');
        k.box(cx+dx,1.03,z-side*.184,.98,.055,.065,'#c5bfaf');
      }
      k.face(cx,3.18,z-side*.17,1.39,.34,printBoard({tag:'EXIT',title:'安全出口',color:'#3e6958'}),side>0?Math.PI:0,true);
    }
  }
  for(const side of [-1,1]){
    const x=side*17.48,z=1.2;
    k.box(x,5.45,z,.13,1.82,9.65,'#49676c');
    k.face(x-side*.085,5.45,z,9.43,1.65,printMarquee({tag:'合肥奥体',title:'篮球训练馆',sub:'观众看台',color:'#405f64',accent:'#eac38b'},5.72),-side*Math.PI/2,true);
  }
  for(let j=-4;j<=4;j++){const z=j*4.85;
    for(const side of [-1,1]){k.rod(side*17.75,9.87,z,0,13.7,z,.17,metal);k.rod(side*17.75,9.0,z,0,12.58,z,.12,metal);
      for(let n=0;n<6;n++)k.rod(side*n*2.93,12.58-n*.59,z,side*(n+1)*2.93,13.70-(n+1)*.63,z,.073,metal);
      k.box(side*9,11.10,z,4.10,.115,.34,'#798881');
      k.finishBox(interiorLight(T),side*9,11.035,z,3.94,.035,.23,'#f8eed4');}}
  k.box(0,14.01,0,35.96,.20,45.9,'#aba398');
  for(const sign of [-1,1]){
    for(const [i,x] of [-8.2,0,8.2].entries()){
      const z=sign*21.51;k.box(x,4.68,z,7.76,1.57,.15,'#475356');
      media.indoor(root,x,4.68,z-sign*.090,sign>0?Math.PI:0,7.65,1.45,[12,25,13][i],.92,[26,14,24][i]);
    }
  }
  const rimZ=12.43;
  const glass=new T.MeshPhysicalMaterial({color:0xc5d7d8,transparent:true,opacity:.31,depthWrite:false,roughness:.16,side:T.DoubleSide});
  const hoopMaterial=new T.MeshStandardMaterial({color:0xc56136,roughness:.64});
  for(const side of [-1,1]){
    const z=side*rimZ,back=z+side*.40;
    k.cyl(0,.025,side*15.07,1.81,.013,1.55,'#8e7960');
    k.box(0,.39,side*15.03,1.24,.76,1.23,dark);k.rod(0,.7,side*15.03,0,3.59,back,.16,metal);
    const pane=new T.Mesh(materials.panel,glass);pane.scale.set(1.80,1.05,1);pane.position.set(0,3.49,back);root.add(pane);
    for(const dx of [-.89,.89])k.box(dx,3.49,back,.057,1.10,.069,metal);
    for(const y of [2.96,4.02])k.box(0,y,back,1.81,.056,.069,metal);
    for(const dx of [-.292,.292])k.box(dx,3.30,back-side*.025,.036,.44,.014,'#f5ecd7');
    k.box(0,3.51,back-side*.025,.61,.034,.014,'#f5ecd7');k.box(0,3.085,back-side*.025,.61,.034,.014,'#f5ecd7');
    const rim=new T.Mesh(new T.TorusGeometry(.238,.020,7,28),hoopMaterial);rim.rotation.x=Math.PI/2;rim.position.set(0,3.05,z);root.add(rim);
    for(let kx=0;kx<12;kx++){const a=kx*Math.PI/6;
      for(const skew of [-.41,.41])k.rod(.23*Math.cos(a),3.04,z+.23*Math.sin(a),.134*Math.cos(a+skew),2.72,z+.134*Math.sin(a+skew),.009,'#e1decd');}
  }
  k.box(0,7.93,-20.85,7.0,2.57,.25,dark);
  const digital=k.face(0,7.93,-20.70,6.82,2.41,()=>{},0,true);
  const board=(n,m)=>{digital((g,w,h)=>{g.fillStyle='#192b31';g.fillRect(0,0,w,h);g.textAlign='center';
    g.fillStyle='#c1cbbd';g.font='bold '+Math.round(h*.15)+'px sans-serif';g.fillText('奥体中心　｜　投篮训练',w/2,h*.24);
    g.fillStyle='#efc47e';g.font='bold '+Math.round(h*.48)+'px monospace';g.fillText(String(n).padStart(2,'0')+'  /  '+String(m).padStart(2,'0'),w/2,h*.76);
    g.fillStyle='#bbcac3';g.font=Math.round(h*.12)+'px sans-serif';g.fillText('得分　　　　　　　出手',w/2,h*.94);});};
  // A ball cart and sideline scorer's table leave the playable baseline clear.
  k.box(-9.3,.78,-3.3,.69,.10,3.15,'#876e53');
  for(const z of [-4.59,-2.0])k.box(-9.3,.37,z,.11,.74,.11,metal);
  for(const z of [-4.1,-3.1]){k.box(-9.35,1.01,z,.12,.36,.48,'#354449');}
  for(const x of [8.90,9.50])for(const z of [4,5.44])k.cyl(x,.62,z,.048,1.04,.048,metal);
  for(const x of [8.90,9.50])for(const y of [.27,.82])k.box(x,y,4.72,.045,.043,1.46,metal);
  for(let i=0;i<5;i++)k.ball(9.16,.49,4.10+i*.25,.25,.25,.25,'#b97342');
  k.finish();
  const ctx={T,materials,seated:makePerson,audio,floor:()=>.024};
  const crowd=arenaAudience(ctx,root);
  const north=new T.Group();north.rotation.y=Math.PI;root.add(north);
  const drill=basketballDrill(ctx,north,{name:'室内篮球训练',hoop:rimZ,runout:8.4});
  const ball=basketball(T,root);
  let x,z,y,yaw,pitch,points,attempts,flight,seated,lastCheer;
  function reset(){
    ({x,z,yaw}=arenaEntry);y=0;pitch=.076;points=attempts=0;flight=null;seated=null;lastCheer=-20;
    ball.visible=false;board(0,0);
  }
  const onCourt=()=>y<.15&&Math.abs(x)<7.7&&Math.abs(z)<15.05;
  const atExit=()=>y<.15&&arenaExitAt(x,z);
  function nearbySeat(){
    const seat=standSeat(x,z,y);
    return seat&&!crowd.occupied(seat)?seat:null;
  }
  function use(toast){
    if(seated){({x,z,y}=seated.landing);seated=null;pitch=.025;return true;}
    if(atExit())return false;
    const seat=nearbySeat();
    if(seat){
      seated={...seat,landing:{x,z,y}};
      ({x,z,y,yaw}=seat);pitch=-.145;return true;
    }
    if(!onCourt())return true;
    if(flight)return true;
    const gz=z<0?-rimZ:rimZ,range=Math.max(.35,Math.hypot(x,z-gz)),duration=.88+Math.min(.69,range*.051);
    flight={x,z,y:1.57,dx:Math.sin(yaw)*range/duration,dz:Math.cos(yaw)*range/duration,dy:(3.05-1.57)/duration+4.905*duration,t:0,hit:false,checked:false,gz};
    attempts++;board(points,attempts);ball.position.set(x,1.57,z);ball.visible=true;return true;
  }
  function walkable(nx,nz){
    const height=standsFloor(nx,nz);
    if(height===null||Math.abs(height-y)>.266)return false;
    if(height<.15&&((Math.abs(nx)<.98&&Math.abs(Math.abs(nz)-15.03)<.98)||
      (nx< -8.65&&nx> -10.04&&nz> -5.2&&nz< -1.35)||(nx>8.5&&nx<9.78&&nz>3.55&&nz<5.91)))return false;
    return height;
  }
  function walkInside(dx,dz){
    const slices=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
    for(let i=0;i<slices;i++){
      const nx=x+dx/slices,nz=z+dz/slices,h=walkable(nx,nz);
      if(h!==false){x=nx;z=nz;y=h;continue;}
      const across=walkable(nx,z),along=walkable(x,nz);
      if(across!==false){x=nx;y=across;}
      else if(along!==false){z=nz;y=along;}
    }
  }
  function frame(renderer,aspect,keys,dt,time,toast){
    const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    yaw-=dt*1.72*(Number(keys.has('KeyE')||keys.has('ArrowRight'))-Number(keys.has('KeyQ')||keys.has('ArrowLeft')));
    const stride=dt*(keys.has('ShiftLeft')?4.7:2.9)/Math.max(1,Math.hypot(forward,side));
    if(!seated&&(forward||side))walkInside(stride*(Math.sin(yaw)*forward-Math.cos(yaw)*side),stride*(Math.cos(yaw)*forward+Math.sin(yaw)*side));
    if(flight){const f=flight,old=ball.position.clone();f.t+=dt;
      ball.position.set(f.x+f.dx*f.t,f.y+f.dy*f.t-4.905*f.t*f.t,f.z+f.dz*f.t);ball.rotation.x+=dt*5.4;
      if(!f.checked&&old.y>=3.05&&ball.position.y<3.05){f.checked=true;const t=(old.y-3.05)/(old.y-ball.position.y);
        f.hit=Math.hypot(old.x+(ball.position.x-old.x)*t,old.z+(ball.position.z-old.z)*t-f.gz)<.18;
        if(f.hit){points+=2;board(points,attempts);audio.playCheckpoint();toast('命中　+2','训练得分 '+points+'　／　出手 '+attempts);}}
      if(ball.position.y<=.12||f.t>5){if(!f.hit)toast('未命中','面朝篮圈，再试一次。');flight=null;ball.visible=false;}}
    const match=matchFrame()==='play';crowd.update(time);
    if(match&&time-lastCheer>10){audio.cheer(.85);lastCheer=time;}
    drill.update(time,true,z<2);
    const eye=y+(seated?1.35:1.65);
    camera.userData.eyeHeight=eye-y;camera.userData.seated=!!seated;
    camera.position.set(x,eye,z);camera.lookAt(x+Math.sin(yaw)*12,eye+Math.tan(pitch)*12,z+Math.cos(yaw)*12);
    if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}renderer.render(scene,camera);
  }
  function drawMap(ctx){
    ctx.fillStyle='#284542';ctx.fillRect(0,0,196,196);ctx.strokeStyle='#e0d2aa';ctx.strokeRect(58,25,80,146);ctx.strokeRect(58,97,80,1);
    ctx.fillStyle='#58818a';for(const side of [-1,1])ctx.fillRect(98+side*67-12,25,24,146);
    ctx.fillStyle='#bed7bc';ctx.fillRect(44,147,8,7);
    ctx.fillStyle='#ffdd85';ctx.beginPath();ctx.arc(98+5*x,98+5*z,3,0,Math.PI*2);ctx.fill();
  }
  reset();return {reset,frame,use,drawMap,
    get prompt(){return seated?'起身':atExit()?'返回连桥':nearbySeat()?'在看台就座':onCourt()?(flight?'球在空中':'投篮'):'';},
    get position(){return [x,z,yaw];},
    get detail(){return seated?seated.section+' 看台 · '+seated.row+' 排 '+seated.number+' 座':'东、西两侧的黄边楼梯通往看台。连桥出口在球场西南侧。';},
    get score(){return {points,attempts,ball:!!flight,x,z,y,yaw,seated:!!seated};},
    orbit(dx,dy,center){yaw-=dx*.005;pitch=center?0:Math.min(1.48353,Math.max(-1.48353,pitch-dy*.003));}
  };
}
