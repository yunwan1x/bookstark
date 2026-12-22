import {landmarkKit,printBoard} from './landmark-kit.js';
import {actor,walk} from '../gameplay/daily-life.js';
import {trackCentre} from './parks/qingyuan-terrain.js';

const [cx,cz]=trackCentre;
const straight=84.39,half=straight*.5;
const inner=36.5,laneWidth=1.22,radius=inner+.30;
const circuit=2*straight+2*Math.PI*radius;
const wrap=(s,n)=>((s%n)+n)%n;

export function trackPoint(distance,r=radius){
  const arc=Math.PI*r,total=2*straight+2*arc;
  let t=wrap(distance,total),x,z,yaw;
  if(t<straight){
    x=r;z=half-t;yaw=Math.PI;
  }else if((t-=straight)<arc){
    const a=t/r;
    x=r*Math.cos(a);z=-half-r*Math.sin(a);yaw=-Math.PI+a;
  }else if((t-=arc)<straight){
    x=-r;z=-half+t;yaw=0;
  }else{
    const a=(t-straight)/r;
    x=-r*Math.cos(a);z=half+r*Math.sin(a);yaw=a;
  }
  return [cx+x,cz+z,yaw];
}

function meterAt(x,z){
  const u=x-cx,v=z-cz,arc=Math.PI*radius;
  if(v< -half)return {s:straight+Math.atan2(-v-half,u)*radius,width:Math.hypot(u,v+half)};
  if(v>half)return {s:2*straight+arc+Math.atan2(v-half,-u)*radius,width:Math.hypot(u,v-half)};
  return {s:u>0?half-v:straight+arc+half+v,width:Math.abs(u)};
}

function textured(T,colors,grain){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const g=canvas.getContext('2d'),image=g.createImageData(128,128);let seed=6791;
  for(let z=0;z<128;z++)for(let x=0;x<128;x++){
    seed=Math.imul(1664525,seed)+1013904223|0;
    const noise=((seed>>>0)/4294967296-.5)*grain;
    for(let c=0;c<3;c++)image.data[(z*128+x)*4+c]=colors[c]+noise+Math.sin(x*.15+z*.24)*2;
    image.data[(z*128+x)*4+3]=255;
  }
  g.putImageData(image,0,0);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=1000;tex.anisotropy=4;
  return new T.MeshStandardMaterial({map:tex,roughness:.93,side:T.DoubleSide});
}

