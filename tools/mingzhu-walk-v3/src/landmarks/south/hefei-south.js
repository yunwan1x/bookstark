import {canopy,headspan} from '../../transit/rail-yard.js';
import {southShell} from '../../transit/rail-landmarks.js';
import {noses} from '../../world/transport-profiles.js';
import {actor,model,rollingCase,walk} from '../../gameplay/daily-life.js';
import {pathLine,pathStrip} from '../parks/feicui-lake.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {insideRing} from '../parks/qingyuan-terrain.js';
import {ringMesh} from '../swan/swan-lake.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {hubFinish,linePose,pivot} from '../hub-kit.js';
import {coachSpacing,coachFloor,railShift,southPassengerTrain,southTrack,southTrain} from './south-rail.js';
import {southMetroStops} from './south-terrain.js';
import {regionalSites,transferPose} from '../../transit/regional-fares.js';
import {cityFinish} from '../../rendering/city-surfaces.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../../transit/transit-frontage.js';
import {wallLimit} from '../../world/infill.js';

const distance=Math.hypot;
const noise=n=>{const value=Math.sin(n*17.271+7.92)*42492.176;return value-Math.floor(value);};
const pavement=['#aaaeb0','#c3c3b8','#929c9e'];
const metal='#526169',stone='#b6b6ab';
const lamp='#e8e2c6';
const sign=(title,sub,color='#35475a',tag='合肥南站')=>printBoard({tag,title,sub,color});

function placeFrame(a,b){
  const [x,z]=a.map((a,i)=>(a+b[i])*.5),yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {x,z,yaw,c,s,at:(u,v)=>[x+c*u+s*v,z-s*u+c*v],
    local:(X,Z)=>[c*(X-x)-s*(Z-z),s*(X-x)+c*(Z-z)]};
}
function tileTexture(T){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const g=canvas.getContext('2d');
  for(let row=0;row<8;row++)for(let col=0;col<4;col++){
    const n=row*4+col,v=158+Math.floor(noise(n+5)*37);
    g.fillStyle=`rgb(${v},${v+3},${v+3})`;g.fillRect(col*32,row*16,32,16);
    g.fillStyle='#8c9090';g.fillRect(col*32,row*16,32,1);g.fillRect(col*32,row*16,1,16);
  }
  for(let i=0;i<1325;i++){
    g.fillStyle=i%2?'#807e7831':'#efeee42a';g.fillRect(noise(i+131)*128,noise(i+441)*128,1.2,.9);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;return texture;
}
function surface(T,scene,ring,floor,material,name){
  const geometry=ringMesh(T,ring,[],floor);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(ring.slice(0,-1).flatMap(([x,z])=>[x/8,z/8]),2));
  const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;scene.add(mesh);return mesh;
}
function facadeName(text){
  return (g,w,h)=>{
    g.clearRect(0,0,w,h);g.textAlign='center';g.textBaseline='middle';
    g.shadowColor='#68292b';g.shadowBlur=4;g.fillStyle='#792626';
    g.font=`900 ${Math.floor(h*.82)}px "Noto Sans CJK SC",sans-serif`;g.fillText(text,w*.5,h*.57,w*.96);
    g.shadowBlur=0;g.fillStyle='#c64442';g.fillText(text,w*.5,h*.53,w*.96);
  };
}
// Use the actual north facade's low boxes as camera-only walls. The player's
// station-footprint rule is intentionally not a camera collider: a higher or
// parallel boom may be clear. Work in the terminal's own frame and reuse the
// same rounded sweep as the city wall grid, limiting the search to nearby
// facade columns. No geometry or physics bodies are added.
function northFacadeCameraLimit(frame,base,panels){
  const columns=[];
  let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity,lo=Infinity,hi=-Infinity,half=0;
  for(let i=0;i<panels.length;i+=2){
    const rows=panels.slice(i,i+2).map(([u,y,v,w,h,d])=>{
      const l=u-w*.5,r=u+w*.5,n=v-d*.5,f=v+d*.5,b=base+y-h*.5,t=base+y+h*.5;
      left=Math.min(left,l);right=Math.max(right,r);near=Math.min(near,n);far=Math.max(far,f);
      lo=Math.min(lo,b);hi=Math.max(hi,t);half=Math.max(half,w*.5);
      return {ring:[[l,n],[r,n],[r,f],[l,f],[l,n]],n,f,b,t};
    });
    columns.push(rows);
  }
  const first=panels[0][0],pitch=panels[2][0]-first;
  return (x,y,z,X,Y,Z,radius,limit)=>{
    if(limit<=0||Math.max(y,Y)+radius<lo||Math.min(y,Y)-radius>hi)return limit;
    const u=(x-frame.x)*frame.c-(z-frame.z)*frame.s,v=(x-frame.x)*frame.s+(z-frame.z)*frame.c;
    const du=(X-x)*frame.c-(Z-z)*frame.s,dv=(X-x)*frame.s+(Z-z)*frame.c,dy=Y-y;
    const L=Math.min(u,u+du*limit)-radius,R=Math.max(u,u+du*limit)+radius;
    const N=Math.min(v,v+dv*limit)-radius,F=Math.max(v,v+dv*limit)+radius;
    if(R<left||L>right||F<near||N>far)return limit;
    const start=Math.max(0,Math.ceil((L-half-first)/pitch-1e-10)),end=Math.min(columns.length-1,Math.floor((R+half-first)/pitch+1e-10));
    for(let i=start;i<=end;i++)for(const row of columns[i]){
      if(F<row.n||N>row.f)continue;
      const b=row.b-radius,t=row.t+radius;
      if(Math.max(y,Y)<b||Math.min(y,Y)>t)continue;
      const from=Math.max(0,dy>0?(b-y)/dy:dy<0?(t-y)/dy:0);
      const to=Math.min(limit,dy>0?(t-y)/dy:dy<0?(b-y)/dy:1);
      if(from>to)continue;
      const hit=wallLimit(row.ring,u,v,du,dv,radius,from,to);
      if(hit<to)limit=hit;
    }
    return limit;
  };
}

function terminal(ctx,parent,ground,map,frame){
  const {T,materials}=ctx,{station}=map;
  const local=station.map(p=>frame.local(...p)),roofY=30.3,base=ground(frame.x,frame.z);
  const root=new T.Group();root.name='合肥南站 · 开卷形站房';root.position.set(frame.x,base,frame.z);root.rotation.y=frame.yaw;
  parent.add(root);
  const kit=landmarkKit(T,materials,root,()=>0);
  const cladding=cityFinish(materials.shape.clone(),'concrete');
  const south=(local[10][1]+local[11][1])*.5,northLow=[];
  const addFloor=(ring,y,m,name)=>surface(T,root,ring,()=>y,m,name);
  const roof=new T.MeshStandardMaterial({color:0x708495,metalness:.20,roughness:.57,side:T.DoubleSide});
  addFloor(local,roofY,roof,'国铁站房 · OSM 屋盖轮廓');
  southShell(T,kit,south);
  const gray='#70828b',blue=['#3b586b','#5d7987','#547182','#547182','#7892a0'];
  for(let i=1;i<local.length;i++){
    const [x,z]=local[i-1],[X,Z]=local[i],span=distance(X-x,Z-z);
    if(span<1)continue;
    const u=(x+X)*.5,v=(z+Z)*.5,a=Math.atan2(z-Z,X-x);
    kit.box(u,28.62,v,span+.75,4.18,1.35,gray,a);
    kit.box(u,30.94,v,span+1.85,.56,2.10,'#b2bebd',a);
    if(i===1||i===11)continue;
    const count=Math.max(1,Math.round(span/6.2)),ca=Math.cos(a),sa=Math.sin(a);
    // Clear the elevated rail level at the sides of the hall.
    const railSide=Math.abs(Math.sin(a))>.85&&v>53&&v<south-54;
    kit.box(u,railSide?2.63:4.3,v,span,railSide?5.26:8.6,1.4,'#636a6b',a);
    for(let j=0;j<count;j++){
      const step=(j+.5-count*.5)*span/count;
      kit.finishBox(hubFinish(T,'glass'),u+ca*step,railSide?20.1:17.34,v-sa*step,span/count-.15,railSide?13.24:18.7,.28,railSide?'#cdd4d8':'#c1d2dc',a);
      kit.box(u+ca*(step-span/count*.5),17.37,v-sa*(step-span/count*.5),.15,18.9,.37,'#818f91',a);
    }
  }
  for(const [front,v] of [[true,0],[false,south]]){
    const side=front?-1:1,angle=front?Math.PI:0;
    kit.finishBox(cladding,0,8.66,v+side*.07,201,.92,2.1,stone);
    kit.box(0,5.44,v-side*.25,200,1.10,1.02,'#87918c');
    kit.box(0,22.7,v-side*.34,201,.26,.30,'#a7b1aa');
    kit.box(0,26.28,v+side*.61,211,.26,5.8,'#87939a');
    kit.box(0,29.37,v+side*1.68,217,.65,5.7,'#697e8c');
    kit.box(0,30.41,v+side*2.38,221,.47,6.3,'#96a9b2');
    for(let i=-25;i<=25;i++){
      const u=i*3.98;
      kit.finishBox(hubFinish(T,'glass'),u,17.60,v-side*.21,3.88,16.26,.28,'#a2bfcf');
      kit.box(u+1.99,17.60,v+side*.02,.075,16.35,.19,'#9aa8ad');
      for(const y of [11.50,14.27,17.36,20.46,23.28]){
        kit.box(u,y,v+side*.01,3.98,.077,.095,'#929e9f');
      }
      const kick=[u,.47,v-side*.27,3.95,.82,.38],panel=[u,3.05,v-side*.3,3.88,4.31,.30];
      kit.box(...kick,stone);
      kit.box(...panel,(i+28)%3?blue[(i+38)%5]:'#7f8d8b');
      if(front)northLow.push(kick,panel);
      if(i%2===0)kit.box(u,24.95,v+side*1.2,1.25,.145,1.19,'#eee2b8');
    }
    for(const u of [-94,-78,-61,61,78,94]){
      kit.finishBox(cladding,u,17.6,v+side*1.02,4.35,16.7,2.27,'#aaa998');
      kit.finishBox(cladding,u-.08,17.54,v+side*2.18,3.83,15.96,.085,'#bec0b3');
      for(let j=0;j<15;j++)kit.box(u,10.09+j*1.064,v+side*2.25,3.68,.045,.19,'#a2a49b');
    }
    for(const u of [-83,-64,-44,-24,24,44,64,83]){
      kit.cyl(u,2.42,v+side*1.37,1.20,4.84,1.20,'#acb0ab');
    }
    kit.box(0,31.11,v+side*2.92,48,.17,.54,'#818c8f');
    kit.face(0,34.7,v+side*3.41,35,6.30,facadeName('合 肥 南 站'),angle,true,640);
    root.children.at(-1).material.alphaTest=.32;
    kit.box(0,5.50,v+side*.52,18.8,.99,.39,'#334653');
    kit.face(0,5.52,v+side*.74,17.70,.85,sign(front?'北进站口':'南进站口','候车厅　／　铁路出发'),angle,true,512);
    for(const u of [-11.6,11.6]){
      kit.staticBoard(u,2.33,v+side*.71,1.84,.92,{tag:'铁路客运',title:'进站',sub:'ENTRANCE',color:'#496354'},angle,true,384);
    }
  }
  kit.finish();
  return {root,south,northLow};
}