// Sample both boundaries on identical straights and arcs so the lane markings
// have constant width through bends.
function outline(radius,step){
  const path=[];
  for(let i=0;i<21;i++)path.push([cx+radius,cz+half-straight*i/20]);
  for(let i=1;i<=step;i++){
    const a=Math.PI*i/step;path.push([cx+radius*Math.cos(a),cz-half-radius*Math.sin(a)]);
  }
  for(let i=1;i<=20;i++)path.push([cx-radius,cz-half+straight*i/20]);
  for(let i=1;i<=step;i++){
    const a=Math.PI*i/step;path.push([cx-radius*Math.cos(a),cz+half+radius*Math.sin(a)]);
  }
  return path;
}
function band(T,root,y,lo,hi,material,name){
  const edges=[outline(lo,52),outline(hi,52)],positions=[],uv=[],indices=[];
  for(let i=0;i<edges[0].length;i++)for(let edge=0;edge<2;edge++){
    const [x,z]=edges[edge][i];
    positions.push(x,y,z);uv.push(x*.35,z*.35);
    if(edge===0&&i<edges[0].length-1){const a=i*2;indices.push(a,a+1,a+2,a+2,a+1,a+3);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;mesh.name=name;root.add(mesh);
}

function pitch(T,root,kit,base){
  const grass=textured(T,[72,128,86],48),light=textured(T,[82,137,93],38);
  for(let i=0;i<10;i++){
    const r=new T.Mesh(new T.PlaneGeometry(65.2,10.6).rotateX(-Math.PI/2),i%2?grass:light);
    r.position.set(cx,base+.073,cz-47.7+i*10.6);r.receiveShadow=true;root.add(r);
  }
  const chalk='#e2e5d4';
  for(const x of [cx-32.5,cx+32.5])kit.box(x,base+.091,cz,.083,.016,105.6,chalk);
  for(const z of [cz-52.8,cz,cz+52.8])kit.box(cx,base+.091,z,65,.016,.082,chalk);
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24;kit.box(cx+9.15*Math.sin(a),base+.093,cz+9.15*Math.cos(a),1.24,.013,.087,chalk,-a);
  }
  for(const side of [-1,1]){
    const z=cz+side*52.8,back=z+side*1.90;
    for(const [w,d] of [[40.3,16.25],[18.3,5.5]]){
      kit.box(cx,base+.087,z-side*d,w,.012,.083,chalk);
      for(const u of [-1,1])kit.box(cx+u*w/2,base+.087,z-side*d/2,.083,.012,d,chalk);
    }
    for(const u of [-1,1]){
      const x=cx+u*3.66;
      kit.cyl(x,base+1.23,z,.088,2.44,.088,'#eeeee2');
      kit.rod(x,base+2.42,z,x,base+.48,back,.037,'#c5d2bd');
      kit.rod(x,base+.10,z,x,base+.10,back,.042,'#c5d2bd');
    }
    kit.box(cx,base+2.44,z,7.42,.086,.086,'#eeeee2');
    for(let j=-8;j<=8;j++)kit.rod(cx+j*.45,base+2.38,z,cx+j*.45,base+.13,back,.012,'#d2d9c8');
    for(let j=1;j<6;j++)kit.box(cx,base+.12+j*.36,back-side*j*.31,7.21,.014,.013,'#c6d1bf');
  }
}

// The renovated east courts have a three-point line at both baskets. Keep
// the old basket centres and court footprint; the paint is only visual.
function threePointPaint(kit,x,y,back,side,rimDepth){
  const width=.05;
  const radius=6.75-width*.5; // The 6.75 m dimension is to the outer edge.
  const corner=7.51-.055*.5-.90-width*.5; // Match the existing sideline.
  const swing=Math.asin(corner/radius),pieces=18;
  function stroke(a,u,b,v){
    const dx=b-a,dz=-side*(v-u),len=Math.hypot(dx,dz);
    // A small overlap closes the joins without changing the court boundaries.
    kit.box(x+(a+b)*.5,y+.226,back-side*(u+v)*.5,
      len+.012,.014,width,'#d4e9e1',Math.atan2(-dz,dx));
  }
  const join=rimDepth+Math.sqrt(radius*radius-corner*corner);
  let a=-corner,u=join;
  for(let i=1;i<=pieces;i++){
    const angle=(i/pieces*2-1)*swing;
    const b=radius*Math.sin(angle),v=rimDepth+radius*Math.cos(angle);
    stroke(a,u,b,v);
    a=b;u=v;
  }
  // The overlap starts at the inside edge of the existing 0.048 m endline.
  for(const s of [-1,1])stroke(s*corner,.030,s*corner,join);
}

function courts(kit,y){
  const rimDepth=.97;
  for(let i=0;i<6;i++){
    const x=-3943.93,z=590+i*34.5;
    kit.box(x,y+.09,z,20.4,.14,32.8,i%2?'#295592':'#345d9a');
    kit.box(x,y+.175,z,15.15,.035,28.3,i%2?'#347e7d':'#3a8b82');
    for(const v of [-1,1]){
      const back=z+v*14.02;
      kit.box(x,y+.203,back-v*2.85,4.96,.018,5.71,'#b86f64');
      kit.box(x,y+.229,back,15.16,.015,.048,'#daeee2');
      kit.box(x,y+.225,back-v*5.73,4.96,.014,.052,'#d4e9e1');
      for(const s of [-1,1])kit.box(x+s*2.49,y+.224,back-v*2.86,.050,.013,5.73,'#d4e9e1');
      kit.cyl(x,y+1.67,back+v*.57,.128,3.16,.128,'#6c7f84');
      kit.rod(x,y+3.18,back+v*.57,x,y+3.18,back-v*.65,.095,'#667b82');
      kit.box(x,y+3.42,back-v*.63,1.61,.89,.061,'#bfcdd0');
      kit.box(x,y+3.41,back-v*.69,.53,.41,.028,'#f4f1e6');
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6,b=(j+.5)*Math.PI/6,center=back-v*rimDepth;
        kit.rod(x+.246*Math.cos(a),y+3.045,center+.246*Math.sin(a),x+.246*Math.cos(a+Math.PI/6),y+3.045,center+.246*Math.sin(a+Math.PI/6),.028,'#d18350');
        kit.rod(x+.234*Math.cos(a),y+3.024,center+.234*Math.sin(a),x+.142*Math.cos(b),y+2.73,center+.142*Math.sin(b),.012,'#dfebde');
      }
      threePointPaint(kit,x,y,back,v,rimDepth);
    }
    for(const side of [-1,1])kit.box(x+side*7.51,y+.231,z,.055,.016,28.2,'#d4e9e1');
    kit.box(x,y+.224,z,15,.015,.058,'#d4e9e1');
    for(let j=0;j<18;j++){
      const a=j*Math.PI/9;
      kit.box(x+1.78*Math.sin(a),y+.224,z+1.78*Math.cos(a),.63,.013,.055,'#d4e9e1',-a);
    }
    for(const v of [-1,1])for(const u of [-1,1])kit.cyl(x+u*9.5,y+1.48,z+v*16.32,.10,2.95,.10,'#678082');
    kit.box(x,y+2.93,z-16.32,19.1,.050,.068,'#6d8283');
    kit.box(x,y+.36,z-16.32,19.1,.041,.061,'#6d8283');
  }
}