function plaza(ctx,scene,ground,frame,south,solid){
  const {T,materials}=ctx,root=new T.Group();root.name='合肥南站 · 广场设施';scene.add(root);
  const {yaw,at,c,s}=frame;
  const kit=landmarkKit(T,materials,root,ground,solid),benches=[],lights=[];
  function box(u,y,v,w,h,d,color){kit.box(...place(u,y,v),w,h,d,color,yaw);}
  function place(u,y,v){const [x,z]=at(u,v);return [x,y,z];}
  function stop(u,v){
    const [x,z]=at(u,v);
    kit.cyl(x,2.57,z,.20,5.14,.20,metal);
    kit.cyl(x,.36,z,.34,.72,.34,stone);
    kit.box(x,5.07,z,.84,.36,.67,lamp,yaw);
    lights.push({x,z,y:ground(x,z)+4.96,kind:'path'});
  }
  function flowerBed(u,v,w,d){
    const p=at(u,v);
    box(u,.24,v,w,.44,d,'#919a98');
    box(u,.472,v,w-.36,.044,d-.36,'#605645');
    solid(...p,w*.5,d*.5,.64,0,yaw);
    const colors=['#aa413b','#d5a448','#692c49','#758844'];
    const num=Math.round(w*d*7);
    for(let j=0;j<num;j++){
      const x=(noise(j+v*.2)-.5)*(w-.55),z=(noise(j+v*.9)-.5)*(d-.56),f=distance(x/w*2,z/d*2);
      const [X,Z]=at(u+x,v+z),petal=colors[f<.27?1:f<.55?3:f>.9?2:0];
      kit.ball(X,.52+noise(j+7)*.095,Z,.39,.20+noise(j+9)*.19,.38,petal);
    }
  }
  function luggageCart(u,v){
    const [x,z]=at(u,v);
    box(u,.23,v,.68,.10,.88,'#a0aca9');
    for(const dx of [-.26,.26])for(const dz of [-.34,.34]){
      box(u+dx,.13,v+dz,.1,.19,.16,'#50565a');
      if(dz<0)box(u+dx,.78,v+dz,.035,1.07,.045,metal);
    }
    box(u,1.29,v-.34,.69,.044,.045,'#50817e');
    solid(x,z,.365,.49,1.30,0,yaw);
  }
  for(const v of [-23,-45,-83,-116,-154,south+24,south+68,south+114,south+193]){
    for(const u of [-66,-31,31,66]){
      const [x,z]=at(u,v);
      stop(u,v);
      if(Math.abs(u)===66){
        kit.bench(x+c*1.7,z-s*1.7,3.2,yaw+(v<0?0:Math.PI));
        benches.push({x:x+c*1.7,z:z-s*1.7+.5,yaw:yaw+(v<0?0:Math.PI)});
        kit.cyl(x-c*1.66,.52,z+s*1.66,.43,1.04,.43,'#5c6971');
        kit.cyl(x-c*1.66,1.03,z+s*1.66,.47,.12,.47,'#999d93');
      }
    }
  }
  flowerBed(0,-67,20,9.4);flowerBed(0,-140,18,7.2);
  for(const u of [-41,41]){
    flowerBed(u,-102,9,3.7);flowerBed(u,south+104,9,3.7);
  }
  for(const [i,v] of [-33,-63,-105,-141,south+47,south+85,south+129].entries())for(const side of [-1,1]){
    const u=side*(83-i%2*5),[x,z]=at(u,v),h=3.7+.58*noise(i+side);
    box(u,.27,v,3.39,.49,3.07,'#9c9b8b');box(u,.527,v,3.1,.027,2.78,'#635840');
    kit.tree(x,z,h,['magnolia','ginkgo','osmanthus','goldenrain'][i%4],i+side,.55,.86,'pit');
  }
  for(const [i,v] of [south+42,south+93].entries())for(const side of [-1,1]){
    const u=side*(41+4*i),[x,z]=at(u,v),h=5.2+noise(i+side*7)*2;
    box(u,.228,v,2.26,.41,2.38,'#a3a098');box(u,.442,v,2.08,.027,2.20,'#6e6353');
    kit.tree(x,z,h,side<0?(i?'ginkgo':'magnolia'):(i?'osmanthus':'goldenrain'),i+side*62,.46,.87,'pit');
  }
  for(const [v,angle,title] of [[-9,Math.PI,'北广场　／　公交、地铁'],[south+13,0,'南广场　／　景观步行']]){
    for(const u of [-14,14]){
      const [x,z]=at(u,v);
      box(u,1.25,v,1.9,2.50,.18,'#3f5261');
      kit.face(x+Math.sin(yaw+angle)*.105,1.31,z+Math.cos(yaw+angle)*.105,1.71,1.77,
        v<0?sign(title,u<0?'← 铁路出发层':'铁路出发层 →','#364956','铁路站内导向'):
        u<0?sign(title,'南门 · 游戏入口示意','#315e5a','地面接站等候'):
        sign('P3 地下停车场','经东或西换乘厅往北换乘厅','#354e63','公开指引 · 地下未模拟'),yaw+angle,true,288);
    }
    for(let u=-29.9;u<-25;u+=1.0)luggageCart(u,v);
  }
  kit.finish();return {root,benches,lights};
}

function stationForecourt(ctx,parent,ground,frame,south,solid,furniture){
  const {T,materials}=ctx,group=new T.Group(),{at,yaw}=frame;
  group.name='合肥南站 · 站前分流与接站等候';parent.add(group);
  const k=landmarkKit(T,materials,group,ground,solid);
  const paving=cityFinish(materials.shape.clone(),'granite');
  const routes=[];
  for(const [i,u,v] of [[0,18,-86],[1,18,south+52]]){
    const north=i===0,side=north?-1:1,face=north?yaw+Math.PI:yaw;
    const title=north?'北广场 · 换乘':'南广场 · 接站等候';
    const board=at(u-4.65,v+side*1.58);
    transitBoard(k,group,...board,face,{title,rows:north?[['↑','北进站口'],['右','地铁 4 号线']]:
      [['↖','南门 · 游戏入口'],['→','等候座椅']]});
    const box=(x,y,z,w,h,d,col)=>{const [X,Z]=at(u+x,v+z);k.box(X,y,Z,w,h,d,col,yaw);};
    const [x,z]=at(u,v);
    k.finishBox(paving,x,.057,z,6.38,.072,3.13,'#a6b0ae',yaw);
    box(0,2.81,0,6.34,.19,3.26,'#78898d');box(0,2.69,.03,6.20,.062,3.07,'#acb3aa');
    box(0,2.748,side*1.59,6.48,.18,.18,'#576f77');
    for(const a of [-2.88,2.88])for(const b of [-1.31,1.31]){
      const [X,Z]=at(u+a,v+b);box(a,1.38,b,.103,2.75,.103,'#667980');
      box(a,.111,b,.206,.20,.206,'#9a9d98');solid(X,Z,.095,.095,2.74,0,yaw);
    }
    box(0,1.33,-side*1.25,5.66,1.17,.106,'#789294');
    for(const a of [-2.79,0,2.79])box(a,1.33,-side*1.26,.086,1.25,.165,'#a1b2ae');
    solid(...at(u,v-side*1.25),2.82,.065,1.93,0,yaw);
    const [bx,bz]=at(u-.38,v-side*.63);
    k.bench(bx,bz,3.28,face);
    furniture.benches.push({x:bx+Math.sin(face)*.39,z:bz+Math.cos(face)*.39,yaw:face});
    box(2.13,.54,-side*.63,.46,.92,.48,'#587076');box(2.13,.84,-side*.37,.28,.093,.024,'#34484d');
    box(0,2.63,.0,2.92,.043,.15,'#eae3c6');
    furniture.lights.push({x,z,y:ground(x,z)+2.60,kind:'path'});
    for(let j=0;j<4;j++){
      routes.push({name:north?'北广场 · 换乘旅客':'南广场 · 接站旅客',
        waitingName:north?'北广场 · 查看换乘导视':'南广场 · 等候接站',case:j%3!==1,
        // Begin on the shelter side of the south walking line.
        points:[at(u-(north?11:6.75)+j*.88,v+side*(8.5+j*2)),at(u-6.5+j*.84,v+side*(3.25+j*.55)),
          at(u-3.95+j*1.51,v+side*(2.7-j*.19))],
        facing:j<2?yaw+Math.PI*.44:face,pace:.90+j*.07,wait:6+j*1.92,offset:j*5.42+3.1+i*4.3,
      });
    }
  }
  // Game-scale approach from the Longchuan Rd footway, not a surveyed
  // tactile route. Keep the original middle strip; bridge its two gaps
  // with sparse coloured inlays instead of thousands of new studs.
  // Bend around the two street trees without changing their collisions.
  for(const leg of [[at(11.6,-185),at(9.65,-164),at(11.6,-125.5)],[at(10.8,-21.3),at(3,-4.45)]]){
    const route=pathLine(leg);
    for(let d=3;d<route.length-1;d+=5.4){
      const [x,z,a]=route.at(d);
      for(const side of [-1,1])k.box(x+side*.20*Math.cos(a),.067,z-side*.20*Math.sin(a),
        .63,.017,.13,'#b17c37',a+side*Math.PI/4);
    }
  }
  transitBoard(k,group,...at(14.8,-178.2),yaw+Math.PI,{title:'龙川路 · 北广场',
    rows:[['↑','铁路北进站口'],['约','180 米 · 游戏步行线']]});
  transitBoard(k,group,...at(6.8,-28.35),yaw,{title:'北广场 · 出站步行',
    rows:[['↑','龙川路'],['↗','共享单车停放点']]});
  tactileStrip(k,[at(11.6,-125.5),at(11.6,-101.8),at(10.9,-81.3),at(10.9,-52.3),at(10.8,-21.3)],.047);
  tactileStrip(k,[at(-6.7,south+79),at(-6.7,south+48),at(-7.35,south+19.5)],.047);
  // Ground only. P3 is below the plaza; the cited guide describes
  // travel via either transfer hall to the north. This door is a game abstraction.
  const go=(u,d)=>at(u,south+d);
  const walk=[go(9,205),go(9,53),go(-6.7,48),go(-7.35,19.5),go(-4,10.4),go(-2,4.45)];
  // Sparse colour inlays flank the original strip; no claim of a tactile route.
  for(let i=1;i<walk.length;i++){
    const run=pathLine(walk.slice(i-1,i+1)),n=Math.ceil(run.length/8);
    for(let j=0;j<n;j++){
      const [x,z,a]=run.at(run.length*(j+.5)/n);
      for(const dir of [-1,1])for(const side of [-1,1]){
        const w=dir*.82+side*.18;
        k.box(x+Math.cos(a)*w,.078,z-Math.sin(a)*w,.55,.012,.115,
          dir===1?'#236a66':'#905735',a+side*dir*Math.PI/4);
      }
    }
  }
  transitBoard(k,group,...go(5.55,197.8),yaw,{title:'南广场 · 游戏步行线',color:'#236a66',
    rows:[['↑','青色 · 站房约 215 米'],['P3','地下停车场未模拟']]});
  transitBoard(k,group,...go(1.8,10.7),yaw+Math.PI,{title:'南广场 · 出站步行',color:'#905735',
    rows:[['↗','赭色 · 回到南广场'],['◇','广场东侧 · 等候棚']]});
  transitBoard(k,group,...at(-12.9,-127.2),yaw+Math.PI,{title:'合肥南站 · 北广场',rows:[['↑','铁路进站'],['→','地铁 4 号线']]});
  k.finish();
  const people=arrivingPeople(ctx,group,ground,routes,8);
  return (p,t)=>{
    group.visible=!p.overview&&Math.hypot(p.x-frame.x,p.z-frame.z-174)<530;
    if(group.visible)people(p,t);
  };
}