function stands(kit,base){
  const length=95;
  for(let row=0;row<10;row++){
    const x=cx-48.8-row*.86,y=base+row*.36,z=cz;
    kit.box(x,y+.22,z,.86,.44,length+row*2.0,'#a5a095');
    for(const [j,start] of [-39,-20,0,20,39].entries()){
      kit.box(x,y+.484,z+start,.45,.11,j%4===0?11:15,row%3===0?'#c99a62':'#b08654');
    }
  }
  for(const z of [cz-43,cz-22,cz,cz+22,cz+43]){
    kit.box(cx-58.2,base+4.8,z,.34,9.6,.40,'#6e8585');
    kit.rod(cx-58.1,base+7.8,z,cx-46.4,base+8.4,z,.18,'#708684');
  }
  for(let i=0;i<18;i++){
    const z=cz-49+i*5.76;
    kit.box(cx-52.3,base+9.34,z,13.1,.16,5.85,i%2?'#e0e6df':'#ecece3',0,0,-.08);
    kit.rod(cx-58.61,base+9.89,z,cx-46.23,base+8.80,z,.099,'#a6b6b2');
  }
}

export function stadiumScene(ctx,scene,ground,solid){
  const {T,materials}=ctx,root=new T.Group();root.name='安大磬苑 · 北体育场';scene.add(root);
  const y=ground(cx,cz);
  const kit=landmarkKit(T,materials,root,()=>0);
  const border=textured(T,[61,134,110],38),lanes=textured(T,[174,82,68],47);
  const line=new T.MeshStandardMaterial({color:0xe9d7bc,roughness:.92,side:T.DoubleSide});
  band(T,root,y+.043,32.8,55.8,border,'北体育场 · 绿色安全区');
  band(T,root,y+.056,inner,inner+laneWidth*8,lanes,'北体育场 · 塑胶八道');
  for(let i=0;i<=8;i++)band(T,root,y+.065,inner+laneWidth*i-.032,inner+laneWidth*i+.032,line,'田径分道线');
  pitch(T,root,kit,y);courts(kit,y);stands(kit,y);
  for(const [x,z] of [[cx-58,cz-62],[cx-58,cz+62],[cx+55,cz-64],[cx+55,cz+64]]){
    kit.cyl(x,y+9.7,z,.24,19.4,.24,'#7e8c8c');
    kit.box(x,y+19.4,z,2.03,.24,.15,'#7a8988');
    for(let i=-2;i<=2;i++)kit.box(x+i*.43,y+19.38,z+.113,.39,.38,.21,'#c8d4cb');
  }
  const start=trackPoint(0);
  kit.box(cx+inner+laneWidth*4,y+.071,start[1],laneWidth*8,.014,.15,'#f1e9d5');
  kit.box(cx+49.5,y+.79,start[1]+5.7,2.1,1.57,.31,'#426963');
  kit.face(cx+49.5,y+1.20,start[1]+5.88,1.96,.69,printBoard({tag:'北体育场',title:'400 米计时',sub:'在起跑线按 F'}),0,true,384);
  solid(cx+49.5,start[1]+5.7,1.07,.17,1.6);
  kit.finish();
  const runners=[0,1,2,3].map(i=>actor(ctx,root,i));
  return {start,y,root,runners};
}