// A sample walking line, not the surveyed P4 lanes. End on the pedestrian
// side of the existing transfer shelter and keep its drop-off lane clear.
function p4Approach(){
  const [x,z,a]=transferPose(regionalSites.southP4),s=Math.sin(a),c=Math.cos(a);
  const at=u=>[x+c*u+s*.65,z-s*u+c*.65];
  return [[6347,-2055],[6360,-2053],[6436,-2053],[6485,-2048],at(-7.2),at(0),[x,z]];
}
function p4Walk(T,group,ground,kit){
  const path=pathLine(p4Approach().slice(0,-1));
  const raised=d=>.073+Math.max(0,Math.min(1,(d-path.length+12)/4))*.077;
  pathStrip(T,group,'P4 · 蓝区候车步行示意',path,.80,(x,z,d)=>ground(x,z)+raised(d),
    new T.MeshStandardMaterial({color:0x327e9b,roughness:.94,side:T.DoubleSide}));
  for(let d=2;d<path.length-1.4;d+=4.6){
    const [x,z,a]=path.at(d),c=Math.cos(a),s=Math.sin(a);
    for(const side of [-1,1]){
      kit.box(x+c*side*.708,raised(d)+.012,z-s*side*.708,.078,.014,1.25,'#dbeadf',a);
      kit.box(x+c*side*.16,raised(d)+.017,z-s*side*.16,.418,.017,.094,'#f1ecd4',a+side*.725);
    }
  }
}

function parkingCourt(ctx,root,ground,ring,solid,parkedPassengers){
  const {T,materials}=ctx,group=new T.Group();
  group.name='合肥南站 · P4 停车与接驳';root.add(group);
  const kit=landmarkKit(T,materials,group,ground);
  p4Walk(T,group,ground,kit);
  const paint=['#e3e5de','#637487','#434954','#dad7c8','#9da9aa','#a77570'],bays=[];
  const outer=[6284,6290,6299,6308,6322,6331,6342,6352,6363,6375,6387,6400,6416,6426,6435];
  for(const [j,z] of [-2081,-2043].entries())for(const [i,x] of outer.entries()){
    if(!insideRing(ring,x,z))continue;
    for(const side of [-1,1])kit.box(x+side*2.03,.077,z,.108,.015,5.91,'#e5dfc9');
    kit.box(x,.077,z+(j?1:-1)*2.96,4.13,.015,.11,'#e5dfc9');
    if((i+j)%3!==0)continue;
    const color=paint[(i+j*2)%paint.length];
    // Keep the original authored spaces and their collision envelopes.
    // The shared static road-vehicle templates fit inside those envelopes,
    // with the original asphalt datum and colour. The road template's nose
    // is +Z locally; the original white headlamps face world -Z.
    bays.push({id:'south-p4:'+j+':'+i,model:'sedan',color,pose:{x,y:ground(x,z)+.030,z,heading:Math.PI}});
    solid(x,z,.90,2.23,1.55);
  }
  kit.box(6354,2.55,-2068,.14,5.10,.20,metal);
  kit.box(6354,4.2,-2067.87,3.64,1.04,.15,'#526f87');
  kit.face(6354,4.2,-2067.78,3.57,1,sign('P4 停车场','东侧　·　网约车接驳','#305c82'),0,true,512);
  const east=-Math.PI/2;
  for(const [x,z,metres] of [[6048,-1969,460],[6162,-2003,345],[6258,-2030,250],[6353,-2049,150],[6447,-2042,55]]){
    kit.cyl(x,1.44,z,.104,2.86,.104,metal);
    kit.box(x,2.38,z,.11,.68,1.86,'#375d76');
    if(x===6353||x===6447){
      kit.face(x-.061,2.38,z,1.77,.63,sign('蓝区 6 号','沿蓝线候车 · 人先到，车后到','#215c81',`P4 游戏示意 · 前方约 ${metres} 米`),east,true,320);
    }else kit.face(x-.061,2.38,z,1.77,.63,sign('P4 接驳',`前方 ${metres} 米`,'#375d76'),east,true,256);
    solid(x,z,.09,.09,2.81);
  }
  kit.finish();
  let parked;
  return (x,z,wide)=>{
    group.visible=wide||distance(x-6354,z+2063)<410;
    if(group.visible&&!parked&&bays.length){
      parked=parkedPassengers(bays,{name:'合肥南站 · P4 停放车辆',castShadow:true});group.add(parked);
    }
  };
}

function subwayPortals(map,frame){
  const views={};
  const angles=[.25,.06,2.96,.14,-1.64,Math.PI+frame.yaw];
  const walkway=[5089,-2339],station=frame.at(-61,-118);
  for(const [i,stop] of southMetroStops.entries()){
    const mapped=map.entrances[stop.name],point=mapped?.[0]??(i===4?walkway:station),[x,z]=point;
    const yaw=angles[i],s=Math.sin(yaw),c=Math.cos(yaw);
    const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
    const ref=mapped?.[1]??(i===5?'A':'');
    views[stop.surface]={label:stop.name+' · 4 号线'+(ref?' '+ref+' 口':''),pose:[...at(0,3.45),yaw+Math.PI]};
  }
  return views;
}

function walkWithLuggage(ctx,root,ground,frame,south){
  const actors=Array.from({length:26},(_,i)=>{
    const north=i<17,v=north?0:south,direction=north?-1:1,side=i%2?-1:1;
    // Keep south-west foot traffic and rolling cases outside the last bend.
    const west=!north&&side<0;
    const mid=Math.max(west?9.9:0,5+noise(i+29)*19),end=Math.max(west?6.45:0,2.20+noise(i+57)*8.6);
    const path=pathLine([[side*(12+noise(i)*45),v+direction*(27+noise(i+50)*63)],
      [side*mid,v+direction*22],[side*end,v+direction*4.9]].map(p=>frame.at(...p)));
    const person=actor(ctx,root,i%4);person.group.name='拖行李的旅客';
    const luggage=model(ctx,root,'拉杆箱',k=>rollingCase(k,['#557079','#a96a63','#839580','#555967','#bd9862'][i%5]));
    return {person,luggage,path,offset:noise(i+32)*117,speed:.80+noise(i+50)*.50};
  });
  return (p,t)=>{
    for(const {person,luggage,path,offset,speed} of actors){
      const d=(t*speed+offset)%(2*path.length+11.8),back=d>path.length+11.8;
      const [x,z,a]=path.at(back?path.length*2+11.8-d:Math.min(path.length,d));
      const y=ground(x,z),yaw=a+(back?Math.PI:0),c=Math.cos(yaw),s=Math.sin(yaw);
      const show=(d<path.length||back)&&distance(p.x-x,p.z-z)<96&&!p.overview;
      person.group.visible=luggage.visible=show;
      if(!show)continue;
      walk(person,t,x,y,z,yaw,.64);
      person.rig.forearmR.rotation.x=.60;person.rig.armR.rotation.x=.29;
      luggage.position.set(x+c*.33-s*.53,y,z-s*.33-c*.53);luggage.rotation.set(-.14,yaw,0);
    }
  };
}