const bestKey='mingzhu.qingyuan.400';
const runnerRadius=radius+2*laneWidth,runnerCircuit=2*straight+2*Math.PI*runnerRadius;
const jog=2.18,runPace=4.71,paceChange=1.7;
const fmt=s=>s.toFixed(1)+' 秒';
export function campusRun(ctx,venue,toast,audio){
  const {T}=ctx,{root,y,start,runners}=venue;
  const hud=document.getElementById('campus-timing');
  const marker=new T.Mesh(new T.PlaneGeometry(9.4,1.35).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x75c4a1,transparent:true,opacity:.28,depthWrite:false}));
  marker.visible=false;root.add(marker);
  let active=null,best=0;
  let runnerMeters=47,runnerSpeed=jog,runnerClock,runnerPacing=false;
  try{best=Math.max(0,Number(localStorage.getItem(bestKey))||0);}catch{}
  const gap=p=>Math.hypot(p.x-start[0],p.z-start[1]);
  const outside=p=>p.outside&&!p.driving&&!p.cycling&&!p.overview;
  function reset(message){
    if(active&&message)toast(message);
    active=null;runnerPacing=false;marker.visible=false;hud.hidden=true;
  }
  function use(p){
    if(!outside(p)||gap(p)>3.8)return false;
    if(active){reset('已取消 400 米计时');return true;}
    active={phase:'countdown',countdown:3,elapsed:0,passed:0,previous:0,progress:0,off:0};
    audio.playMissionStart();
    return true;
  }
  function moveRunner(time,dt){
    if(!Number.isFinite(time))return;
    if(runnerClock===undefined){
      runnerClock=time;runnerMeters=time*jog+47;return;
    }
    const elapsed=time-runnerClock;
    if(elapsed<=0)return;
    runnerClock=time;
    // Ordinary frames use the same clock as the other joggers. After a long
    // pause resume one game step instead of trying to cover the missed track.
    const step=elapsed<=1?elapsed:Math.max(0,Math.min(.05,Number.isFinite(dt)?dt:0));
    const target=runnerPacing&&active?.phase==='running'?runPace:jog;
    const change=target-runnerSpeed,duration=Math.abs(change)/paceChange;
    const ramp=Math.min(step,duration),next=ramp<duration?runnerSpeed+Math.sign(change)*paceChange*ramp:target;
    runnerMeters+=(runnerSpeed+next)*.5*ramp+next*(step-ramp);
    runnerSpeed=next;
  }
  function update(p,time,dt){
    const distance=Math.hypot(p.x-cx,p.z-cz),inView=!p.overview&&distance<165;
    root.visible=distance<520||p.overview;
    if(inView||runnerClock!==undefined)moveRunner(time,dt);
    for(const [i,r] of runners.entries()){
      r.group.visible=inView;
      if(!r.group.visible)continue;
      const run=i===0?runnerMeters:time*(2.18+i*.21)+i*91+47;
      const [x,z,yaw]=trackPoint(run,radius+(i+2)*laneWidth);
      walk(r,time+i,x,y+.076,z,yaw,i===0?.60+.33*(runnerSpeed-jog)/(runPace-jog):.60);
    }
    if(!active)return;
    if(!outside(p)||!root.visible){reset();return;}
    let text;
    if(active.phase==='countdown'){
      if(gap(p)>4.2){reset('请站在内侧起跑线');return;}
      active.countdown-=dt;
      text='400 米计时 · '+Math.max(1,Math.ceil(active.countdown));
      if(active.countdown<=0){
        active.phase='running';active.previous=meterAt(p.x,p.z).s;
        // Run faster only when already passing the start in the original
        // lane. The athlete is never placed at the line or tied to the timer.
        runnerPacing=Math.abs(wrap(runnerMeters+runnerCircuit*.5,runnerCircuit)-runnerCircuit*.5)<=4;
      }
    }else{
      active.elapsed+=dt;
      const {s,width}=meterAt(p.x,p.z);
      const delta=wrap(s-active.previous+circuit*.5,circuit)-circuit*.5;
      const onTrack=width>inner-.72&&width<inner+8*laneWidth+.46;
      if(!onTrack){
        active.off+=dt;
        if(active.off>1.5){reset('已离开跑道，返回起跑线可重试');return;}
      }else{
        active.off=0;
        if(Math.abs(delta)<1.2)active.progress=Math.max(-12,active.progress+delta);
        if(active.progress>(active.passed+1)*circuit/16)active.passed++;
      }
      active.previous=s;
      if(active.passed===16&&gap(p)<10.2&&active.elapsed>=35){
        const seconds=active.elapsed,isBest=!best||seconds<best;
        if(isBest){best=seconds;try{localStorage.setItem(bestKey,String(best));}catch{}}
        reset();audio.playMissionComplete();
        toast(isBest?'400 米 · 新纪录':'400 米 · 完赛',fmt(seconds)+'　个人最佳 '+fmt(best));
        return;
      }
      text=onTrack?'400 米 · '+Math.max(0,Math.min(400,Math.floor(active.progress)))+' / 400 m　'+fmt(active.elapsed):'回到跑道 · '+fmt(active.elapsed);
      const [x,z,yaw]=trackPoint((active.passed+1)*circuit/16,radius+laneWidth*3.45);
      marker.position.set(x,y+.079,z);marker.rotation.y=yaw;marker.visible=true;
    }
    hud.hidden=false;
    if(hud.textContent!==text)hud.textContent=text;
  }
  return {update,use,reset,get active(){return active;},get best(){return best;},
    prompt(p){return outside(p)&&gap(p)<3.8?(active?'取消计时':'开始 400 米计时'):'';
    }};
}