function railYard(ctx,root,ground,map,frame){
  const {T,materials}=ctx,rails=new T.Group();rails.name='合肥南站 · 沪蓉线与站场股道';root.add(rails);
  const floor=ground(frame.x,frame.z)+5.65;
  const lift=(x,z)=>floor*Math.min(1,Math.max(.57,(x-4790)*.0017),Math.max(.65,(7370-x)*.0021));
  const track=southTrack(map,lift);
  const kit=landmarkKit(T,materials,rails,()=>0);
  for(const path of Object.values(map.rail)){
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[X,Z]=path[i],dx=X-x,dz=Z-z,span=distance(dx,dz);
      if(span<.2)continue;
      const a=Math.atan2(dx,dz),y=(lift(x,z)+lift(X,Z))*.5;
      const cx=(x+X)*.5,cz=(z+Z)*.5;
      const pitch=-Math.atan2(lift(X,Z)-lift(x,z),span);
      kit.box(cx,y-.133,cz,3.79,.31,span+.09,'#837c71',a,pitch);
      if(cx>5060&&cx<7180){
        kit.box(cx,y-.026,cz,2.92,.114,span+.02,'#756f67',a,pitch);
        for(let j=4;j<span;j+=9.62)kit.box(x+dx*j/span,lift(x+dx*j/span,cz)+6.53,z+dz*j/span,.033,.82,.032,metal);
      }
      for(const offset of [-.717,.717]){
        const sx=cx+dz/span*offset,sz=cz-dx/span*offset;
        kit.box(sx,y+.115,sz,.079,.112,span+.054,'#6e5446',a,pitch);
        kit.box(sx,y+.172,sz,.096,.043,span+.054,'#aeb4b5',a,pitch);
      }
      if(cx>5060&&cx<7180){
        const n=Math.ceil(span/(Math.abs(cz+2235)<44?.747:1.18));
        for(let j=0;j<n;j++){
          const f=(j+.5)/n,u=x+dx*f,v=z+dz*f;
          kit.box(u,lift(u,v)+.039,v,2.63,.091,.262,j%3?'#aaa59c':'#97948d',a,pitch);
        }
        for(const h of [6.14,6.92])kit.box(cx,y+h,cz,.051,.047,span+.044,'#514c44',a,pitch);
      }
    }
  }
  // Extract the parallel track gaps at the centre of the surveyed station.
  // Only install platforms where both tracks leave enough space throughout.
  function cross(path,x){
    for(let i=1;i<path.length;i++){
      const [a,u]=path[i-1],[b,v]=path[i];
      if((x-a)*(x-b)<=0&&b!==a)return u+(x-a)*(v-u)/(b-a);
    }
  }
  const rows=Object.values(map.rail).map(path=>({path,mid:cross(path,5974)}))
    .filter(q=>q.mid!=null).sort((a,b)=>a.mid-b.mid);
  const extra=[];
  for(let i=1;i<rows.length;i++){
    const left=rows[i-1],right=rows[i];
    if(right.mid-left.mid<10.9)continue;
    const pos=x=>[cross(left.path,x),cross(right.path,x)];
    const spans=Array.from({length:18},(_,j)=>pos(5804+j*20));
    const width=Math.min(...spans.map(([l,r])=>r-l))-4.45;
    if(!(width>5&&width<19))continue;
    for(const [j,[l,r]] of spans.entries()){
      const x=5804+j*20,z=(l+r)/2,b=lift(x,z)+1.614;
      kit.box(x,b-.68,z,20.06,1.29,width,'#939a98',.068);
      kit.finishBox(interiorFinish(T,'platformGranite'),x,b,z,20.06,.13,width,'#e6e5dc',.068);
      for(const d of [-1,1])kit.finishBox(interiorFinish(T,'tactile'),x,b+.078,z+d*(width/2-.52),20.06,.031,.28,'#f4c558',.068);
    }
    const [l,r]=pos(5974);
    const along=Math.atan2(340,(spans.at(-1)[0]+spans.at(-1)[1]-spans[0][0]-spans[0][1])*.5);
    const deck=pivot(T,rails,'南站 · 岛式站台 '+i,5974,lift(5974,(l+r)/2)+1.68,(l+r)/2,along);
    const arch=landmarkKit(T,materials,deck,()=>0);
    canopy(T,arch,0,0,0,Math.min(21,width+9.02),360,'合肥南站',{bridge:69});
    for(const j of [-1,1]){
      arch.face(0,3.69,j*115,4.98,1.042,sign('合肥南站','Hefeinan Railway Station'),j<0?0:Math.PI,true,512);
      for(const a of [-1,1])arch.box(a*1.77,5.18,j*115,.053,3.02,.053,metal);
    }
    arch.finish();
    if(left.path!==map.rail['666132433:0'])extra.push(right.path);
  }
  // Shared transverse overhead supports follow the fan-out on both ends.
  for(const side of [-1,1])for(let j=0;j<(side>0?20:15);j++){
    const x=5974+side*(203+j*48);
    // Beyond a switch, the continuation usually has a new way id.
    const zs=Object.values(map.rail).map(path=>cross(path,x)).filter(Number.isFinite)
      .sort((a,b)=>a-b).filter((z,i,list)=>!i||z-list[i-1]>1.2);
    if(!zs.length)continue;
    const gaps=[zs[0]-3.77];
    for(let i=1;i<zs.length;i++){
      const a=zs[i-1],b=zs[i];
      if(b-a>44)gaps.push(a+3.91,b-3.91);
      else if(b-a>=8.4&&b-gaps.at(-1)>38)gaps.push((a+b)/2);
    }
    gaps.push(zs.at(-1)+3.77);
    const rack=pivot(T,rails,'南站 · 站端硬横跨',x,lift(x,0),0,Math.PI/2);
    const m=landmarkKit(T,materials,rack,()=>0);
    for(let i=1;i<gaps.length;i++){
      const a=gaps[i-1],b=gaps[i];
      if(zs.some(z=>z>a&&z<b))headspan(m,-(a+b)/2,0,0,b-a);
    }
    for(const z of zs){
      m.box(-z,7.49,0,.073,1.26,.07,'#495859');
      m.cyl(-z,7.48,0,.176,.36,.18,'#655c55');
      m.box(-z,6.53,0,.05,.78,.05,'#434846');
      m.rod(-z-1.06,6.45,0,-z+.37,6.13,0,.066,metal);
    }
    m.finish();
  }
  const services=extra.filter((_,i)=>i===0||i===3).map((path,i)=>{
    const line=linePose(path[0][0]<path.at(-1)[0]?path:path.slice().reverse());
    const start=Math.hypot(5974-line.point(0)[0],cross(path,5974)-line.point(0)[1])+57;
    return {line,start,offset:46*i+7};
  });
  kit.finish();
  const train=southPassengerTrain(T,materials,root);
  function drawTrain(run,door){
    train.root.visible=true;
    train.root.children.forEach((car,i)=>{
      const {x,y,z,yaw}=track.at(run-i*coachSpacing);
      car.position.set(x,y,z);car.rotation.y=yaw;
    });
    train.door(door);
    return train.root;
  }
  track.showRide=drawTrain;
  function update(p,showTrain){
    const near=distance(p.x-frame.x,p.z-(frame.z+175));
    rails.visible=near<1150;
    for(const [j,q]of services.entries()){
      const stage=railShift(p.t+q.offset);
      if(near>827||!stage.visible){if(q.model)q.model.root.visible=false;continue;}
      q.model??=southTrain(T,materials,rails,5,1,noses[j?1:2]);
      q.model.root.visible=true;
      q.model.root.children.forEach((car,i)=>{
        const d=q.start+stage.offset-i*coachSpacing;
        car.visible=d>1&&d<q.line.length-1;
        const pt=q.line.at(d,9);
        car.position.set(pt.x,lift(pt.x,pt.z)+.18,pt.z);car.rotation.y=pt.heading;
      });
      q.model.door(stage.door);
    }
    const shift=railShift(p.t+10);
    train.root.visible=showTrain&&near<1000&&shift.visible;
    if(!train.root.visible)return;
    drawTrain(shift.offset,shift.door);
  }
  return {track,update};
}

export function hefeiSouth(ctx,scene,map,ground,{solid,mapFill,parkedPassengers}){
  const {T}=ctx,root=new T.Group(),frame=placeFrame(...map.station.slice(0,2));
  root.name='合肥南站与龙川路';scene.add(root);
  const terminalModel=terminal(ctx,root,ground,map,frame),{south}=terminalModel;
  const stoneTiles=cityFinish(new T.MeshStandardMaterial({map:tileTexture(T),roughness:.88,side:T.DoubleSide}),'granite');
  const grass=new T.MeshStandardMaterial({color:0x677a54,roughness:1,side:T.DoubleSide});
  const pathMat=cityFinish(new T.MeshStandardMaterial({color:0xa6a6a0,roughness:.93,side:T.DoubleSide}),'pavers');
  const parkingMat=cityFinish(new T.MeshStandardMaterial({color:0x87908f,roughness:.94,side:T.DoubleSide}),'asphalt');
  const water=new T.MeshStandardMaterial({color:0x4c7772,roughness:.24,metalness:.18,side:T.DoubleSide});
  const pavedSites=[];
  for(const [side,ring] of Object.entries(map.squares)){
    const square=side==='north'?'北广场':'南广场';
    surface(T,root,ring,(x,z)=>ground(x,z)+.021,stoneTiles,'合肥南站 · '+square);
    mapFill('paved-area',ring,[]);
    pavedSites.push({id:'south-station-'+side,name:'合肥南站'+square,ring,category:'transit'});
  }
  // Bridge just the missing game forecourt up to the existing door.
  const apron=[[-5.75,.78],[.2,.78],[.2,9.25],[-5.75,9.25],[-5.75,.78]].map(([u,d])=>frame.at(u,south+d));
  surface(T,root,apron,(x,z)=>ground(x,z)+.039,stoneTiles,'合肥南站 · 南门步行接续');
  mapFill('paved-area',apron,[]);
  surface(T,root,map.park,(x,z)=>ground(x,z)-.037,grass,'望湖公园');
  for(const ring of map.ponds){surface(T,root,ring,(x,z)=>ground(x,z)+.077,water,'望湖公园 · 水面');mapFill('lake-water',ring,[]);}
  for(const points of map.streams)pathStrip(T,root,'十五里河',pathLine(points),4.8,(x,z)=>ground(x,z)+.012,water);
  for(const [width,points] of Object.values(map.walks))
    pathStrip(T,root,'OSM 人行步道',pathLine(points),width*.52,(x,z)=>ground(x,z)+.085,pathMat);
  surface(T,root,map.parking,(x,z)=>ground(x,z)+.030,parkingMat,'合肥南站 · P4 停车场');
  const showParking=parkingCourt(ctx,root,ground,map.parking,solid,parkedPassengers);
  const furniture=plaza(ctx,root,ground,frame,south,solid),updateWalkers=walkWithLuggage(ctx,root,ground,frame,south);
  const forecourt=stationForecourt(ctx,root,ground,frame,south,solid,furniture);
  const rail=railYard(ctx,root,ground,map,frame),views=subwayPortals(map,frame);
  const spot=(label,u,v,yaw=frame.yaw)=>({label,pose:[...frame.at(u,v),yaw]});
  Object.assign(views,{
    southLongchuanWalk:spot('合肥南站 · 龙川路步行起点',11.6,-185),
    southNorthSquare:spot('合肥南站 · 北广场',4,-96),
    southGardenWalk:spot('合肥南站 · 南广场步行起点',9,south+205,frame.yaw+Math.PI),
    southSouthSquare:spot('合肥南站 · 南广场',9,south+53,frame.yaw+Math.PI),
    southWanghu:{label:'望湖公园 · 湖畔步道',pose:[6630,-3060,1.15]},
    southRailParking:{label:'合肥南站 · P4 停车场步行起点',pose:[...p4Approach()[0],Math.atan2(13,2)]},
  });
  const docks=[{key:'southRailBike',name:'合肥南站北广场共享单车',x:5993,z:-2532,yaw:frame.yaw}];
  for(const dock of docks)views[dock.key]={label:dock.name,pose:[dock.x+1.03,dock.z,dock.yaw]};
  return {views,docks,pavedSites,track:rail.track,lightSites:furniture.lights,
    cameraLimit:northFacadeCameraLimit(frame,terminalModel.root.position.y,terminalModel.northLow),
    entrances:{southRailNorthDoor:[...frame.at(3.0,-4.45),frame.yaw],
      southRailSouthDoor:[...frame.at(-2.0,south+4.45),frame.yaw+Math.PI]},
    blocked(x,z,level){return Math.abs(level)<1&&
      (distance(x-frame.x,z-frame.z-163)<365&&insideRing(map.station,x,z)||
       x>6270&&z< -2460&&map.ponds.some(ring=>insideRing(ring,x,z)));},
    rest:(x,z)=>furniture.benches.find(p=>distance(x-p.x,z-p.z)<1.85),
    update(p,t,showTrain=true){root.visible=p.x>1250&&p.x<7600&&p.z< -1070;
      if(!root.visible)return;
      const near=distance(p.x-frame.x,p.z-frame.z);
      showParking(p.x,p.z,p.overview);
      terminalModel.root.visible=near<1260||p.overview;
      furniture.root.visible=near<580||p.overview;forecourt(p,t);updateWalkers(p,t);rail.update({...p,t},showTrain);},
  };
}
